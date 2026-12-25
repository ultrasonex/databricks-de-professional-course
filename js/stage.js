// Animated diagrams. A lesson lists nodes (n), edges (e) and steps (st); this file draws and plays them.
(function () {
  const NS = "http://www.w3.org/2000/svg", still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
  const el = (n, a, p) => { const x = document.createElementNS(NS, n); for (const k in a) x.setAttribute(k, a[k]); if (p) p.appendChild(x); return x; };
  const words = s => (s || "").split(" ").filter(Boolean);
  function layout(lesson, narrow) {
    const nodes = {}, W = narrow ? 104 : 172, H = narrow ? 70 : 80, pos = lesson.n.map(x => x.split("|")[1].split(",").map(Number));
    const cols = [...new Set(pos.map(p => p[0]))].sort(), rows = [...new Set(pos.map(p => p[1]))].sort();
    const nc = cols.length, nr = rows.length, w = narrow ? 360 : 1000, gapY = narrow ? 112 : 122, h = narrow ? nc * gapY + 8 : nr * gapY + 20;
    lesson.n.forEach((x, i) => { const [id, , kind, label, note] = x.split("|"), c = cols.indexOf(pos[i][0]), r = rows.indexOf(pos[i][1]);
      nodes[id] = { id, kind, label, note, w: W, h: H, c, r, x: narrow ? (r + .5) * w / nr : nc === 1 ? w / 2 : 96 + c * (w - 192) / (nc - 1), y: narrow ? (c + .5) * gapY + 4 : (r + .5) * gapY + 10 }; });
    return { nodes, w, h };
  }
  function route(a, b) { // leaves by the side facing the target and curves into it
    const dx = b.x - a.x, dy = b.y - a.y, gx = Math.abs(dx) - (a.w + b.w) / 2, gy = Math.abs(dy) - (a.h + b.h) / 2, sideways = a.w < 150 ? gy < 25 : gx >= 25;
    if (sideways) { const s = Math.sign(dx), x1 = a.x + s * a.w / 2, x2 = b.x - s * (b.w / 2 + 7), m = (x1 + x2) / 2; return [[x1, a.y], [m, a.y], [m, b.y], [x2, b.y]]; }
    const s = Math.sign(dy), y1 = a.y + s * a.h / 2, y2 = b.y - s * (b.h / 2 + 7), m = (y1 + y2) / 2; return [[a.x, y1], [a.x, m], [b.x, m], [b.x, y2]];
  }
  window.StageLayout = { layout, route };
  window.mountStage = function (host, lesson) {
    let i = 0, timer = 0, playing = false, narrow, refs, dead = false;
    host.className = "stage"; host.innerHTML = '<div class="stage-draw"></div><p class="stage-cap" aria-live="polite"></p><div class="stage-bar"><button type="button" data-a="play"></button><button type="button" data-a="prev">Back</button><button type="button" data-a="next">Next</button><ol class="stage-dots"></ol></div>';
    const draw = host.querySelector(".stage-draw"), cap = host.querySelector(".stage-cap"), dots = host.querySelector(".stage-dots"), btn = a => host.querySelector(`[data-a=${a}]`), last = lesson.st.length - 1;
    dots.innerHTML = lesson.st.map((_, k) => `<li><button type="button" aria-label="Step ${k + 1} of ${last + 1}"></button></li>`).join("");
    function build() {
      narrow = host.clientWidth < 620; const L = layout(lesson, narrow); refs = { n: {}, e: {} }; draw.innerHTML = "";
      const svg = el("svg", { viewBox: `0 0 ${L.w} ${L.h}`, role: "img", "aria-label": "Diagram: " + lesson.t + ". The text below describes each step.", class: narrow ? "narrow" : "" }, draw);
      const uid = "ar" + Math.random().toString(36).slice(2, 7), defs = el("defs", {}, svg);
      for (const c of ["idle", "flow"]) { const m = el("marker", { id: uid + c, viewBox: "0 0 8 8", refX: 5, refY: 4, markerWidth: c === "flow" ? 3.4 : 5, markerHeight: c === "flow" ? 3.4 : 5, orient: "auto" }, defs); el("path", { d: "M0 0L8 4L0 8z", class: "arrow-" + c }, m); }
      const ge = el("g", {}, svg), gd = el("g", {}, svg), gn = el("g", {}, svg);
      for (const e of lesson.e) { const [a, b] = e.split(">"), p = route(L.nodes[a], L.nodes[b]), d = `M${p[0]}C${p[1]} ${p[2]} ${p[3]}`;
        refs.e[e] = { d, path: el("path", { d, class: "edge" }, ge), set(on) { if (on) ge.appendChild(this.path); this.path.setAttribute("class", on ? "edge flow" : "edge"); this.path.setAttribute("marker-end", `url(#${uid}${on ? "flow" : "idle"})`); } }; }
      for (const n of Object.values(L.nodes)) {
        const g = el("g", { class: "node k-" + n.kind }, gn), x = n.x - n.w / 2, y = n.y - n.h / 2; el("rect", { x, y, width: n.w, height: n.h, rx: n.kind === "eng" ? n.h / 2 : n.kind === "doc" ? 2 : 9, class: "box" }, g);
        if ("bsg".includes(n.kind) && n.kind !== "") el("rect", { x: x + 6, y: y + n.h - 9, width: n.w - 12, height: 4, rx: 2, class: "band" }, g);
        const f = el("foreignObject", { x: x + 3, y: y + 2, width: n.w - 6, height: n.h - 4 }, g), div = document.createElement("div"); div.className = "lab"; f.appendChild(div);
        const longest = Math.max(...n.label.split(/[\s]/).map(s => s.length)), size = narrow ? (longest > 16 ? 9.5 : longest > 12 ? 11 : 13) : longest > 17 ? 15 : 17; div.innerHTML = `<b style="font-size:${size}px"></b><span></span>`; div.firstChild.textContent = n.label;
        const mark = el("text", { x: n.x + n.w / 2 - 4, y: n.y - n.h / 2 + 5, class: "mark", "text-anchor": "middle" }, g);
        refs.n[n.id] = { g, sub: div.lastChild, note: n.note, mark };
      }
      refs.drops = gd; show();
    }
    function show() {
      const st = lesson.st[i], sub = {}; lesson.st.slice(0, i + 1).forEach(s => Object.assign(sub, s.s)); const flow = words(st.f), ok = words(st.ok), bad = words(st.bad), off = words(st.off);
      const lit = new Set([...words(st.on), ...ok, ...bad, ...flow.flatMap(f => f.split(">"))]);
      for (const id in refs.n) { const r = refs.n[id], text = sub[id] ?? r.note, k = r.g.getAttribute("class").match(/k-\w+/)[0], changed = r.sub.textContent !== text && r.shown;
        r.sub.textContent = text; r.shown = true; r.g.setAttribute("class", ["node", k, lit.has(id) ? "lit" : "", ok.includes(id) ? "ok" : "", bad.includes(id) ? "bad" : "", off.includes(id) ? "off" : "", changed ? "chg" : ""].join(" "));
        r.mark.textContent = ok.includes(id) ? "✓" : bad.includes(id) ? "✕" : ""; }
      refs.drops.innerHTML = "";
      for (const e in refs.e) { const on = flow.includes(e); refs.e[e].set(on); if (on && !still()) for (let k = 0; k < (refs.e[e].path.getTotalLength() < 90 ? 1 : 3); k++) { const c = el("circle", { r: narrow ? 4 : 5.5, class: "drop" }, refs.drops); el("animateMotion", { dur: "1.8s", begin: -k * .6 + "s", repeatCount: "indefinite", path: refs.e[e].d }, c); } }
      cap.textContent = st.c; [...dots.querySelectorAll("button")].forEach((b, k) => { b.classList.toggle("past", k < i); k === i ? b.setAttribute("aria-current", "step") : b.removeAttribute("aria-current"); });
      btn("prev").disabled = i === 0; btn("next").disabled = i === last; btn("play").textContent = playing ? "Pause" : i === last ? "Replay" : "Play";
    }
    const stop = () => { playing = false; clearTimeout(timer); };
    const wait = () => { clearTimeout(timer); timer = setTimeout(() => { if (dead || !host.isConnected) return; if (i < last) { i++; if (i === last) playing = false; show(); if (playing) wait(); } }, 2000 + lesson.st[i].c.length * 42); };
    const go = k => { stop(); i = Math.max(0, Math.min(last, k)); show(); };
    host.addEventListener("click", ev => { const b = ev.target.closest("button"); if (!b) return; const a = b.dataset.a;
      if (a === "play") { if (playing) { stop(); show(); } else { if (i === last) i = 0; playing = true; show(); wait(); } } else if (a) go(i + (a === "next" ? 1 : -1)); else go([...dots.querySelectorAll("button")].indexOf(b)); });
    host.addEventListener("keydown", ev => { if (ev.key === "ArrowRight" || ev.key === "ArrowLeft") { ev.preventDefault(); go(i + (ev.key === "ArrowRight" ? 1 : -1)); } });
    const ro = new ResizeObserver(() => { if (host.clientWidth && host.clientWidth < 620 !== narrow) build(); }); ro.observe(host);
    playing = !still(); build(); if (playing) wait();
    return { destroy() { dead = true; stop(); ro.disconnect(); }, go };
  };
})();
