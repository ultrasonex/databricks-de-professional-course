// Applies tools/corrections.json and tools/moved-docs.json to data/questions.js. Safe to run again.
// A correction: { "<question id>": { "why": "...", "e": "new explanation" } }. Other fields: q, o, a, d, or "drop": 1.
import fs from "node:fs"; import path from "node:path";
const here = path.dirname(new URL(import.meta.url).pathname), file = path.join(here, "../data/questions.js"), read = f => JSON.parse(fs.readFileSync(path.join(here, f), "utf8"));
const win = {}; new Function("window", fs.readFileSync(file, "utf8"))(win);
const fixes = read("corrections.json"), moved = read("moved-docs.json"), base = "https://docs.databricks.com/aws/en/", ids = new Set(win.QUESTIONS.map(q => q.id));
for (const [id, f] of Object.entries(fixes)) if (!ids.has(id) && !f.drop) { console.error("correction for unknown question", id); process.exit(1); }
const bank = win.QUESTIONS.filter(q => !fixes[q.id]?.drop);
for (const q of bank) {
  if (fixes[q.id]) { const { why, ...rest } = fixes[q.id]; Object.assign(q, rest, { fixed: 1 }); }
  const [p, h] = (q.d || "").replace(base, "").split("#"); if (moved[p]) q.d = base + moved[p] + (h ? "#" + h : "");
}
fs.writeFileSync(file, "window.QUESTIONS=" + JSON.stringify(bank).replace(/<\//g, "<\\/") + ";\n");
console.log(bank.length + " questions, " + bank.filter(q => q.fixed).length + " corrected");
