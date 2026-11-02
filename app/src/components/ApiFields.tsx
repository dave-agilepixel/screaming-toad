import { useEffect, useState, type ReactNode } from "react";
import { apiAccess, events, type LocalModel } from "../api";
import type { AiPrompt, CrawlConfig } from "../config/schema";

/**
 * A key or secret for an API. Stored in the OS credential store (Windows
 * Credential Manager, macOS Keychain), never in the configuration or crawl
 * files; only whether it is set is shown.
 */
export function ApiKeyField({
  secret,
  label,
  help,
  placeholder,
  onSaved,
}: {
  secret: string;
  label: string;
  help?: string;
  placeholder?: string;
  onSaved?: () => void;
}) {
  const [isSet, setIsSet] = useState<boolean | null>(null);
  const [value, setValue] = useState("");
  const [error, setError] = useState<string | null>(null);
  const refresh = () =>
    apiAccess
      .secretStatus()
      .then((s) => setIsSet(!!s[secret]))
      .catch((e) => setError(String(e)));
  useEffect(() => {
    refresh();
  }, [secret]);
  const save = async (v: string) => {
    setError(null);
    try {
      await apiAccess.setSecret(secret, v);
      setValue("");
      await refresh();
      onSaved?.();
    } catch (e) {
      setError(String(e));
    }
  };
  return (
    <div className="field">
      <label className="stack">
        <span>
          {label} {isSet !== null && <span className={isSet ? "pill good-pill" : "pill muted-pill"}>{isSet ? "Saved" : "Not set"}</span>}
        </span>
        <span className="button-row">
          <input
            className="grow"
            type="password"
            value={value}
            placeholder={isSet ? "•••••••• (enter a new value to replace it)" : (placeholder ?? "")}
            onChange={(e) => setValue(e.target.value)}
            autoComplete="off"
          />
          <button onClick={() => save(value)} disabled={!value.trim()}>
            Save
          </button>
          <button onClick={() => save("")} disabled={!isSet}>
            Remove
          </button>
        </span>
      </label>
      {help && <p className="hint">{help}</p>}
      {error && <p className="error">{error}</p>}
    </div>
  );
}

/** A link that opens in the default browser. */
function ExternalLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <button className="link-button" onClick={() => apiAccess.openLink(href).catch(console.error)} title={href}>
      {children}
    </button>
  );
}

/** Which Google secrets are saved, refreshed on demand. */
function useGoogleStatus() {
  const [status, setStatus] = useState<Record<string, boolean> | null>(null);
  const [error, setError] = useState<string | null>(null);
  const refresh = () =>
    apiAccess
      .secretStatus()
      .then(setStatus)
      .catch((e) => setError(String(e)));
  useEffect(() => {
    refresh();
  }, []);
  return { status, error, refresh };
}

/**
 * Google: signed in or not, with Sign in / Sign out. Shown on the Google
 * Account, Search Console and GA4 pages.
 */
export function GoogleSignInField({ status: given, refresh: refreshGiven }: { status?: Record<string, boolean> | null; refresh?: () => void } = {}) {
  const own = useGoogleStatus();
  const status = given !== undefined ? given : own.status;
  const refresh = refreshGiven ?? own.refresh;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!status) return null;
  const hasClient = !!status["google_client_id"] && !!status["google_client_secret"];
  const signedIn = !!status["google_refresh_token"];
  const run = async (f: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await f();
    } catch (e) {
      setError(String(e));
    } finally {
      setBusy(false);
      refresh();
    }
  };
  return (
    <div className="field">
      <div className="button-row">
        <span className={signedIn ? "pill good-pill" : "pill muted-pill"}>{signedIn ? "Signed in" : "Not signed in"}</span>
        <button className={signedIn ? "" : "primary"} onClick={() => run(apiAccess.googleConnect)} disabled={busy || !hasClient}>
          {busy ? "Waiting for the browser…" : signedIn ? "Sign in again" : "Sign in with Google"}
        </button>
        {signedIn && (
          <button onClick={() => run(apiAccess.googleDisconnect)} disabled={busy}>
            Sign out
          </button>
        )}
      </div>
      <p className="hint">
        {!hasClient
          ? "Add your Google OAuth client under API Access > Google Account first."
          : busy
            ? "Finish signing in in your browser, then come back here."
            : signedIn
              ? "Search Console and GA4 share this sign-in. Access is read-only."
              : "Opens Google's sign-in page in your browser."}
      </p>
      {(error ?? own.error) && <p className="error">{error ?? own.error}</p>}
    </div>
  );
}

