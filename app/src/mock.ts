// Fake backend used when the UI runs in a plain browser (`npm run dev`
// without Tauri), so layout and interactions can be checked without a crawl.

import type { CompareOverviewRow, CompareSummary, IssueRow, OverviewRow, TabDef, Table } from "./api";

const TABS: TabDef[] = [
  { name: "Internal", columns: [], filters: ["All", "HTML", "JavaScript", "CSS", "Images", "PDF", "Other", "Unknown"].map((name) => ({ name, issue: null, description: "" })) },
  { name: "Response Codes", columns: [], filters: [
    { name: "All", issue: null, description: "" },
    { name: "Internal Client Error (4XX)", issue: ["Issue", "High"], description: "Client errors such as 404 and 410." },
    { name: "Internal Redirection (3XX)", issue: ["Warning", "Low"], description: "Server-side redirects." },
  ] },
  { name: "Page Titles", columns: [], filters: [
    { name: "All", issue: null, description: "" },
    { name: "Missing", issue: ["Issue", "High"], description: "No title, or an empty one." },
    { name: "Duplicate", issue: ["Opportunity", "Medium"], description: "The same title appears on more than one page." },
    { name: "Over 60 Characters", issue: ["Opportunity", "Medium"], description: "Title may be truncated in search results." },
  ] },
  ...["Meta Description", "H1", "H2", "Content", "Images", "Canonicals", "Directives", "Links", "Sitemaps", "Custom Search"].map((name) => ({
    name,
    columns: [],
    filters: [{ name: "All", issue: null, description: "" }],
  })),
];

const COLUMNS = ["Address", "Content Type", "Status Code", "Status", "Indexability", "Indexability Status", "Title 1", "Title 1 Length", "Title 1 Pixel Width", "Word Count", "Crawl Depth", "Link Score", "Inlinks", "Response Time"];

function row(i: number): string[] {
  const status = i % 17 === 0 ? 404 : i % 11 === 0 ? 301 : 200;
  const title = status === 200 ? `Example page ${i} – toads, frogs and other amphibians` : "";
  return [
    `https://www.example.com/section-${i % 7}/page-${i}`,
    "text/html; charset=utf-8",
    String(status),
    status === 200 ? "OK" : status === 301 ? "Moved Permanently" : "Not Found",
    status === 200 ? "Indexable" : "Non-Indexable",
    status === 200 ? "" : status === 301 ? "Redirected" : "Client Error",
    title,
    String(title.length),
    String(Math.round(title.length * 8.6)),
    String(150 + ((i * 37) % 900)),
    String(1 + (i % 5)),
    String(Math.max(1, 100 - i)),
    String((i * 13) % 60),
    (0.1 + (i % 9) / 10).toFixed(2),
  ];
}

const TOTAL = 1250;

const ISSUES: IssueRow[] = [
  { tab: "Response Codes", filter: "Internal Client Error (4XX)", issue_type: "Issue", priority: "High", urls: 74, pct_of_total: 5.9, description: "Client errors such as 404 and 410." },
  { tab: "Page Titles", filter: "Missing", issue_type: "Issue", priority: "High", urls: 3, pct_of_total: 0.3, description: "No title, or an empty one." },
  { tab: "Response Codes", filter: "Internal Redirection (3XX)", issue_type: "Warning", priority: "Low", urls: 107, pct_of_total: 8.6, description: "Server-side redirects." },
  { tab: "Page Titles", filter: "Duplicate", issue_type: "Opportunity", priority: "Medium", urls: 212, pct_of_total: 19.4, description: "The same title appears on more than one page." },
  { tab: "Page Titles", filter: "Over 60 Characters", issue_type: "Opportunity", priority: "Medium", urls: 88, pct_of_total: 8.1, description: "Title may be truncated in search results." },
];

const OVERVIEW: OverviewRow[] = TABS.flatMap((t) =>
  t.filters.map((f, i) => ({ tab: t.name, filter: f.name, urls: i === 0 ? TOTAL : (f.name.length * 7) % 120 })),
);

let MOCK_AUTH = {
  prompt: true,
  standards: [{ url: "staging.example.com", username: "toad", password: "secret" }],
  forms: [] as { name: string; login_url: string; cookies: { name: string; value: string; domain: string; path: string; secure: boolean; http_only: boolean; host_only: boolean }[] }[],
};

