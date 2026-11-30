// Demo safety tape. A rehearsed run of each scenario is recorded once (every server answer, with its voice clip)
// into /tape/<scene>.json. During the auto demo every API call goes live first; if the server or Sarvam is slow,
// down or out of credit, that one call is answered from the tape instead, so the demo never stalls.
//   ?record=1      record this run's answers (local server only; saved when the scene finishes)
//   ?tape=only     no network at all: play entirely from the tape (offline laptop / static GitHub Pages copy)
(function (root) {
  const q = location.search, scene = location.pathname.split("/").filter((x) => x && !/\.html$/.test(x)).pop();
  const AUTO = /[?&]auto/.test(q), REC = /[?&]record/.test(q), ONLY = /[?&]tape=only/.test(q) || !!root.SADAK_STATIC;
  const BASE = root.SADAK_TAPE_BASE || "/tape/";
  const live = root.fetch.bind(root), log = [];
  let tape = null, fallen = false; // after the first fallback the rest of the scene stays on the tape (screen and data agree)
  const ready = AUTO && !REC ? live(BASE + scene + ".json", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).catch(() => null).then((t) => (tape = t)) : Promise.resolve(null);
  const apiPath = (u) => new URL(String(u), location.href).pathname.replace(/^.*\/api\//, "/api/");
  const json = (j) => new Response(JSON.stringify(j), { headers: { "content-type": "application/json" } });

  // Find the taped answer for this call: same request if possible, else the next unused one for that endpoint.
  function pick(p, body) {
    const L = tape && tape[p]; if (!L || !L.length) return null;
    if (p.endsWith("/ahead")) { // position-based: use the taped answer recorded nearest this position
      try { const b = JSON.parse(body || "{}"); let best = null, bd = 1e9;
        for (const x of L) { const d = Math.abs((JSON.parse(x.req || "{}").posM || 0) - (b.posM || 0)); if (d < bd) { bd = d; best = x; } }
        const r = JSON.parse(JSON.stringify(best.res)); if (r.alert && (b.alerted || []).includes(r.alert.id)) r.alert = null; return r; } catch { return null; }
    }
    let e = L.find((x) => !x.used && x.req === body) || L.find((x) => !x.used) || L[L.length - 1];
    e.used = true; return e.res;
  }
  // A live answer counts as failed if the server errored, timed out, or Sarvam could not produce the voice/answer.
  const broken = (text) => /"audio":null|"sarvam":false|"error":|"by":"(rules|template)"/.test(text);

  root.fetch = async (u, o = {}) => {
    const s = String(u); if (!/\/api\//.test(s)) return live(u, o);
    const p = apiPath(s), body = typeof o.body === "string" ? o.body : "";
    if (REC) { const r = await live(u, o); r.clone().json().then((j) => log.push({ p, req: body, res: j })).catch(() => {}); return r; }
    if (!AUTO) return live(u, o);
    await ready;
    if (ONLY || fallen) { const j = pick(p, body); return json(j || {}); }
    if (!tape) return live(u, o);
    try {
      const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), /say|voice|tick/.test(p) ? 12000 : 7000);
      const r = await live(u, { ...o, signal: ctl.signal }); clearTimeout(t);
      const text = await r.clone().text();
      if (!r.ok || broken(text)) throw new Error("live failed");
      pick(p, body); // keep the tape in step with the live run
      return r;
    } catch { const j = pick(p, body); if (j) { fallen = true; root.SadakTape.used++; return json(j); } return live(u, o).catch(() => json({})); }
  };

  root.SadakTape = {
    rec: REC, used: 0,
    async save() { if (!REC || !log.length) return; const by = {}; for (const e of log) (by[e.p] = by[e.p] || []).push({ req: e.req, res: e.res });
      await live("/api/tape/save", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ scene, tape: by }) }).catch(() => {}); },
  };
})(window);
