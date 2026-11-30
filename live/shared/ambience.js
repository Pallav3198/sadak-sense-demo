// Cabin sound for the demos, synthesised (no audio files): engine hum + tyre/road rumble that follow the speed,
// and now and then a distant horn, more often in slow traffic (Indian roads, but kept low).
// Ducks while the co-pilot speaks; mutes the mic for a moment around each horn so it isn't heard as speech.
(function (root) {
  const A = { on: false, kmh: 0, duck: 1, master: 0 };
  A.start = function () {
    if (A.on) return; const ctx = new (window.AudioContext || window.webkitAudioContext)(); A.ctx = ctx; A.on = true;
    const out = ctx.createGain(); out.gain.value = 0; out.connect(ctx.destination); A.out = out;
    out.gain.linearRampToValueAtTime(A.master, ctx.currentTime + 2);
    // engine: two detuned saws through a low-pass, pitch follows speed (gear-like steps)
    const eng = ctx.createGain(); eng.gain.value = 0.05; const lp = ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 220; lp.Q.value = 0.7;
    const o1 = ctx.createOscillator(), o2 = ctx.createOscillator(); o1.type = o2.type = "sawtooth"; o1.connect(lp); o2.connect(lp); lp.connect(eng); eng.connect(out); o1.start(); o2.start(); A.o1 = o1; A.o2 = o2; A.eng = eng;
    // road: brown noise through a band-pass; louder with speed
    const len = ctx.sampleRate * 2, buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0); let last = 0;
    for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; }
    const nz = ctx.createBufferSource(); nz.buffer = buf; nz.loop = true; const bp = ctx.createBiquadFilter(); bp.type = "lowpass"; bp.frequency.value = 500;
    const road = ctx.createGain(); road.gain.value = 0; nz.connect(bp); bp.connect(road); road.connect(out); nz.start(); A.road = road; A.bp = bp;
    setInterval(update, 120); // background sound off (owner: no engine/road/horn noise); voices are unaffected
  };
  function update() {
    if (!A.on) return; const t = A.ctx.currentTime, k = A.kmh, gear = k < 18 ? 1 : k < 35 ? 2 : k < 55 ? 3 : k < 80 ? 4 : 5;
    const rpm = k < 2 ? 800 : 1100 + ((k % (gear === 1 ? 18 : 22)) / 22) * 1700 + gear * 80, f = rpm / 60 * 1.5;
    A.o1.frequency.setTargetAtTime(f, t, 0.3); A.o2.frequency.setTargetAtTime(f * 1.007, t, 0.3);
    A.eng.gain.setTargetAtTime((0.035 + Math.min(1, k / 100) * 0.035) * A.duck, t, 0.3);
    A.road.gain.setTargetAtTime((k < 2 ? 0.01 : 0.02 + Math.min(1, k / 100) * 0.09) * A.duck, t, 0.4);
    A.bp.frequency.setTargetAtTime(300 + k * 6, t, 0.4);
  }
  function horn() {
    if (!A.on || A.duck < 1) return; const ctx = A.ctx, t = ctx.currentTime, g = ctx.createGain(), pan = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    const o = ctx.createOscillator(), o2 = ctx.createOscillator(); o.type = o2.type = "square"; const base = 380 + Math.random() * 120; o.frequency.value = base; o2.frequency.value = base * 1.26;
    const lp = ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 1400; o.connect(lp); o2.connect(lp); lp.connect(g);
    if (pan) { pan.pan.value = Math.random() * 1.6 - 0.8; g.connect(pan); pan.connect(A.out); } else g.connect(A.out);
    const vol = 0.012 + Math.random() * 0.01, beeps = Math.random() < 0.5 ? 1 : 2; g.gain.value = 0;
    for (let i = 0; i < beeps; i++) { const s = t + i * 0.32; g.gain.setValueAtTime(0, s); g.gain.linearRampToValueAtTime(vol, s + 0.02); g.gain.setValueAtTime(vol, s + 0.2); g.gain.linearRampToValueAtTime(0, s + 0.24); }
    o.start(t); o2.start(t); o.stop(t + beeps * 0.32 + 0.1); o2.stop(t + beeps * 0.32 + 0.1);
    if (root.Handsfree && !Handsfree.muted) { Handsfree.muted = true; setTimeout(() => { if (!root.Car?.speaking) Handsfree.muted = false; }, beeps * 320 + 400); }
  }
  function scheduleHorn() { const slow = A.kmh < 30; setTimeout(() => { if (A.kmh > 1) horn(); scheduleHorn(); }, (slow ? 9000 : 22000) + Math.random() * (slow ? 9000 : 20000)); }
  A.setSpeed = (k) => { A.kmh = Math.max(0, k || 0); };
  A.setDuck = (talking) => { A.duck = talking ? 0.35 : 1; };
  root.Ambience = A;
})(window);