const CONSOLE = "https://console.cloud.google.com";

/** Google: setting up the user's own OAuth client, then signing in. */
export function GoogleAccountField() {
  const { status, error, refresh } = useGoogleStatus();
  if (!status) return error ? <p className="error">{error}</p> : null;
  const ready = !!status["google_client_id"] && !!status["google_client_secret"];
  return (
    <div>
      <GoogleSignInField status={status} refresh={refresh} />
      <details className="setup-guide" open={!ready}>
        <summary>{ready ? "Your Google OAuth client" : "Set up your Google OAuth client (once, about 5 minutes)"}</summary>
        <ol>
          <li>
            In Google Cloud Console, <ExternalLink href={`${CONSOLE}/projectcreate`}>create a project</ExternalLink> (or pick an existing one).
          </li>
          <li>
            Enable three APIs in that project: <ExternalLink href={`${CONSOLE}/apis/library/searchconsole.googleapis.com`}>Search Console API</ExternalLink>,{" "}
            <ExternalLink href={`${CONSOLE}/apis/library/analyticsdata.googleapis.com`}>Google Analytics Data API</ExternalLink> and{" "}
            <ExternalLink href={`${CONSOLE}/apis/library/analyticsadmin.googleapis.com`}>Google Analytics Admin API</ExternalLink>.
          </li>
          <li>
            Set up the <ExternalLink href={`${CONSOLE}/auth/overview`}>OAuth consent screen</ExternalLink>: audience <b>External</b>, then <b>Publish app</b>. Left in
            Testing, Google signs you out every 7 days.
          </li>
          <li>
            <ExternalLink href={`${CONSOLE}/auth/clients/create`}>Create an OAuth client</ExternalLink> of type <b>Desktop app</b>, and paste its Client ID and Client
            secret below.
          </li>
          <li>
            Click <b>Sign in with Google</b>. Google warns that the app isn't verified: it's your own client, so choose <b>Advanced</b>, then <b>Go to</b> your app.
          </li>
        </ol>
        <ApiKeyField secret="google_client_id" label="OAuth Client ID" placeholder="1234-abc.apps.googleusercontent.com" onSaved={refresh} />
        <ApiKeyField secret="google_client_secret" label="OAuth Client Secret" onSaved={refresh} />
      </details>
    </div>
  );
}

/** PageSpeed Insights > Test Connection. */
export function PsiTestField() {
  const [state, setState] = useState<{ ok: boolean; text: string } | "testing" | null>(null);
  const test = async () => {
    setState("testing");
    try {
      setState({ ok: true, text: await apiAccess.psiTest() });
    } catch (e) {
      setState({ ok: false, text: String(e) });
    }
  };
  return (
    <div className="field">
      <div className="button-row">
        <button onClick={test} disabled={state === "testing"}>
          {state === "testing" ? "Testing…" : "Test Connection"}
        </button>
        {state && state !== "testing" && <span className={state.ok ? "pill good-pill" : "pill bad-pill"}>{state.ok ? "Working" : "Failed"}</span>}
      </div>
      <p className={state && state !== "testing" && !state.ok ? "error" : "hint"}>
        {state === "testing"
          ? "Asking PageSpeed Insights to test example.com (this can take up to a minute)…"
          : state
            ? state.text
            : "Sends one request with the saved key to check it works."}
      </p>
    </div>
  );
}

