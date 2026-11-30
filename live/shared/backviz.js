// Backend instrumentation. Everything shown here is REAL: it is read from the server's own responses and from
// timing every API call the page makes. No random numbers. Charts are small, calm line charts with thresholds.
(function (root) {
  const SCEN = location.pathname.includes("/road") ? "road" : location.pathname.includes("/trip") ? "trip" : "work";
  const kmh = () => (root.Ambience ? Ambience.kmh : 0);
  const M = { calls: 0, lat: [], last: {}, ep: {} };                 // measured timings
  const R = {};                                                      // latest real response per endpoint

  // --- measure every API call and keep its JSON ---
  const of = root.fetch.bind(root);
  root.fetch = async (u, o) => {
    const url = String(u), t0 = performance.now(), res = await of(u, o);
    if (url.includes("/api/") && !url.includes("/api/demo/")) {
      const ms = Math.round(performance.now() - t0), ep = url.replace(/^https?:\/\/[^/]+/, "").split("?")[0];
      M.calls++; M.lat.push(ms); if (M.lat.length > 60) M.lat.shift(); M.last = { ep, ms }; (M.ep[ep] = M.ep[ep] || []).push(ms);
      res.clone().json().then((j) => { R[ep] = j; }).catch(() => {});
    }
    return res;
  };
  const ms = (ep) => { const a = M.ep[ep]; return a && a.length ? a[a.length - 1] : null; };
  const num = (id) => { const e = document.getElementById(id); const v = e && parseFloat(e.textContent); return isFinite(v) ? v : null; };

  // --- per card: series (real value), thresholds, and a line of the actual computation with actual numbers ---
  const SHORT = { work: ["Load", "Read M365", "Rank", "Decide", "Understand", "Draft", "Send"], road: ["Fleet", "Jolt", "Upload", "Confirm", "Warn", "Log"],
    trip: ["Moment", "Corridor", "Retrieve", "Rank", "Write", "Judge", "Log"] }[SCEN];
  const CFG = {
    work: {
      s1: { v: () => num("load"), max: 100, th: [[35, "#D9822B"], [65, "#C8393D"]] },
      s4: { line: () => { const l = num("load"); return l == null ? "" : `≥ 65 hold · 35–64 headline · < 35 talk`; } },
    },
    road: {
      s4: { v: () => kmh(), max: 70, th: [[22, "#C8393D"]], unit: "km/h" },
    },
    trip: {
    },
  }[SCEN];

  const css = `.st{position:relative}

.bvl{flex:none;margin-top:6px;font:500 9.5px/1.2 Consolas,monospace;color:#7FA6C4;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.bvc{flex:none;position:relative;height:22px;margin-top:6px}
.bvc canvas{width:100%;height:100%;display:block}.bvc b{position:absolute;right:0;top:-1px;font:700 10px Consolas,monospace;color:#002C5F;background:rgba(255,255,255,.85);padding:0 3px;border-radius:3px}
.bvbar{position:absolute;top:10px;right:12px;display:flex;gap:10px;align-items:center;font:600 10px Consolas,monospace;color:#3C5470}
.bvbar b{color:#002C5F}.bvbar canvas{width:80px;height:16px}`;
  const st = document.createElement("style"); st.textContent = css; document.head.appendChild(st);

  function init() {
    const back = document.querySelector(".back"); if (!back) return;
    // pipeline strip: one chip per step, lit while live, ticked once done
    for (const el of back.querySelectorAll(".st")) { const b = document.createElement("div"); b.className = "body";
      [...el.childNodes].filter((n) => !(n.nodeType === 1 && n.tagName === "H3")).forEach((n) => b.appendChild(n)); el.appendChild(b); }
    const steps = [...back.querySelectorAll(".st")], pipe = document.createElement("div"); pipe.className = "pipe";
    pipe.innerHTML = steps.map((el, k) => { const h = el.querySelector("h3"), t = [...h.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join("").trim();
      return `<div class="stp" data-id="${el.id}"><i>${k + 1}</i><span>${(SHORT[k] || t)}</span></div>`; }).join("");
    back.appendChild(pipe);
    const sync = () => { for (const el of steps) { const c = pipe.querySelector(`[data-id="${el.id}"]`), on = el.classList.contains("live");
      if (on) el.dataset.seen = "1"; el.classList.toggle("seen", !on && !!el.dataset.seen); c.classList.toggle("on", on); c.classList.toggle("done", !on && !!el.dataset.seen); } };
    new MutationObserver(sync).observe(back, { subtree: true, attributes: true, attributeFilter: ["class"] }); sync();
    const fit = () => { for (const el of steps) { const b = el.querySelector(":scope > .body"); if (!b) continue; let z = 1; b.style.zoom = 1;
      const over = () => b.scrollHeight > b.clientHeight + 1 || b.scrollWidth > b.clientWidth + 1;
b.classList.toggle("clip", over()); } };   // still too long: keep the top, fade the rest
    let ft = 0; const refit = () => { clearTimeout(ft); ft = setTimeout(fit, 60); };
    new MutationObserver(refit).observe(back, { subtree: true, childList: true, characterData: true }); addEventListener("resize", refit); fit();
    const cards = [];
    for (const el of back.querySelectorAll(".st")) {
      const c = CFG[el.id]; if (!c) continue; const o = { el, c, data: [] };
      if (c.v) { el.classList.add("hasv"); const d = document.createElement("div"); d.className = "bvc"; d.innerHTML = `<canvas></canvas><b></b>`; el.appendChild(d); o.cv = d.querySelector("canvas"); o.val = d.querySelector("b"); }
      if (c.line) { el.classList.add("hasl"); o.ln = document.createElement("div"); o.ln.className = "bvl"; el.appendChild(o.ln); }
      cards.push(o);
    }
    setInterval(() => {
      for (const o of cards) {
        if (o.ln) { const t = o.c.line() || ""; if (o.ln.textContent !== t) o.ln.textContent = t; }
        if (o.cv) { const v = o.c.v(); if (v != null) { o.data.push(v); if (o.data.length > 90) o.data.shift(); o.val.textContent = `${Math.round(v)}${o.c.unit && o.c.unit !== "load" ? " " + o.c.unit : ""}`; } draw(o); }
      }
    }, 400);
  }
  function draw(o) {
    const cv = o.cv, W = cv.width = cv.clientWidth * 2, H = cv.height = cv.clientHeight * 2, g = cv.getContext("2d"), d = o.data, mx = Math.max(o.c.max, ...d);
    if (!W) return; g.clearRect(0, 0, W, H);
    g.strokeStyle = "#22314C"; g.lineWidth = 1; g.beginPath(); g.moveTo(0, H - 1); g.lineTo(W, H - 1); g.stroke();
    for (const [t, col] of o.c.th || []) { const y = H - t / mx * H; g.setLineDash([6, 5]); g.strokeStyle = col; g.globalAlpha = .6; g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); g.setLineDash([]); g.globalAlpha = 1; }
    if (d.length < 2) return; const X = (i) => (i + 90 - d.length) / 89 * W, Y = (v) => H - 2 - v / mx * (H - 4);
    g.beginPath(); d.forEach((v, i) => (i ? g.lineTo(X(i), Y(v)) : g.moveTo(X(i), Y(v)))); g.strokeStyle = "#3FD0F5"; g.lineWidth = 2.5; g.stroke();
    g.lineTo(X(d.length - 1), H); g.lineTo(X(0), H); g.closePath(); g.fillStyle = "rgba(63,208,245,.12)"; g.fill();
    g.fillStyle = "#9FE7FF"; g.beginPath(); g.arc(X(d.length - 1), Y(d[d.length - 1]), 4, 0, 7); g.fill();
  }
  function spark(cv, d) { if (!cv || d.length < 2) return; const g = cv.getContext("2d"), W = cv.width, H = cv.height, mx = Math.max(...d, 300); g.clearRect(0, 0, W, H);
    g.beginPath(); d.forEach((v, i) => { const x = i / (d.length - 1) * W, y = H - 2 - v / mx * (H - 4); i ? g.lineTo(x, y) : g.moveTo(x, y); }); g.strokeStyle = "#0083A8"; g.lineWidth = 2; g.stroke(); }
  addEventListener("load", init);
})(window);
