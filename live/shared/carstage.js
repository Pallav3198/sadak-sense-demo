// Shared runtime for the three car demos: puts the 860x297 screen on the photo's screen, runs a smooth
// heading-up "follow" camera on the navigation map, the hands-free mic, cabin sound, and the conversation strip.
(function (root) {
  // ---- PAUSE (from the demo page): timers hold, audio/voice/car sound/map freeze, then carry on exactly ----
  const P = { on: false, audios: new Set() }; root.SadakPause = P;
  const _st = root.setTimeout.bind(root), _si = root.setInterval.bind(root);
  root.setTimeout = (fn, ms, ...a) => _st(function run() { if (P.on) return _st(run, 120); typeof fn === "function" ? fn(...a) : 0; }, ms);
  root.setInterval = (fn, ms, ...a) => _si(() => { if (!P.on && typeof fn === "function") fn(...a); }, ms);
  // Leaving the scene: silence everything at once (voice clips, browser voice, car sound).
  const hush = () => { P.on = true; for (const a of P.audios) { try { a.pause(); a.src = ""; } catch {} } P.audios.clear();
    try { speechSynthesis.cancel(); } catch {} try { root.Ambience?.ctx?.close(); } catch {} };
  const GO = { on: false };
  root.addEventListener("message", (e) => { if (e.data === "sadak-stop") hush(); if (e.data === "sadak-start") GO.on = true; });
  root.addEventListener("pagehide", hush);
  root.addEventListener("message", (e) => {
    if (e.data !== "sadak-pause" && e.data !== "sadak-resume") return; P.on = e.data === "sadak-pause";
    for (const a of P.audios) { try { P.on ? a.pause() : a.play(); } catch {} }
    try { P.on ? speechSynthesis.pause() : speechSynthesis.resume(); } catch {}
    try { const c = root.Ambience?.ctx; if (c) P.on ? c.suspend() : c.resume(); } catch {}
  });
  // ---- CAPTURE (?capture=1, used to record the demo MP4): car sound + every voice into one audio recording ----
  const CAP = /[?&]capture/.test(location.search), CAPT = { rec: null, dest: null, t0: 0, chunks: [] };
  function capStart() { const A = root.Ambience; if (!CAP || CAPT.rec || !A?.ctx) return;
    CAPT.dest = A.ctx.createMediaStreamDestination(); A.out.connect(CAPT.dest);
    CAPT.rec = new MediaRecorder(CAPT.dest.stream, { mimeType: "audio/webm" }); CAPT.rec.ondataavailable = (e) => CAPT.chunks.push(e.data); CAPT.rec.start(); CAPT.t0 = Date.now(); }
  if (CAP) _si(capStart, 50);
  function capRoute(a) { const A = root.Ambience; if (!CAP || !A?.ctx || !CAPT.dest) return; try { const s = A.ctx.createMediaElementSource(a); s.connect(A.ctx.destination); s.connect(CAPT.dest); } catch {} }
  async function capFinish() { if (!CAP || !CAPT.rec) return; await new Promise((r) => { CAPT.rec.onstop = r; CAPT.rec.stop(); });
    const b64 = await new Promise((r) => { const f = new FileReader(); f.onload = () => r(String(f.result).split(",")[1]); f.readAsDataURL(new Blob(CAPT.chunks, { type: "audio/webm" })); });
    if (root.parent !== root) parent.postMessage({ type: "sadak-audio", t0: CAPT.t0, b64 }, "*"); }
  const whenRunning = () => new Promise((r) => { (function chk() { P.on ? _st(chk, 120) : r(); })(); });
  const playTracked = (a, res) => { capRoute(a); P.audios.add(a); a.onended = a.onerror = () => { P.audios.delete(a); res(); }; whenRunning().then(() => a.play().catch(() => { P.audios.delete(a); res(); })); };
  const $ = (id) => document.getElementById(id);
  const Car = {
    speaking: false, auto: /[?&]auto/.test(location.search), lane: 0,
    mount() { const o = document.querySelector(".stage .onscreen"), s = $("scrn"); if (!o || !s) return; if (s.parentElement !== o) o.appendChild(s);
      s.style.transformOrigin = "0 0"; s.style.position = "absolute"; s.style.left = "0"; s.style.top = "0"; s.style.transform = `scale(${o.clientWidth / 860},${o.clientHeight / 297})`; },
    mirror() {},
    // Follow camera: world group (#world) moves/rotates so the car stays at (cx, cy) pointing up.
    // getTarget() returns { x, y, a } in map units (a = travel angle in degrees, atan2 style).
    follow(svgId, getTarget, { cx = 0.5, cy = 0.64, zoom = 2.4 } = {}) {
      // The arrow really drives across the screen: it moves along the route from the bottom of the view towards
      // the top; when it gets far ahead, the camera glides forward (heading-up) and the arrow is back at the bottom.
      let car = null, cam = null, goal = null;
      (function frame() {
        const svg = $(svgId), w = svg && svg.querySelector("#world"), t = getTarget();
        if (svg && w && t && !P.on) {
          if (!car) { car = { ...t }; cam = { ...t }; goal = { ...t }; }
          car.x += (t.x - car.x) * 0.2; car.y += (t.y - car.y) * 0.2; car.a += ((((t.a - car.a + 540) % 360) - 180)) * 0.15;
          const vb = svg.viewBox.baseVal, X = vb.x + vb.width * cx, Y = vb.y + vb.height * cy, r = (-90 - cam.a) * Math.PI / 180;
          const dx = car.x - cam.x, dy = car.y - cam.y, sx = zoom * (dx * Math.cos(r) - dy * Math.sin(r)), sy = zoom * (dx * Math.sin(r) + dy * Math.cos(r));
          if (Math.hypot(sx, sy) > vb.height * 0.3) goal = { ...car };            // arrow near the top: move the camera on
          cam.x += (goal.x - cam.x) * 0.035; cam.y += (goal.y - cam.y) * 0.035; cam.a += ((((goal.a - cam.a + 540) % 360) - 180)) * 0.035;
          w.setAttribute("transform", `translate(${X},${Y}) rotate(${-90 - cam.a}) scale(${zoom}) translate(${-cam.x},${-cam.y})`);
          const me = svg.querySelector("#me"); if (me) me.setAttribute("transform", `translate(${(X + sx).toFixed(2)},${(Y + sy).toFixed(2)}) rotate(${(car.a - cam.a).toFixed(2)})`);
          Car.lane += ((root.Ambience ? Ambience.kmh : 0) / 3.6) * 0.016 * 0.9; svg.querySelectorAll(".lane").forEach((l) => l.setAttribute("stroke-dashoffset", (-Car.lane).toFixed(2)));
        }
        requestAnimationFrame(frame);
      })();
    },
    // point + angle along an SVG path element at fraction f
    along(path, f) { const L = path.getTotalLength(), p = path.getPointAtLength(Math.max(0, Math.min(1, f)) * L), q = path.getPointAtLength(Math.min(L, Math.max(0, f) * L + 2)), q0 = path.getPointAtLength(Math.max(0, f * L - 2));
      return { x: p.x, y: p.y, a: Math.atan2(q.y - q0.y, q.x - q0.x) * 180 / Math.PI }; },
    // dense city blocks so motion is visible when zoomed in
    blocks(x0, y0, x1, y1, seed = 7, color = "#27395A") { let s = seed, r = () => ((s = (s * 16807) % 2147483647) / 2147483647), out = "";
      for (let x = x0; x < x1; x += 44) out += `<line x1="${x}" y1="${y0}" x2="${x + 18}" y2="${y1}" stroke="#2E3B50" stroke-width="3"/>`;
      for (let y = y0; y < y1; y += 44) out += `<line x1="${x0}" y1="${y}" x2="${x1}" y2="${y + 10}" stroke="#2E3B50" stroke-width="3"/>`;
      for (let x = x0; x < x1; x += 22) for (let y = y0; y < y1; y += 22) if (r() > 0.4) out += `<rect x="${x + 3 + r() * 4}" y="${y + 3 + r() * 4}" width="${8 + r() * 7}" height="${8 + r() * 7}" rx="1.5" fill="${color}"/>`;
      return out; },
    meIcon: `<g id="me"><circle r="13" fill="rgba(47,140,255,.18)"/><path d="M0 -10 L8 9 L0 4 L-8 9Z" fill="#fff" stroke="#2F8CFF" stroke-width="2.2"/></g>`,
    // auto-demo: someone in the car speaks (real Sarvam voice), shown in the conversation strip
    async person(text, who = "driver") {
      Car.chat("u", (who === "kid" ? "🧒 Kabir: " : "🗣 Mr. Singh: ") + text); if (root.Ambience) Ambience.setDuck(true);
      const r = await fetch("/api/demo/voice", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text, who }) }).then((x) => x.json()).catch(() => ({}));
      await new Promise((res) => { if (!r.audio) return Car.speakFree(text, who).then(res); playTracked(new Audio("data:audio/wav;base64," + r.audio), res); });
      if (root.Ambience) Ambience.setDuck(false);
    },
    // ---- FREE MODE: when paid Sarvam is unavailable, speak with the browser's own voice ----
    free: false,
    speakFree(text, who = "car") {
      return new Promise((res) => {
        const S = root.speechSynthesis; if (!S || !text) return setTimeout(res, 1200);
        const u = new SpeechSynthesisUtterance(text.replace(/[🔊🗣🧒]/gu, "")), vs = S.getVoices();
        const pick = (re) => vs.find((v) => re.test(v.lang + " " + v.name));
        u.voice = (who === "car" ? pick(/hi-IN.*(Swara|Kalpana|female)|hi-IN/i) : pick(/hi-IN.*(Madhur|Hemant|male)|en-IN/i)) || pick(/en-IN|hi-IN/i) || null;
        u.lang = u.voice?.lang || "hi-IN"; u.rate = 1.02; u.pitch = who === "kid" ? 1.6 : who === "driver" ? 0.85 : 1.05;
        const done = () => { clearTimeout(t); res(); }, t = setTimeout(done, 2000 + text.length * 90);
        u.onend = u.onerror = done; whenRunning().then(() => { S.cancel(); S.speak(u); });
      });
    },
    // Inside the 2-minute demo, a scene starts only when the demo page says so (title card gone) ...
    whenStart() { return root.parent === root ? Promise.resolve() : new Promise((r) => { (function chk() { GO.on ? r() : _st(chk, 100); })(); }); },
    // ... and only reports "done" once it has finished speaking.
    async done() { while (Car.speaking || (root.speechSynthesis && speechSynthesis.speaking)) await new Promise((r) => _st(r, 150)); if (root.SadakTape?.rec) await SadakTape.save(); await capFinish(); if (root.parent !== root) parent.postMessage("sadak-demo-done", "*"); },
    chat(kind, text) { const c = $("chat"); if (!c) return; const d = document.createElement("div"); d.className = kind; d.textContent = text; c.appendChild(d); while (c.children.length > 6) c.removeChild(c.firstChild); },
    micState(s) { const m = $("mic"); if (!m) return; m.className = "mic " + ({ listening: "", hearing: "", thinking: "think", car: "car", off: "off" }[s] ?? "");
      m.querySelector("b").textContent = { listening: "MIC ON · LISTENING", hearing: "HEARING YOU…", thinking: "UNDERSTANDING…", car: "CAR SPEAKING", off: "MIC OFF" }[s] || s; },
    // One voice at a time: every sentence waits for the previous one to finish (no overlapping speech).
    say(b64, text) { const run = () => Car._sayNow(b64, text); Car._q = (Car._q || Promise.resolve()).then(run, run); return Car._q; },
    async _sayNow(b64, text) {
      if (text) Car.chat("c", "🔊 " + text);
      this.speaking = true; if (root.Handsfree) Handsfree.muted = true; if (root.Ambience) Ambience.setDuck(true); Car.micState("car"); document.querySelectorAll("#orb").forEach((o) => o.classList.add("talk"));
      await new Promise((res) => { if (!b64) return Car.speakFree(text).then(res); playTracked(new Audio("data:audio/wav;base64," + b64), res); });
      document.querySelectorAll("#orb").forEach((o) => o.classList.remove("talk")); this.speaking = false; if (root.Ambience) Ambience.setDuck(false);
      setTimeout(() => { if (!Car.speaking && root.Handsfree) { Handsfree.muted = false; Car.micState(Handsfree.on ? "listening" : "off"); } }, 350);
    },
    // FREE MODE hearing: Chrome's built-in recogniser (Hindi + English), always on, paused while the car talks.
    freeMic(onText, endpointFor) {
      const SR = root.SpeechRecognition || root.webkitSpeechRecognition, r = new SR(); Car._sr = r;
      r.lang = "hi-IN"; r.continuous = true; r.interimResults = true; let busy = false;
      r.onresult = async (e) => {
        const res = e.results[e.results.length - 1], said = res[0].transcript.trim();
        if (Car.speaking || busy) return; Car.micState(res.isFinal ? "thinking" : "hearing"); if (!res.isFinal || !said) return;
        busy = true; try {
          const out = await fetch(endpointFor(), { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ said }) }).then((x) => x.json()).catch((er) => ({ error: er.message }));
          if (out && !out.ignored) await onText(out);
        } finally { busy = false; Car.micState("listening"); }
      };
      r.onend = () => { if (Car._sr === r) setTimeout(() => { try { r.start(); } catch {} }, 250); }; // keep it always on
      r.onerror = (e) => { if (e.error === "not-allowed") { Car.micState("off"); Car._sr = null; } };
      try { r.start(); Car.micState("listening"); Car.chat("s", "Mic is on (free mode: Chrome speech recognition). Just speak."); } catch (e) { Car.micState("off"); }
    },
    async startMic(onText, endpointFor) {
      try { root.Ambience && Ambience.start(); } catch {}
      if (Car.auto) { Car.micState("off"); return; }
      await Car.ready; if (root.Handsfree?.on || Car._sr) return;
      if (Car.free && (root.SpeechRecognition || root.webkitSpeechRecognition)) return Car.freeMic(onText, endpointFor);
      try {
        await Handsfree.start({
          onLevel: (l) => { const d = document.querySelector("#mic .dot"); if (d && !Car.speaking) d.style.transform = `scale(${1 + Math.min(.6, l * 12)})`; },
          onState: (s) => Car.micState(s),
          onUtterance: async (wav) => {
            const r = await fetch(endpointFor(), { method: "POST", headers: { "content-type": "audio/wav" }, body: wav }).then((x) => x.json()).catch((e) => ({ error: e.message }));
            Car.micState("listening"); if (r && !r.ignored) await onText(r);
          },
        });
        Car.micState("listening"); Car.chat("s", "Mic is on. Just speak; no button needed.");
      } catch (e) { Car.micState("off"); Car.chat("s", "Mic not available (" + e.message + "). Type in the box below instead."); }
    },
  };
  Car.ready = fetch("/api/voice-status").then((r) => r.json()).then((j) => { Car.free = !j.sarvam; if (Car.free) { const b = document.createElement("div");
    b.textContent = "FREE MODE · browser voice"; b.title = "Sarvam unavailable: using the browser's voice and Chrome speech recognition";
    b.style.cssText = "position:fixed;left:50%;transform:translateX(-50%);bottom:52px;z-index:50;background:#D9822B;color:#fff;font:700 10px Segoe UI;letter-spacing:1px;padding:3px 10px;border-radius:10px;opacity:.85";
    document.body.appendChild(b); } }).catch(() => {});
  addEventListener("load", () => Car.mount()); addEventListener("resize", () => Car.mount()); setTimeout(() => Car.mount(), 50);
  root.Car = Car;
})(window);
