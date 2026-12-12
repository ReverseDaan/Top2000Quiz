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
    if (mode === 'chain') return 'The Chain';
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

  /* Pijl + getal boven elk decennium: hoe goed het jaartal gemiddeld is ingeschat. */
  function yearBands(answers, yMin, yMax, colW, padX) {
    const bands = [];
    for (const [dec, st] of decadeYearStats(answers)) {
      const lo = Math.max(dec, yMin), hi = Math.min(dec + 9, yMax);
      if (lo > hi) continue;
      // ← gemiddeld te vroeg geschat, → te laat (richting van het gemiddelde verschil); • gemiddeld (vrijwel) precies goed
      const dot = st.abs < 0.5;
      const arrow = dot ? '•' : st.mean >= 0 ? '→' : '←';
      const lean = Math.abs(st.mean) < 0.5 ? 'neigt naar ' : 'meestal ';
      const how = dot ? 'gemiddeld (vrijwel) precies goed' : 'gemiddeld ' + fmtNum(st.abs) + ' jaar ernaast, ' + lean + (arrow === '→' ? 'te laat' : 'te vroeg');
      bands.push({ x: padX + ((lo + hi) / 2 - yMin + 0.5) * colW, text: dot && st.abs === 0 ? '•' : arrow + fmtNum(st.abs),
        title: dec + 's: ' + how + ' (' + st.n + (st.n === 1 ? ' jaartal)' : ' jaartallen)') });
    }
    return bands;
  }

  /* Puntenwolk per jaartal: elke dot stapelt boven zijn jaartal, nieuwste bovenop. */
  function layoutPlot(answers, range, opts) {
    opts = opts || {};
    const W = opts.width || 360, padX = 8, axisH = 18, topPad = 6, maxH = opts.maxHeight || 170, minH = 96;
    const yMin = range[0], yMax = range[1], nYears = yMax - yMin + 1;
    const colW = (W - 2 * padX) / nYears;
    const stacks = new Map();
    for (const a of answers) { const k = a.y; if (!stacks.has(k)) stacks.set(k, []); stacks.get(k).push(a); }
    // Totaaloverzicht: gesorteerd op kleur (groen onderaan, dan blauw, oranje, rood bovenaan), oudste eerst binnen een kleur
    if (opts.sortByColor) {
      const rank = { both: 0, artist: 1, title: 2, none: 3 };
      for (const arr of stacks.values()) arr.sort((p, q) => (rank[outcome(p.a, p.t)] - rank[outcome(q.a, q.t)]) || ((p.ts || 0) - (q.ts || 0)));
    }
    let maxStack = 1;
    for (const arr of stacks.values()) if (arr.length > maxStack) maxStack = arr.length;
    let d = Math.min(colW * 0.92, 12);
    const room = maxH - axisH - topPad;
    // opts.grow: de stippen houden hun formaat en de grafiek wordt zo hoog als nodig is
    if (!opts.grow && maxStack * d > room) d = room / maxStack;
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
    let strip = 0, bands = [];
    if (opts.yearBands) { bands = yearBands(answers, yMin, yMax, colW, padX); if (bands.length) strip = 12; }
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

  /* Relatief: per jaar het aandeel antwoorden van één categorie t.o.v. alle gevraagde nummers van dat jaar. */
  function relativeByYear(all, shown) {
    const m = new Map();
    for (const a of all) { const o = m.get(a.y) || { n: 0, k: 0 }; o.n++; m.set(a.y, o); }
    for (const a of shown) { const o = m.get(a.y); if (o) o.k++; }
    for (const o of m.values()) o.pct = pct(o.k, o.n);
    return m;
  }

  function relativePlotSvg(all, shown, range, kind, opts) {
    opts = opts || {};
    const W = opts.width || 360, padX = 8, axisH = 18, topPad = 8, plotH = 100;
    const yMin = range[0], yMax = range[1], colW = (W - 2 * padX) / (yMax - yMin + 1);
    const bands = opts.yearBands ? yearBands(shown, yMin, yMax, colW, padX) : [];
    const strip = bands.length ? 12 : 0, base = strip + topPad + plotH, H = base + axisH;
    const label = OUTCOME_LABEL[kind] || kind;
    let out = '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Aandeel per jaartal: ' + esc(label) + '">';
    for (const g of [50, 100]) {
      const y = base - (g / 100) * plotH;
      out += '<line class="grid" x1="' + padX + '" x2="' + (W - padX) + '" y1="' + y + '" y2="' + y + '"/><text class="gl" x="' + padX + '" y="' + (y - 2) + '">' + g + '%</text>';
    }
    out += '<line class="axis" x1="4" x2="' + (W - 4) + '" y1="' + (base + 2) + '" y2="' + (base + 2) + '"/>';
    for (let yr = Math.ceil(yMin / 10) * 10; yr <= yMax; yr += 10) {
      const x = padX + (yr - yMin + 0.5) * colW;
      out += '<line class="tick" x1="' + x.toFixed(1) + '" x2="' + x.toFixed(1) + '" y1="' + (base + 2) + '" y2="' + (base + 5) + '"/>' +
        '<text class="tl" x="' + x.toFixed(1) + '" y="' + (base + 14) + '" text-anchor="middle">' + yr + '</text>';
    }
    for (const b of bands) out += '<text class="yb" x="' + b.x.toFixed(1) + '" y="9" text-anchor="middle"><title>' + esc(b.title) + '</title>' + b.text + '</text>';
    const w = Math.max(1.2, colW * 0.78);
    for (const [year, o] of relativeByYear(all, shown)) {
      const x = padX + (year - yMin + 0.5) * colW, h = (o.pct / 100) * plotH;
      const tip = '<title>' + year + ': ' + o.k + ' van ' + o.n + ' ' + esc(label.toLowerCase()) + ' (' + o.pct + '%)</title>';
      if (h > 0) out += '<rect class="bar bar-' + kind + '" x="' + (x - w / 2).toFixed(1) + '" y="' + (base - h).toFixed(1) + '" width="' + w.toFixed(1) + '" height="' + h.toFixed(1) + '" rx="1">' + tip + '</rect>';
      else out += '<circle class="zero" cx="' + x.toFixed(1) + '" cy="' + (base - 1) + '" r="1.1">' + tip + '</circle>';
    }
    return out + '</svg>';
  }


  /* ---------- team: beste versie per nummer ---------- */
  // Spelen we samen, dan telt per nummer het beste dat iemand ooit liet zien:
  // artiest goed als íemand de artiest goed had, titel idem, jaar goed als íemand het jaar goed had.
  function mergeBest(lists) {
    const m = new Map();
    for (const list of lists) for (const a of list || []) {
      const o = m.get(a.p);
      if (!o) { m.set(a.p, Object.assign({}, a, { a: !!a.a, t: !!a.t })); continue; }
      o.a = o.a || !!a.a; o.t = o.t || !!a.t;
      if (o.yo !== true && (a.yo === true || (a.yo === false && (o.yo === null || o.yo === undefined)))) { o.yo = a.yo; o.yg = a.yg; }
      o.pt = Math.max(o.pt || 0, a.pt || 0);
      if ((a.ts || 0) > (o.ts || 0)) o.ts = a.ts;
    }
    return Array.from(m.values()).sort((x, y) => (x.ts || 0) - (y.ts || 0));
  }

  /* Per groep (genre, decennium, ...) de score van de samengevoegde antwoorden; ook hoeveel van de groep nog niet gespeeld is. */
  function groupStats(merged, songs, keyOf) {
    const g = new Map(), byP = new Map(merged.map((a) => [a.p, a]));
    for (const s of songs) {
      const k = keyOf(s); if (k === null || k === undefined || k === '') continue;
      const o = g.get(k) || { key: k, total: 0, n: 0, artist: 0, title: 0, both: 0, none: 0 };
      o.total++;
      const a = byP.get(s.p);
      if (a) { o.n++; o[outcome(a.a, a.t)]++; }
      g.set(k, o);
    }
    return Array.from(g.values()).map((o) => Object.assign(o, { open: o.total - o.n, bothPct: pct(o.both, o.n), covPct: pct(o.n, o.total) }));
  }

  const GROUP_COLORS = ['both', 'artist', 'title', 'none'];
  /* HTML-staafjes. off = verborgen uitkomsten ('open' = nog niet gespeeld).
     mode: 'share' (aandeel van gespeeld), 'count' (aantallen), 'cover' (aandeel van alle nummers in de groep, incl. niet gespeeld).
     sort: 'weak' (laagste aandeel 'beide goed' eerst), 'size' (grootste eerst), 'label'. */
  function groupBarsHtml(groups, opts) {
    opts = opts || {};
    const off = opts.off || new Set(), mode = opts.mode || 'share', minN = opts.minN || 5;
    const kinds = GROUP_COLORS.filter((k) => !off.has(k)).concat(mode === 'cover' && !off.has('open') ? ['open'] : []);
    let rows = groups.filter((o) => (mode === 'cover' ? o.total : o.n) > 0);
    const seg = (o, k) => k === 'open' ? o.open : o[k];
    const shown = (o) => kinds.reduce((n, k) => n + seg(o, k), 0);
    if (opts.sort === 'size') rows.sort((a, b) => b.total - a.total);
    else if (opts.sort === 'label') rows.sort((a, b) => String(a.key).localeCompare(String(b.key), 'nl', { numeric: true }));
    else rows.sort((a, b) => ((a.n >= minN) === (b.n >= minN) ? a.bothPct - b.bothPct || b.n - a.n : (a.n >= minN ? -1 : 1)));
    const maxCount = Math.max(1, ...rows.map(shown));
    return rows.map((o) => {
      const denom = mode === 'count' ? maxCount : mode === 'cover' ? (o.total || 1) : (shown(o) || 1);
      const bars = kinds.map((k) => {
        const v = seg(o, k); if (!v) return '';
        const w = 100 * v / denom;
        const share = mode === 'count' ? v : Math.round(100 * v / denom) + '%';
        return '<i class="gs gs-' + k + '" style="width:' + w.toFixed(2) + '%" title="' + esc(OUTCOME_LABEL[k] || 'Niet gespeeld') + ': ' + v + ' van ' + (mode === 'cover' ? o.total : o.n) + '">' + (w >= 11 ? share : '') + '</i>';
      }).join('');
      const thin = o.n < minN ? ' <em title="weinig data">⚠︎</em>' : '';
      const todo = o.total - o.both;
      const prac = opts.kind && todo ? '<button type="button" class="ghost small prac" data-prac="' + esc(opts.kind) + '" data-key="' + esc(o.key) + '" title="Oefen de nummers die het team niet of fout heeft">Oefen ' + todo + '</button>' : '';
      const who = opts.claims && opts.kind ? opts.claims[opts.kind + ':' + o.key] : '';
      const tag = who ? '<span class="claimtag" title="' + esc(who) + ' is bezig met deze lijst">' + esc(who) + ' bezig</span>' : '';
      return '<div class="grow' + (who ? ' claimed' : '') + '">' + tag + '<div class="gl"><span>' + esc(o.key) + thin + ' <small>' + o.n + '/' + o.total + '</small></span>' + prac + '</div><div class="gbar">' + bars + '</div></div>';
    }).join('');
  }

  /* ---------- team: kennis per speler en teamsamenstelling ---------- */
  // Per nummer (index = positie p) één getal: 1 = artiest ooit goed, 2 = titel ooit goed, 4 = ooit gespeeld.
  const KA = 1, KT = 2, KP = 4;
  function knownFrom(answers, maxP) {
    const k = new Uint8Array(maxP + 1);
    for (const a of answers || []) { const p = Number(a.p); if (p >= 1 && p <= maxP) k[p] |= KP | (a.a ? KA : 0) | (a.t ? KT : 0); }
    return k;
  }
  function knownEncode(k) { let s = ''; for (let p = 1; p < k.length; p++) s += String.fromCharCode(48 + k[p]); return s; }
  function knownDecode(str, maxP) {
    const k = new Uint8Array(maxP + 1);
    for (let p = 1; p <= maxP && p <= str.length; p++) { const v = str.charCodeAt(p - 1) - 48; k[p] = v >= 0 && v <= 7 ? v : 0; }
    return k;
  }
  function knownUnion(list, maxP) {
    const k = new Uint8Array(maxP + 1);
    for (const x of list) for (let p = 1; p <= maxP; p++) k[p] |= x[p];
    return k;
  }
  function knownCount(k, songs) {
    let a = 0, t = 0, c = 0, pl = 0;
    for (const s of songs) { const v = k[s.p]; if (v & KA) a++; if (v & KT) t++; if ((v & 3) === 3) c++; if (v & KP) pl++; }
    const n = songs.length;
    return { n: n, artist: a, title: t, complete: c, played: pl, items: a + t, pct: n ? 100 * (a + t) / (2 * n) : 0, pctA: pct(a, n), pctT: pct(t, n) };
  }
  /* ---------- moeilijkheidsmodel ---------- */
  // Elk onderdeel (artiest of titel van een nummer) heeft een moeilijkheid, elke speler een vaardigheid:
  // kans dat speler p onderdeel i kent = sigmoid(mu + vaardigheid(p) - moeilijkheid(i)). Beide worden met een lichte
  // "trek naar het gemiddelde" geschat (weinig data = dicht bij gemiddeld).
  const sig = (z) => 1 / (1 + Math.exp(-z));
  function buildX(players, songs) {
    const I = 2 * songs.length;
    return players.map((pl) => {
      const x = new Int8Array(I).fill(-1);
      songs.forEach((s, j) => { const v = pl.known[s.p]; if (v & KP) { x[2 * j] = v & KA ? 1 : 0; x[2 * j + 1] = v & KT ? 1 : 0; } });
      return x;
    });
  }
  function fitX(X, I) {
    const P = X.length, th = new Float64Array(P), b = new Float64Array(I), VT = 2.25, VB = 2.25;
    let mu = 0;
    for (let it = 0; it < 40; it++) {
      for (let p = 0; p < P; p++) {
        let g = -th[p] / VT, h = 1 / VT; const x = X[p];
        for (let i = 0; i < I; i++) if (x[i] >= 0) { const q = sig(mu + th[p] - b[i]); g += x[i] - q; h += q * (1 - q); }
        th[p] += Math.max(-1, Math.min(1, g / h));
      }
      for (let i = 0; i < I; i++) {
        let g = -b[i] / VB, h = 1 / VB;
        for (let p = 0; p < P; p++) { const xv = X[p][i]; if (xv >= 0) { const q = sig(mu + th[p] - b[i]); g += q - xv; h += q * (1 - q); } }
        b[i] += Math.max(-1, Math.min(1, g / h));
      }
      let g = 0, h = 1e-9;
      for (let p = 0; p < P; p++) for (let i = 0; i < I; i++) if (X[p][i] >= 0) { const q = sig(mu + th[p] - b[i]); g += X[p][i] - q; h += q * (1 - q); }
      mu += g / h;
    }
    return { th: th, b: b, mu: mu };
  }
  // players: [{id, name, known}] → model; Q[p][i] = 1/0 als getoetst, anders de voorspelde kans
  function modelFit(players, songs) {
    const I = 2 * songs.length, X = buildX(players, songs), m = fitX(X, I);
    const idx = {}, tested = [], Q = players.map((pl, p) => {
      idx[pl.id] = p; let t = 0;
      const q = new Float64Array(I);
      for (let i = 0; i < I; i++) { if (X[p][i] >= 0) { q[i] = X[p][i]; t++; } else q[i] = sig(m.mu + m.th[p] - m.b[i]); }
      tested.push(t); return q;
    });
    return { players: players, idx: idx, I: I, n: songs.length, Q: Q, tested: tested, th: m.th, b: m.b, mu: m.mu };
  }
  function stepFrom(fit, miss, q) {
    let sA = 0, sT = 0; const nm = new Float64Array(fit.I);
    for (let i = 0; i < fit.I; i++) { nm[i] = miss[i] * (1 - q[i]); if (i % 2 === 0) sA += 1 - nm[i]; else sT += 1 - nm[i]; }
    const n = fit.n;
    return { miss: nm, covA: sA / n, covT: sT / n, cov: (sA + sT) / (2 * n) };
  }
  const restOf = (a, b) => (a >= 1 ? 0 : (b - a) / (1 - a));
  /* Stappen voor teamleden in volgorde: verwachte dekking, en hoeveel van de rest de speler erbij dekt. */
  function modelSteps(fit, ids) {
    let miss = new Float64Array(fit.I).fill(1), prev = { cov: 0, covA: 0, covT: 0 };
    return ids.map((id) => {
      const p = fit.idx[id], st = stepFrom(fit, miss, fit.Q[p]);
      const out = { id: id, cov: st.cov, covA: st.covA, covT: st.covT, rest: restOf(prev.cov, st.cov), restA: restOf(prev.covA, st.covA), restT: restOf(prev.covT, st.covT), tested: fit.tested[p] };
      miss = st.miss; prev = st; return out;
    });
  }
  function modelRank(fit, memberIds, candIds) {
    const base = modelSteps(fit, memberIds);
    let miss = new Float64Array(fit.I).fill(1);
    for (const id of memberIds) miss = stepFrom(fit, miss, fit.Q[fit.idx[id]]).miss;
    const prev = base.length ? base[base.length - 1] : { cov: 0, covA: 0, covT: 0 };
    return candIds.map((id) => {
      const p = fit.idx[id], st = stepFrom(fit, miss, fit.Q[p]);
      return { id: id, name: fit.players[p].name, cov: st.cov, rest: restOf(prev.cov, st.cov), restA: restOf(prev.covA, st.covA), restT: restOf(prev.covT, st.covT), tested: fit.tested[p] };
    }).sort((x, y) => y.rest - x.rest || y.tested - x.tested || String(x.name).localeCompare(String(y.name), 'nl'));
  }
  /* Voorstel: telkens de speler die het grootste deel van de rest erbij dekt (hoogste percentage van wat nog ontbreekt). */
  function modelAuto(fit, size, minTested) {
    const sel = [];
    while (sel.length < size) {
      const left = fit.players.map((p) => p.id).filter((id) => sel.indexOf(id) < 0);
      let r = modelRank(fit, sel, left);
      const ok = r.filter((x) => x.tested >= (minTested || 0));
      if (ok.length) r = ok; else if (sel.length) break;
      if (!r.length) break;
      sel.push(r[0].id);
    }
    return sel;
  }
  /* Controle: 20% van de antwoorden achterhouden, model opnieuw schatten en die antwoorden voorspellen.
     Vergelijking met een eenvoudig model (alleen het eigen percentage van de speler, zonder moeilijkheid). */
  function modelBacktest(players, songs, seed) {
    let a = (seed || 12345) >>> 0;
    const rnd = () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    const X = buildX(players, songs), I = 2 * songs.length, held = [];
    X.forEach((x, p) => { let tot = 0; for (let i = 0; i < I; i++) if (x[i] >= 0) tot++; if (tot < 20) return;
      for (let i = 0; i < I; i++) if (x[i] >= 0 && rnd() < 0.2) held.push([p, i, x[i]]); });
    if (held.length < 30) return null;
    const Y = X.map((x) => Int8Array.from(x));
    held.forEach(([p, i]) => { Y[p][i] = -1; });
    const m = fitX(Y, I), own = Y.map((y) => { let t = 0, k = 0; for (let i = 0; i < I; i++) if (y[i] >= 0) { t++; k += y[i]; } return t ? Math.min(0.98, Math.max(0.02, k / t)) : 0.5; });
    let bm = 0, bb = 0, pm = 0, ac = 0;
    for (const [p, i, x] of held) { const q = sig(m.mu + m.th[p] - m.b[i]); bm += (q - x) ** 2; bb += (own[p] - x) ** 2; pm += q; ac += x; }
    const n = held.length;
    return { n: n, predicted: pm / n, actual: ac / n, brierModel: bm / n, brierBase: bb / n };
  }

  /* ---------- The Chain: het laatste woord van een titel is het eerste woord van de volgende ---------- */
  function chainTokens(title) {
    return String(title).replace(/\(.*?\)|\[.*?\]/g, ' ').replace(/\s[-–—]\s.*$/, ' ').split(/\s+/)
      .map((w) => w.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, ''))
      .map((raw) => ({ raw: raw, key: raw.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '') }))
      .filter((x) => x.key);
  }
  function chainFrom(g, start, target, rnd) {
    const path = [start], used = new Set(path); let budget = 20000;
    const shuffled = (a) => a.map((x) => [rnd(), x]).sort((x, y) => x[0] - y[0]).map((x) => x[1]);
    function dfs() {
      if (path.length >= target) return true;
      if (--budget < 0) return false;
      for (const q of shuffled((g.next.get(path[path.length - 1]) || []).filter((x) => !used.has(x)))) {
        path.push(q); used.add(q);
        if (dfs()) return true;
        path.pop(); used.delete(q);
      }
      return false;
    }
    return dfs() ? path.slice() : null;
  }
  function chainGraph(songs) {
    const tok = new Map(), first = new Map(), next = new Map();
    songs.forEach((s) => {
      const t = chainTokens(s.t); if (!t.length) return;
      tok.set(s.p, t); if (!first.has(t[0].key)) first.set(t[0].key, []); first.get(t[0].key).push(s.p);
    });
    tok.forEach((t, p) => next.set(p, (first.get(t[t.length - 1].key) || []).filter((q) => q !== p)));
    const g = { tok: tok, next: next, starts: [] };
    tok.forEach((t, p) => { if (chainFrom(g, p, 5, Math.random)) g.starts.push(p); });   // alleen beginpunten met een keten van minstens 5
    return g;
  }
  /* Maakt op het moment van starten een nieuwe keten (5 tot 7 nummers). recent = Map positie -> aantal keer gebruikt in recente ketens:
     van een aantal kandidaat-ketens wint die met de minste overlap, zodat je niet steeds dezelfde nummers krijgt. */
  function chainMake(g, recent, rnd) {
    rnd = rnd || Math.random; recent = recent || new Map();
    const lens = [5, 5, 6, 6, 7]; let best = null, bestScore = Infinity;
    if (!g.starts.length) return null;
    for (let i = 0; i < 80; i++) {
      const s = g.starts[Math.floor(rnd() * g.starts.length)];
      const c = chainFrom(g, s, lens[Math.floor(rnd() * lens.length)], rnd) || chainFrom(g, s, 5, rnd);
      if (!c) continue;
      const score = c.reduce((n, p) => n + (recent.get(p) || 0), 0) + rnd() * 0.5;
      if (score < bestScore) { bestScore = score; best = c; }
    }
    return best;
  }
  const chainWord = (title, which) => { const t = chainTokens(title); return t.length ? t[which === 'first' ? 0 : t.length - 1].raw : ''; };

  /* ---------- Meerkeuze: opties voor artiest, titel en jaar ----------
     Afleiders komen uit vergelijkbare nummers: zelfde genre, dichtbij in jaar, zelfde type zang (g) en vergelijkbare bekendheid (positie). */

  /* ---------- Taal van een titel (woordlijsten; null = niet te bepalen) ---------- */
  const LW = {
    nl: 'de het een ik jij jou jouw mijn wij jullie niet geen nooit altijd wat waar maar dat ook nog zo hoe dan toch wel naar bij voor van met aan uit liefde leven hart dag alles weer samen mooi zon regen vrouw kleine ga kom heb ben bent zijn wordt laat blijf weet zal wil gaat komt heeft zou ons onze hou houd dromen droom vannacht vandaag morgen gisteren lieve mensen wereld oog ogen thuis zonder tussen tegen omdat want als ze hij wie nu lang bang jong oud nieuw groot lief nacht blauw rood zwart wit zomer winter lente herfst huis straat stad land zee boven onder achter naast hier daar weg terug opnieuw heel veel meer mee oude oud nieuwe grote dochter dochters vader moeder zoon broer zus vriend vrienden vriendin sterren sterrenstof dorp regenboog verlangen gevoel verdriet pijn tranen lachen huilen zingen dansen spelen zoeken vinden geven nemen maken doen zeg zie ziet kijk hoor luister denk voel loop leef sta zit lig ja nee hoi doei goedemorgen avond ochtend middag week jaar tijd eeuwig zeker misschien bijna alleen dichtbij ver vol leeg stil zacht warm koud snel langzaam waarheid lichtje branden afscheid nemen bestemming wind'.split(' '),
    en: 'the you your youre i im ill ive my we love baby girl boy dont cant wont aint it its is of to and on all no not with for just like one time night heart man woman want need got get go be will can never always down up tonight world life feel know say see run dance dancing rock roll song music dream dreams day way home back again away out into from when where what why how who this that there here they them he she him her us our his baby oh yeah hey fire rain sun moon sky eyes eye blue red black white gold summer winter river road city town street king queen god hell heaven lonely alone tonight forever together best good bad little big long old new young free crazy wild sweet'.split(' '),
    de: 'deutschland ich du nicht und der die das ein eine mein dein liebe mich dich ist wir sie was wenn auch nacht mir dir ihr er es von mit für auf aus bei nach über unter zwischen immer nie wieder heute morgen leben herz welt traum träume stadt'.split(' '),
    fr: 'je tu le la les des du un une mon ma pas ne est que qui pour avec dans sur amour moi toi nous vous plus ça ce cette mes tes ses où et au aux sans sous vie coeur nuit jour toujours jamais encore tout tous'.split(' '),
    es: 'el los las una mi yo te por con para que amor corazón vida quiero contigo bailando noche día siempre nunca todo esta este eso del al más como cuando donde'.split(' ')
  };
  const LS = {}; Object.keys(LW).forEach((k) => { LS[k] = new Set(LW[k]); });
  function langOf(title) {
    const words = String(title).replace(/\(.*?\)|\[.*?\]/g, ' ').toLowerCase().replace(/[’']/g, '').split(/[^a-zà-ÿœ]+/).filter(Boolean);
    const sc = { nl: 0, en: 0, de: 0, fr: 0, es: 0 };
    words.forEach((w) => { for (const k in LS) if (LS[k].has(w)) sc[k] += 1; });
    if (/ij|ë/.test(title.toLowerCase())) sc.nl += 0.5;
    if (/[éèêçœ]/.test(title.toLowerCase())) sc.fr += 1;
    if (/[ßäöü]/.test(title.toLowerCase())) sc.de += 1;
    if (/[ñ¿¡]/.test(title.toLowerCase())) sc.es += 1;
    const r = Object.keys(sc).sort((x, y) => sc[y] - sc[x]);
    return sc[r[0]] > 0 && sc[r[0]] > sc[r[1]] ? r[0] : null;
  }
  // Taal per nummer: woordlijsten, daarna een taalmodel (letterdelen) dat op de herkende titels van deze lijst is getraind, daarna de andere nummers van dezelfde artiest en tot slot de artiestnaam
  const langCache = new WeakMap();
  const lwords = (t) => String(t).replace(/\(.*?\)|\[.*?\]/g, ' ').toLowerCase().replace(/[’']/g, '').split(/[^a-zà-ÿœ]+/).filter((w) => w.length > 1);
  const lgrams = (w) => { const x = '^' + w + '$', o = []; for (let n = 2; n <= 4; n++) for (let i = 0; i + n <= x.length; i++) o.push(x.slice(i, i + n)); return o; };
  function songLangs(songs) {
    if (langCache.has(songs)) return langCache.get(songs);
    const normA = (x) => String(x).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
    const mainA = (a) => normA(String(a).split(/\s*(?:&|,|\bfeaturing\b|\bfeat\b\.?|\bft\b\.?|\bvs\b\.?|\+)\s*/i)[0] || a);
    const own = new Map(), m = { nl: {}, en: {} }, tot = { nl: 0, en: 0 };
    songs.forEach((t) => {
      const l = langOf(t.t); own.set(t.p, l);
      if (l === 'nl' || l === 'en') lwords(t.t).forEach((w) => lgrams(w).forEach((g) => { m[l][g] = (m[l][g] || 0) + 1; tot[l]++; }));
    });
    const nb = (t) => {   // > 0: Nederlands, < 0: Engels; per woord gemiddeld
      let sc = 0; const ws = lwords(t);
      ws.forEach((w) => lgrams(w).forEach((g) => { sc += Math.log(((m.nl[g] || 0) + .5) / (tot.nl + 10000) / (((m.en[g] || 0) + .5) / (tot.en + 10000))); }));
      return sc / Math.max(1, ws.length);
    };
    songs.forEach((t) => {   // onbekende titels: alleen bij een duidelijk en voldoende lang woord
      if (own.get(t.p)) return;
      if (lwords(t.t).join('').length >= 7) { const sc = nb(t.t); if (sc >= 20) own.set(t.p, 'nl'); else if (sc <= -20) own.set(t.p, 'en'); }
    });
    const perArtist = new Map(), add = (k, l) => { const c = perArtist.get(k) || {}; c[l] = (c[l] || 0) + 1; perArtist.set(k, c); };
    songs.forEach((t) => { const l = own.get(t.p); if (l) { add(normA(t.a), l); if (mainA(t.a) !== normA(t.a)) add(mainA(t.a), l); } });
    const pick = (c) => { if (!c) return null; const r = Object.keys(c).sort((x, y) => c[y] - c[x]); return r.length > 1 && c[r[0]] === c[r[1]] ? null : r[0]; };
    const nameLang = (a) => (langOf(a) === 'nl' ? 'nl' : null);   // "De Jeugd Van Tegenwoordig", "Klein Orkest"
    const artistLang = (a) => pick(perArtist.get(normA(a))) || pick(perArtist.get(mainA(a))) || nameLang(a);
    const res = { of: (t) => own.get(t.p) || artistLang(t.a), artist: artistLang };
    langCache.set(songs, res); return res;
  }

  // Kiest tot 4 titels uit een lijst nummers van één artiest. Bij de goede artiest staat het goede nummer erbij;
  // bij een andere artiest komt nooit (een variant van) het goede nummer voor.
  function mcPick(pool, song, isRight, rnd, lang) {
    rnd = rnd || Math.random;
    const norm = (x) => String(x).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '') || String(x).toLowerCase().trim();
    const ck = norm(song.t), seen = new Set([ck]), out = isRight ? [song.t] : [];
    const clash = (k) => k === ck || (k.length >= 6 && ck.length >= 6 && (k.includes(ck) || ck.includes(k)));
    const cand = pool.filter((t) => { const k = norm(t); if (!k || clash(k)) return false; const l = lang && langOf(t); return !(l && l !== lang); });   // alleen titels in dezelfde taal als het nummer
    for (let i = cand.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [cand[i], cand[j]] = [cand[j], cand[i]]; }
    for (const t of cand) { if (out.length >= 4) break; const k = norm(t); if (!seen.has(k)) { seen.add(k); out.push(t); } }
    for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; }
    return out;
  }
  function mcOptions(songs, song, rnd) {
    rnd = rnd || Math.random;
    const norm = (x) => String(x).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
    const L = songLangs(songs), sl = L.of(song), alang = (t) => L.artist(t.a) || L.of(t);
    const sim = (t) => (t.gn && t.gn === song.gn ? 3 : 0) + Math.max(0, 3 - Math.abs(t.y - song.y) / 4) + (t.g === song.g ? 1 : 0)
      + 1.5 * (1 - Math.min(1, Math.abs(t.p - song.p) / 600)) + (sl && alang(t) === sl ? 2 : 0) + rnd() * 1.5;
    const ranked = songs.filter((t) => t.p !== song.p && !(sl && alang(t) && alang(t) !== sl)).map((t) => [sim(t), t]).sort((x, y) => y[0] - x[0]).map((x) => x[1]);
    const shuf = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
    const byArtist = new Map(); songs.forEach((t) => { const k = norm(t.a); if (!byArtist.has(k)) byArtist.set(k, []); byArtist.get(k).push(t); });
    const cnt = (a) => Math.min(4, (byArtist.get(norm(a)) || []).length);
    // afleider-artiesten: liefst met een vergelijkbaar aantal nummers in de lijst, zodat de titellijst niets verraadt
    const seenA = new Set([norm(song.a)]), same = [], other = [];
    for (const t of ranked) { const k = norm(t.a); if (!k || seenA.has(k)) continue; seenA.add(k); (cnt(t.a) === cnt(song.a) ? same : other).push(t.a); }
    const artists = shuf([song.a].concat(same.concat(other).slice(0, 3)));
    // nummers van elke artiest uit de Top 2000 (aangevuld met een online lijst van die artiest in de app)
    const ownFor = {};
    artists.forEach((art) => { ownFor[art] = (byArtist.get(norm(art)) || []).filter((t) => t.p !== song.p).map((t) => t.t); });
    const years = new Set([song.y]);
    for (const t of ranked) { if (years.size >= 4) break; if (Math.abs(t.y - song.y) <= 8) years.add(t.y); }
    for (let d = 1; years.size < 4; d++) { years.add(song.y + d); if (years.size < 4) years.add(song.y - d); }
    return { artists: artists, ownFor: ownFor, lang: sl, years: Array.from(years).sort((x, y) => x - y) };
  }

  return {
    mcOptions: mcOptions, mcPick: mcPick, langOf: langOf, songLangs: songLangs, chainTokens: chainTokens, chainGraph: chainGraph, chainMake: chainMake, chainWord: chainWord,
    knownFrom: knownFrom, knownEncode: knownEncode, knownDecode: knownDecode, knownUnion: knownUnion, knownCount: knownCount, modelFit: modelFit, modelSteps: modelSteps, modelRank: modelRank, modelAuto: modelAuto, modelBacktest: modelBacktest,
    mergeBest: mergeBest, groupStats: groupStats, groupBarsHtml: groupBarsHtml,
    relativeByYear: relativeByYear, relativePlotSvg: relativePlotSvg,
    OUTCOME_LABEL: OUTCOME_LABEL, outcome: outcome, decadeOf: decadeOf, pct: pct, summarize: summarize,
    options: options, filterSongs: filterSongs, roundLabel: roundLabel, yearRange: yearRange,
    layoutPlot: layoutPlot, plotSvg: plotSvg, decadeYearStats: decadeYearStats, esc: esc, weakSets: weakSets
  };
});
