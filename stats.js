/* Statistiek, filtering en grafiek. Browser: window.Stats, Node: require. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Stats = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const OUTCOME_LABEL = { artist: 'Alleen artiest', title: 'Alleen titel', both: 'Beide goed', none: 'Beide fout' };
  const GENDER_LABEL = { m: 'Voor mannen', v: 'Voor vrouwen' };

  function outcome(a, t) { return a && t ? 'both' : a ? 'artist' : t ? 'title' : 'none'; }
  function decadeOf(y) { return Math.floor(y / 10) * 10; }
  function pct(x, n) { return n ? Math.round((100 * x) / n) : 0; }

  /* Jaartal-inschatting per decennium van het nummer: gemiddelde afwijking (abs) en richting (gem. verschil). */
  function decadeYearStats(answers) {
    const m = new Map();
    for (const a of answers) {
      // Ook oudere/opgeslagen antwoorden: jaartal kan als tekst zijn bewaard; onzin (leeg, '75', 0) telt niet mee
      const g = a.yg === null || a.yg === undefined || a.yg === '' ? NaN : Number(a.yg), y = Number(a.y);
      if (!Number.isFinite(g) || !Number.isFinite(y) || g < 1800 || g > 2100) continue;
      const d = decadeOf(y), e = g - y;
      const o = m.get(d) || { n: 0, sum: 0, abs: 0 };
      o.n++; o.sum += e; o.abs += Math.abs(e); m.set(d, o);
    }
    const out = new Map();
    for (const [d, o] of m) out.set(d, { n: o.n, mean: o.sum / o.n, abs: o.abs / o.n });
    return out;
  }
  const fmtNum = (x) => (x < 10 ? x.toFixed(1).replace(/\.0$/, '') : String(Math.round(x))).replace('.', ',');

  function summarize(answers) {
    const s = { n: 0, artist: 0, title: 0, both: 0, none: 0, artistOk: 0, titleOk: 0, yearGiven: 0, yearOk: 0, points: 0 };
    for (const a of answers) {
      s.n++;
      s[outcome(a.a, a.t)]++;
      if (a.a) s.artistOk++;
      if (a.t) s.titleOk++;
      if (a.yo !== null && a.yo !== undefined) { s.yearGiven++; if (a.yo) s.yearOk++; }
      s.points += a.pt || 0;
    }
    s.artistPct = pct(s.artistOk, s.n);
    s.titlePct = pct(s.titleOk, s.n);
    return s;
  }

  /* Zwakke plek: per nummer telt alleen het laatste antwoord.
     Titel fout = alleen de titel fout; Artiest fout = alleen de artiest fout; Beide fout = allebei fout.
     De categorieën sluiten elkaar uit; een nieuw antwoord kan een nummer dus verplaatsen of weghalen. */
  const WEAK_LABEL = { title: 'Titel fout', artist: 'Artiest fout', both: 'Beide fout' };
  function weakSets(answers) {
    const last = new Map();
    for (const a of answers || []) { const o = last.get(a.p); if (!o || a.ts >= o.ts) last.set(a.p, a); }
    const sets = { title: new Set(), artist: new Set(), both: new Set() };
    for (const [p, a] of last) {
      if (!a.t && a.a) sets.title.add(p);
      else if (!a.a && a.t) sets.artist.add(p);
      else if (!a.a && !a.t) sets.both.add(p);
    }
    return sets;
  }

  /* Keuzes per spelmodus, afgeleid uit de lijst zelf */
  function options(songs, mode, answers) {
    if (mode === 'weak') {
      const sets = weakSets(answers), known = new Set(songs.map((s) => s.p));
      return ['title', 'artist', 'both'].map((k) => ({
        value: k, label: WEAK_LABEL[k], count: Array.from(sets[k]).filter((p) => known.has(p)).length
      })).filter((o) => o.count > 0);
    }
    const counts = new Map();
    for (const s of songs) {
      let key = null;
      if (mode === 'decade') key = decadeOf(s.y);
      else if (mode === 'genre') key = s.gn || null;
      else if (mode === 'gender') key = s.g === 'm' || s.g === 'v' ? s.g : null;
      if (key !== null) counts.set(key, (counts.get(key) || 0) + 1);
    }
    let out = Array.from(counts, ([value, count]) => ({
      value: value, count: count,
      label: mode === 'decade' ? value + 's' : mode === 'gender' ? GENDER_LABEL[value] : value
    }));
    if (mode === 'decade') out.sort((a, b) => a.value - b.value);
    else if (mode === 'gender') out.sort((a, b) => (a.value < b.value ? -1 : 1));
    else out.sort((a, b) => b.count - a.count || String(a.label).localeCompare(b.label));
    return out;
  }

  function filterSongs(songs, mode, values, answers) {
    if (!mode || mode === 'all') return songs.slice();
    const set = new Set(values);
    if (mode === 'weak') {
      const sets = weakSets(answers), pick = new Set();
      for (const v of values) if (sets[v]) for (const p of sets[v]) pick.add(p);
      return songs.filter((s) => pick.has(s.p));
    }
    return songs.filter((s) => {
      if (mode === 'decade') return set.has(decadeOf(s.y));
      if (mode === 'genre') return set.has(s.gn);
      if (mode === 'gender') return set.has(s.g);
      return false;
    });
  }

  function roundLabel(mode, values) {
    if (!mode || mode === 'all') return 'Alle nummers';
    const name = { decade: 'Decennium', genre: 'Genre', gender: 'Geslacht', weak: 'Zwakke plek' }[mode];
    const lab = values.map((v) => (mode === 'decade' ? v + 's' : mode === 'gender' ? GENDER_LABEL[v] : mode === 'weak' ? WEAK_LABEL[v] : v));
    return name + ': ' + lab.join(', ');
  }

  function yearRange(songs) {
    if (!songs.length) return [1950, 2025];
    let lo = Infinity, hi = -Infinity;
    for (const s of songs) { if (s.y < lo) lo = s.y; if (s.y > hi) hi = s.y; }
    return [lo, hi];
  }

  /* Puntenwolk per jaartal: elke dot stapelt boven zijn jaartal, nieuwste bovenop. */
  function layoutPlot(answers, range, opts) {
    opts = opts || {};
    const W = opts.width || 360, padX = 8, axisH = 18, topPad = 6, maxH = opts.maxHeight || 170, minH = 96;
    const yMin = range[0], yMax = range[1], nYears = yMax - yMin + 1;
    const colW = (W - 2 * padX) / nYears;
    const stacks = new Map();
    for (const a of answers) { const k = a.y; if (!stacks.has(k)) stacks.set(k, []); stacks.get(k).push(a); }
    let maxStack = 1;
    for (const arr of stacks.values()) if (arr.length > maxStack) maxStack = arr.length;
    let d = Math.min(colW * 0.92, 12);
    const room = maxH - axisH - topPad;
    if (maxStack * d > room) d = room / maxStack;
    let H = Math.max(minH, Math.ceil(maxStack * d + axisH + topPad + 4));
    const dots = [];
    for (const [year, arr] of stacks) {
      arr.forEach((a, k) => {
        dots.push({
          x: padX + (year - yMin + 0.5) * colW,
          y: H - axisH - (k + 0.5) * d,
          r: Math.max(1.1, (d / 2) * 0.88),
          cls: outcome(a.a, a.t), answer: a
        });
      });
    }
    let strip = 0; const bands = [];
    if (opts.yearBands) {
      for (const [dec, st] of decadeYearStats(answers)) {
        const lo = Math.max(dec, yMin), hi = Math.min(dec + 9, yMax);
        if (lo > hi) continue;
        // ← te vroeg geschat, → te laat; • gemiddeld (vrijwel) precies goed; ↔ fouten aan beide kanten
        const dot = st.abs < 0.5;
        const arrow = dot ? '•' : st.mean >= 0.5 ? '→' : st.mean <= -0.5 ? '←' : '↔';
        const how = dot ? 'gemiddeld (vrijwel) precies goed' : arrow === '→' ? 'gemiddeld ' + fmtNum(st.abs) + ' jaar ernaast, meestal te laat'
          : arrow === '←' ? 'gemiddeld ' + fmtNum(st.abs) + ' jaar ernaast, meestal te vroeg' : 'gemiddeld ' + fmtNum(st.abs) + ' jaar ernaast, aan beide kanten';
        bands.push({ x: padX + ((lo + hi) / 2 - yMin + 0.5) * colW, text: dot && st.abs === 0 ? '•' : arrow + fmtNum(st.abs),
          title: dec + 's: ' + how + ' (' + st.n + (st.n === 1 ? ' jaartal)' : ' jaartallen)') });
      }
      if (bands.length) strip = 12;
    }
    const ticks = [];
    for (let yr = Math.ceil(yMin / 10) * 10; yr <= yMax; yr += 10) ticks.push({ x: padX + (yr - yMin + 0.5) * colW, label: String(yr) });
    return { width: W, height: H + strip, dots: dots.map((dt) => (dt.y += strip, dt)), ticks: ticks, axisY: H - axisH + 2 + strip, bands: bands };
  }

  function esc(s) { return String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }

  function plotSvg(answers, range, opts) {
    opts = opts || {};
    const L = layoutPlot(answers, range, opts);
    let out = '<svg viewBox="0 0 ' + L.width + ' ' + L.height + '" role="img" aria-label="Antwoorden per jaartal">';
    out += '<line class="axis" x1="4" x2="' + (L.width - 4) + '" y1="' + L.axisY + '" y2="' + L.axisY + '"/>';
    for (const t of L.ticks) {
      out += '<line class="tick" x1="' + t.x.toFixed(1) + '" x2="' + t.x.toFixed(1) + '" y1="' + L.axisY + '" y2="' + (L.axisY + 3) + '"/>' +
        '<text class="tl" x="' + t.x.toFixed(1) + '" y="' + (L.axisY + 12) + '" text-anchor="middle">' + t.label + '</text>';
    }
    for (const b of L.bands) out += '<text class="yb" x="' + b.x.toFixed(1) + '" y="9" text-anchor="middle"><title>' + esc(b.title) + '</title>' + b.text + '</text>';
    const last = L.dots.length ? opts.lastId : null;
    for (const dt of L.dots) {
      const label = opts.labelOf ? esc(opts.labelOf(dt.answer)) : '';
      const isNew = last && dt.answer.id === last;
      out += '<circle class="dot dot-' + dt.cls + (isNew ? ' new' : '') + '" cx="' + dt.x.toFixed(1) + '" cy="' + dt.y.toFixed(1) + '" r="' + dt.r.toFixed(2) + '">' +
        (label ? '<title>' + label + '</title>' : '') + '</circle>';
    }
    return out + '</svg>';
  }

  return {
    OUTCOME_LABEL: OUTCOME_LABEL, outcome: outcome, decadeOf: decadeOf, pct: pct, summarize: summarize,
    options: options, filterSongs: filterSongs, roundLabel: roundLabel, yearRange: yearRange,
    layoutPlot: layoutPlot, plotSvg: plotSvg, decadeYearStats: decadeYearStats, esc: esc, weakSets: weakSets
  };
});
