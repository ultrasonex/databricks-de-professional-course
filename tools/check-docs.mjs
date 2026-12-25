// Compares every documentation page the course relies on with the last check.
//   node tools/check-docs.mjs                 report what changed (writes nothing to the course)
//   node tools/check-docs.mjs --save          accept the current pages as the new baseline
//   node tools/check-docs.mjs --text <dir>    also write readable page text to <dir> (keep it out of Git)
// Only section headings and fingerprints are stored, never the documentation text.
import fs from "node:fs"; import path from "node:path"; import crypto from "node:crypto"; import { execFile } from "node:child_process"; import { promisify } from "node:util";
const run = promisify(execFile), root = path.join(path.dirname(new URL(import.meta.url).pathname), "..");
const args = process.argv.slice(2), textDir = args.includes("--text") ? args[args.indexOf("--text") + 1] : null;
const stateFile = path.join(root, "data/docs-state.json"), DOCS = "https://docs.databricks.com/aws/en/";
const win = {}; for (const f of ["lessons-1", "lessons-2", "lessons-3", "questions"]) new Function("window", fs.readFileSync(path.join(root, `data/${f}.js`), "utf8"))(win);
const use = {}; const add = (u, who) => (use[u.replace(/#.*/, "")] ??= new Set()).add(who);
win.LESSONS.forEach(l => { add(DOCS + l.d, "lesson " + l.id); (l.d2 || []).forEach(d => add(DOCS + d, "lesson " + l.id)); });
win.QUESTIONS.forEach(q => q.d && q.d.startsWith("https://docs.databricks.com") && add(q.d, "question " + q.id));
add("https://www.databricks.com/learn/certification/data-engineer-professional", "exam facts");

const decode = s => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#x27;|&#39;/g, "'").replace(/&nbsp;|\u00a0/g, " ").replace(/&amp;/g, "&").replace(/[\u200b\u200c]/g, "");
function sections(html, url) {
  let h = html.replace(/<(script|style|svg|noscript)[\s\S]*?<\/\1>/g, "");
  const a = h.match(/<article[\s\S]*<\/article>/) || h.match(/<main[\s\S]*<\/main>/); h = a ? a[0] : h;
  const list = [["(intro)", ""]];
  for (const part of h.split(/(?=<h[1-4][\s>])/)) {
    const m = part.match(/^<h[1-4][^>]*>([\s\S]*?)<\/h[1-4]>/), clean = s => decode(s.replace(/<(br|\/p|\/li|\/tr|\/h\d|\/div|\/pre)[^>]*>/g, "\n").replace(/<[^>]+>/g, "")).replace(/[ \t]+/g, " ").replace(/\n\s*\n+/g, "\n").trim();
    if (m) list.push([clean(m[1]), clean(part.slice(m[0].length))]); else list[list.length - 1][1] += clean(part);
  }
  return list.map(([t, b]) => [t, b.replace(/Last updated on.*|Was this (page|article) helpful.*/g, "").trim()]);
}
const get = async url => { // curl honours the proxy settings of the machine this runs on
  for (let i = 0; i < 3; i++) { try {
    const { stdout } = await run("curl", ["-sSL", "--max-time", "40", "-w", "\n%{http_code} %{url_effective}", url], { maxBuffer: 5e7 });
    const cut = stdout.lastIndexOf("\n"), [code, final] = stdout.slice(cut + 1).split(" "); if (code === "200") return { html: stdout.slice(0, cut), final };
    if (code === "404" || i === 2) return { error: "HTTP " + code };
  } catch (e) { if (i === 2) return { error: (e.stderr || e.message).trim().slice(0, 120) }; } await new Promise(r => setTimeout(r, 1500 * (i + 1))); }
};
const old = fs.existsSync(stateFile) ? JSON.parse(fs.readFileSync(stateFile, "utf8")) : { pages: {} }, now = { checked: new Date().toISOString().slice(0, 10), pages: {} };
const queue = Object.keys(use).sort(), changed = [], failed = [], moved = [];
if (textDir) fs.mkdirSync(textDir, { recursive: true });
await Promise.all(Array.from({ length: 6 }, async () => { for (let url; (url = queue.shift());) {
  const r = await get(url); if (r.error) { failed.push([url, r.error]); if (old.pages[url]) now.pages[url] = old.pages[url]; continue; }
  if (r.final.replace(/\/$/, "") !== url.replace(/\/$/, "")) moved.push([url, r.final]);
  const secs = sections(r.html, url), fp = {}; for (const [t, b] of secs) if (b) { let k = t, i = 2; while (fp[k]) k = `${t} (${i++})`; fp[k] = crypto.createHash("sha256").update(b.replace(/\s+/g, " ")).digest("hex").slice(0, 12); }
  now.pages[url] = fp; if (textDir) fs.writeFileSync(path.join(textDir, url.replace(/^https:\/\/(docs\.databricks\.com\/aws\/en\/)?/, "").replace(/\W+/g, "_") + ".txt"), secs.map(([t, b]) => `## ${t}\n${b}`).join("\n\n"));
  const was = old.pages[url]; if (!was) { if (old.checked) changed.push([url, ["new page in the course"]]); continue; }
  const diff = [...Object.keys(fp).filter(k => !was[k]).map(k => "added: " + k), ...Object.keys(was).filter(k => !fp[k]).map(k => "removed: " + k), ...Object.keys(fp).filter(k => was[k] && was[k] !== fp[k]).map(k => "changed: " + k)];
  if (diff.length) changed.push([url, diff]);
} }));
const who = u => [...use[u]].join(", ");
console.log(`${Object.keys(use).length} pages checked against ${old.checked || "nothing (first run)"}: ${changed.length} changed, ${moved.length} moved, ${failed.length} unreachable`);
for (const [u, d] of changed.sort()) console.log(`\nCHANGED ${u}\n  used by: ${who(u)}\n  ${d.join("\n  ")}`);
for (const [u, f] of moved) console.log(`\nMOVED ${u}\n  to ${f}\n  used by: ${who(u)}`);
for (const [u, e] of failed) console.log(`\nUNREACHABLE ${u} (${e})\n  used by: ${who(u)}`);
if (args.includes("--save")) { now.pages = Object.fromEntries(Object.entries(now.pages).sort()); fs.writeFileSync(stateFile, JSON.stringify(now, null, 1) + "\n"); console.log("\nBaseline saved."); }
process.exitCode = failed.length ? 2 : 0;
