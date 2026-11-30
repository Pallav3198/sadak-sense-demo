// Hands-free voice for the in-car demos: the mic is on all the time. A small voice-activity detector finds where
// a sentence starts and ends (with 0.4 s pre-roll so the first word isn't cut), encodes it as 16 kHz WAV and hands
// it over. It ignores the mic while the car itself is speaking, so it never hears its own voice.
(function (root) {
  const Handsfree = {
    muted: false, on: false, level: 0,
    async start({ onUtterance, onLevel = () => {}, onState = () => {} }) {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
      const ctx = new (window.AudioContext || window.webkitAudioContext)(); if (ctx.state === "suspended") await ctx.resume();
      const src = ctx.createMediaStreamSource(stream), proc = ctx.createScriptProcessor(2048, 1, 1);
      src.connect(proc); proc.connect(ctx.destination);
      const rate = ctx.sampleRate, pre = [], PRE_N = Math.ceil((0.4 * rate) / 2048);
      let floor = 0.01, speaking = false, buf = [], silentMs = 0, voicedMs = 0, startedAt = 0;
      this.on = true; onState("listening");
      proc.onaudioprocess = (e) => {
        const x = e.inputBuffer.getChannelData(0); let s = 0; for (let i = 0; i < x.length; i++) s += x[i] * x[i];
        const rms = Math.sqrt(s / x.length), ms = (x.length / rate) * 1000; this.level = rms; onLevel(rms, speaking);
        if (this.muted) { speaking = false; buf = []; pre.length = 0; return; }
        if (!speaking) floor = floor * 0.97 + Math.min(rms, 0.05) * 0.03;
        const thr = Math.max(0.018, floor * 3.2), chunk = new Float32Array(x);
        if (!speaking) {
          pre.push(chunk); if (pre.length > PRE_N) pre.shift();
          if (rms > thr) { voicedMs += ms; if (voicedMs > 120) { speaking = true; buf = [...pre]; silentMs = 0; startedAt = performance.now(); onState("hearing"); } } else voicedMs = 0;
        } else {
          buf.push(chunk); silentMs = rms > thr * 0.8 ? 0 : silentMs + ms;
          if (silentMs > 850 || performance.now() - startedAt > 14000) {
            speaking = false; voicedMs = 0; const take = buf; buf = []; pre.length = 0; onState("thinking");
            if (take.length * 2048 / rate > 0.5) onUtterance(encodeWav(take, rate)); else onState("listening");
          }
        }
      };
      this._ctx = ctx;
    },
  };
  function encodeWav(chunks, rate) {
    const n = chunks.reduce((a, c) => a + c.length, 0), all = new Float32Array(n); let o = 0; for (const c of chunks) { all.set(c, o); o += c.length; }
    const out = 16000, ratio = rate / out, len = Math.floor(n / ratio), pcm = new Int16Array(len);
    for (let i = 0; i < len; i++) { const v = Math.max(-1, Math.min(1, all[Math.floor(i * ratio)])); pcm[i] = v < 0 ? v * 0x8000 : v * 0x7fff; }
    const b = new ArrayBuffer(44 + pcm.length * 2), d = new DataView(b), w = (p, s) => [...s].forEach((ch, i) => d.setUint8(p + i, ch.charCodeAt(0)));
    w(0, "RIFF"); d.setUint32(4, 36 + pcm.length * 2, true); w(8, "WAVE"); w(12, "fmt "); d.setUint32(16, 16, true); d.setUint16(20, 1, true); d.setUint16(22, 1, true);
    d.setUint32(24, out, true); d.setUint32(28, out * 2, true); d.setUint16(32, 2, true); d.setUint16(34, 16, true); w(36, "data"); d.setUint32(40, pcm.length * 2, true);
    new Int16Array(b, 44).set(pcm); return new Blob([b], { type: "audio/wav" });
  }
  root.Handsfree = Handsfree;
})(window);
