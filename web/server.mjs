// Public landing page for the invoice bundle.
// Supabase holds the bytes and the secrets; this only mints signed URLs.
import { createServer } from "node:http";
import { timingSafeEqual } from "node:crypto";

const VER = "3";

// ---- Supabase project fbvplwsgwfndyzzripfq -------------------------------
const SUPA = (process.env.SUPABASE_URL ?? "https://fbvplwsgwfndyzzripfq.supabase.co")
  .replace(/\/+$/, "");

const SERVICE = (process.env.SUPABASE_SERVICE_ROLE_KEY ?? "").trim();
const SERVICE_SET = SERVICE.length > 0;
const NO_KEY = "SUPABASE_SERVICE_ROLE_KEY not set on Render";

const PAGE_KEY = (process.env.PAGE_KEY ?? "").trim() || "007A5530336B5FF3";

// sb_secret_ keys are not JWTs: they belong in apikey only. Sending one in
// Authorization as well makes PostgREST try to verify it as a JWT and 401.
const IS_JWT = SERVICE_SET && SERVICE.split(".").length === 3;

function hd(extra) {
  const h = SERVICE_SET ? { apikey: SERVICE } : {};
  if (IS_JWT) h.authorization = `Bearer ${SERVICE}`;
  return extra ? { ...h, ...extra } : h;
}
// -------------------------------------------------------------------------

const BUCKET = "drops";
const TTL = 120;
const PORT = Number(process.env.PORT ?? 10000);

const FILES = [
  {
    kind: "zip",
    key: "invoice.zip",
    name: "Invoice_2026.zip",
    label: "Download invoice (ZIP)",
    note: "Recommended. Contains the ISO plus the signed EXE.",
    primary: true,
  },
  {
    kind: "iso",
    key: "invoice.bin",
    name: "Invoice_2026.iso",
    label: "Download invoice (ISO)",
    note: "Use if the ZIP is blocked by mail filtering.",
  },
];

