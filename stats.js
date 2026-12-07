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
      return '<div class="grow"><div class="gl"><span>' + esc(o.key) + thin + ' <small>' + o.n + '/' + o.total + '</small></span>' + prac + '</div><div class="gbar">' + bars + '</div></div>';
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
  /* Hoe scoort cand op de "rest": alle onderdelen (artiest of titel van een nummer) die het team nog niet kent?
     Het percentage telt alleen onderdelen waarop cand getoetst is (gespeeld) en wordt daarna doorgetrokken naar de hele rest. */
  const SHRINK_K = 5;   // gewicht van het eigen totaalpercentage bij een kleine steekproef
  function rateOf(team, cand, songs, k) {
    k = k === undefined ? SHRINK_K : k;
    let rem = 0, tA = 0, oA = 0, tT = 0, oT = 0, ownT = 0, ownOk = 0;
    for (const s of songs) {
      const tv = team[s.p], cv = cand[s.p];
      if (cv & KP) { ownT += 2; ownOk += ((cv & KA) ? 1 : 0) + ((cv & KT) ? 1 : 0); }
      if (!(tv & KA)) { rem++; if (cv & KP) { tA++; if (cv & KA) oA++; } }
      if (!(tv & KT)) { rem++; if (cv & KP) { tT++; if (cv & KT) oT++; } }
    }
    const tested = tA + tT, ok = oA + oT;
    const own = ownT ? ownOk / ownT : 0, raw = tested ? ok / tested : 0;
    // Kleine steekproef: trek het percentage terug naar het eigen totaalpercentage van de speler (bij een grote steekproef weegt de steekproef zwaarder)
    const rate = tested ? (ok + k * own) / (tested + k) : 0;
    return { rem: rem, tested: tested, ok: ok, raw: raw, rate: rate, rateA: tA ? oA / tA : 0, rateT: tT ? oT / tT : 0, testedA: tA, testedT: tT };
  }
  // players: [{id, name, known}]; hoogste percentage op de rest eerst, bij gelijke stand de grootste steekproef, dan naam.
  function rankCandidates(team, players, songs) {
    return players.map((p) => Object.assign({ player: p }, rateOf(team, p.known, songs)))
      .sort((x, y) => y.rate - x.rate || y.tested - x.tested || String(x.player.name).localeCompare(String(y.player.name), 'nl'));
  }
  /* Geschatte dekking van het team op de hele lijst: elke speler dekt zijn percentage van wat het team nog mist. */
  function teamSteps(members, songs, maxP) {
    let team = new Uint8Array(maxP + 1), cov = 0;
    return members.map((pl) => {
      const r = rateOf(team, pl.known, songs), add = (1 - cov) * r.rate;
      cov += add; team = knownUnion([team, pl.known], maxP);
      return { player: pl, r: r, add: add, cov: cov };
    });
  }
  /* Voorstel: telkens de speler met het hoogste percentage op de rest, mits minstens minTested onderdelen getoetst. */
  function autoPlan(players, songs, size, minTested, maxP) {
    const sel = []; let team = new Uint8Array(maxP + 1);
    while (sel.length < size) {
      let r = rankCandidates(team, players.filter((p) => sel.indexOf(p.id) < 0), songs);
      const ok = r.filter((x) => x.tested >= (minTested || 0));
      if (ok.length) r = ok; else if (sel.length) break;
      if (!r.length) break;
      sel.push(r[0].player.id); team = knownUnion([team, r[0].player.known], maxP);
    }
    return sel;
  }

  return {
    knownFrom: knownFrom, knownEncode: knownEncode, knownDecode: knownDecode, knownUnion: knownUnion, knownCount: knownCount, rateOf: rateOf, SHRINK_K: SHRINK_K, teamSteps: teamSteps, rankCandidates: rankCandidates, autoPlan: autoPlan,
    mergeBest: mergeBest, groupStats: groupStats, groupBarsHtml: groupBarsHtml,
    relativeByYear: relativeByYear, relativePlotSvg: relativePlotSvg,
    OUTCOME_LABEL: OUTCOME_LABEL, outcome: outcome, decadeOf: decadeOf, pct: pct, summarize: summarize,
    options: options, filterSongs: filterSongs, roundLabel: roundLabel, yearRange: yearRange,
    layoutPlot: layoutPlot, plotSvg: plotSvg, decadeYearStats: decadeYearStats, esc: esc, weakSets: weakSets
  };
});
