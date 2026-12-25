(function () {
  const { SECTIONS, LESSONS, QUESTIONS, UPDATES, EXAM } = window, DOCS = "https://docs.databricks.com/aws/en/", KEY = "lakeworks-v1", DAY = 864e5;
  const main = document.getElementById("main"), byId = Object.fromEntries(QUESTIONS.map(q => [q.id, q])), sec = n => SECTIONS[n - 1];
  const SRC = { edxhayter: ["edxhayter", "https://github.com/edxhayter/databricks-data-engineer-cert-practice", "MIT"], pilillo: ["pilillo", "https://github.com/pilillo/db-data-ai-certs", "CC BY 4.0"], kengio: ["kengio", "https://github.com/kengio/databricks-certification-study-guide", "MIT"] };
  // ---------- saved progress
  let S = { done: {}, q: {}, mocks: [], udemy: [], plan: {} };
  try { Object.assign(S, JSON.parse(localStorage.getItem(KEY))); } catch (e) { /* first visit, or storage is off */ }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* private window: progress lasts for this visit */ } };
  const GAPS = [1, 3, 7, 16, 35];
  function record(id, ok) { const r = S.q[id] || (S.q[id] = { n: 0, ok: 0 }); r.n++; r.ok = ok ? 1 : 0;
    if (!ok) { r.box = 0; r.due = Date.now() + 6e5; } else if (r.box != null) { r.box++; if (r.box > GAPS.length) { delete r.box; delete r.due; } else r.due = Date.now() + GAPS[r.box - 1] * DAY; } save(); }
  const due = () => QUESTIONS.filter(q => S.q[q.id]?.due <= Date.now()), TARGET = 25;
  function mastery(n) { const L = LESSONS.filter(l => l.s === n), Q = QUESTIONS.filter(q => q.s === n), ok = Q.filter(q => S.q[q.id]?.ok).length, goal = Math.min(TARGET, Q.length);
    return { lessons: L.filter(l => S.done[l.id]).length, of: L.length, ok, goal, pct: Math.round(100 * (.4 * L.filter(l => S.done[l.id]).length / L.length + .6 * Math.min(1, ok / goal))) }; }
  // ---------- helpers
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const inline = s => esc(s).replace(/`([^`]+)`/g, "<code>$1</code>").replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>").replace(/\[([^\]]+)\]\((https:[^)\s]+)\)/g, '<a href="$2">$1</a>');
  const code = s => `<pre tabindex="0"><code>${esc(s.replace(/^\n+|\s+$/g, ""))}</code></pre>`;
  function md(s) { return s.split(/```/).map((part, i) => i % 2 ? code(part.replace(/^(\w+)[ \t]*\n/, "").replace(/^(python|sql|yaml|json|bash|text)\s+/i, "")) : part.split(/\n{2,}/).map(p => { if (!p.trim()) return ""; const li = p.split("\n").filter(x => x.trim());
    if (li.length && li.every(x => /^\s*([-*]|\d+\.) /.test(x))) return "<ul>" + li.map(x => `<li>${inline(x.replace(/^\s*([-*]|\d+\.) /, ""))}</li>`).join("") + "</ul>";
    return "<p>" + li.map(inline).join("<br>") + "</p>"; }).join("")).join(""); }
  const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const order = q => q.keep ? q.o.map((_, i) => i) : shuffle(q.o.map((_, i) => i));
  const plural = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`, today = () => { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); };
  const fresh = list => shuffle(list).sort((a, b) => (S.q[a.id]?.n || 0) - (S.q[b.id]?.n || 0));
  let cleanup = [];
  const page = (title, html) => { cleanup.forEach(f => f()); cleanup = []; document.title = (title ? title + " | " : "") + "Lakeworks"; main.innerHTML = html; };
  const origin = q => { const s = SRC[q.src]; return `<p class="origin">Question from <a href="${s[1]}">${s[0]}</a> (${s[2]})${q.fixed ? ", explanation corrected for this course" : ""}.${q.d ? ` <a href="${esc(q.d)}">Databricks documentation</a>` : ""}</p>`; };
  // ---------- home and lesson list
  const tanks = () => `<ol class="tanks">` + SECTIONS.map(s => { const m = mastery(s.n); return `<li style="--w:${s.w};--f:${m.pct}%"><a href="#/section/${s.n}" aria-label="${s.t}, ${s.w}% of the exam, ${m.pct}% ready"><span class="tank"><span class="water"></span><b>${m.pct}%</b></span><span class="tname">${s.short}</span><span class="tw">${s.w}% of exam</span></a></li>`; }).join("") + "</ol>";
  function home() {
    const next = LESSONS.find(l => !S.done[l.id]), d = due().length, started = Object.keys(S.done).length + Object.keys(S.q).length, ready = Math.round(SECTIONS.reduce((a, s) => a + s.w * mastery(s.n).pct, 0) / 100);
    page("", `<section class="hero"><h1>Fill all nine tanks before exam day</h1><p class="lead">An animated course for the Databricks Certified Data Engineer Professional exam. Each tank is one exam section, labeled with its share of the exam. Lessons and correct answers raise the water.</p>${tanks()}
      <p class="acts"><a class="btn" href="${next ? "#/lesson/" + next.id : "#/mock"}">${next ? (started ? "Continue: " : "Start: ") + next.t : "Take a mock exam"}</a>${d ? `<a class="btn alt" href="#/review">Review ${plural(d, "missed question")}</a>` : ""}</p></section>
      <section class="how"><h2>How to use it</h2><dl><div><dt>Learn</dt><dd>${LESSONS.length} short lessons, one for every objective in the official guide. Each has a diagram that plays step by step.</dd></div><div><dt>Practice</dt><dd>${QUESTIONS.length} questions with explanations, from three openly licensed GitHub question banks. The ones you miss come back later.</dd></div><div><dt>Test</dt><dd>Mock exams with ${EXAM.questions} questions in ${EXAM.minutes} minutes, in the real section proportions. Keep your Udemy exams for last, so that you have not seen the questions.</dd></div></dl>
      <p>${started ? `You are ${ready}% ready overall, weighted by section. ` : ""}A tank is full when you finish its lessons (40%) and have ${TARGET} of its questions right (60%). Checked against the Databricks documentation on ${UPDATES.checked}. <a href="#/updates">See what changed</a>.</p></section>`);
  }
  const lessonList = s => `<ul class="llist">` + LESSONS.filter(l => l.s === s).map(l => `<li class="${S.done[l.id] ? "done" : ""}"><a href="#/lesson/${l.id}">${l.t}</a>${S.done[l.id] ? '<span class="tick">Done</span>' : ""}</li>`).join("") + "</ul>";
  function lessons() { page("Lessons", `<h1>Lessons</h1><div class="secs">` + SECTIONS.map(s => `<section><h2><a href="#/section/${s.n}">${s.t}</a></h2><p class="meta">${s.w}% of the exam</p>${lessonList(s.n)}</section>`).join("") + "</div>"); }
  function section(n) { const s = sec(n); if (!s) return home(); const m = mastery(n), total = QUESTIONS.filter(q => q.s === n).length;
    page(s.t, `<p class="crumb"><a href="#/lessons">All lessons</a></p><h1>${s.t}</h1><p class="lead">${s.w}% of the exam, about ${s.mock} of 60 questions. You have finished ${m.lessons} of ${m.of} lessons and have ${m.ok} of ${total} questions right.</p>${lessonList(n)}<p class="acts"><a class="btn" href="#/quiz/${n}/10">Practice 10 questions</a></p>`); }
  // ---------- lesson
  const forLesson = l => { const r = new RegExp(l.m, "i"), Q = QUESTIONS.filter(q => q.s === l.s); let hit = Q.filter(q => r.test(q.q + " " + q.o[q.a])); if (hit.length < 4) hit = hit.concat(Q.filter(q => !hit.includes(q) && r.test(q.e)));  return hit; };
  function lesson(id) {
    const l = LESSONS.find(x => x.id === id); if (!l) return lessons(); const k = LESSONS.indexOf(l), nx = LESSONS[k + 1], pv = LESSONS[k - 1], pool = forLesson(l);
    page(l.t, `<p class="crumb"><a href="#/section/${l.s}">${sec(l.s).t}</a></p><h1>${l.t}</h1><div id="stage"></div>
      <div class="read">${l.say.map(p => `<p>${inline(p)}</p>`).join("")}</div>
      <section><h2>What to choose</h2><table class="pick"><thead><tr><th scope="col">When the question says</th><th scope="col">Look for</th></tr></thead><tbody>${l.pick.map(p => `<tr><td>${inline(p[0])}</td><td>${inline(p[1])}</td></tr>`).join("")}</tbody></table></section>
      <section><h2>In code</h2>${code(l.code)}</section>
      <section class="trap"><h2>Common trap</h2><p>${inline(l.trap)}</p></section>
      <section><h2>Check yourself</h2><div id="quiz"></div></section>
      <p class="origin"><a href="${DOCS + l.d}">Read more in the Databricks documentation</a></p>
      <p class="acts"><button class="btn" id="done" type="button">${S.done[id] ? "Marked as done" : "Mark as done"}</button></p>
      <nav class="pn" aria-label="Lessons">${pv ? `<a href="#/lesson/${pv.id}"><span>Previous</span>${pv.t}</a>` : "<span></span>"}${nx ? `<a href="#/lesson/${nx.id}"><span>Next</span>${nx.t}</a>` : `<a href="#/mock"><span>Next</span>Mock exam</a>`}</nav>`);
    const st = mountStage(document.getElementById("stage"), l); cleanup.push(() => st.destroy());
    runQuiz(document.getElementById("quiz"), fresh(pool).slice(0, 4), { inline: 1 });
    const b = document.getElementById("done"); b.onclick = () => { S.done[id] ? delete S.done[id] : S.done[id] = today(); save(); b.textContent = S.done[id] ? "Marked as done" : "Mark as done"; };
  }
  // ---------- question view shared by practice and mock
  function choices(q, ord, chosen, reveal, name) { return `<fieldset class="opts"><legend class="sr">Choose one answer</legend>` + ord.map((o, i) => { const c = reveal ? (o === q.a ? "right" : o === chosen ? "wrong" : "") : "";
    return `<label class="opt ${c}"><input type="radio" name="${name}" value="${o}" ${o === chosen ? "checked" : ""} ${reveal ? "disabled" : ""}><b class="let">${"ABCDEF"[i]}</b><span class="otext">${md(q.o[o])}</span>${c ? `<em>${c === "right" ? "Correct answer" : "Your answer"}</em>` : ""}</label>`; }).join("") + "</fieldset>"; }
  function runQuiz(host, list, opt = {}) {
    let i = 0, right = 0, chosen = null, checked = false, ord; const H = opt.inline ? "h3" : "h2", missed = [];
    if (!list.length) { host.innerHTML = `<p>${opt.empty || "No questions here yet."}</p>`; return; }
    function view() { const q = list[i]; if (!ord) ord = order(q);
      host.innerHTML = `<form class="q"><${H} class="qn">Question ${i + 1} of ${list.length}</${H}><div class="stem">${md(q.q)}</div>${choices(q, ord, chosen, checked, "o")}
        ${checked ? `<div class="fb ${chosen === q.a ? "ok" : "no"}" tabindex="-1"><strong>${chosen === q.a ? "Correct" : "Not quite. The answer is " + "ABCDEF"[ord.indexOf(q.a)]}</strong>${md(q.e)}${origin(q)}</div>` : ""}
        <button class="btn" type="submit" ${chosen === null ? "disabled" : ""}>${!checked ? "Check answer" : i + 1 < list.length ? "Next question" : "See result"}</button></form>`;
      const f = host.firstChild; f.onchange = e => { chosen = +e.target.value; f.querySelector(".btn").disabled = false; };
      f.onsubmit = e => { e.preventDefault(); if (chosen === null) return; if (!checked) { checked = true; const ok = chosen === q.a; if (ok) right++; else missed.push(q); record(q.id, ok); view(); host.querySelector(".fb").focus({ preventScroll: true }); }
        else if (++i < list.length) { chosen = null; checked = false; ord = null; view(); host.querySelector("input").focus({ preventScroll: true }); host.scrollIntoView({ block: "start" }); } else end(); }; }
    function end() { host.innerHTML = `<div class="q result" tabindex="-1"><p class="score">${right} of ${list.length} correct</p>${missed.length ? `<p>${missed.length === 1 ? "The question you missed" : "The questions you missed"} will come back for review.</p>` : "<p>Nothing to review from this set.</p>"}<p class="acts"><button class="btn" type="button" id="again">${missed.length ? "Retry missed questions" : opt.more ? "Practice more" : "Try them again"}</button>${opt.inline ? "" : '<a class="btn alt" href="#/practice">Choose another set</a>'}</p></div>`;
      host.firstChild.focus({ preventScroll: true }); host.querySelector("#again").onclick = () => runQuiz(host, missed.length ? missed.slice() : opt.more ? opt.more() : list, opt); }
    view();
  }
  function practice() { const d = due().length;
    page("Practice", `<h1>Practice</h1><p class="lead">You see the answer and explanation after every question. Questions you have not tried come first.</p>
      <form id="pf" class="panel"><label>Section <select name="s"><option value="0">All sections, in exam proportions</option>${SECTIONS.map(s => `<option value="${s.n}">${s.t} (${QUESTIONS.filter(q => q.s === s.n).length})</option>`).join("")}</select></label><label>Questions <select name="n"><option>10</option><option>20</option><option>40</option></select></label><button class="btn">Start practice</button></form>
      <h2>Missed questions</h2><p>${d ? `${plural(d, "question")} ready to review. <a href="#/review">Start review</a>` : "None are due. A missed question returns after 10 minutes, then after 1, 3, 7, 16 and 35 days as you keep getting it right."}</p>`);
    document.getElementById("pf").onsubmit = e => { e.preventDefault(); location.hash = `#/quiz/${e.target.s.value}/${e.target.n.value}`; }; }
  const draw = (s, n) => { if (s) return fresh(QUESTIONS.filter(q => q.s === s)).slice(0, n); let out = []; SECTIONS.forEach(x => out.push(...fresh(QUESTIONS.filter(q => q.s === x.n)).slice(0, Math.max(1, Math.round(n * x.w / 100))))); return shuffle(out).slice(0, n); };
  function quiz(s, n) { n = Math.min(60, n || 10); page("Practice", `<p class="crumb"><a href="#/practice">Practice</a></p><h1>${sec(s) ? sec(s).t : "All sections"}</h1><div id="quiz"></div>`); runQuiz(document.getElementById("quiz"), draw(s, n), { more: () => draw(s, n) }); }
  function review() { page("Review", `<p class="crumb"><a href="#/practice">Practice</a></p><h1>Review missed questions</h1><div id="quiz"></div>`); runQuiz(document.getElementById("quiz"), shuffle(due()).slice(0, 20), { empty: "Nothing is due for review. Missed questions appear here 10 minutes after you miss them." }); }
  // ---------- mock exam
  const STRETCH = new Set(["e-P231"]);
  function newMock() { const ids = []; SECTIONS.forEach(s => ids.push(...fresh(QUESTIONS.filter(q => q.s === s.n && !STRETCH.has(q.id))).slice(0, s.mock).map(q => q.id))); S.live = { ids: shuffle(ids), at: 0, ans: {}, flag: {}, end: Date.now() + EXAM.minutes * 6e4 }; S.live.ord = S.live.ids.map(id => order(byId[id])); save(); }
  const mockTable = m => `<table class="res"><thead><tr><th scope="col">Section</th><th scope="col">Correct</th><th scope="col">Share</th></tr></thead><tbody>${SECTIONS.map(s => { const [a, b] = m.by[s.n] || [0, 0]; return `<tr><td>${s.t}</td><td>${a} of ${b}</td><td><span class="bar"><i style="width:${b ? 100 * a / b : 0}%"></i></span></td></tr>`; }).join("")}</tbody></table>`;
  function mock() {
    if (S.live && S.live.ids.every(id => byId[id])) return liveMock(); S.live = null;
    page("Mock exam", `<h1>Mock exam</h1><p class="lead">${EXAM.questions} questions in ${EXAM.minutes} minutes, with the same section proportions as the real exam. No answers are shown until you finish.</p><p>Databricks does not publish the pass mark. Aim for 80% or more, twice, on questions you have not seen. If you close the page the clock keeps running and your answers are kept.</p><p class="acts"><button class="btn" id="go" type="button">Start mock exam</button></p>
      ${S.mocks.length ? `<h2>Past results</h2><table class="res"><thead><tr><th scope="col">Date</th><th scope="col">Score</th><th scope="col">Time used</th></tr></thead><tbody>${S.mocks.map(m => `<tr><td>${m.date}</td><td>${m.right} of ${m.of} (${Math.round(100 * m.right / m.of)}%)</td><td>${m.min} min</td></tr>`).reverse().join("")}</tbody></table>` : ""}`);
    document.getElementById("go").onclick = () => { newMock(); liveMock(); }; }
  function liveMock() {
    const L = S.live; page("Mock exam", `<div class="mockbar"><h1>Mock exam</h1><p id="clock" role="timer"></p></div><div id="mq"></div>`); const box = document.getElementById("mq"), clock = document.getElementById("clock");
    const tick = () => { const s = Math.max(0, Math.round((L.end - Date.now()) / 1000)); clock.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")} left`; clock.classList.toggle("low", s < 600); if (!s) finish(); };
    const t = setInterval(tick, 1000); cleanup.push(() => clearInterval(t));
    function view() { const id = L.ids[L.at], q = byId[id], left = L.ids.length - Object.keys(L.ans).length;
      box.innerHTML = `<div class="q"><h2 class="qn" tabindex="-1">Question ${L.at + 1} of ${L.ids.length}</h2><div class="stem">${md(q.q)}</div>${choices(q, L.ord[L.at], L.ans[id] ?? null, false, "m")}
        <div class="acts"><button type="button" class="btn alt" data-m="-1" ${L.at ? "" : "disabled"}>Back</button><button type="button" class="btn" data-m="1" ${L.at < L.ids.length - 1 ? "" : "disabled"}>Next</button><label class="flag"><input type="checkbox" ${L.flag[id] ? "checked" : ""}> Flag for later</label></div></div>
        <details class="grid" ${box.dataset.open ? "open" : ""}><summary>All questions (${left} unanswered)</summary><ol>${L.ids.map((x, i) => `<li><button type="button" data-i="${i}" class="${x in L.ans ? "a" : ""} ${L.flag[x] ? "f" : ""}" ${i === L.at ? 'aria-current="true"' : ""} aria-label="Question ${i + 1}${x in L.ans ? ", answered" : ""}${L.flag[x] ? ", flagged" : ""}">${i + 1}</button></li>`).join("")}</ol></details>
        <div class="finish"><button type="button" class="btn alt" id="fin">Finish exam</button><p id="sure" hidden>${left ? plural(left, "question") + " without an answer will count as wrong." : "All questions are answered."} <button type="button" class="btn" id="yes">Finish and see result</button></p></div>`;
      const go = n => { L.at = n; save(); view(); box.querySelector(".qn").focus({ preventScroll: true }); scrollTo(0, 0); };
      box.querySelectorAll("[name=m]").forEach(r => r.onchange = () => { L.ans[id] = +r.value; save(); box.querySelector(`[data-i="${L.at}"]`).classList.add("a"); box.querySelector("summary").textContent = `All questions (${L.ids.length - Object.keys(L.ans).length} unanswered)`; });
      box.querySelector(".flag input").onchange = e => { e.target.checked ? L.flag[id] = 1 : delete L.flag[id]; save(); box.querySelector(`[data-i="${L.at}"]`).classList.toggle("f", e.target.checked); };
      box.querySelectorAll("[data-m]").forEach(b => b.onclick = () => go(L.at + +b.dataset.m)); box.querySelectorAll("[data-i]").forEach(b => b.onclick = () => go(+b.dataset.i)); box.querySelector("details").ontoggle = e => box.dataset.open = e.target.open ? "1" : "";
      box.querySelector("#fin").onclick = () => { const n = L.ids.length - Object.keys(L.ans).length, p = box.querySelector("#sure"); p.firstChild.textContent = (n ? plural(n, "question") + " without an answer will count as wrong." : "All questions are answered.") + " "; p.hidden = false; box.querySelector("#yes").focus(); }; box.querySelector("#yes").onclick = finish; }
    function finish() { clearInterval(t); const m = { date: today(), right: 0, of: L.ids.length, by: {}, min: Math.min(EXAM.minutes, Math.max(1, Math.round(EXAM.minutes - (L.end - Date.now()) / 6e4))) };
      L.ids.forEach(id => { const q = byId[id], ok = L.ans[id] === q.a, b = m.by[q.s] || (m.by[q.s] = [0, 0]); b[1]++; if (ok) { b[0]++; m.right++; } record(id, ok); }); S.mocks.push(m); S.live = null; save();
      const pct = Math.round(100 * m.right / m.of), weak = SECTIONS.map(s => ({ s, r: m.by[s.n][0] / m.by[s.n][1] })).sort((a, b) => a.r - b.r || b.s.w - a.s.w)[0].s;
      page("Mock result", `<h1>${m.right} of ${m.of} correct (${pct}%)</h1><p class="lead">${pct >= 80 ? "That is above the 80% target. Confirm it on a Udemy exam you have not seen." : `Your weakest section is ${weak.t.toLowerCase()}. <a href="#/section/${weak.n}">Go back to its lessons</a>.`}</p>${mockTable(m)}<h2>Your answers</h2><div class="rev">${L.ids.map((id, i) => { const q = byId[id], c = L.ans[id] ?? null, ok = c === q.a; return `<details><summary class="${ok ? "ok" : "no"}"><b>${ok ? "Correct" : c === null ? "Not answered" : "Wrong"}</b> ${i + 1}. ${esc(q.q.replace(/```[\s\S]*?```/g, " ").replace(/[`*]/g, "").replace(/\s+/g, " ").trim().replace(/^(.{90}\S*)\s.+$/, "$1 ..."))}</summary><div class="stem">${md(q.q)}</div>${choices(q, L.ord[i], c, true, "r" + i)}<div class="fb ${ok ? "ok" : "no"}">${md(q.e)}${origin(q)}</div></details>`; }).join("")}</div>`); scrollTo(0, 0); }
    tick(); if (S.live) view();
  }
  // ---------- plan
  function plan() {
    const left = LESSONS.filter(l => !S.done[l.id]).length, qs = SECTIONS.reduce((a, s) => { const m = mastery(s.n); return a + Math.max(0, m.goal - m.ok); }, 0), d = S.plan.date; let msg = "Set your exam date to see how much to do each week.";
    if (d) { const days = Math.round((new Date(d) - new Date(today())) / DAY); if (days < 0) msg = "That date has passed. Set a new one."; else if (days <= 7) msg = `${plural(days, "day")} to go. Use the time for Udemy exams and missed questions.`; else { const w = Math.max(1, (days - 7) / 7); msg = `${plural(days, "day")} to go. To finish a week early, do ${plural(Math.ceil(left / w), "lesson")} and ${plural(Math.ceil(qs / w), "question")} a week. Then spend the last week on Udemy exams.`; } }
    page("Study plan", `<h1>Study plan</h1><form id="df" class="panel"><label>Exam date <input type="date" name="d" value="${d || ""}" min="${today()}" required></label><button class="btn">Save date</button></form><p class="lead">${msg}</p>
      <h2>Udemy exam scores</h2><p>Take each Udemy exam once, timed, after you finish the lessons. A second attempt mostly measures memory. Write down the first score here.</p>
      <form id="uf" class="panel"><label>Exam name <input name="n" required maxlength="80"></label><label>First score, % <input name="p" type="number" min="0" max="100" required></label><button class="btn">Add score</button></form>
      ${S.udemy.length ? `<table class="res"><thead><tr><th scope="col">Exam</th><th scope="col">Date</th><th scope="col">Score</th><th scope="col"><span class="sr">Remove</span></th></tr></thead><tbody>${S.udemy.map((u, i) => `<tr><td>${esc(u.n)}</td><td>${esc(u.date)}</td><td>${+u.p}%</td><td><button class="link" type="button" data-x="${i}" aria-label="Remove ${esc(u.n)}">Remove</button></td></tr>`).join("")}</tbody></table><p>${S.udemy.filter(u => u.p >= 80).length >= 2 ? "Two or more first attempts at 80% or higher. You look ready to book." : "Aim for two first attempts at 80% or higher before you book."}</p>` : ""}
      <h2>Your progress file</h2><p>Progress is saved in this browser only. Save a file to move it to another device.</p><p class="acts"><button class="btn alt" type="button" id="ex">Save progress file</button><label class="btn alt file">Load progress file<input type="file" id="im" accept=".json"></label></p><p id="msg" role="status"></p>`);
    const $ = id => document.getElementById(id); $("df").onsubmit = e => { e.preventDefault(); S.plan.date = e.target.d.value; save(); plan(); }; $("uf").onsubmit = e => { e.preventDefault(); S.udemy.push({ n: e.target.n.value.trim(), p: +e.target.p.value, date: today() }); save(); plan(); };
    main.querySelectorAll("[data-x]").forEach(b => b.onclick = () => { S.udemy.splice(+b.dataset.x, 1); save(); plan(); });
    $("ex").onclick = () => { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([JSON.stringify(S)], { type: "application/json" })); a.download = "course-progress.json"; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1e3); };
    $("im").onchange = async e => { try { const n = JSON.parse(await e.target.files[0].text()), obj = x => x && typeof x === "object" && !Array.isArray(x); if (!obj(n) || !obj(n.done) || !obj(n.q) || !Array.isArray(n.mocks) || !Array.isArray(n.udemy)) throw 0; S = { plan: {}, ...n }; save(); plan(); $("msg").textContent = "Progress loaded."; } catch (x) { $("msg").textContent = "That is not a progress file from this course. Nothing was changed."; } };
  }
  function updates() { page("What changed", `<h1>What changed</h1><p class="lead">The course is compared with the Databricks documentation regularly. Last check: ${UPDATES.checked}.</p>${UPDATES.log.map(u => `<h2>${u.date}</h2><ul class="plain">${u.items.map(x => `<li>${inline(x)}</li>`).join("")}</ul>`).join("")}`); }
  function credits() { const n = k => QUESTIONS.filter(q => q.src === k).length;
    page("Sources and licenses", `<h1>Sources and licenses</h1><p class="lead">The lessons and diagrams were written for this course from the <a href="${EXAM.guide}">official exam guide</a> and the <a href="${DOCS}">Databricks documentation</a>. The questions come from three GitHub projects whose licenses allow reuse.</p>
      <table class="res"><thead><tr><th scope="col">Project</th><th scope="col">Questions</th><th scope="col">License</th></tr></thead><tbody>${Object.keys(SRC).map(k => `<tr><td><a href="${SRC[k][1]}">${SRC[k][0]}</a></td><td>${n(k)}</td><td>${SRC[k][2]}</td></tr>`).join("")}</tbody></table>
      <p>Changes made here: the questions were sorted into the nine sections of the October 2026 guide, their format was changed, answer options are shuffled for two of the banks, ${QUESTIONS.filter(q => q.fixed).length} explanations were corrected, and questions that were wrong or unclear were removed. The full list is in <code>tools/corrections.json</code>.</p>
      <p>These are not real exam questions. No Databricks exam content and no Udemy content is included. Databricks and the names of its products are trademarks of Databricks, Inc.</p><p>Fonts: Bricolage Grotesque, Atkinson Hyperlegible and IBM Plex Mono, under the SIL Open Font License.</p>`); }
  // ---------- router
  function route() { const [, a, b, c] = location.hash.split("/"); ({ lessons, section: () => section(+b), lesson: () => lesson(b), practice, quiz: () => quiz(+b, +c), review, mock, plan, credits, updates }[a] || home)();
    document.querySelectorAll(".top nav a").forEach(x => { const h = x.getAttribute("href").slice(2), on = h === a || h === "lessons" && /^(lesson|section)$/.test(a) || h === "practice" && /^(quiz|review)$/.test(a); on ? x.setAttribute("aria-current", "page") : x.removeAttribute("aria-current"); }); }
  addEventListener("hashchange", () => { if (location.hash === "#main") return; route(); scrollTo(0, 0); main.focus({ preventScroll: true }); });
  document.addEventListener("click", e => { const l = e.target.closest('a[href^="#/"]'); if (l && l.getAttribute("href") === location.hash) { route(); scrollTo(0, 0); } });
  document.querySelector(".skip").onclick = e => { e.preventDefault(); main.focus(); };
  window.Course = { forLesson, record, get state() { return S; } }; route();
})();