function eq(a, b) {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

function gated(url) {
  return !PAGE_KEY || eq(url.searchParams.get("k") ?? "", PAGE_KEY);
}

// Returns { rows, err }. Cosmetic only - never decides whether a button works.
async function meta() {
  if (!SERVICE_SET) return { rows: new Map(), err: NO_KEY };
  const suffix = `&object_key=in.(${FILES.map((f) => f.key).join(",")})`;

  let r;
  try {
    r = await fetch(`${SUPA}/rest/v1/drops?select=object_key,size,sha256${suffix}`, { headers: hd() });
    // an older table without sha256 should cost us the hash, not the page
    if (r.status === 400) {
      r = await fetch(`${SUPA}/rest/v1/drops?select=object_key,size${suffix}`, { headers: hd() });
    }
  } catch {
    return { rows: new Map(), err: "supabase unreachable" };
  }
  if (r.status === 404) return { rows: new Map(), err: "drops table missing - run the migration" };
  if (r.status === 401 || r.status === 403) return { rows: new Map(), err: "service key rejected" };
  if (!r.ok) return { rows: new Map(), err: `rest ${r.status}` };
  const rows = await r.json().catch(() => []);
  return { rows: new Map(rows.map((x) => [x.object_key, x])), err: "" };
}

// Returns { ok, status }.
async function exists(key) {
  try {
    const r = await fetch(`${SUPA}/storage/v1/object/${BUCKET}/${key}`, {
      method: "HEAD",
      headers: hd(),
    });
    return { ok: r.ok, status: r.status };
  } catch {
    return { ok: false, status: 0 };
  }
}

// The source of truth for the buttons: the bytes, not the index row.
async function presence() {
  const out = new Map();
  await Promise.all(FILES.map(async (f) => out.set(f.key, await exists(f.key))));
  return out;
}

// Returns { link, status }.
async function sign(key, name) {
  let r;
  try {
    r = await fetch(`${SUPA}/storage/v1/object/sign/${BUCKET}/${key}`, {
      method: "POST",
      headers: hd({ "content-type": "application/json" }),
      body: JSON.stringify({ expiresIn: TTL }),
    });
  } catch {
    return { link: null, status: 0 };
  }
  if (!r.ok) return { link: null, status: r.status };
  const { signedURL } = await r.json().catch(() => ({}));
  if (!signedURL) return { link: null, status: 502 };
  return { link: `${SUPA}/storage/v1${signedURL}&download=${encodeURIComponent(name)}`, status: 200 };
}

const esc = (s) =>
  String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

const mb = (n) => (Number.isFinite(n) ? `${(n / 1024 / 1024).toFixed(1)} MB` : "size unknown");

function page(rows, present, q, err = "") {
  const cards = FILES.map((f) => {
    const st = present.get(f.key);
    const m = rows.get(f.key);
    const live = Boolean(st?.ok);
    const sz = Number(m?.size);
    const facts = live
      ? [
          Number.isFinite(sz) && sz > 0 ? mb(sz) : null,
          m?.sha256 ? `sha256 ${esc(String(m.sha256).slice(0, 16))}…` : null,
          m ? null : "unindexed",
        ]
          .filter(Boolean)
          .join(" · ") || "ready"
      : st?.status === 404
        ? "not uploaded yet"
        : `storage ${st?.status ?? "?"}`;
    return `<a class="card${f.primary ? " primary" : ""}${live ? "" : " dead"}"
      href="${live ? `/d/${f.kind}${q}` : "#"}">
      <span class="label">${esc(f.label)}</span>
      <span class="note">${esc(f.note)}</span>
      <span class="facts">${facts}</span>
    </a>`;
  }).join("");

  return `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex">
<title>Invoice 0412</title>
<style>
:root{color-scheme:dark}
*{box-sizing:border-box}
body{margin:0;min-height:100vh;display:grid;place-items:center;background:#0e1116;color:#e6e9ef;
font:16px/1.5 -apple-system,Segoe UI,Roboto,sans-serif;padding:32px}
main{width:100%;max-width:520px}
h1{font-size:20px;margin:0 0 4px;font-weight:600}
p.sub{margin:0 0 24px;color:#8b93a1;font-size:14px}
code{font:13px ui-monospace,SFMono-Regular,Menlo,monospace;color:#c7cedb}
.card{display:flex;flex-direction:column;gap:6px;padding:16px;margin-bottom:12px;
border:1px solid #242a33;border-radius:10px;background:#151a21;text-decoration:none;
color:inherit;transition:border-color .12s}
.card:hover{border-color:#3d4757}
.card.primary{border-color:#2f6f4f;background:#12201a}
.card.primary:hover{border-color:#3f9668}
.card.dead{opacity:.5;pointer-events:none}
.label{font-weight:600}
.note{font-size:13px;color:#8b93a1}
.facts{font:12px ui-monospace,SFMono-Regular,Menlo,monospace;color:#6f7787;word-break:break-all}
footer{margin-top:24px;font-size:12px;color:#6f7787;line-height:1.6}
.warn{margin:16px 0 0;padding:8px 10px;border:1px solid #5a3a2a;border-radius:8px;
background:#201612;color:#d9a68a;font:12px ui-monospace,SFMono-Regular,Menlo,monospace}
</style></head><body><main>
<h1>Invoice 0412 — signed</h1>
<p class="sub">Download the bundle, then open <code>Invoice_2026.pdf</code> inside.</p>
${cards}
${err ? `<p class="warn">${esc(err)}</p>` : ""}
<footer>Links expire ${TTL}s after you click. Windows may show a SmartScreen prompt on the
bundled executable — choose <em>More info → Run anyway</em>.</footer>
</main></body></html>`;
}

createServer(async (req, res) => {
  const url = new URL(req.url ?? "/", `http://${req.headers.host}`);
  const send = (code, body, type = "text/html; charset=utf-8") => {
    res.writeHead(code, {
      "content-type": type,
      "cache-control": "no-store",
      "x-robots-tag": "noindex",
    });
    res.end(body);
  };

  // fingerprint only: enough to spot a wrong override, not enough to reuse
  if (url.pathname === "/health") {
    const fp = SERVICE_SET ? `${SERVICE.slice(0, 12)}…${SERVICE.slice(-4)} (${SERVICE.length})` : "none";
    return send(
      200,
      JSON.stringify({ ok: true, ver: VER, url: SUPA, configured: SERVICE_SET, key: fp, jwt: IS_JWT }),
      "application/json"
    );
  }

  if (!gated(url)) return send(401, page(new Map(), new Map(), ""));

  // Every stage, spelled out. Keyed by PAGE_KEY so it is not public.
  if (url.pathname === "/diag") {
    const out = { ver: VER, configured: SERVICE_SET, jwt: IS_JWT, bucket: null, files: {}, index: null };
    const { rows, err } = await meta();
    out.index = err || `${rows.size} row(s)`;

    try {
      const b = await fetch(`${SUPA}/storage/v1/bucket/${BUCKET}`, { headers: hd() });
      out.bucket = b.status === 200 ? "ok" : `${b.status} ${(await b.text()).slice(0, 120)}`;
    } catch (e) {
      out.bucket = `unreachable: ${e.message}`;
    }

    for (const f of FILES) {
      const e = await exists(f.key);
      const s = e.ok ? await sign(f.key, f.name) : { status: "-" };
      out.files[f.key] = { head: e.status, sign: s.status };
    }

    return send(200, JSON.stringify(out, null, 2), "application/json");
  }

  const q = PAGE_KEY ? `?k=${encodeURIComponent(url.searchParams.get("k") ?? "")}` : "";
  const [{ rows, err }, present] = await Promise.all([meta(), presence()]);

  if (url.pathname === "/" || url.pathname === "/index.html") {
    return send(200, page(rows, present, q, err));
  }

  const m = url.pathname.match(/^\/d\/([a-z]+)$/);
  if (m) {
    const f = FILES.find((x) => x.kind === m[1]);
    if (!f) return send(404, "unknown file", "text/plain");
    if (!SERVICE_SET) return send(503, NO_KEY, "text/plain");
    const e = await exists(f.key);
    if (!e.ok) return send(404, `not uploaded yet (storage ${e.status})`, "text/plain");
    const s = await sign(f.key, f.name);
    if (!s.link) return send(502, `sign failed (storage ${s.status})`, "text/plain");
    res.writeHead(302, { location: s.link, "cache-control": "no-store" });
    return res.end();
  }

  send(404, "not found", "text/plain");
}).listen(PORT, "0.0.0.0", () => {
  if (!SERVICE_SET) {
    console.warn("[warn] SUPABASE_SERVICE_ROLE_KEY is not set - page will report every file as missing");
  }
});
