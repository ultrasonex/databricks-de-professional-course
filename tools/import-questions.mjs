// Rebuilds data/questions.js from the three openly licensed source repositories.
// Usage: node tools/import-questions.mjs <folder holding clones named kengio, edxhayter, pilillo>
import fs from "node:fs"; import path from "node:path"; import vm from "node:vm";
const root = process.argv[2]; if (!root) { console.error("Pass the folder that holds the clones."); process.exit(1); }
const here = path.dirname(new URL(import.meta.url).pathname);
const fixes = JSON.parse(fs.readFileSync(path.join(here, "corrections.json"), "utf8"));
const out = [];

// edxhayter (MIT): [id, section, question, [correct, ...wrong], explanation, docs, code?]
{
  const src = fs.readFileSync(path.join(root, "edxhayter/src/questions/professional.js"), "utf8");
  const ctx = {}; vm.createContext(ctx); vm.runInContext(src + ";this.B=PBANK", ctx);
  for (const [id, s, q, o, e, d, code] of ctx.B) out.push({ id: "e-" + id, s, q: code ? q + "\n```\n" + code + "\n```" : q, o: [...o], a: 0, e, d: /^https:/.test(d) ? d : "", src: "edxhayter" });
}
// pilillo (CC BY 4.0): [topic, question, [correct, ...wrong], explanation]
{
  const j = JSON.parse(fs.readFileSync(path.join(root, "pilillo/courses/data-engineer-professional/course.json"), "utf8"));
  const S = { code: 1, ingest: 2, manip: 3, monitor: 4, perf: 5, security: 6, gov: 7, debug: 8, model: 9 };
  j.questions.forEach(([t, q, o, e], i) => out.push({ id: "p-" + String(i + 1).padStart(3, "0"), s: S[j.topics[t].domain], q, o, a: 0, e, d: "", src: "pilillo" }));
}
// kengio (MIT): markdown. Option order is kept because explanations refer to letters.
{
  const base = path.join(root, "kengio/certifications/data-engineer-professional/resources");
  const names = [["developing code", 1], ["ingestion", 2], ["manipulation", 3], ["monitoring", 4], ["cost", 5], ["security", 6], ["governance", 7], ["debugging", 8], ["modeling", 9]];
  const parse = (file, tag, fixed) => {
    let s = fixed || 0;
    for (const part of fs.readFileSync(path.join(base, file), "utf8").split(/^(?=## )/m)) {
      const head = part.split("\n")[0].toLowerCase();
      const num = head.match(/^## question ([\d.]+)/);
      if (!num) { const hit = names.find(([n]) => head.includes(n)); if (hit && !fixed && /question/.test(head)) s = hit[1]; continue; }
      const [bodyRaw, ansRaw] = part.split(/^> \[!success\].*$/m); if (!ansRaw) { console.warn("no answer", tag, head); continue; }
      const body = bodyRaw.split("\n").slice(1).join("\n");
      const at = body.search(/^A\) /m); if (at < 0) { console.warn("no options", tag, head); continue; }
      const o = body.slice(at).split(/^[A-E]\) /m).slice(1).map(x => x.replace(/\s*---\s*$/, "").trim());
      const ans = ansRaw.split("\n").filter(l => l.startsWith(">")).map(l => l.replace(/^> ?/, "")).join("\n");
      const L = ans.match(/Correct Answer:\s*([A-E])/); if (!L) { console.warn("no key", tag, head); continue; }
      const q = body.slice(0, at).replace(/\*\*(Scenario|Question)\*\*\s*(\*\([^)]*\)\*)?:?\s*/g, "").trim();
      out.push({ id: `k-${tag}${num[1]}`, s, q, o, a: "ABCDE".indexOf(L[1]), e: ans.replace(/\*\*Correct Answer:.*\n?/, "").trim(), d: "", src: "kengio", keep: 1 });
    }
  };
  fs.readdirSync(path.join(base, "practice-questions")).filter(f => /^0\d/.test(f)).forEach(f => parse("practice-questions/" + f, "s" + f[1] + "-", +f[1]));
  parse("mock-exam/questions.md", "m1-"); parse("mock-exam-2/questions.md", "m2-");
}
const done = new Set();
const bank = out.filter(q => {
  const f = fixes[q.id]; if (!f) return true; done.add(q.id);
  if (f.drop) return false; const { why, ...rest } = f; Object.assign(q, rest, { fixed: 1 }); return true;
});
for (const id of Object.keys(fixes)) if (!done.has(id)) { console.error("correction for unknown id", id); process.exit(1); }
const moved = JSON.parse(fs.readFileSync(path.join(here, "moved-docs.json"), "utf8")), base = "https://docs.databricks.com/aws/en/";
bank.forEach(q => { const [p, h] = (q.d || "").replace(base, "").split("#"); if (moved[p]) q.d = base + moved[p] + (h ? "#" + h : ""); });
fs.writeFileSync(path.join(here, "../data/questions.js"), "window.QUESTIONS=" + JSON.stringify(bank).replace(/<\//g, "<\\/") + ";\n");
const n = {}; bank.forEach(q => { n[q.src] = (n[q.src] || 0) + 1; n["s" + q.s] = (n["s" + q.s] || 0) + 1; }); console.log(bank.length, n);