/** Search Console / GA4 property: a list from the account, or typed in. */
export function GooglePropertyField({
  which,
  label,
  value,
  onChange,
}: {
  which: "gsc" | "ga4";
  label: string;
  value: string;
  onChange: (v: string) => void;
}) {
  const [options, setOptions] = useState<[string, string][] | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    apiAccess
      .secretStatus()
      .then((s) => {
        if (s["google_refresh_token"]) load();
      })
      .catch(() => {});
  }, []);
  const load = async () => {
    setError(null);
    try {
      const p = await apiAccess.googleProperties();
      setOptions(which === "gsc" ? p.gsc.map((s) => [s, s]) : p.ga4);
      if (p.errors.length) setError(p.errors.join("\n"));
    } catch (e) {
      setError(String(e));
    }
  };
  return (
    <div className="field">
      <label className="stack">
        {label}
        <span className="button-row">
          {options && options.length > 0 ? (
            <select className="grow" value={value} onChange={(e) => onChange(e.target.value)}>
              {!options.some(([v]) => v === value) && <option value={value}>{value || "Choose…"}</option>}
              {options.map(([v, name]) => (
                <option key={v} value={v}>
                  {name === v ? v : `${name} (${v})`}
                </option>
              ))}
            </select>
          ) : (
            <input
              className="grow"
              value={value}
              onChange={(e) => onChange(e.target.value)}
              placeholder={which === "gsc" ? "sc-domain:example.com or https://www.example.com/" : "Property ID, e.g. 123456789"}
              spellCheck={false}
            />
          )}
          <button onClick={load}>{options ? "Reload" : "Load from Account"}</button>
        </span>
      </label>
      {error && <p className="error">{error}</p>}
    </div>
  );
}

const PROVIDERS: [AiPrompt["provider"], string][] = [
  ["open_ai", "OpenAI"],
  ["anthropic", "Anthropic"],
  ["gemini", "Gemini"],
  ["ollama", "Ollama"],
  ["open_ai_compatible", "OpenAI-compatible"],
];

const CONTENT: [AiPrompt["content"], string][] = [
  ["page_text", "Page Text"],
  ["content_area", "Content Area"],
  ["html", "HTML"],
  ["url_only", "URL Only"],
];

const DEFAULT_MODEL: Record<AiPrompt["provider"], string> = {
  open_ai: "gpt-4o-mini",
  anthropic: "claude-haiku-5-5",
  gemini: "gemini-2.5-flash",
  ollama: "llama3.2",
  open_ai_compatible: "",
  local: "bge-small-en-v1.5",
};

const CLOUD_EMBEDDING_MODEL: Partial<Record<AiPrompt["provider"], string>> = {
  open_ai: "text-embedding-3-small",
  gemini: "gemini-embedding-001",
  ollama: "nomic-embed-text",
};

/**
 * Content > Embeddings > Model. Built-in: a model picker with download
 * status (models download on first use, or now with Download). Other
 * providers: the provider's model name.
 */
export function EmbeddingModelField({ cfg, set, label }: { cfg: CrawlConfig; set: (key: string, value: unknown) => void; label: string }) {
  const e = cfg.apis.embeddings;
  const [models, setModels] = useState<LocalModel[]>([]);
  const [progress, setProgress] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const local = e.provider === "local";
  const refresh = () => apiAccess.localModels().then(setModels).catch((err) => setError(String(err)));
  useEffect(() => {
    if (local) refresh();
  }, [local]);
  useEffect(() => {
    const un = events.onModelDownload((p) => setProgress(`${p.done_mb} / ${p.total_mb} MB`));
    return () => {
      un.then((f) => f());
    };
  }, []);
  // Switching provider: offer that provider's usual model.
  useEffect(() => {
    if (local && !models.some((m) => m.id === e.model) && models.length) set("apis.embeddings.model", models[0].id);
    if (!local && models.some((m) => m.id === e.model)) set("apis.embeddings.model", CLOUD_EMBEDDING_MODEL[e.provider] ?? "");
  }, [local, models.length]);

  if (!local) {
    return (
      <div className="field">
        <label className="stack">
          {label}
          <input value={e.model} placeholder={CLOUD_EMBEDDING_MODEL[e.provider] ?? "model name"} onChange={(x) => set("apis.embeddings.model", x.target.value)} spellCheck={false} />
        </label>
      </div>
    );
  }
  const current = models.find((m) => m.id === e.model);
  const download = async () => {
    setError(null);
    setProgress("Starting…");
    try {
      await apiAccess.downloadLocalModel(e.model);
      setProgress(null);
      refresh();
    } catch (err) {
      setProgress(null);
      setError(String(err));
    }
  };
  return (
    <div className="field">
      <label className="stack">
        {label}
        <span className="button-row">
          <select className="grow" value={e.model} onChange={(x) => set("apis.embeddings.model", x.target.value)}>
            {models.map((m) => (
              <option key={m.id} value={m.id}>
                {m.label} — {m.size_mb} MB{m.downloaded ? " ✓" : ""}
              </option>
            ))}
          </select>
          {current && !current.downloaded && (
            <button onClick={download} disabled={!!progress}>
              {progress ?? "Download"}
            </button>
          )}
          {current?.downloaded && <span className="pill good-pill">Downloaded</span>}
        </span>
      </label>
      <p className="hint">
        Runs on this computer's CPU (several pages a second; faster on desktop processors). The model downloads once from Hugging Face into ~/.toad/models, here or
        on first use. Long pages are represented by their first 800 words.
      </p>
      {error && <p className="error">{error}</p>}
    </div>
  );
}

