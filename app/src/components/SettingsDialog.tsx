import { useEffect, useState } from "react";
import { open } from "@tauri-apps/plugin-dialog";
import { crawlsApi, notifyApi, type AppSettings, type McpInfo, type NotificationSettings, type ProxyConfig } from "../api";
import { ApiKeyField } from "./ApiFields";
import { applyAppearance, DEFAULT_ACCENT } from "../appearance";

const PRESETS: [string, number | null][] = [
  ["Never", null],
  ["7 days", 7],
  ["30 days", 30],
];

/** File > Settings: storage folder, crawl retention, proxy and trusted certificates. */
export function SettingsDialog({ onClose: close }: { onClose: () => void }) {
  const [s, setS] = useState<AppSettings | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [mail, setMail] = useState<NotificationSettings | null>(null);
  const [mailNote, setMailNote] = useState<string | null>(null);
  // What was applied when the dialog opened, to restore on Cancel.
  const [initial, setInitial] = useState<{ theme: AppSettings["theme"]; accent: string } | null>(null);

  useEffect(() => {
    crawlsApi
      .getSettings()
      .then((x) => {
        setS(x);
        setInitial({ theme: x.theme, accent: x.accent });
      })
      .catch((e) => setError(String(e)));
    notifyApi.get().then(setMail).catch((e) => setError(String(e)));
  }, []);

  // Closing without saving puts the appearance back.
  const onClose = () => {
    if (initial) applyAppearance(initial.theme, initial.accent);
    close();
  };
  if (!s) return null;
  const preset = PRESETS.find(([, d]) => d === s.retention_days)?.[0] ?? "Custom";

  const pickFolder = async () => {
    const dir = await open({ directory: true, title: "Folder for saved crawls" });
    if (typeof dir === "string") setS({ ...s, storage_dir: dir });
  };

  const proxy = s.network.proxy;
  const setProxy = (patch: Partial<ProxyConfig>) => setS({ ...s, network: { ...s.network, proxy: { ...proxy, ...patch } } });
  const certs = s.network.trusted_certificates;
  const setCerts = (list: string[]) => setS({ ...s, network: { ...s.network, trusted_certificates: list } });
  const addCert = async () => {
    const picked = await open({ multiple: true, title: "Trusted certificates", filters: [{ name: "Certificates", extensions: ["pem", "crt", "cer", "der"] }] });
    const paths = Array.isArray(picked) ? picked : typeof picked === "string" ? [picked] : [];
    setCerts([...certs, ...paths.filter((p) => !certs.includes(p))]);
  };

  const testMail = async () => {
    if (!mail) return;
    setMailNote("Sending…");
    try {
      await notifyApi.set(mail);
      await notifyApi.test([]);
      setMailNote(`Sent to ${mail.default_recipients.join(", ")}.`);
    } catch (e) {
      setMailNote(String(e));
    }
  };

  const apply = async () => {
    try {
      if (mail) await notifyApi.set(mail);
      await crawlsApi.setSettings(s);
      close();
    } catch (e) {
      setError(String(e));
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <h2>Settings</h2>
        <fieldset className="config-group">
          <legend>Storage</legend>
          <p className="hint">
            Every crawl is saved automatically as its own database file (<code>.toad</code>), so crawls can be reopened, resumed and
            compared. Use a local SSD; network and cloud-synced folders are not supported.
          </p>
          <div className="field">
            <label className="stack">
              Directory
              <span className="button-row">
                <input className="grow" value={s.storage_dir ?? ""} placeholder="Default (the app's data folder)" readOnly />
                <button onClick={pickFolder}>Browse…</button>
                <button onClick={() => setS({ ...s, storage_dir: null })} disabled={!s.storage_dir}>
                  Default
                </button>
              </span>
            </label>
            <p className="hint">Changing the folder doesn't move existing crawls; File &gt; Crawls lists the crawls in the current folder.</p>
          </div>
        </fieldset>
        <fieldset className="config-group">
          <legend>Crawl Retention</legend>
          <div className="field">
            <label className="row">
              Delete crawls older than
              <span className="input-unit">
                <select
                  value={preset}
                  onChange={(e) => {
                    const p = PRESETS.find(([n]) => n === e.target.value);
                    setS({ ...s, retention_days: p ? p[1] : (s.retention_days ?? 14) });
                  }}
                >
                  {PRESETS.map(([n]) => (
                    <option key={n}>{n}</option>
                  ))}
                  <option>Custom</option>
                </select>
                {preset === "Custom" && (
                  <>
                    <input type="number" min={1} value={s.retention_days ?? 14} onChange={(e) => setS({ ...s, retention_days: Math.max(1, Number(e.target.value)) })} />
                    <span className="unit">days</span>
                  </>
                )}
              </span>
            </label>
            <p className="hint">Checked at startup and after every crawl. Locked crawls, the open crawl and crawls in progress are never deleted.</p>
          </div>
        </fieldset>
        <fieldset className="config-group">
          <legend>Proxy</legend>
          <div className="field">
            <label className="row">
              <span>Use a proxy server</span>
              <input type="checkbox" checked={proxy.enabled} onChange={(e) => setProxy({ enabled: e.target.checked })} />
            </label>
            <div className="button-row">
              <select value={proxy.kind} disabled={!proxy.enabled} onChange={(e) => setProxy({ kind: e.target.value as ProxyConfig["kind"] })}>
                <option value="http">HTTP</option>
                <option value="https">HTTPS</option>
                <option value="socks5">SOCKS5</option>
              </select>
              <input className="grow" placeholder="Address" value={proxy.host} disabled={!proxy.enabled} onChange={(e) => setProxy({ host: e.target.value })} spellCheck={false} />
              <input type="number" min={1} max={65535} value={proxy.port} disabled={!proxy.enabled} onChange={(e) => setProxy({ port: Number(e.target.value) })} style={{ width: "6em" }} />
            </div>
            <div className="button-row">
              <input placeholder="Username (optional)" value={proxy.username} disabled={!proxy.enabled} onChange={(e) => setProxy({ username: e.target.value })} spellCheck={false} />
              <input type="password" placeholder="Password" value={proxy.password} disabled={!proxy.enabled} onChange={(e) => setProxy({ password: e.target.value })} />
            </div>
            <label className="stack">
              No proxy for
              <input
                value={proxy.no_proxy.join(", ")}
                placeholder="localhost, .internal.example.com"
                disabled={!proxy.enabled}
                onChange={(e) => setProxy({ no_proxy: e.target.value.split(",").map((x) => x.trim()).filter(Boolean) })}
                spellCheck={false}
              />
            </label>
            <p className="hint">
              Used for crawling, rendering and downloads. With the proxy off, the HTTP_PROXY / HTTPS_PROXY environment variables still apply. The
              proxy password is saved in Toad's settings file.
            </p>
          </div>
        </fieldset>
        <fieldset className="config-group">
          <legend>Trusted Certificates</legend>
          <div className="field">
            <p className="hint">
              Certificates (PEM or DER) to trust in addition to the system's, for example a staging site's private CA or an intercepting proxy. JavaScript
              rendering uses the system store only.
            </p>
            {certs.map((c) => (
              <div key={c} className="button-row">
                <input className="grow" value={c} readOnly title={c} />
                <button onClick={() => setCerts(certs.filter((x) => x !== c))}>Remove</button>
              </div>
            ))}
            <div className="button-row">
              <button onClick={addCert}>Add…</button>
            </div>
          </div>
        </fieldset>
        <fieldset className="config-group">
          <legend>Appearance</legend>
          <div className="field">
            <label className="row">
              Theme
              <select
                value={s.theme}
                onChange={(e) => {
                  const theme = e.target.value as AppSettings["theme"];
                  setS({ ...s, theme });
                  applyAppearance(theme, s.accent);
                }}
              >
                <option value="dark">Dark</option>
                <option value="light">Light</option>
                <option value="system">Match the system</option>
              </select>
            </label>
            <label className="row">
              Accent colour
              <span className="button-row">
                <input
                  type="color"
                  value={s.accent}
                  onChange={(e) => {
                    setS({ ...s, accent: e.target.value });
                    applyAppearance(s.theme, e.target.value);
                  }}
                />
                <button
                  onClick={() => {
                    setS({ ...s, accent: DEFAULT_ACCENT });
                    applyAppearance(s.theme, DEFAULT_ACCENT);
                  }}
                  disabled={s.accent.toLowerCase() === DEFAULT_ACCENT}
                >
                  Default
                </button>
              </span>
            </label>
          </div>
        </fieldset>
        <McpSetup port={s.mcp_port} />
        <fieldset className="config-group">
          <legend>MCP Server (HTTP)</legend>
          <div className="field">
            <label className="row">
              <span>Serve crawls to AI assistants over HTTP while Screaming Toad is open</span>
              <input type="checkbox" checked={s.mcp_server} onChange={(e) => setS({ ...s, mcp_server: e.target.checked })} />
            </label>
            <label className="row">
              Port
              <input type="number" min={1024} max={65535} value={s.mcp_port} onChange={(e) => setS({ ...s, mcp_port: Number(e.target.value) })} style={{ width: "7em" }} />
            </label>
            <p className="hint">
              Only needed for the HTTP setups above. Read-only tools at http://127.0.0.1:{s.mcp_port}/mcp, for this computer only.
            </p>
          </div>
        </fieldset>
        {mail && (
          <fieldset className="config-group">
            <legend>Notifications (Email)</legend>
            <p className="hint">Email a summary when a scheduled crawl (or a CLI crawl with --email-on-complete) finishes.</p>
            <div className="field">
              <div className="button-row">
                <input className="grow" placeholder="SMTP server" value={mail.smtp_host} onChange={(e) => setMail({ ...mail, smtp_host: e.target.value })} spellCheck={false} />
                <input type="number" min={1} max={65535} value={mail.smtp_port} onChange={(e) => setMail({ ...mail, smtp_port: Number(e.target.value) })} style={{ width: "6em" }} />
                <select value={mail.security} onChange={(e) => setMail({ ...mail, security: e.target.value as NotificationSettings["security"] })}>
                  <option value="start_tls">STARTTLS</option>
                  <option value="tls">TLS</option>
                  <option value="none">None</option>
                </select>
              </div>
              <div className="button-row">
                <input className="grow" placeholder="Username" value={mail.username} onChange={(e) => setMail({ ...mail, username: e.target.value })} spellCheck={false} />
                <input className="grow" placeholder="From (default: username)" value={mail.from} onChange={(e) => setMail({ ...mail, from: e.target.value })} spellCheck={false} />
              </div>
            </div>
            <ApiKeyField secret="smtp_password" label="Password" help="Saved in the OS credential store. For Gmail or Outlook, use an app password." />
            <div className="field">
              <label className="stack">
                Send to
                <input
                  value={mail.default_recipients.join(", ")}
                  placeholder="you@example.com, team@example.com"
                  onChange={(e) => setMail({ ...mail, default_recipients: e.target.value.split(",").map((x) => x.trim()).filter(Boolean) })}
                  spellCheck={false}
                />
              </label>
              <div className="button-row">
                <button onClick={testMail} disabled={!mail.smtp_host.trim() || mail.default_recipients.length === 0}>
                  Send Test Email
                </button>
                {mailNote && <span className="hint">{mailNote}</span>}
              </div>
            </div>
          </fieldset>
        )}
        {error && <p className="error">{error}</p>}
        <div className="modal-actions">
          <span className="spacer" />
          <button onClick={onClose}>Cancel</button>
          <button className="primary" onClick={apply}>
            OK
          </button>
        </div>
      </div>
    </div>
  );
}

type McpClient = "claude-code" | "claude-desktop" | "cursor" | "other";

const MCP_CLIENTS: [McpClient, string][] = [
  ["claude-code", "Claude Code"],
  ["claude-desktop", "Claude Desktop"],
  ["cursor", "Cursor"],
  ["other", "Other"],
];

/** Settings > AI Assistants: copy-and-paste setup for each MCP client. */
function McpSetup({ port }: { port: number }) {
  const [info, setInfo] = useState<McpInfo | null>(null);
  const [client, setClient] = useState<McpClient>("claude-code");
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    crawlsApi.mcpInfo().then(setInfo).catch(console.error);
  }, []);
  if (!info) return null;

  const url = `http://127.0.0.1:${port}/mcp`;
  const mac = navigator.userAgent.includes("Mac");
  // STDIO: the assistant starts the bundled CLI itself, so the app needn't be open.
  const stdio = info.toad_bin ? { command: info.toad_bin, args: ["mcp", "--dir", info.crawls_dir] } : null;
  const json = (server: object) => JSON.stringify({ mcpServers: { "screaming-toad": server } }, null, 2);

  let steps: string;
  let snippet: string;
  if (client === "claude-code") {
    steps = "Run this once in a terminal. Claude Code then has the Screaming Toad tools in every project.";
    snippet = stdio
      ? `claude mcp add --scope user screaming-toad -- "${stdio.command}" mcp --dir "${stdio.args[2]}"`
      : `claude mcp add --scope user --transport http screaming-toad ${url}`;
  } else if (client === "claude-desktop") {
    steps = `In Claude Desktop, open Settings > Developer > Edit Config. Add this to claude_desktop_config.json (merge it into "mcpServers" if that is already there), save, then quit and reopen Claude Desktop.`;
    snippet = stdio ? json(stdio) : json({ command: "npx", args: ["-y", "mcp-remote", url] });
  } else if (client === "cursor") {
    steps = `In Cursor, open Settings > MCP > Add new MCP server, or add this to ${mac ? "~/.cursor/mcp.json" : "%USERPROFILE%\\.cursor\\mcp.json"}.`;
    snippet = stdio ? json(stdio) : json({ url });
  } else {
    steps = "Any MCP client can start the server over STDIO with this command, or connect over Streamable HTTP to the address below while the HTTP server is on.";
    snippet = stdio ? `"${stdio.command}" mcp --dir "${stdio.args[2]}"\n\n${url}` : url;
  }
  const httpOnly = !stdio || client === "other";

  const copy = async () => {
    await navigator.clipboard.writeText(snippet);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <fieldset className="config-group">
      <legend>AI Assistants (MCP)</legend>
      <p className="hint">
        Let Claude, Cursor and other AI assistants run crawls and answer questions about your saved crawls, using the Model Context Protocol. Pick your assistant:
      </p>
      <div className="detail-tabs subtabs">
        {MCP_CLIENTS.map(([id, name]) => (
          <button key={id} className={client === id ? "active" : ""} onClick={() => setClient(id)}>
            {name}
          </button>
        ))}
      </div>
      <p>{steps}</p>
      <pre className="mcp-snippet">{snippet}</pre>
      <div className="button-row">
        <button className="primary" onClick={copy}>
          {copied ? "Copied" : "Copy"}
        </button>
        {httpOnly && (
          <span className={info.running_port ? "pill good-pill" : "pill muted-pill"}>
            {info.running_port ? `HTTP server running on port ${info.running_port}` : "HTTP server off"}
          </span>
        )}
      </div>
      <p className="hint">
        {stdio
          ? "Then ask your assistant something like “list my Screaming Toad crawls”. It works whether or not Screaming Toad is open."
          : "The toad command-line tool wasn't found next to the app, so this setup uses the HTTP server: switch it on below and keep Screaming Toad open."}
      </p>
    </fieldset>
  );
}