export async function mockInvoke<T>(cmd: string, args?: Record<string, unknown>): Promise<T> {
  await new Promise((r) => setTimeout(r, 30));
  switch (cmd) {
    case "get_tabs":
      return TABS as T;
    case "get_rows": {
      const req = (args?.req ?? {}) as { offset: number; limit: number; search?: string };
      let rows = Array.from({ length: TOTAL }, (_, i) => row(i + 1));
      if (req.search) rows = rows.filter((r) => r[0].includes(req.search!));
      const table: Table = { columns: COLUMNS, rows: rows.slice(req.offset, req.offset + req.limit), total: rows.length };
      return table as T;
    }
    case "get_issues":
      return ISSUES as T;
    case "get_overview":
      return OVERVIEW as T;
    case "get_inlinks":
    case "get_outlinks":
      return {
        columns: ["Type", "From", "To", "Anchor Text", "Alt Text", "Follow", "Target", "Rel", "Status Code", "Status", "Path Type", "Link Path", "Link Position"],
        rows: [["Hyperlink", "https://www.example.com/", String(args?.url), "Read more", "", "true", "", "", "200", "OK", "Root-Relative", "/html/body/main/a", "Content"]],
        total: 1,
      } as T;
    case "get_reports":
      return [
        { name: "Redirect Chains", kind: "Report", description: "Redirects with two or more hops." },
        { name: "Orphan Pages", kind: "Report", description: "In a sitemap, not linked." },
        { name: "All Inlinks", kind: "BulkExport", description: "Every link." },
      ] as T;
    case "get_structured_details":
      return {
        columns: ["Kind", "Format", "Type", "Property", "Detail"],
        rows: [["Item", "JSON-LD", "Product", "", "name, offers"], ["Error", "", "Offer", "priceCurrency", "Missing required property 'priceCurrency'."]],
        total: 2,
      } as T;
    case "get_near_duplicates":
      return { columns: ["Address", "Similarity"], rows: [["https://www.example.com/section-1/page-8", "94.5%"]], total: 1 } as T;
    case "get_url_details":
      return [["address", String(args?.url)], ["status_code", "200"], ["title_1", "Example page"], ["word_count", "512"]] as T;
    case "get_config":
    case "reset_config":
    case "builtin_config":
    case "clear_default_profile":
      return structuredClone(DEFAULT_CONFIG) as T;
    case "validate_config": {
      const c = args?.config as typeof DEFAULT_CONFIG;
      const problems: string[] = [];
      for (const p of [...c.include, ...c.exclude]) {
        try {
          new RegExp(p);
        } catch {
          problems.push(`Include/Exclude: '${p}' is not a valid regex`);
        }
      }
      if (c.threads < 1) problems.push("Speed: Max Threads must be at least 1");
      return problems as T;
    }
    case "test_url": {
      const url = String(args?.url ?? "");
      return { rewritten: url.replace(/#.*$/, ""), encoded: url, internal: args?.start ? url.includes("example.com") : null, include_match: null, included: true, exclude_match: url.includes("?sort") ? "\\?sort" : null, error: null } as T;
    }
    case "test_robots": {
      const blocked = String(args?.url).includes("/private");
      return { allowed: !blocked, line: blocked ? "Line 2: Disallow: /private/" : null, group: "*" } as T;
    }
    case "download_robots":
      return "User-agent: *\nDisallow: /private/\nSitemap: https://www.example.com/sitemap.xml\n" as T;
    case "check_expression":
      return (String(args?.expression).includes("[") && !String(args?.expression).includes("]") ? "invalid XPath: unclosed [" : null) as T;
    case "get_report":
      return {
        columns: ["Response Time (s)", "URLs", "% of Total"],
        rows: [["0 - 1", "1102", "88.16"], ["1 - 2", "110", "8.8"], ["2 - 3", "28", "2.24"], ["3 - 4", "7", "0.56"], ["10+", "3", "0.24"]],
        total: 5,
      } as T;
    case "spelling_languages":
      return [["en-US", "English (USA)"], ["en-GB", "English (UK)"], ["fr-FR", "French"]] as T;
    case "get_dictionary_words":
      return ["Toad", "SEO"] as T;
    case "get_top_language_errors":
      return { columns: ["Type", "Error", "Suggestion", "URLs", "Rule"], rows: [["Spelling", "Childrens", "Children", "3", ""], ["Grammar", "a apple", "an apple", "1", "EN_A_VS_AN"]], total: 2 } as T;
    case "recent_profiles":
      return [{ path: "C:/profiles/ecommerce.toadconfig", name: "ecommerce", exists: true }, { path: "C:/old/gone.toadconfig", name: "gone", exists: false }] as T;
    case "has_default_profile":
      return false as T;
    case "get_page_source":
      return MOCK_HTML_CURRENT as T;
    case "get_rendered_source":
      return MOCK_HTML_CURRENT.replace("</body>", "<h1>Added by JavaScript</h1></body>") as T;
    case "get_screenshot":
      return null as T;
    case "get_console_log":
      return { columns: ["Level", "Source", "Message"], rows: [["error", "exception", "TypeError: x is undefined"], ["warning", "console", "Deprecated API"]], total: 2 } as T;
    case "get_accessibility_details":
      return {
        columns: ["Guideline", "Impact", "Rule", "Description", "Location", "HTML", "Help"],
        rows: [["WCAG 2.0 A", "critical", "image-alt", "Images must have alternative text", "img.hero", '<img class="hero" src="/toad.jpg">', "https://dequeuniversity.com/rules/axe/4.10/image-alt"]],
        total: 1,
      } as T;
    case "get_blocked_resources":
      return { columns: ["Blocked Resource"], rows: [["https://example.com/private/app.js"]], total: 1 } as T;
    case "compare_source": {
      const a = MOCK_HTML_PREVIOUS.split(/\r?\n/);
      const b = MOCK_HTML_CURRENT.split(/\r?\n/);
      const lines = [
        ...a.slice(0, 3).map((t, i) => ({ tag: "equal", old: i + 1, new: i + 1, text: t })),
        { tag: "delete", old: 4, new: null, text: a[3] },
        { tag: "insert", old: null, new: 4, text: b[3] },
        { tag: "insert", old: null, new: 5, text: b[4] },
        ...a.slice(4).map((t, i) => ({ tag: "equal", old: i + 5, new: i + 6, text: t })),
      ];
      return { current: MOCK_HTML_CURRENT, previous: MOCK_HTML_PREVIOUS, lines, changed: 3 } as T;
    }
    case "crawls_list":
      return MOCK_CRAWLS as T;
    case "current_crawl_path":
      return MOCK_CRAWLS[0].path as T;
    case "get_app_settings":
      return {
        storage_dir: null,
        retention_days: null,
        last_mode: "spider",
        network: { proxy: { enabled: false, kind: "http", host: "", port: 8080, username: "", password: "", no_proxy: [] }, trusted_certificates: [] },
        mcp_server: false,
        mcp_port: 11435,
        theme: "dark",
        accent: "#f8b133",
      } as T;
    case "viz_crawl_tree":
    case "viz_directory_tree":
    case "viz_content_clusters": {
      // A synthetic site: home, 6 sections, 8 pages each, a few redirects and 404s.
      const nodes: unknown[] = [];
      const node = (id: number, parent: number | null, path: string, depth: number, extra: Record<string, unknown> = {}) =>
        nodes.push({
          id, parent, url: `https://www.example.com${path}`, label: path === "/" ? "www.example.com" : path.split("/").filter(Boolean).pop() + (path.endsWith("/") ? "/" : ""),
          depth, status: 200, indexable: true, link_score: Math.max(5, 100 - depth * 30 - (id % 17)), unique_inlinks: Math.max(1, 60 - depth * 20 - (id % 9)),
          segment: path.startsWith("/blog") ? "Blog" : path.startsWith("/shop") ? "Shop" : null, virtual_node: false, cluster: null, ...extra,
        });
      node(1, null, "/", 0);
      const sections = ["blog", "shop", "about", "guides", "news", "help"];
      let id = 2;
      sections.forEach((sec, si) => {
        const sid = id++;
        node(sid, 1, `/${sec}/`, 1, { cluster: si % 4 });
        for (let p = 1; p <= 8; p++) {
          const status = p === 7 && si % 2 === 0 ? 404 : p === 8 && si === 1 ? 301 : 200;
          node(id++, sid, `/${sec}/page-${p}`, 2, { status, indexable: status === 200 && p !== 6, cluster: (si + p) % 4 });
        }
      });
      const edges = cmd === "viz_content_clusters" ? nodes.slice(1).map((_, i) => [i + 2, ((i * 7) % (nodes.length - 1)) + 2, 0.8]) : [];
      return { nodes, edges, truncated: false, cluster_labels: ["toads, ponds, spawn", "shop, price, delivery", "guides, how, care", "news, events"] } as T;
    }
    case "viz_words":
      return [["toads", 42], ["pond", 30], ["spawn", 22], ["garden", 18], ["frogs", 15], ["newts", 12], ["water", 11], ["spring", 9], ["habitat", 8], ["wildlife", 7], ["breeding", 6], ["night", 5], ["slugs", 4], ["beetles", 3]] as T;
    case "local_models":
      return [
        { id: "bge-small-en-v1.5", label: "BGE Small (English, recommended)", size_mb: 134, downloaded: true },
        { id: "all-MiniLM-L6-v2", label: "MiniLM L6 (English, fastest)", size_mb: 91, downloaded: false },
        { id: "multilingual-e5-small", label: "E5 Small (multilingual, ~100 languages)", size_mb: 471, downloaded: false },
      ] as T;
    case "download_local_model":
      return undefined as T;
    case "get_tasks":
      return [
        {
          id: "t1", name: "Weekly audit", project: "Client", enabled: true, url: "https://www.example.com/", list_file: "", config_profile: "", frequency: "weekly",
          start: "2026-10-19 06:30", weekday: null, output_folder: "C:/crawls", exports: { items: ["Internal:All"], format: "xlsx", consolidate: true, skip_empty: true },
          create_sitemap: true, create_images_sitemap: false, use_apis: false, email: true, email_to: [], auto_compare: true, overwrite: false,
        },
      ] as T;
    case "get_task_history":
      return [{ task_id: "t1", task_name: "Weekly audit", started: 1791900000, finished: 1791900300, ok: true, message: "1250 URLs", crawl: "C:/crawls/weekly_audit/2026.10.12.06.30.00/crawl.toad" }] as T;
    case "save_task":
      return (args as { task: unknown }).task as T;
    case "delete_task":
    case "run_task_now":
      return undefined as T;
    case "get_notification_settings":
      return { smtp_host: "smtp.example.com", smtp_port: 587, security: "start_tls", username: "toad@example.com", from: "", default_recipients: ["seo@example.com"] } as T;
    case "set_notification_settings":
    case "send_test_email":
      return undefined as T;
    case "multi_export":
      return ["C:/exports/internal_all.csv"] as T;
    case "get_export_presets":
      return [{ name: "Weekly audit", export: { items: ["Internal:All", "report:Redirect Chains"], format: "xlsx", consolidate: true, skip_empty: true } }] as T;
    case "save_export_presets":
      return undefined as T;
    case "api_secret_status":
      return { psi_key: true, google_client_id: true, google_client_secret: true, google_refresh_token: false, openai_key: false } as T;
    case "set_api_secret":
    case "google_connect":
    case "google_disconnect":
      return undefined as T;
    case "open_link":
      return undefined as T;
    case "psi_test":
      return "Working: PageSpeed Insights answered using your API key." as T;
    case "mcp_info":
      return { running_port: null, toad_bin: "/Applications/Screaming Toad.app/Contents/MacOS/toad", crawls_dir: "/Users/me/Library/Application Support/Screaming Toad/crawls" } as T;
    case "google_properties":
      return { gsc: ["sc-domain:example.com", "https://www.example.com/"], ga4: [["123456789", "Example › www.example.com"]], errors: [] } as T;
    case "test_ai_prompt":
      return "This page is about toads." as T;
    case "request_api_data":
      return [] as T;
    case "compare_screenshots":
      return [null, null] as T;
    case "get_segments_overview":
      return {
        columns: ["Segment", "URLs", "Indexable", "Non-Indexable", "Issues", "Warnings", "Opportunities"],
        rows: [
          ["Blog", "420", "400", "20", "35", "60", "120"],
          ["Shop", "610", "590", "20", "12", "80", "300"],
          ["No Segment", "220", "200", "20", "8", "10", "40"],
        ],
        total: 3,
      } as T;
    case "set_segment_filter":
      return undefined as T;
    case "get_segment_filter":
      return null as T;
    case "segment_fields":
      return ["Issue", "Address", "Content Type", "Status Code", "Indexability", "Title 1", "Word Count", "Crawl Depth", "Inlinks"] as T;
    case "run_crawl_analysis":
      return undefined as T;
    case "analysis_status":
      return true as T;
    case "get_auth_config":
      return MOCK_AUTH as T;
    case "set_auth_config":
      MOCK_AUTH = (args as { auth: typeof MOCK_AUTH }).auth;
      return undefined as T;
    case "start_form_login":
    case "cancel_form_login":
    case "answer_auth":
    case "export_auth":
      return undefined as T;
    case "finish_form_login": {
      const a = args as { name: string; loginUrl: string };
      const login = { name: a.name, login_url: a.loginUrl, cookies: [{ name: "session", value: "abc", domain: "www.example.com", path: "/", secure: true, http_only: true, host_only: true }] };
      MOCK_AUTH = { ...MOCK_AUTH, forms: [...MOCK_AUTH.forms.filter((f) => f.name !== a.name), login] };
      return login as T;
    }
    case "import_auth":
      return MOCK_AUTH as T;
    case "read_url_file":
    case "fetch_sitemap_urls":
      return ["https://www.example.com/a", "https://www.example.com/b", "https://www.example.com/a"] as T;
    case "list_crawls":
      return [
        { path: "C:/crawls/example-2.toad", name: "example-2", start_url: "https://www.example.com/", urls: 1250, modified: 1791800000 },
        { path: "C:/crawls/example-1.toad", name: "example-1", start_url: "https://www.example.com/", urls: 1180, modified: 1791200000 },
      ] as T;
    case "get_compare_config":
      return { elements: ["Indexability", "PageTitles", "MetaDescription", "H1", "WordCount", "CrawlDepth", "Inlinks", "UniqueInlinks", "InternalOutlinks", "UniqueInternalOutlinks", "ExternalOutlinks", "UniqueExternalOutlinks", "StructuredDataUniqueTypes", "Content"], similarity_change_pct: 10, ignore_non_indexable: false, url_mapping: [{ regex: "staging\.example\.com", replace: "www.example.com" }] } as T;
    case "test_url_mapping":
      return String(args?.url).replace("staging.example.com", "www.example.com") as T;
    case "run_compare":
    case "open_comparison":
    case "compare_summary":
      return COMPARE_SUMMARY as T;
    case "compare_tabs":
      return [
        ...TABS,
        { name: "Change Detection", columns: [], filters: ["All", "Indexability", "Page Titles", "Meta Description", "H1", "Word Count", "Crawl Depth", "Content"].map((name) => ({ name, issue: null, description: `Pages that have changed ${name.toLowerCase()}.` })) },
      ] as T;
    case "compare_overview":
      return COMPARE_OVERVIEW as T;
    case "compare_issues":
      return ISSUES.map((i, n) => ({ tab: i.tab, filter: i.filter, issue_type: i.issue_type, priority: i.priority, current: i.urls, previous: i.urls + (n % 2 ? 12 : -9), change: n % 2 ? -12 : 9, change_pct: n % 2 ? -10.5 : 13.6, added: n % 2 ? 0 : 11, new: 3, removed: n % 2 ? 14 : 2, missing: 1, description: i.description })) as T;
    case "compare_rows": {
      const req = (args?.req ?? {}) as { tab: string; filter: string; state: string; offset: number; limit: number };
      if (req.tab === "Change Detection") {
        const rows = Array.from({ length: 42 }, (_, i) => [`https://www.example.com/section-${i % 7}/page-${i}`, `Example page ${i} – toads and frogs`, `Example page ${i} – toads`, ]);
        return { columns: ["Address", "Current Page Title", "Previous Page Title"], rows: rows.slice(req.offset, req.offset + req.limit), total: rows.length } as T;
      }
      const n = req.state === "Current" ? TOTAL : req.state === "Previous" ? 1180 : 37;
      const rows = Array.from({ length: n }, (_, i) => row(i + 1));
      return { columns: COLUMNS, rows: rows.slice(req.offset, req.offset + req.limit), total: n } as T;
    }
    case "compare_url_details":
      return { columns: ["Name", "Current Value", "Previous Value"], rows: [["address", String(args?.url), String(args?.url)], ["status_code", "200", "200"], ["title_1", "Example page – toads and frogs", "Example page – toads"], ["word_count", "512", "498"], ["depth", "2", "2"]], total: 5 } as T;
    case "compare_links":
      return {
        columns: ["Type", "From", "To", "Anchor Text", "Alt Text", "Follow", "Target", "Rel", "Status Code", "Status", "Path Type", "Link Path", "Link Position"],
        rows: [["Hyperlink", "https://www.example.com/", String(args?.url), `${args?.linkState} link`, "", "true", "", "", "200", "OK", "Root-Relative", "/html/body/main/a", "Content"]],
        total: 1,
      } as T;
    case "compare_site_structure":
      return { columns: ["Path", "Current URLs", "Previous URLs", "Change", "Change %"], rows: [["/", "1250", "1180", "70", "5.93"], ["/section-1/", "180", "190", "-10", "-5.26"], ["/section-2/", "175", "160", "15", "9.38"], ["/blog/", "40", "0", "40", ""]], total: 4 } as T;
    default:
      return undefined as T;
  }
}

const COMPARE_SUMMARY: CompareSummary = {
  current_path: "C:/crawls/example-2.toad",
  previous_path: "C:/crawls/example-1.toad",
  current_start_url: "https://www.example.com/",
  previous_start_url: "https://www.example.com/",
  current_urls: 1250,
  previous_urls: 1180,
  in_both: 1143,
  content_available: true,
  config: { elements: ["PageTitles", "Content"], similarity_change_pct: 10, ignore_non_indexable: false, url_mapping: [], remove_parameters: [], remove_all_parameters: false, lowercase: false },
};

const COMPARE_OVERVIEW: CompareOverviewRow[] = [
  ...OVERVIEW.map((o, i) => {
    const previous = Math.max(0, o.urls - ((i * 7) % 23) + 9);
    const change = o.urls - previous;
    const removed = (i * 3) % 5;
    const missing = (i * 5) % 4;
    const added = Math.max(0, change + removed + missing - 2);
    const neu = change + removed + missing - added;
    return { tab: o.tab, filter: o.filter, current: o.urls, previous, change, change_pct: previous ? Math.round((change * 10000) / previous) / 100 : null, added, new: neu, removed, missing };
  }),
  ...["All", "Indexability", "Page Titles", "Meta Description", "H1", "Word Count", "Crawl Depth", "Content"].map((f, i) => {
    const n = f === "All" ? 1143 : (i * 37) % 210;
    return { tab: "Change Detection", filter: f, current: n, previous: n, change: f === "All" ? 0 : n, change_pct: f === "All" ? null : Math.round((n * 10000) / 1143) / 100, added: null, new: null, removed: null, missing: null };
  }),
];

const DEFAULT_CONFIG = {
  mode: "spider" as const,
  store_images: true, crawl_images: true, store_css: true, crawl_css: true, store_js: true, crawl_js: true,
  store_internal_links: true, crawl_internal_links: true, store_external_links: true,
  store_media: false, crawl_media: false, store_swf: true, crawl_swf: true, store_amp: false, crawl_amp: false,
  store_meta_refresh: true, store_iframes: true, store_mobile_alternate: false, crawl_mobile_alternate: false,
  store_uncrawlable_links: false, crawl_invalid_links: false, crawl_external_links: true, store_canonicals: true, crawl_canonicals: true,
  store_pagination: true, crawl_pagination: false, store_hreflang: true, crawl_hreflang: false, crawl_meta_refresh: true, crawl_iframes: true,
  check_links_outside_start_folder: true, crawl_outside_start_folder: false, crawl_all_subdomains: false,
  follow_internal_nofollow: false, follow_external_nofollow: false, crawl_fragment_identifiers: false,
  crawl_linked_sitemaps: false, auto_discover_sitemaps_via_robots: true, sitemap_urls: [] as string[],
  max_urls: 5000000, max_depth: null as number | null, max_folder_depth: null as number | null, max_query_params: null as number | null,
  max_redirects: 10, max_url_length: 10000, max_links_per_url: 10000, max_page_size_kb: 50000,
  max_urls_per_subdomain: null as number | null, max_urls_per_depth: null as number | null, path_limits: [] as { pattern: string; max: number }[],
  cookie_storage: "session_only" as const, ignore_paginated_for_duplicates: true, always_follow_redirects: false, always_follow_canonicals: false,
  respect_noindex: false, respect_canonical: false, respect_next_prev: false, respect_hsts: true, respect_self_referencing_meta_refresh: true,
  extract_images_from_srcset: false, perform_html_validation: true,
  ignore_non_indexable_for_issues: true, response_timeout_secs: 20, retries_5xx: 0, assume_pages_are_html: false,
  threads: 5, max_urls_per_sec: null as number | null, robots_mode: "respect" as const,
  show_internal_blocked_by_robots: true, show_external_blocked_by_robots: false, custom_robots: [] as { host: string; enabled: boolean; txt: string }[],
  user_agent: "Screaming Toad SEO Spider/0.1.0", robots_user_agent: "Screaming Toad",
  custom_headers: [["Accept", "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8"], ["Accept-Encoding", "gzip"], ["Cache-Control", "no-cache"], ["Pragma", "no-cache"]] as [string, string][],
  include: [] as string[], exclude: [] as string[], remove_all_parameters: false, remove_parameters: [] as string[],
  url_rewrite_rules: [] as { regex: string; replace: string }[], lowercase_urls: false, percent_encoding_case: "uppercase" as const, cdns: [] as string[],
  content_area: { mode: "exclude" as const, check_alt_text: false, include_elements: [], exclude_elements: ["nav", "footer"], include_classes: [], exclude_classes: [], include_ids: [], exclude_ids: [] },
  store_html: false, store_pdf: false, extract_pdf_properties: false, extract_pdf_links: false,
  rendering: {
    mode: "text_only" as const, screenshots: true, js_error_reporting: false, flatten_shadow_dom: true, flatten_iframes: true, ajax_timeout_secs: 5,
    window_preset: "Googlebot Mobile: Smartphone", width: 411, height: 731, scaling_factor: 1, mobile: true, touch: true,
    resize_to_content: true, resize_time_secs: 1, rotate: false, store_rendered_html: false, accessibility: false, browser_path: null as string | null,
  },
  extraction: { page_title: true, meta_description: true, meta_keywords: true, h1: true, h2: true, word_count: true, readability: true, text_to_code_ratio: true, hash: true, page_size: true, forms: true, response_time: true, last_modified: true, http_headers: false, cookies: false, meta_robots: true, x_robots_tag: true },
  structured_data: { json_ld: true, microdata: true, rdfa: false, schema_org_validation: true, google_rich_results: true, case_sensitive: false }, near_duplicates: false, near_duplicate_threshold: 0.9, near_duplicates_indexable_only: true,
  spelling: { spell_check: false, grammar_check: false, language_mode: "auto" as const, language: "en-US", grammar_server: "", disabled_grammar_rules: [] as string[], ignore_words: [] as string[] },
  custom_search: [], custom_extraction: [], custom_javascript: [],
  crawl_analysis: { auto_analyse: true, link_score: true, content: true },
  apis: {
    psi: { enabled: false, device: "mobile" as const, max_outstanding: 4, summary: true, crux: true, lighthouse_metrics: true, opportunities: true, diagnostics: true, indexable_only: false },
    gsc: {
      enabled: false, property: "", days: 90, device: "all" as const, country: "", search_type: "web" as const, query_filter: "", query_exclude: false,
      ignore_trailing_slash: true, case_sensitive: true, crawl_new_urls: false, url_inspection: false, inspection_indexable_only: true, inspection_daily_limit: 2000,
    },
    ga4: {
      enabled: false, property: "", days: 30, metrics: ["sessions", "engagedSessions", "engagementRate", "screenPageViews", "averageSessionDuration", "bounceRate", "keyEvents"],
      channel: "", ignore_trailing_slash: true, case_sensitive: true, max_rows: 100000, crawl_new_urls: false,
    },
    ai: {
      prompts: [] as import("./config/schema").AiPrompt[], openai_base_url: "https://api.openai.com/v1", compatible_base_url: "", ollama_base_url: "http://localhost:11434",
      temperature: 0.2, max_output_tokens: 500, max_input_chars: 20000, requests_per_minute: 60, indexable_only: true,
    },
    embeddings: {
      enabled: false, provider: "local" as const, model: "bge-small-en-v1.5", content: "content_area" as const, include_regex: "", semantic_similarity: true,
      similarity_threshold: 0.95, similarity_indexable_only: true, low_relevance: true, low_relevance_threshold: 0.4, low_relevance_indexable_only: true,
    },
    ahrefs: { enabled: false, target: "url" as const, organic: false },
    majestic: { enabled: false, target: "url" as const, historic: false },
    moz: { enabled: false, target: "url" as const },
  },
  segments: [
    { name: "Blog", color: "#2f9e44", match_all: true, rules: [{ field: "Address", op: "contains" as const, value: "/blog/" }] },
    { name: "Shop", color: "#1971c2", match_all: true, rules: [{ field: "Address", op: "contains" as const, value: "/shop/" }] },
  ],
  link_positions_enabled: true,
  link_positions: [{ name: "Head", contains: "/head/" }, { name: "Navigation", contains: "nav" }, { name: "Header", contains: "header" }, { name: "Aside", contains: "aside" }, { name: "Footer", contains: "footer" }, { name: "Content", contains: "/" }],
  preferences: {
    title_min_chars: 30, title_max_chars: 60, title_min_px: 200, title_max_px: 561,
    description_min_chars: 70, description_max_chars: 155, description_min_px: 400, description_max_px: 985,
    url_max_chars: 115, h1_max_chars: 70, h2_max_chars: 70, alt_text_max_chars: 100, image_max_kb: 100,
    low_content_words: 200, high_crawl_depth: 3, high_internal_outlinks: 1000, high_external_outlinks: 10, html_max_mb: 2, resource_max_mb: 2,
    non_descriptive_anchor_text: ["click here", "click this", "find out more", "go", "here", "learn more", "more", "over here", "read here", "read more", "right here", "start", "this"],
    soft_404_phrases: ["Page Not Found", "404 Page Can't Be Found"],
  },
};

const MOCK_HTML_PREVIOUS = `<!doctype html>
<html lang="en">
<head>
<title>Example page – toads</title>
<meta name="description" content="All about toads">
</head>
<body><h1>Toads</h1></body>
</html>`;

const MOCK_HTML_CURRENT = `<!doctype html>
<html lang="en">
<head>
<title>Example page – toads and frogs</title>
<link rel="canonical" href="https://www.example.com/page">
<meta name="description" content="All about toads">
</head>
<body><h1>Toads</h1></body>
</html>`;

const MOCK_CRAWLS = [
  { path: "C:/crawls/www_example_com-1791800000.toad", name: "www.example.com", project: "Example Ltd", start_url: "https://www.example.com/", mode: "spider", urls: 1250, queued: 0, pct_complete: 100, status: "Complete", created: 1791800000, modified: 1791800400, size_bytes: 48_000_000, version: "0.1.0", locked: true },
  { path: "C:/crawls/staging-1791700000.toad", name: "Staging before launch", project: "Example Ltd", start_url: "https://staging.example.com/", mode: "spider", urls: 812, queued: 431, pct_complete: 65.3, status: "Stopped", created: 1791700000, modified: 1791700300, size_bytes: 31_000_000, version: "0.1.0", locked: false },
  { path: "C:/crawls/books-1791600000.toad", name: "books.toscrape.com", project: "", start_url: "https://books.toscrape.com/", mode: "spider", urls: 150, queued: 0, pct_complete: 100, status: "Complete", created: 1791600000, modified: 1791600100, size_bytes: 4_200_000, version: "0.1.0", locked: false },
  { path: "C:/crawls/list-1791500000.toad", name: "Redirect check", project: "", start_url: "https://www.example.com/old", mode: "list", urls: 38, queued: 0, pct_complete: 100, status: "Crawling", created: 1791500000, modified: 1791500050, size_bytes: 900_000, version: "0.1.0", locked: false },
];
