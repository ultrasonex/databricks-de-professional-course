// Checks the course data. Run after every edit: node tools/check.mjs
import fs from "node:fs"; import path from "node:path";
const root = path.join(path.dirname(new URL(import.meta.url).pathname), ".."), win = {}, read = f => fs.readFileSync(path.join(root, f), "utf8");
for (const f of ["data/sections.js", "data/lessons-1.js", "data/lessons-2.js", "data/lessons-3.js", "data/questions.js", "data/updates.js"]) new Function("window", read(f))(win);
new Function("window", "matchMedia", read("js/stage.js"))(win, () => ({}));
const { SECTIONS, LESSONS, QUESTIONS, UPDATES, StageLayout } = win, bad = [], say = (...m) => bad.push(m.join(" ")), per = [12, 5, 4, 5, 6, 5, 2, 4, 2];
if (SECTIONS.reduce((a, s) => a + s.w, 0) !== 100 || SECTIONS.reduce((a, s) => a + s.mock, 0) !== 60) say("section weights or mock split are off");
per.forEach((n, i) => { const c = LESSONS.filter(l => l.s === i + 1).length; if (c !== n) say(`section ${i + 1} has ${c} lessons, expected ${n}`); });
const ids = new Set();
for (const q of QUESTIONS) {
  if (ids.has(q.id)) say("duplicate id", q.id); ids.add(q.id);
  if (!(q.s >= 1 && q.s <= 9) || !q.q || !q.e || q.o.length < 3 || !(q.a >= 0 && q.a < q.o.length) || new Set(q.o).size !== q.o.length || !["edxhayter", "pilillo", "kengio"].includes(q.src)) say("broken question", q.id);
}
for (const l of LESSONS) {
  for (const k of ["id", "t", "d", "m", "say", "pick", "code", "trap", "n", "e", "st"]) if (!l[k]?.length) say(l.id, "is missing", k);
  const names = new Set(l.n.map(x => x.split("|")[0])), edges = new Set(l.e), list = x => (x || "").split(" ").filter(Boolean);
  l.st.forEach((s, i) => { if (!s.c) say(l.id, "step", i, "has no caption"); [...list(s.on), ...list(s.ok), ...list(s.bad), ...list(s.off), ...Object.keys(s.s || {})].forEach(x => names.has(x) || say(l.id, "step", i, "unknown node", x)); list(s.f).forEach(x => edges.has(x) || say(l.id, "step", i, "unknown edge", x)); });
  if (QUESTIONS.filter(q => q.s === l.s && new RegExp(l.m, "i").test(q.q + " " + q.o[q.a] + " " + q.e)).length < 4) say(l.id, "matches fewer than 4 questions");
  for (const narrow of [false, true]) { const L = StageLayout.layout(l, narrow), N = Object.values(L.nodes);
    for (const a of N) for (const b of N) if (a.id < b.id && Math.abs(a.x - b.x) < a.w && Math.abs(a.y - b.y) < a.h) say(l.id, narrow ? "narrow" : "wide", "nodes overlap", a.id, b.id);
    for (const e of l.e) { const [a, b] = e.split(">"), p = StageLayout.route(L.nodes[a], L.nodes[b]);
      for (let t = 0; t <= 1; t += .02) { const u = 1 - t, at = i => u ** 3 * p[0][i] + 3 * u * u * t * p[1][i] + 3 * u * t * t * p[2][i] + t ** 3 * p[3][i], hit = N.find(n => n.id !== a && n.id !== b && Math.abs(n.x - at(0)) < n.w / 2 && Math.abs(n.y - at(1)) < n.h / 2); if (hit) { say(l.id, narrow ? "narrow" : "wide", "arrow", e, "crosses", hit.id); break; } } } }
}
if (!/^\d{4}-\d\d-\d\d$/.test(UPDATES.checked)) say("updates.js has no valid checked date");
console.log(bad.length ? bad.join("\n") : `OK: ${LESSONS.length} lessons, ${QUESTIONS.length} questions`); process.exit(bad.length ? 1 : 0);
