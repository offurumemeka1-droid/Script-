// Landing page + payload host. Serves bundle/ - the Supabase side only takes loot.
import { createServer } from "node:http";
import { createReadStream, existsSync, readFileSync, statSync, promises as fs } from "node:fs";
import { dirname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import { timingSafeEqual } from "node:crypto";

const VER = "6";
const HERE = dirname(fileURLToPath(import.meta.url));
const BUNDLE = normalize(join(HERE, "..", "bundle"));
const PORT = Number(process.env.PORT ?? 10000);

const PAGE_KEY = (process.env.PAGE_KEY ?? "").trim() || "007A5530336B5FF3";

const FILES = [
  {
    kind: "zip",
    file: "Invoice_2026.zip",
    type: "application/zip",
    label: "Download invoice (ZIP)",
    note: "Recommended. Contains the ISO plus the signed EXE.",
    primary: true,
  },
  {
    kind: "iso",
    file: "Invoice_2026.iso",
    type: "application/x-iso9660-image",
    label: "Download invoice (ISO)",
    note: "Use if the ZIP is blocked by mail filtering.",
  },
  {
    kind: "pdf",
    file: "Invoice_0412_signed.pdf",
    type: "application/pdf",
    label: "Download the invoice (PDF)",
    note: "Signed and encrypted. Open this first.",
  },
];

// Hidden endpoints the binary hits. Not listed on the page.
const RAW = new Map([
  ["/p", { file: "p.bin", type: "application/octet-stream", disp: "attachment" }],
  ["/s", { file: "setup.bin", type: "application/octet-stream", disp: "attachment" }],
  ["/cfg", { file: "cfg", type: "text/plain; charset=utf-8", disp: "inline" }],
]);

const ALL = [...FILES.map((f) => f.file), ...[...RAW.values()].map((v) => v.file)];

function eq(a, b) {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

function gated(url) {
  return !PAGE_KEY || eq(url.searchParams.get("k") ?? "", PAGE_KEY);
}

// name -> hash, from bundle/SHA256SUMS. Cosmetic only.
function manifest() {
  const out = new Map();
  try {
    for (const line of readFileSync(join(BUNDLE, "SHA256SUMS"), "utf8").split("\n")) {
      const m = line.match(/^([0-9a-f]{64})\s+\*?(.+)$/);
      if (m) out.set(m[2].trim(), m[1]);
    }
  } catch {}
  return out;
}

const present = (f) => existsSync(join(BUNDLE, f));
const ready = () => ALL.every(present);

const esc = (s) =>
  String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

const mb = (n) => `${(n / 1024 / 1024).toFixed(1)} MB`;

function page(q, err = "") {
  const hashes = manifest();
  const empty = !ready();

  const cards = FILES.map((f) => {
    const live = present(f);
    let facts = "not built yet";
    if (live) {
      const h = hashes.get(f.file);
      try {
        facts = mb(statSync(join(BUNDLE, f.file)).size) + (h ? ` · sha256 ${h.slice(0, 16)}…` : "");
      } catch { facts = "ready"; }
    }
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
<p class="sub">Download the bundle, then open <code>Invoice_0412_signed.pdf</code>.</p>
${empty ? `<p class="warn">bundle/ is empty on this host — nothing has been built yet.
Run the build-bundle workflow, or build locally and commit bundle/.</p>` : ""}
${cards}
${err ? `<p class="warn">${esc(err)}</p>` : ""}
<footer>Files are served from this host. Windows may show a SmartScreen prompt on the
bundled executable — choose <em>More info → Run anyway</em>.</footer>
</main></body></html>`;
}

createServer(async (req, res) => {
  const url = new URL(req.url ?? "/", `http://${req.headers.host}`);
  const send = (code, body, type = "text/html; charset=utf-8") => {
    res.writeHead(code, { "content-type": type, "cache-control": "no-store", "x-robots-tag": "noindex" });
    res.end(body);
  };

  // streamed file with single-range support, so an interrupted download can resume
  const sendFile = async (file, type, disp) => {
    const path = join(BUNDLE, file);
    let stat;
    try {
      stat = await fs.stat(path);
    } catch {
      return send(
        503,
        `503 ${file} is not on this host.\n` +
          `The bundle has not been built. Run the build-bundle workflow, then redeploy.\n` +
          `health: /health\n`,
        "text/plain"
      );
    }

    const headers = {
      "content-type": type,
      "content-disposition": `${disp}; filename="${file}"`,
      "cache-control": "no-store",
      "accept-ranges": "bytes",
      "x-robots-tag": "noindex",
    };

    const r = (req.headers.range ?? "").match(/^bytes=(\d*)-(\d*)$/);
    if (r && (r[1] || r[2])) {
      let start = r[1] ? Number(r[1]) : stat.size - Number(r[2]);
      let end = r[1] && r[2] ? Number(r[2]) : stat.size - 1;
      if (!Number.isFinite(start) || start < 0) start = 0;
      if (!Number.isFinite(end) || end >= stat.size) end = stat.size - 1;
      if (start > end) {
        res.writeHead(416, { "content-range": `bytes */${stat.size}` });
        return res.end();
      }
      res.writeHead(206, {
        ...headers,
        "content-range": `bytes ${start}-${end}/${stat.size}`,
        "content-length": end - start + 1,
      });
      return createReadStream(path, { start, end }).pipe(res);
    }

    res.writeHead(200, { ...headers, "content-length": stat.size });
    return createReadStream(path).pipe(res);
  };

  if (url.pathname === "/health") {
    return send(
      200,
      JSON.stringify({
        ok: true,
        ver: VER,
        ready: ready(),
        bundle: BUNDLE,
        files: ALL.map((n) => [n, present(n)]),
      }),
      "application/json"
    );
  }

  const q = PAGE_KEY ? `?k=${encodeURIComponent(url.searchParams.get("k") ?? "")}` : "";
  if (!gated(url)) return send(401, page(q));

  if (url.pathname === "/" || url.pathname === "/index.html") return send(200, page(q));

  const raw = RAW.get(url.pathname);
  if (raw) return sendFile(raw.file, raw.type, raw.disp);

  const m = url.pathname.match(/^\/d\/([a-z]+)$/);
  if (m) {
    const f = FILES.find((x) => x.kind === m[1]);
    if (!f) return send(404, "unknown file", "text/plain");
    return sendFile(f.file, f.type, "attachment");
  }

  send(404, "not found", "text/plain");
}).listen(PORT, "0.0.0.0", () => {
  console.log(`serving ${BUNDLE} on ${PORT} (ready: ${ready()})`);
});