/** API Access > AI > Prompt Configuration: one column per prompt. */
export function AiPromptsEditor({ cfg, set }: { cfg: CrawlConfig; set: (key: string, value: unknown) => void }) {
  const prompts = cfg.apis.ai.prompts;
  const [testText, setTestText] = useState("Toads are amphibians that live in damp gardens.");
  const [results, setResults] = useState<Record<number, string>>({});
  const update = (i: number, patch: Partial<AiPrompt>) => set("apis.ai.prompts", prompts.map((p, j) => (j === i ? { ...p, ...patch } : p)));
  const test = async (i: number) => {
    setResults((r) => ({ ...r, [i]: "…" }));
    try {
      const out = await apiAccess.testAiPrompt(prompts[i], testText);
      setResults((r) => ({ ...r, [i]: out }));
    } catch (e) {
      setResults((r) => ({ ...r, [i]: `Error: ${e}` }));
    }
  };
  return (
    <div className="rules">
      <p className="hint">
        Each prompt runs on every crawled HTML page (after the crawl, or with Request API Data) and its answer becomes a column in the AI tab. Use {"{url}"} in the
        prompt for the page address. Page text is sent to the provider you choose.
      </p>
      {prompts.map((p, i) => (
        <div key={i} className="segment-card">
          <div className="button-row">
            <input type="checkbox" checked={p.enabled} onChange={(e) => update(i, { enabled: e.target.checked })} title="Enabled" />
            <input placeholder="Column name" value={p.name} onChange={(e) => update(i, { name: e.target.value })} />
            <select value={p.provider} onChange={(e) => update(i, { provider: e.target.value as AiPrompt["provider"], model: DEFAULT_MODEL[e.target.value as AiPrompt["provider"]] })}>
              {PROVIDERS.map(([v, n]) => (
                <option key={v} value={v}>
                  {n}
                </option>
              ))}
            </select>
            <input placeholder="Model" value={p.model} onChange={(e) => update(i, { model: e.target.value })} spellCheck={false} />
            <select value={p.content} onChange={(e) => update(i, { content: e.target.value as AiPrompt["content"] })} title="What is sent with the prompt">
              {CONTENT.map(([v, n]) => (
                <option key={v} value={v}>
                  {n}
                </option>
              ))}
            </select>
            <span className="spacer" />
            <button onClick={() => test(i)}>Test</button>
            <button onClick={() => set("apis.ai.prompts", prompts.filter((_, j) => j !== i))} title="Delete">
              ✕
            </button>
          </div>
          <textarea className="code" rows={3} value={p.prompt} placeholder="e.g. Summarise this page in one sentence." onChange={(e) => update(i, { prompt: e.target.value })} />
          {results[i] !== undefined && <p className="hint">{results[i]}</p>}
        </div>
      ))}
      <div className="button-row">
        <button
          onClick={() =>
            set("apis.ai.prompts", [
              ...prompts,
              { enabled: true, name: `Prompt ${prompts.length + 1}`, provider: "open_ai", model: DEFAULT_MODEL.open_ai, prompt: "", content: "page_text" },
            ])
          }
        >
          Add Prompt
        </button>
        <label className="inline grow">
          Test text <input className="grow" value={testText} onChange={(e) => setTestText(e.target.value)} />
        </label>
      </div>
    </div>
  );
}
