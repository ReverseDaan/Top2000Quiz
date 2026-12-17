(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const M = window.Matching, S = window.Stats;
  const SILENT = 'data:audio/wav;base64,UklGRrQBAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YZABAACAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICA';

  /* ---------- opslag ---------- */
  const store = {
    get(k, d) { try { const v = localStorage.getItem('t2k2.' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem('t2k2.' + k, JSON.stringify(v)); } catch (e) { /* negeren */ } }
  };

  const state = {
    songs: [], byP: new Map(), meta: {},
    settings: Object.assign({ length: 30, year: true, loop: false, mc: false }, store.get('settings', {})),
    answers: store.get('answers', []), rounds: store.get('rounds', []), current: store.get('current', null),
    stateUpdated: store.get('stateUpdated', 0), main: store.get('main', null),
    mode: 'all', values: [], scope: 'round', homeScope: store.get('homeScope', 'total'), resScope: 'round', resultId: null, resultNote: '',
    phase: 'idle', runId: 0, song: null, cover: null, sources: [], switching: false,
    clipStart: 0, clipLen: 30, unlocked: false, lastId: null,
    user: null, sync: null, isAdmin: false
  };
  const audio = $('audio');
  // De 'Alle nummers'-run (state.main) loopt door tot alle nummers geweest zijn; state.current kan ernaar verwijzen.
  function fixRef() {
    if (state.current && state.current.ref === 'main') state.current = state.main || null;
    // Een al lopende 'Alle nummers'-ronde van vóór deze functie wordt de doorlopende run: er gaat niets verloren.
    if (state.current && !state.main && state.current.mode === 'all') state.main = state.current;
  }
  fixRef();
  const curOut = () => (state.current && state.current === state.main ? { ref: 'main' } : state.current);

  /* ---------- thema ---------- */
  /* ---------- Matrix: vallende code (rustig, pauzeert op de achtergrond, niet bij verminderde beweging) ---------- */
  const rainState = { on: false, timer: 0, cols: [] };
  function rain(on) {
    const cv = $('rain'); if (!cv) return;
    const still = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    rainState.on = on && !still;
    clearInterval(rainState.timer); rainState.timer = 0;
    const ctx = cv.getContext('2d'), FS = 16, CH = 'ｱｲｳｴｵｶｷｸｹｺｻｼｽｾｿﾀﾁﾂﾃﾄﾅﾆﾇﾈﾉ0123456789';
    cv.width = innerWidth; cv.height = innerHeight;
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, cv.width, cv.height);
    if (!rainState.on) return;
    rainState.cols = Array.from({ length: Math.ceil(cv.width / FS) }, () => Math.random() * cv.height / FS);
    rainState.timer = setInterval(() => {
      if (document.hidden) return;
      ctx.fillStyle = 'rgba(0, 0, 0, .09)'; ctx.fillRect(0, 0, cv.width, cv.height);
      ctx.font = FS + 'px monospace';
      rainState.cols.forEach((y, i) => {
        const ch = CH[Math.floor(Math.random() * CH.length)];
        ctx.fillStyle = '#9dffb5'; ctx.fillText(ch, i * FS, y * FS);
        ctx.fillStyle = '#00ff41'; ctx.fillText(CH[Math.floor(Math.random() * CH.length)], i * FS, (y - 1) * FS);
        rainState.cols[i] = y * FS > cv.height && Math.random() > .975 ? 0 : y + 1;
      });
    }, 70);
  }
  window.addEventListener('resize', () => { if (rainState.on) rain(true); });

  function applyTheme(t) {
    t = { warm: 'matrix', fresh: 'avatar' }[t] || t;   // oude namen van deze stijlen
    store.set('theme', t);
    document.querySelectorAll('#themeMenu button').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.theme === t)));
    look(t);
  }
  function look(t) {   // alleen het uiterlijk; 'pubquiz' hoort bij de muziekquiz en is geen keuze in het menu
    document.documentElement.dataset.theme = t;
    const bg = getComputedStyle(document.documentElement).getPropertyValue('--bg').trim();
    const meta = document.querySelector('meta[name=theme-color]');
    if (meta && bg) meta.setAttribute('content', bg);
    rain(t === 'matrix');
  }
  function setMenu(open) { $('themeMenu').hidden = !open; $('themeBtn').setAttribute('aria-expanded', String(open)); }
  $('themeBtn').addEventListener('click', (e) => { e.stopPropagation(); setMenu($('themeMenu').hidden); });
  $('themeMenu').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-theme]');
    if (b) { applyTheme(b.dataset.theme); setMenu(false); }
  });
  document.addEventListener('click', (e) => { if (!e.target.closest('.theme-fab')) setMenu(false); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') setMenu(false); });
  applyTheme(store.get('theme', 'matrix'));

  /* ---------- bewaren + sync ---------- */
  const maxPos = () => state.songs.reduce((m, s) => Math.max(m, s.p), 0);
  const knownStr = () => S.knownEncode(S.knownFrom(state.answers, maxPos()));
  let pushTimer = null;
  function persistAnswers() { store.set('answers', state.answers); }
  function touchState() {
    state.stateUpdated = Date.now();
    store.set('settings', state.settings); store.set('rounds', state.rounds);
    store.set('current', curOut()); store.set('main', state.main); store.set('stateUpdated', state.stateUpdated);
    if (state.sync && state.user) {
      clearTimeout(pushTimer);
      pushTimer = setTimeout(() => {
        state.sync.pushState({ settings: state.settings, rounds: state.rounds, current: curOut(), main: state.main || null, stateUpdated: state.stateUpdated, known: knownStr(), profile: { name: state.user.displayName || '', first: firstWord(state.user.email) } }).catch(() => {});
      }, 1500);
    }
  }

  /* ---------- Deezer / iTunes via JSONP (geen CORS-gedoe) ---------- */
  function jsonp(url, timeout) {
    return new Promise((resolve, reject) => {
      const cb = 'cb' + Math.random().toString(36).slice(2);
      const s = document.createElement('script');
      const timer = setTimeout(() => { cleanup(); reject(new Error('timeout')); }, timeout || 8000);
      function cleanup() { clearTimeout(timer); delete window[cb]; s.remove(); }
      window[cb] = (data) => { cleanup(); resolve(data); };
      s.onerror = () => { cleanup(); reject(new Error('netwerk')); };
      s.src = url + (url.includes('?') ? '&' : '?') + (url.includes('itunes') ? 'callback=' : 'output=jsonp&callback=') + cb;
      document.head.appendChild(s);
    });
  }
  const BAD_WORDS = /karaoke|tribute|instrumental|cover|made famous|originally performed|8-bit|lullaby/i;
  function rank(song, title, artist, extra) {
    const tt = M.similarity(M.norm(song.t), M.norm(title));
    const aa = M.matchArtist(artist, song.a) ? 1 : M.similarity(M.norm(song.a), M.norm(artist));
    let score = tt + aa;
    if (BAD_WORDS.test(extra) && !BAD_WORDS.test(song.t)) score -= 0.6;
    return { score: score, tt: tt, aa: aa };
  }
  const cleanTitle = (t) => t.replace(/\(.*?\)|\[.*?\]/g, '').replace(/\s-\s.*$/, '').trim();

  async function deezerById(song) {
    const r = await jsonp('https://api.deezer.com/track/' + song.d);
    if (!r || r.error || !r.preview) return null;
    return { url: r.preview, cover: r.album && (r.album.cover_medium || r.album.cover) };
  }
  async function deezerSearch(song) {
    const first = song.a.split(/\s*(?:&|,|\/|\+|\bfeaturing\b|\bfeat\b\.?|\bft\b\.?|\bvs\b\.?)\s*/i)[0] || song.a;
    const queries = ['artist:"' + song.a + '" track:"' + cleanTitle(song.t) + '"'];
    if (first !== song.a) queries.push('artist:"' + first + '" track:"' + cleanTitle(song.t) + '"');
    queries.push(song.a + ' ' + cleanTitle(song.t));
    let best = null;
    for (const q of queries) {
      let res;
      try { res = await jsonp('https://api.deezer.com/search?limit=15&q=' + encodeURIComponent(q)); } catch (e) { continue; }
      for (const r of (res && res.data) || []) {
        if (!r.preview) continue;
        const sc = rank(song, r.title_short || r.title, r.artist && r.artist.name, r.title + ' ' + (r.album ? r.album.title : ''));
        if (sc.tt < 0.6 || sc.aa < 0.5) continue;
        if (!best || sc.score > best.sc.score) best = { sc: sc, url: r.preview, cover: r.album && (r.album.cover_medium || r.album.cover) };
      }
      if (best && best.sc.score >= 1.9) break;
    }
    return best && { url: best.url, cover: best.cover };
  }
  async function itunesSearch(song) {
    const res = await jsonp('https://itunes.apple.com/search?media=music&entity=song&limit=15&term=' + encodeURIComponent(song.a + ' ' + cleanTitle(song.t)));
    let best = null;
    for (const r of (res && res.results) || []) {
      if (!r.previewUrl) continue;
      const sc = rank(song, r.trackName, r.artistName, r.trackName + ' ' + (r.collectionName || ''));
      if (sc.tt < 0.6 || sc.aa < 0.5) continue;
      if (!best || sc.score > best.sc.score) best = { sc: sc, url: r.previewUrl, cover: r.artworkUrl100 };
    }
    return best && { url: best.url, cover: best.cover };
  }

  /* ---------- afspelen ---------- */
  function fmt(t) { t = Math.max(0, Math.floor(t)); return Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0'); }
  function setStatus(t) { $('status').textContent = t; }
  function setPlayIcon() { $('playBtn').textContent = audio.paused ? '▶' : '❚❚'; }

  // iOS/Safari: audio mag pas "vrij" afspelen nadat een tik het element heeft gestart.
  function unlockAudio() {
    if (state.unlocked) return;
    state.unlocked = true;
    audio.src = SILENT;
    const p = audio.play();
    if (p && p.catch) p.catch(() => {});
  }

  function setAudio(url) {
    audio.src = url.replace(/^http:\/\//i, 'https://');
    audio.load();
    state.clipLen = Number(state.settings.length) || 30;
    state.clipStart = state.clipLen < 30 ? Math.random() * (30 - state.clipLen) : 0;
    $('barFill').style.width = '0';
    $('timeLabel').textContent = '0:00';
  }

  async function tryNextSource() {
    if (state.switching) return false;
    state.switching = true;
    try {
      while (state.sources.length) {
        const f = state.sources.shift();
        let r = null;
        try { r = await f(); } catch (e) { r = null; }
        if (r && r.url) { state.cover = state.cover || r.cover; setAudio(r.url); return true; }
      }
      return false;
    } finally { state.switching = false; }
  }

  function startClip() {
    const go = () => {
      try { audio.currentTime = state.clipStart; } catch (e) { /* later opnieuw */ }
      const p = audio.play();
      if (p && p.then) p.then(setPlayIcon).catch(() => { setStatus('Tik op ▶ om te luisteren'); setPlayIcon(); });
    };
    if (audio.readyState >= 1) go(); else audio.addEventListener('loadedmetadata', go, { once: true });
  }

  let chainTimer = null;
  function stopChainTimer() { clearInterval(chainTimer); chainTimer = null; $('checkBtn').textContent = chainRound() ? 'Volgende' : 'Controleer'; }
  function startChainCountdown() {   // 6 seconden na het einde van het fragment gaat de app vanzelf door
    if (chainTimer) return; let n = 6;
    const tick = () => { $('checkBtn').textContent = 'Volgende (' + n + ')'; };
    tick();
    chainTimer = setInterval(() => {
      if (--n <= 0) { stopChainTimer(); if (state.phase === 'guessing') $('guessForm').requestSubmit(); } else tick();
    }, 1000);
  }
  const chainRound = () => !!state.current && state.current.mode === 'chain';
  function togglePlay() {
    if (state.phase !== 'guessing' && state.phase !== 'revealed') return;
    if (chainRound() && state.clipDone) return;   // The Chain: het fragment hoor je maar één keer
    if (audio.paused) {
      if (audio.currentTime >= state.clipStart + state.clipLen - 0.3 || audio.ended) audio.currentTime = state.clipStart;
      const p = audio.play();
      if (p && p.catch) p.catch(() => { setStatus('Afspelen lukt niet: probeer ‘Ander nummer’'); });
    } else audio.pause();
  }

  audio.addEventListener('play', () => { setPlayIcon(); if (state.phase === 'guessing') setStatus('Luister…'); });
  audio.addEventListener('pause', setPlayIcon);
  audio.addEventListener('ended', () => {
    if (state.settings.loop && !chainRound() && (state.phase === 'guessing' || state.phase === 'revealed')) { audio.currentTime = state.clipStart; const p = audio.play(); if (p && p.catch) p.catch(() => {}); return; }
    setPlayIcon(); if (state.phase === 'guessing') { if (chainRound()) { state.clipDone = true; $('playBtn').disabled = true; startChainCountdown(); setStatus('Einde fragment · je kunt het niet opnieuw beluisteren'); } else setStatus('Einde fragment · tik ▶ voor herhalen'); } });
  audio.addEventListener('timeupdate', () => {
    if (state.phase !== 'guessing' && state.phase !== 'revealed') return;
    const el = audio.currentTime - state.clipStart;
    if (el >= state.clipLen && state.settings.loop && !chainRound()) {   // automatisch herhalen
      audio.currentTime = state.clipStart; if (audio.paused) { const p = audio.play(); if (p && p.catch) p.catch(() => {}); } return;
    }
    if (el >= state.clipLen) {
      audio.pause(); audio.currentTime = state.clipStart;
      $('barFill').style.width = '100%'; $('timeLabel').textContent = fmt(state.clipLen);
      if (chainRound()) { state.clipDone = true; $('playBtn').disabled = true; startChainCountdown(); setStatus('Einde fragment · je kunt het niet opnieuw beluisteren'); return; }
      setStatus('Einde fragment · tik ▶ voor herhalen'); return;
    }
    $('barFill').style.width = Math.max(0, Math.min(100, (el / state.clipLen) * 100)) + '%';
    $('timeLabel').textContent = fmt(Math.max(0, el));
  });
  audio.addEventListener('error', async () => {
    if (state.phase !== 'guessing' || audio.src.startsWith('data:')) return;
    setStatus('Bron werkt niet, andere proberen…');
    if (await tryNextSource()) { startClip(); return; }
    setStatus('Geen werkend fragment: kies ‘Ander nummer’');
  });

  /* ---------- weergave: overzicht ---------- */
  const titleOf = (p) => { const s = state.byP.get(p); return s ? s.t : '#' + p; };
  const artistOf = (p) => { const s = state.byP.get(p); return s ? s.a : ''; };

  function rowsHtml(list) {
    return list.map((a) => {
      const cls = S.outcome(a.a, a.t);
      const mine = (a.ag || '–') + ' / ' + (a.tg || '–') + (a.yg ? ' / ' + a.yg : '');
      return '<li><i class="i-' + cls + '"></i><span>' + S.esc(titleOf(a.p)) + ' — ' + S.esc(artistOf(a.p)) + '</span><span class="y">' + a.y + '</span>' +
        '<span class="g">jouw antwoord: ' + S.esc(mine) + '</span></li>';
    }).join('');
  }
  const plotFor = (answers, lastId, total) => '<div class="plot">' + S.plotSvg(answers, S.yearRange(state.songs), {
    lastId: lastId, yearBands: true, sortByColor: !!total, grow: !!total, labelOf: (a) => titleOf(a.p) + ' – ' + artistOf(a.p) + ' (' + a.y + ')'
  }) + '</div>';

  // Per overzicht onthouden we de antwoorden, zodat een tik erop ze in een pop-up kan tonen.
  const ovStore = new Map(); let ovSeq = 0;
  function overviewHtml(answers, opts) {
    opts = opts || {};
    const sum = S.summarize(answers);
    const tiles = ['artist', 'title', 'both', 'none'].map((k) => (opts.tap && sum[k] > 0)
      ? '<button type="button" class="tile tap t-' + k + '" data-outcome="' + k + '"><b>' + sum[k] + '</b><span>' + S.OUTCOME_LABEL[k] + '</span></button>'
      : '<div class="tile t-' + k + '"><b>' + sum[k] + '</b><span>' + S.OUTCOME_LABEL[k] + '</span></div>').join('');
    let html = (opts.noTiles ? '' : '<div class="tiles">' + tiles + '</div>') + (opts.tap && sum.n ? '<div class="hint tap-hint">Tik op een kleur om precies die nummers te oefenen.</div>' : '') +
      '<div class="sumline"><span><b>' + sum.n + '</b> antwoorden</span><span>Artiest <b>' + sum.artistPct + '%</b></span>' +
      '<span>Titel <b>' + sum.titlePct + '%</b></span>' +
      (sum.yearGiven ? '<span>Jaar <b>' + sum.yearOk + '/' + sum.yearGiven + '</b></span>' : '') +
      (sum.points ? '<span><b>' + sum.points + '</b> punten</span>' : '') + '</div>';
    if (!answers.length) return html + '<div class="empty">Nog geen antwoorden. Elk antwoord verschijnt hier als stip op het jaar van het nummer.</div>';
    const key = 'o' + (++ovSeq); ovStore.set(key, answers);
    if (ovStore.size > 24) ovStore.delete(ovStore.keys().next().value);
    html += '<div class="ovtap" data-ov="' + key + '" role="button" tabindex="0" aria-label="Open het volledige scoreoverzicht">' +
      plotFor(answers, opts.lastId, opts.total) + '<div class="hint ov-hint">Tik op het overzicht voor details en filters</div></div>';
    if (opts.noList) return html;
    html += '<ul class="alist">' + rowsHtml(answers.slice(-100).reverse()) + '</ul>';
    if (answers.length > 100) html += '<div class="hint">Laatste 100 van ' + answers.length + ' antwoorden getoond.</div>';
    return html;
  }

  /* ---------- pop-up met scoreoverzicht + filters ---------- */
  const ov = { answers: [], off: new Set(), mode: 'abs' };
  function renderOverviewDlg() {
    const sum = S.summarize(ov.answers);
    const kinds = ['artist', 'title', 'both', 'none'], visible = kinds.filter((k) => !ov.off.has(k));
    const single = visible.length === 1 ? visible[0] : null;
    if (ov.mode === 'rel' && !single) ov.mode = 'abs';   // relatief kan alleen met precies één zichtbare kleur
    $('ovLegend').innerHTML = kinds.map((k) =>
      '<button type="button" class="tile tap t-' + k + (ov.off.has(k) ? ' off' : '') + '" data-f="' + k + '" aria-pressed="' + (!ov.off.has(k)) + '"><b>' + sum[k] + '</b><span>' + S.OUTCOME_LABEL[k] + '</span></button>').join('');
    document.querySelectorAll('#ovMode button').forEach((b) => {
      b.classList.toggle('on', b.dataset.m === ov.mode);
      if (b.dataset.m === 'rel') { b.disabled = !single; b.title = single ? '' : 'Laat eerst maar één kleur zien'; }
    });
    const shown = ov.answers.filter((x) => !ov.off.has(S.outcome(x.a, x.t)));
    $('ovCount').textContent = shown.length + ' van ' + ov.answers.length + ' antwoorden';
    $('ovPlot').innerHTML = !shown.length ? '<div class="empty">Geen antwoorden in deze selectie.</div>'
      : ov.mode === 'rel'
        ? '<div class="plot">' + S.relativePlotSvg(ov.answers, shown, S.yearRange(state.songs), single, { yearBands: true }) + '</div>' +
          '<div class="hint ov-note">' + S.esc(S.OUTCOME_LABEL[single]) + ' per jaar, t.o.v. alle gevraagde nummers uit dat jaar</div>'
        : plotFor(shown, null, true);
  }
  function openOverview(answers) {
    ov.answers = answers; ov.off = new Set(); ov.mode = 'abs';
    renderOverviewDlg();
    const d = $('ovDlg'); if (!d.open) d.showModal();
    d.scrollTop = 0;
  }

  // The Chain-antwoorden tellen niet mee in totaal en score: ze staan alleen bij de ronde zelf (c.ans / rounds[].ans)
  function roundAnswers(id) {
    const c = state.current && state.current.id === id ? state.current : state.rounds.find((r) => r.id === id);
    if (localAns(c)) return c.ans || [];
    const mine = state.answers.filter((a) => a.r === id);
    return c && c.ans && c.ans.length ? mine.concat(c.ans).sort((x, y) => x.ts - y.ts) : mine;   // + meerkeuze-antwoorden (tellen niet mee)
  }
  function renderScore() { $('scoreTotal').textContent = state.answers.reduce((n, a) => n + (a.pt || 0), 0); }
  function renderLive() {
    const c = state.current;
    const list = state.scope === 'all' ? state.answers : (c ? roundAnswers(c.id) : []);
    $('liveOverview').innerHTML = overviewHtml(list, { lastId: state.lastId, total: state.scope === 'all' });
    document.querySelectorAll('#scopeSeg button').forEach((b) => b.classList.toggle('on', b.dataset.scope === state.scope));
    if (c) $('roundCount').textContent = Math.min(c.idx + (state.phase === 'guessing' ? 1 : 0), c.order.length) + ' van ' + c.order.length + ' nummers';
    renderChain();
    { const tn = $('tuvaNote'); tn.hidden = !(state.current && state.current.mode === 'tuva'); tn.textContent = TUVA_NOTE; }
    const ln = $('liveNote'); ln.hidden = !(c && c.removed);
    if (c && c.removed) ln.textContent = 'Live bijgewerkt: ' + c.removed + (c.removed === 1 ? ' nummer' : ' nummers') + ' van je lijst gehaald, want het team kent ' + (c.removed === 1 ? 'het' : 'ze') + ' nu.';
  }

  /* ---------- The Chain ---------- */
  let chainGraphCache = null;
  const chainG = () => chainGraphCache || (chainGraphCache = S.chainGraph(state.songs));
  // Nummers uit je laatste 15 ketens (en een lopende keten): daar kiest een nieuwe keten zo min mogelijk uit
  function recentChains() {
    const m = new Map(), add = (ps) => new Set(ps).forEach((p) => m.set(p, (m.get(p) || 0) + 1));
    state.rounds.filter((r) => r.mode === 'chain').slice(-15).forEach((r) => add(roundAnswers(r.id).map((a) => a.p)));
    if (state.current && state.current.mode === 'chain') add(state.current.order);
    return m;
  }
  function makeChainList() { const c = S.chainMake(chainG(), recentChains()); return c && c.map((p) => state.byP.get(p)); }
  // Antwoord in de keten aanpassen en opnieuw nakijken (jaar blijft zoals het was)
  function regrade(ans, artist, title) {
    const s = state.byP.get(ans.p);
    let okA = M.matchArtist(artist, s.a), okT = M.matchTitle(title, s.t);
    if (!okA && !okT && artist.trim() && title.trim() && M.matchArtist(title, s.a) && M.matchTitle(artist, s.t)) { okA = true; okT = true; }
    ans.ag = artist.trim(); ans.tg = title.trim(); ans.a = okA ? 1 : 0; ans.t = okT ? 1 : 0;
    ans.pt = (okA ? 1 : 0) + (okT ? 1 : 0) + (state.settings.year && ans.yo ? 1 : 0);
    touchState(); renderLive();
  }
  function renderChain() {
    const bar = $('chainBar'), c = state.current;
    if (!c || c.mode !== 'chain') { bar.hidden = true; return; }
    bar.hidden = false;
    const byP = new Map(roundAnswers(c.id).map((x) => [x.p, x]));
    bar.innerHTML = c.order.map((p, i) => {
      const an = byP.get(p);
      if (an && state.chainEdit === p) return '<div class="cn edit" data-p="' + p + '"><input class="ea" value="' + S.esc(an.ag) + '" placeholder="Artiest" autocapitalize="off"><input class="et" value="' + S.esc(an.tg) + '" placeholder="Titel" autocapitalize="off"><button type="button" class="es">OK</button></div>';
      if (an) return '<button type="button" class="cn done" data-p="' + p + '" title="Tik om aan te passen"><b>' + S.esc(an.ag || '—') + '</b> – ' + S.esc(an.tg || '—') + ' <u>✎</u></button>';
      if (i < c.idx) return '<div class="cn skip">–</div>';
      if (i === c.idx) return '<div class="cn now">' + 'Nu aan de beurt' + '</div>';
      return '<div class="cn">?</div>';
    }).join('');
  }
  $('chainBar').addEventListener('click', (e) => {
    const c = state.current; if (!c) return;
    const ok = e.target.closest('.es'), done = e.target.closest('button.done');
    if (ok) {
      const row = ok.closest('.edit'), an = roundAnswers(c.id).find((x) => x.p === Number(row.dataset.p));
      if (an) regrade(an, row.querySelector('.ea').value, row.querySelector('.et').value);
      state.chainEdit = null; renderChain();
    } else if (done) { state.chainEdit = Number(done.dataset.p); renderChain(); const f = $('chainBar').querySelector('.ea'); if (f) f.focus(); }
  });

  /* ---------- live: lijst van het team bijwerken ---------- */
  // Bij een teamlijst (niet of fout) kijken we mee naar de samenvattingen van de teamleden. Kent het team een nummer uit de rest van je lijst
  // inmiddels compleet (artiest en titel), dan gaat het nummer uit de lijst. Het nummer dat nu aan de beurt is blijft staan.
  const live = { unsub: null, id: '' };
  function liveStop() { if (live.unsub) { live.unsub(); live.unsub = null; } live.id = ''; }
  function liveSync() {
    const c = state.current;
    if (!(c && c.claim && c.claim.members && c.claim.members.length && state.sync && state.user)) { liveStop(); return; }
    if (live.unsub && live.id === c.id) return;
    liveStop(); live.id = c.id;
    live.unsub = state.sync.watchUsers(liveApply);
  }
  function liveApply(rows) {
    const c = state.current;
    if (!c || !c.claim || !c.claim.members) return;
    const maxP = maxPos(), mem = c.claim.members;
    const ks = rows.filter((r) => mem.indexOf(r.uid) >= 0 && r.known).map((r) => S.knownDecode(r.known, maxP));
    if (!ks.length) return;
    const t = S.knownUnion(ks, maxP), keep = c.idx + 1;
    if (keep >= c.order.length) return;
    const rest = c.order.slice(keep), kept = rest.filter((p) => (t[p] & 3) !== 3), gone = rest.length - kept.length;
    if (!gone) return;
    c.order = c.order.slice(0, keep).concat(kept); c.removed = (c.removed || 0) + gone;
    touchState(); renderLive();
  }

  /* ---------- weergave: start ---------- */
  // Grapje-modus: staat niet in de Top 2000, vaste lijst (de meest beluisterde nummers van Huun-Huur-Tu)
  const TUVA = [
    { p: 9001, a: 'Huun-Huur-Tu', t: 'Eki Attar', y: 1994 }, { p: 9002, a: 'Huun-Huur-Tu', t: 'Ancestors', y: 1994 },
    { p: 9003, a: 'Huun-Huur-Tu', t: 'Aa-Shuu Dekei-Oo', y: 1994 }, { p: 9004, a: 'Huun-Huur-Tu', t: 'Mezhegey', y: 2008 },
    { p: 9005, a: 'Huun-Huur-Tu', t: 'Chiraa-Khoor', y: 1994 }
  ];
  const TUVA_NOTE = 'Het feit dat je hier bent spreekt boekdelen over je karakter. Alle voorspoed gewenst voor jouw dag en rest van de week.';
  const localAns = (c) => !!c && (c.mode === 'chain' || c.mode === 'tuva');   // deze antwoorden tellen niet mee in totaal en score
  function selection() { return state.mode === 'decade' && state.values.includes('tuva') ? TUVA : state.mode === 'chain' ? [] : S.filterSongs(state.songs, state.mode, state.values, state.answers); }

  function renderHome() {
    const missing = [];
    document.querySelectorAll('#modeSeg button').forEach((b) => {
      const m = b.dataset.mode;
      const off = (m === 'genre' || m === 'weak') && !S.options(state.songs, m, state.answers).length;
      b.disabled = off; b.title = off ? (m === 'weak' ? 'Nog geen foute antwoorden' : 'Binnenkort beschikbaar') : '';
      if (off && m !== 'weak') missing.push(b.textContent);
      b.classList.toggle('on', m === state.mode);
    });
    if (state.mode === 'gender') { state.mode = 'all'; state.values = []; }   // 'Voor wie' is vervangen door The Chain
    if ((state.mode === 'genre' || state.mode === 'weak') && $('modeSeg').querySelector('[data-mode=' + state.mode + ']').disabled) { state.mode = 'all'; state.values = []; }
    const chips = $('chips');
    chips.innerHTML = '';
    let hint = '';
    if (state.mode === 'all') hint = 'Alle ' + state.songs.length + ' nummers. Je voortgang hierin blijft altijd bewaard.' + (missing.length ? ' ' + missing.join(' en ') + ' volgt binnenkort.' : '');
    else if (state.mode === 'chain') hint = 'Een keten van 5 tot 7 nummers: het laatste woord van elke titel is het eerste woord van de volgende. Bij elk nummer krijg je dat woord als hint. Elke keten wordt bij het starten nieuw samengesteld.';
    else {
      const opts = S.options(state.songs, state.mode, state.answers);
      if (!opts.length) hint = 'Voor deze modus staan nog geen gegevens in de lijst (zie README: lijst verrijken).';
      else {
        if (state.mode === 'decade') opts.unshift({ value: 'tuva', label: 'Tuvaanse keelzang', count: TUVA.length });
        opts.forEach((o) => {
          const b = document.createElement('button');
          b.type = 'button'; b.dataset.value = String(o.value);
          b.className = state.values.includes(o.value) ? 'on' : '';
          b.innerHTML = S.esc(o.label) + '<small>' + o.count + '</small>';
          b.addEventListener('click', () => {
            const i = state.values.indexOf(o.value);
            if (i >= 0) state.values.splice(i, 1);
            else if (o.value === 'tuva') state.values = ['tuva'];   // losse grapjesronde, niet te combineren met decennia
            else { state.values = state.values.filter((v) => v !== 'tuva'); state.values.push(o.value); }
            renderHome();
          });
          chips.appendChild(b);
        });
        hint = state.values.includes('tuva') ? 'Niet uit de Top 2000: de 5 meest beluisterde nummers van Huun-Huur-Tu. Je antwoorden hier tellen niet mee in je totaal.' : state.values.length ? selection().length + ' nummers in je selectie.' : 'Kies een of meer opties.';
      }
    }
    $('modeHint').textContent = hint;
    $('startBtn').disabled = state.mode === 'chain' ? false : selection().length === 0 || (state.mode !== 'all' && !state.values.length);

    const m = state.main && state.main.idx < state.main.order.length ? state.main : null;
    $('startBtn').textContent = state.mode === 'all' && m ? 'Verder met alle nummers (' + (m.idx + 1) + ' van ' + m.order.length + ')' : 'Start ronde';
    const c = state.current || m;
    $('resumeBox').hidden = !c;
    if (c) $('resumeInfo').textContent = (c === state.main ? 'Alle nummers: nummer ' + (c.idx + 1) + ' van ' + c.order.length : 'Ronde bezig: ' + c.label) + ' · ' + roundAnswers(c.id).length + ' antwoorden';

    renderHomeProgress();
    renderScore();
  }

  function lastTs(r) { return roundAnswers(r.id).reduce((m, x) => Math.max(m, x.ts || 0), r.start); }
  function lastRound() {
    const all = state.rounds.concat(state.current ? [state.current] : []);
    if (state.main && state.main !== state.current) all.push(state.main);
    return all.reduce((best, r) => (!best || lastTs(r) > lastTs(best) ? r : best), null);
  }

  function renderHomeProgress() {
    document.querySelectorAll('#homeScopeSeg button').forEach((b) => b.classList.toggle('on', b.dataset.hscope === state.homeScope));
    if (state.homeScope === 'last') {
      const r = lastRound();
      if (!r) { $('homeScopeLabel').textContent = 'Nog geen ronde gespeeld.'; $('homeOverview').innerHTML = overviewHtml([], {}); return; }
      $('homeScopeLabel').textContent = r.label + ' · ' + new Date(lastTs(r)).toLocaleDateString('nl-NL', { day: 'numeric', month: 'long' }) + (r.end ? '' : ' (bezig)');
      $('homeOverview').innerHTML = overviewHtml(roundAnswers(r.id), { tap: true });
    } else {
      $('homeScopeLabel').textContent = 'Alle antwoorden bij elkaar';
      $('homeOverview').innerHTML = overviewHtml(state.answers, { tap: true, total: true });
    }
  }

  function show(view) {
    ['homeView', 'quizView', 'resultsView', 'usersView', 'teamView', 'settingsView', 'setlistView'].forEach((v) => { $(v).hidden = v !== view; });
    if (view === 'setlistView') look('pubquiz');
    else { $('qAudio').pause(); if (document.documentElement.dataset.theme === 'pubquiz') applyTheme(store.get('theme', 'matrix')); }
    $('homeBtn').hidden = view === 'homeView';
    document.body.classList.toggle('sub', view !== 'homeView');
    window.scrollTo(0, 0);
  }

  /* ---------- rondes ---------- */
  function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }

  function startRound(list, mode, values, label, extra) {
    const isMain = !list && !mode && state.mode === 'all';
    if (!list && state.mode === 'chain') {   // The Chain: bij het starten een nieuwe keten maken
      list = makeChainList(); mode = 'chain'; values = []; label = 'The Chain';
      if (!list) { alert('Er kon geen keten worden gemaakt.'); return; }
    }
    if (!list && state.mode === 'decade' && state.values.includes('tuva')) { list = TUVA.slice(); mode = 'tuva'; values = []; label = 'Tuvaanse keelzang'; }
    list = list || selection(); mode = mode || state.mode; values = values || state.values; label = label || S.roundLabel(mode, values);
    if (!list.length) return;
    const cur = state.current;
    // Gewone ronde loopt nog: afronden na bevestiging. De 'Alle nummers'-run blijft altijd bewaard en vraagt niets.
    if (cur && cur !== state.main) {
      if (!confirm('Je lopende ronde wordt afgerond en bewaard in je voortgang. Nieuwe ronde starten?')) return;
      finishRound(true);
    }
    state.current = null;
    unlockAudio();
    if (isMain) {
      const m = state.main;
      if (!m || m.idx >= m.order.length || !m.order.every((p) => state.byP.has(p))) {
        // nummers die je nog nooit beantwoordde komen eerst; daarna de rest
        const seen = new Set(state.answers.map((x) => x.p));
        const fresh = shuffle(list.filter((s) => !seen.has(s.p)).map((s) => s.p)), old = shuffle(list.filter((s) => seen.has(s.p)).map((s) => s.p));
        state.main = { id: 'm' + Date.now().toString(36), mode: 'all', values: [], label: 'Alle nummers', start: Date.now(), order: fresh.concat(old), idx: 0 };
      }
      state.current = state.main;
    } else {
      state.current = {
        id: 'r' + Date.now().toString(36), mode: mode, values: values.slice(),
        label: label, start: Date.now(),
        order: mode === 'chain' ? list.map((s) => s.p) : shuffle(list.map((s) => s.p)), idx: 0   // een keten behoudt zijn volgorde
      };
      if (extra) Object.assign(state.current, extra);
    }
    touchState();
    enterQuiz();
  }

  function enterQuiz() {
    show('quizView');
    $('roundLabel').textContent = state.current.label;
    const main = state.current === state.main;
    $('mainNote').hidden = !main;
    $('finishBtn').textContent = main ? 'Stoppen en tussenstand bekijken' : 'Ronde afronden en uitslag bekijken';
    state.scope = 'round'; state.lastId = null;
    $('result').hidden = true; $('nextBtn').hidden = true;
    renderLive();
    nextRound();
  }

  function peekSong() {
    const c = state.current;
    if (!c) return null;
    if (c.idx >= c.order.length) return null;   // alle nummers geweest: ronde is uit
    return state.byP.get(c.order[c.idx]);
  }

  const useMc = () => !!state.settings.mc && !!state.current && !localAns(state.current);
  const mcBtns = (arr) => arr.map((v) => '<button type="button" class="mcb" data-v="' + S.esc(String(v)) + '">' + S.esc(String(v)) + '</button>').join('');
  // Nummers van een artiest, ook buiten de Top 2000 (Deezer). Verzoeken gaan na elkaar (Deezer heeft een limiet per IP-adres),
  // mislukte pogingen worden opnieuw gedaan en nooit onthouden.
  const nmx = (x) => String(x).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '') || String(x).toLowerCase().trim();
  let dzChain = Promise.resolve();
  function dzGet(path) {
    const run = dzChain.then(async () => {
      const res = await jsonp('https://api.deezer.com/' + path, 10000);
      if (!res || res.error) throw new Error('deezer');
      return res;
    });
    dzChain = run.catch(() => {}).then(() => new Promise((r) => setTimeout(r, 250)));
    return run;
  }
  async function fetchArtist(name) {
    const first = name.split(/\s*(?:&|,|\/|\+|\bfeaturing\b|\bfeat\b\.?|\bft\b\.?|\bvs\b\.?)\s*/i)[0] || name;
    const titles = [], seen = new Set();
    let id = null, real = name;
    for (const q of first === name ? [name] : [name, first]) {   // eerst de volledige naam (AC/DC, Simon & Garfunkel), dan pas het eerste deel
      const res = await dzGet('search/artist?limit=8&q=' + encodeURIComponent(q));
      const hit = (res.data || []).find((x) => nmx(x.name) === nmx(q) || nmx(x.name) === nmx(name));
      if (hit) { id = hit.id; real = hit.name; break; }
    }
    const add = (list) => list.forEach((r) => {
      if (!r.artist || nmx(r.artist.name) !== nmx(real)) return;
      const t = cleanTitle(r.title_short || r.title), k = nmx(t);
      if (t && !seen.has(k)) { seen.add(k); titles.push(t); }
    });
    if (id) add((await dzGet('artist/' + id + '/top?limit=60')).data || []);
    if (titles.length < 8) add((await dzGet('search?limit=60&q=' + encodeURIComponent('artist:"' + real + '"'))).data || []);
    return titles;
  }
  const poolCache = new Map();
  function artistTitles(name) {   // -> Promise<{ titles, ok }>
    if (poolCache.has(name)) return poolCache.get(name);
    const p = (async () => {
      for (let n = 0; n < 2; n++) {
        try { return { titles: await fetchArtist(name), ok: true }; } catch (e) { await new Promise((r) => setTimeout(r, 600)); }
      }
      return { titles: [], ok: false };
    })();
    poolCache.set(name, p);
    p.then((r) => { if (!r.ok || !r.titles.length) poolCache.delete(name); });   // alleen een gelukte, gevulde lijst onthouden
    return p;
  }
  async function mcTitles() {   // titels horen bij de gekozen artiest; zonder artiest zijn er geen
    const art = $('artist').value, song = state.song, box = $('mcTitles');
    $('title').value = ''; $('mcType').hidden = true;
    if (!art || !state.mcOpt) { box.innerHTML = '<p class="hint">Kies eerst een artiest.</p>'; return; }
    if (!state.mcLists[art]) {
      box.innerHTML = '<p class="hint">Nummers van ' + S.esc(art) + ' laden…</p>';
      const r = await artistTitles(art);
      if (state.song !== song || $('artist').value !== art) return;   // intussen iets anders gekozen
      const list = S.mcPick(state.mcOpt.ownFor[art].concat(r.titles), song, art === song.a, null, state.mcOpt.lang);
      if (r.ok) state.mcLists[art] = list;
      else if (list.length < 4) {
        box.innerHTML = '<p class="hint">Titels laden mislukt.</p><button type="button" class="linkbtn" id="mcRetry">Opnieuw proberen</button>';
        $('mcType').hidden = false; return;
      }
      else state.mcLists[art] = list;
    }
    const l = state.mcLists[art];
    box.innerHTML = l.length ? mcBtns(l) : '<p class="hint">Geen andere nummers van deze artiest gevonden.</p>';
    $('mcType').hidden = l.length >= 4;
  }
  function renderMc() {
    const box = $('mcBox'), on = state.mcOn;
    $('guessForm').classList.toggle('mc', on); box.hidden = !on;
    if (!on) { box.innerHTML = ''; return; }
    const o = state.mcOpt = S.mcOptions(state.songs, state.song); state.mcLists = {};
    [state.song.a].concat(o.artists.filter((x) => x !== state.song.a)).forEach(artistTitles);   // alvast ophalen, de goede artiest eerst
    box.innerHTML = '<fieldset class="mcg" data-f="artist"><legend>Artiest</legend><div class="mco">' + mcBtns(o.artists) + '</div></fieldset>' +
      '<fieldset class="mcg" data-f="title"><legend>Titel</legend><div class="mco" id="mcTitles"></div></fieldset>' +
      '<button type="button" class="linkbtn" id="mcType" hidden>Opties kloppen niet? Typ het antwoord zelf (telt niet mee voor je score)</button>' +
      '<fieldset class="mcg" data-f="year"><legend>Jaar <small>(optioneel)</small></legend><div class="mco">' + mcBtns(o.years) + '</div></fieldset>';
    mcTitles();
  }
  $('mcBox').addEventListener('click', (e) => {
    if (e.target.closest('#mcRetry')) { mcTitles(); return; }
    if (e.target.closest('#mcType') && state.phase === 'guessing') {   // terugval: zelf typen (blijft een niet-tellend meerkeuze-antwoord)
      $('artist').value = ''; $('title').value = ''; $('guessForm').classList.remove('mc'); $('mcBox').hidden = true; $('artist').focus({ preventScroll: true }); return;
    }
    const b = e.target.closest('button.mcb'); if (!b || state.phase !== 'guessing') return;
    const g = b.closest('.mcg'), on = !b.classList.contains('on');
    g.querySelectorAll('.mcb').forEach((x) => x.classList.remove('on'));
    b.classList.toggle('on', on); $(g.dataset.f).value = on ? b.dataset.v : '';
    if (g.dataset.f === 'artist') mcTitles();
  });
  async function nextRound() {
    if (state.phase === 'loading' || !state.current) return;
    if (state.current.idx >= state.current.order.length) { finishRound(false, true); return; }
    state.phase = 'loading';
    const run = state.runId;
    while (state.switching) await new Promise((r) => setTimeout(r, 100));
    $('result').hidden = true; $('nextBtn').hidden = true; $('swapBtn').hidden = true;
    $('playBtn').disabled = true;
    ['artist', 'title', 'year', 'checkBtn'].forEach((id) => { $(id).disabled = true; });
    audio.pause();
    ['artist', 'title', 'year'].forEach((id) => { $(id).value = ''; });
    $('mcBox').querySelectorAll('button').forEach((x) => { x.disabled = true; x.classList.remove('on'); });
    setStatus('Fragment zoeken…');

    let ok = false;
    for (let tries = 0; tries < 8 && !ok; tries++) {
      const song = peekSong();
      if (!song) break;
      state.song = song; state.cover = null;
      state.sources = [];
      if (song.d) state.sources.push(() => deezerById(song));
      state.sources.push(() => deezerSearch(song), () => itunesSearch(song));
      ok = await tryNextSource();
      if (run !== state.runId) { state.phase = 'idle'; return; }
      if (!ok) { state.current.idx++; touchState(); }
    }
    if (run !== state.runId) { state.phase = 'idle'; return; }
    if (!ok && state.current.idx >= state.current.order.length) { state.phase = 'idle'; finishRound(false, true); return; }
    if (!ok) {
      state.phase = 'idle';
      setStatus('Geen fragment gevonden. Controleer je verbinding.');
      $('nextBtn').textContent = 'Opnieuw proberen'; $('nextBtn').hidden = false;
      return;
    }
    state.phase = 'guessing'; state.clipDone = false; state.chainEdit = null; stopChainTimer();
    ['artist', 'title', 'year', 'checkBtn'].forEach((id) => { $(id).disabled = false; });
    $('playBtn').disabled = false; $('swapBtn').hidden = false;
    state.mcOn = useMc(); renderMc();
    if (!state.mcOn) $('artist').focus({ preventScroll: true });
    setStatus('Luister…');
    renderLive();
    startClip();
  }

  function reveal(guess) {
    const s = state.song, c = state.current;
    let okA = guess ? M.matchArtist(guess.artist, s.a) : false;
    let okT = guess ? M.matchTitle(guess.title, s.t) : false;
    // Artiest en titel omgedraaid ingevuld: telt als goed (alleen als normaal beide fout zijn)
    const swapped = !!guess && !okA && !okT && guess.artist.trim() !== '' && guess.title.trim() !== '' &&
      M.matchArtist(guess.title, s.a) && M.matchTitle(guess.artist, s.t);
    if (swapped) { okA = true; okT = true; }
    const yearGiven = !!guess && String(guess.year).trim() !== '';
    const okY = yearGiven ? M.matchYear(guess.year, s.y) : false;
    const pts = (okA ? 1 : 0) + (okT ? 1 : 0) + (state.settings.year && okY ? 1 : 0);
    const ts = Date.now();
    const ans = {
      id: ts + '-' + s.p, p: s.p, y: s.y, a: okA ? 1 : 0, t: okT ? 1 : 0,
      yg: yearGiven ? Number(guess.year) : null, yo: yearGiven ? (okY ? 1 : 0) : null,
      ag: guess ? guess.artist.trim() : '', tg: guess ? guess.title.trim() : '', pt: pts, ts: ts, r: c.id
    };
    c.idx++;
    if (state.mcOn) ans.mc = 1;
    if (localAns(c) || state.mcOn) (c.ans = c.ans || []).push(ans);   // niet in het totaal en niet naar het team
    else {
      state.answers.push(ans); state.lastId = ans.id;
      persistAnswers();
      if (state.sync && state.user) state.sync.pushAnswer(ans).catch(() => {});
    }
    touchState();

    stopChainTimer();
    if (c.mode === 'chain') {   // The Chain: het goede antwoord blijft verborgen tot de uitslag
      audio.pause(); state.phase = 'revealed'; state.chainEdit = null; $('playBtn').disabled = true;
      $('result').hidden = true; $('swapBtn').hidden = true;
      ['artist', 'title', 'year', 'checkBtn'].forEach((id) => { $(id).disabled = true; });
      renderLive(); renderScore();
      if (swapped) { const d = $('swapDlg'); if (!d.open) d.showModal(); }
      if (c.idx >= c.order.length) { $('nextBtn').textContent = 'Naar de uitslag'; $('nextBtn').hidden = false; }
      else nextRound();
      return;
    }
    $('mcBox').querySelectorAll('button').forEach((x) => { x.disabled = true; });
    $('revTitle').textContent = s.t; $('revArtist').textContent = s.a;
    $('revMeta').textContent = s.y + ' · positie ' + s.p + ' in de Top 2000 ' + (state.meta.edition || '');
    const img = $('cover');
    if (state.cover) { img.src = state.cover; img.hidden = false; } else img.hidden = true;
    mark('chkArtist', okA ? 'ok' : 'bad', 'Artiest' + (ans.ag ? ': ' + ans.ag : ''));
    mark('chkTitle', okT ? 'ok' : 'bad', 'Titel' + (ans.tg ? ': ' + ans.tg : ''));
    mark('chkYear', yearGiven ? (okY ? 'ok' : 'bad') : 'na', 'Jaar' + (yearGiven ? ': ' + guess.year : ' (niet ingevuld)') + (state.settings.year ? '' : ' (telt niet mee)'));
    $('points').textContent = '+' + pts + ' ' + (pts === 1 ? 'punt' : 'punten');
    $('result').hidden = false;
    state.phase = 'revealed';
    ['artist', 'title', 'year', 'checkBtn'].forEach((id) => { $(id).disabled = true; });
    $('swapBtn').hidden = true;
    $('nextBtn').textContent = c.idx >= c.order.length ? 'Naar de uitslag' : 'Volgende'; $('nextBtn').hidden = false;
    $('nextBtn').focus({ preventScroll: true });
    renderLive(); renderScore();
    if (swapped) { const d = $('swapDlg'); if (!d.open) d.showModal(); }
  }
  function mark(id, cls, text) { const el = $(id); el.className = cls; el.textContent = text; }

  /* ---------- The Chain: uitslag ---------- */
  const yearClass = (yg, y) => { if (yg == null || yg === '') return 'r'; const d = Math.abs(Number(yg) - y); return d <= 1 ? 'g' : d <= 5 ? 'o' : 'r'; };
  function chainResultsHtml(rd) {
    const byP = new Map((rd.ans || []).map((x) => [x.p, x]));
    const words = (t) => {   // titel met het laatste woord (en eerste woord) gemarkeerd voor het slangetje
      const tk = S.chainTokens(t), fw = tk[0] && tk[0].raw, lw = tk.length && tk[tk.length - 1].raw;
      return { first: fw, last: lw };
    };
    const hl = (t, w, which) => { const i = which === 'first' ? t.indexOf(w) : t.lastIndexOf(w); return i < 0 ? S.esc(t) : S.esc(t.slice(0, i)) + '<mark class="lw">' + S.esc(w) + '</mark>' + S.esc(t.slice(i + w.length)); };
    let h = '<div class="chres">';
    rd.order.forEach((p, i) => {
      const s = state.byP.get(p), an = byP.get(p), w = words(s.t);
      if (i) {
        const prev = state.byP.get(rd.order[i - 1]);
        h += '<div class="clink" aria-hidden="true"><svg viewBox="0 0 100 30" preserveAspectRatio="none"><path d="M88 0 C88 17, 12 13, 12 30" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"/></svg><span>' + S.esc(words(prev.t).last) + '</span></div>';
      }
      const yc = an ? yearClass(an.yg, s.y) : null;
      h += '<div class="crow' + (an ? '' : ' skipped') + '"><span class="cnum">' + (i + 1) + '</span><div class="cmain">' +
        '<div class="ct">' + hl(s.t, w.first, 'first').replace(/<mark class="lw">/, '<mark class="fw">') + '</div>' +   // eerste woord: ontvangt het slangetje
        '<div class="ca">' + S.esc(s.a) + '</div>';
      if (an) h += '<div class="cg"><span class="' + (an.a ? 'ok' : 'bad') + '">' + (an.a ? '✓' : '✗') + ' ' + S.esc(an.ag || '—') + '</span><span class="' + (an.t ? 'ok' : 'bad') + '">' + (an.t ? '✓' : '✗') + ' ' + S.esc(an.tg || '—') + '</span></div>';
      else h += '<div class="cg"><span class="bad">overgeslagen</span></div>';
      h += '</div>';
      if (an) {
        h += '<div class="cy y' + yc + '" data-p="' + p + '"><b>' + (an.yg == null ? '—' : an.yg) + '</b>';
        if (yc === 'g') h += '<small class="yreal">echt ' + s.y + '</small>';
        else h += '<span class="ya"><button type="button" data-ya="1" aria-label="Jaar hoger">▲</button><button type="button" data-ya="-1" aria-label="Jaar lager">▼</button></span>';
        h += '</div>';
      }
      h += '</div>';
    });
    return h + '<p class="hint">Jaar: groen = precies of 1 jaar ernaast · oranje = binnen 5 jaar · rood = verder ernaast. Bij groen zie je het echte jaar; bij oranje en rood kun je met ▲ ▼ opnieuw proberen.</p></div>';
  }
  $('resultsOverview').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-ya]'); if (!b) return;
    const row = b.closest('.cy'), rd = state.rounds.find((r) => r.id === state.resultId);
    const an = rd && (rd.ans || []).find((x) => x.p === Number(row.dataset.p)); if (!an) return;
    an.yg = (an.yg == null ? 1985 : Number(an.yg)) + Number(b.dataset.ya);
    an.yo = M.matchYear(an.yg, an.y) ? 1 : 0;
    touchState(); renderResults();
  });

  function renderResults() {
    const list = state.resScope === 'total' ? state.answers : roundAnswers(state.resultId);
    const rd = state.resScope === 'round' ? state.rounds.find((r) => r.id === state.resultId) : null;
    $('resultsOverview').innerHTML = rd && rd.mode === 'chain' && rd.order ? chainResultsHtml(rd) : overviewHtml(list, { total: state.resScope === 'total' });
    document.querySelectorAll('#resScopeSeg button').forEach((b) => b.classList.toggle('on', b.dataset.rscope === state.resScope));
    $('resultsLabel').textContent = state.resScope === 'total' ? 'Al je antwoorden bij elkaar' : state.resultNote;
  }

  function finishRound(silent, auto) {
    const c = state.current;
    if (!c) return;
    audio.pause();
    state.phase = 'idle';
    const n = roundAnswers(c.id).length;
    const isMain = c === state.main;
    const done = !isMain || c.idx >= c.order.length;   // de 'Alle nummers'-run blijft open tot alle nummers geweest zijn
    state.current = null; liveSync();
    if (c.claim && state.sync && state.user) state.sync.clearClaim(c.claim.id).catch(() => {});
    if (done) {
      if (isMain) state.main = null;
      if (n) state.rounds.push({ id: c.id, mode: c.mode, values: c.values, label: c.label, start: c.start, end: Date.now(), ans: c.ans, order: c.mode === 'chain' ? c.order : undefined });
    }
    touchState();
    if (silent) return;
    if (!n) { renderHome(); show('homeView'); return; }
    state.resultId = c.id; state.resScope = 'round';
    state.resultNote = (done ? (auto ? 'Alle ' + c.order.length + ' nummers gehad · ' : '') : 'Tussenstand: ' + c.idx + ' van ' + c.order.length + ' nummers · ') + c.label + ' · ' + new Date().toLocaleDateString('nl-NL', { day: 'numeric', month: 'long' });
    renderResults();
    show('resultsView');
  }

  function goHome() {
    stopChainTimer();
    state.runId++;                       // lopende zoekacties van deze ronde afbreken
    audio.pause();
    if (state.phase === 'loading' || state.phase === 'guessing') state.phase = 'idle';
    renderHome(); show('homeView');
  }

  /* ---------- beheerder: overzicht van deelnemers ---------- */
  const ad = { rows: [] };
  // Eerste woord uit een e-mailadres (praktisch de voornaam): "anna.de.vries@x.nl" -> "Anna"
  function firstWord(email) {
    const m = String(email || '').split('@')[0].match(/\p{L}+/u);
    return m ? m[0].charAt(0).toUpperCase() + m[0].slice(1).toLowerCase() : '';
  }
  const personName = (r) => r.name || r.first || firstWord(r.email) || 'Naamloos (' + r.uid.slice(0, 6) + ')';
  const fmtDate = (t) => t ? new Date(t).toLocaleDateString('nl-NL', { day: 'numeric', month: 'short' }) : 'onbekend';

  function setAdmin(on) {
    state.isAdmin = !!on;
    $('menuUsers').hidden = !on; $('menuList').hidden = true;
    if (!on && !$('usersView').hidden) goHome();
  }

  async function openUsers() {
    state.runId++; audio.pause();
    if (state.phase === 'loading' || state.phase === 'guessing') state.phase = 'idle';
    show('usersView');
    const list = $('usersList'); list.innerHTML = ''; $('usersHint').textContent = 'Laden…';
    try {
      const rows = await state.sync.listUsers(); ad.rows = rows;
      $('exportBtn').hidden = !rows.length;
      $('usersHint').textContent = rows.length ? rows.length + ' deelnemers. Tik op een naam om uit of in te klappen.' : 'Nog geen deelnemers.';
      const cards = rows.map((r) => ({ r: r, el: userCard(r) })); cards.forEach((c) => list.appendChild(c.el));
      // Ontbreekt de samenvatting nog bij een deelnemer, laad dan op de achtergrond de antwoorden zodat de totaalscore toch zichtbaar is
      for (const c of cards) if (!c.r.known && c.r.count !== 0) await c.el.preload();
    } catch (e) { $('usersHint').textContent = 'Laden mislukt: ' + (e && e.message ? e.message : e); }
  }

  /* Export: alle deelnemers + al hun antwoorden naar één Excel-bestand */
  async function exportXlsx() {
    const btn = $('exportBtn'), rows = ad.rows || [];
    if (!rows.length || !window.T2KXlsx) return;
    const old = btn.textContent; btn.disabled = true;
    const fmt = (t) => { const d = new Date(t); const p = (n) => String(n).padStart(2, '0'); return t ? d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes()) : ''; };
    const people = [['Naam', 'Voornaam', 'Antwoorden', 'Artiest goed %', 'Titel goed %', 'Beide goed', 'Alleen artiest goed', 'Alleen titel goed', 'Beide fout', 'Punten', 'Jaartal ingevuld', 'Jaartal goed', 'Laatst actief']];
    // Eén groot overzicht: per beantwoorde vraag de deelnemer, het gegeven antwoord en of het goed was (artiest, titel en jaar los)
    const detail = [['Naam', 'Antwoord artiest', 'Artiest goed', 'Antwoord titel', 'Titel goed', 'Antwoord jaar', 'Jaar goed', 'Juiste artiest', 'Juiste titel', 'Jaar', 'Nr in lijst', 'Punten', 'Datum', 'Ronde']];
    try {
      for (let i = 0; i < rows.length; i++) {
        btn.textContent = 'Laden ' + (i + 1) + ' van ' + rows.length + '…';
        const r = rows[i], name = personName(r);
        const d = await state.sync.loadUser(r.uid), sum = S.summarize(d.answers);
        people.push([name, r.first || firstWord(r.email), sum.n, sum.artistPct, sum.titlePct, sum.both, sum.artist, sum.title, sum.none, sum.points, sum.yearGiven, sum.yearOk, fmt(r.updated)]);
        d.answers.forEach((x) => detail.push([name, x.ag || '', x.a ? 'goed' : 'fout', x.tg || '', x.t ? 'goed' : 'fout', x.yg || '',
          x.yo === null || x.yo === undefined ? '' : (x.yo ? 'goed' : 'fout'), artistOf(x.p), titleOf(x.p), x.y, x.p, x.pt || 0, fmt(x.ts), x.r || '']));
      }
      const bytes = window.T2KXlsx.build([
        { name: 'Antwoorden', rows: detail, widths: [18, 26, 12, 30, 11, 12, 10, 26, 34, 7, 10, 8, 17, 12] },
        { name: 'Deelnemers', rows: people, widths: [20, 14, 12, 14, 12, 11, 18, 16, 11, 8, 15, 12, 17] }
      ]);
      const blob = new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
      const link = document.createElement('a'); link.href = URL.createObjectURL(blob);
      link.download = 'top2000-deelnemers-' + new Date().toISOString().slice(0, 10) + '.xlsx';
      document.body.appendChild(link); link.click(); link.remove(); setTimeout(() => URL.revokeObjectURL(link.href), 5000);
      btn.textContent = 'Klaar ✓';
    } catch (e) { btn.textContent = 'Export mislukt'; if (window.console) console.error(e); }
    setTimeout(() => { btn.textContent = old; btn.disabled = false; }, 2500);
  }


  /* ---------- team: optimale samenstelling ---------- */
  const APP_VERSION = 28;   // gelijk houden met de cache-naam in sw.js
  const TEAM_SIZE = 5, MIN_TESTED = 20;   // minimaal aantal getoetste onderdelen (artiest/titel) om in het voorstel mee te doen
  const tm = { tab: 'sam', team: null, players: [], sel: [], off: new Set(), mode: 'share', sort: 'weak', maxP: 0 };
  const P0 = (x) => (x > 0 && x < 10 ? (Math.round(x * 10) / 10).toString().replace('.', ',') : Math.round(x)) + '%';
  const byId = (id) => tm.players.find((p) => p.id === id);

  async function openTeam() {
    state.runId++; audio.pause();
    if (state.phase === 'loading' || state.phase === 'guessing') state.phase = 'idle';
    show('teamView');
    const hint = $('teamHint'); $('teamBody').hidden = true; hint.textContent = 'Laden…';
    if (!state.sync || !state.user) { hint.textContent = 'Log eerst in om het team te zien.'; return; }
    try {
      const rows = await state.sync.listUsers({ count: false });
      tm.maxP = maxPos(); tm.players = [];
      for (let i = 0; i < rows.length; i++) {
        hint.textContent = 'Laden ' + (i + 1) + ' van ' + rows.length + '…';
        const r = rows[i];
        const known = r.known ? S.knownDecode(r.known, tm.maxP) : S.knownFrom((await state.sync.loadUser(r.uid)).answers, tm.maxP);
        const c = S.knownCount(known, state.songs);
        if (c.played) tm.players.push({ id: r.uid, name: personName(r), known: known, played: c.played });
      }
      if (!tm.players.length) { hint.textContent = 'Nog geen spelers met antwoorden.'; return; }
      tm.fit = S.modelFit(tm.players, state.songs);
      tm.check = S.modelBacktest(tm.players, state.songs);
      tm.sel = S.modelAuto(tm.fit, TEAM_SIZE, MIN_TESTED);
      hint.textContent = tm.players.length + ' spelers · voorstel op hoogste score.';
      await refreshClaims();
      $('teamBody').hidden = false; renderTeam();
    } catch (e) { hint.textContent = e && e.code === 'permission-denied' ? 'Geen toegang tot de teamgegevens. De Firestore-regels staan het lezen door ingelogde spelers nog niet toe (zie README).' : 'Laden mislukt: ' + (e && e.message ? e.message : e); }
  }

  // Wie is er bezig met een lijst van de teampagina? (verloopt na 12 uur of zodra de ronde klaar is)
  async function refreshClaims() {
    tm.claims = {}; tm.claimErr = '';
    const me = state.user && state.user.uid, now = Date.now(), mine = [];
    try {
      (await state.sync.listClaims()).forEach((c) => {
        if (!c || !c.key || now - (c.ts || 0) >= 12 * 3600 * 1000) return;
        tm.claims[c.kind + ':' + c.key] = c.uid === me ? 'Jij' : (c.name || '?');
        if (c.uid === me) mine.push(c.kind + ':' + c.key);
      });
    } catch (e) { tm.claimErr = (e && e.code) || 'fout'; return; }
    // Loop er een teamlijst die nog niet gemarkeerd is (bijv. gestart vóór de regels of de update)? Dan alsnog markeren.
    const c = state.current, m = c && /^Team: (.+) \(niet of fout\)$/.exec(c.label || '');
    if (m && c !== state.main) {
      const key = m[1], kind = /^\d{4}s$/.test(key) ? 'decade' : 'genre';
      if (mine.indexOf(kind + ':' + key) < 0) await claimList(kind, key);
    }
  }
  async function claimList(kind, key) {
    const nm = String(state.user.displayName || '').split(/\s+/)[0] || firstWord(state.user.email);
    try { await state.sync.setClaim({ id: kind + '_' + key.replace(/[^A-Za-z0-9]+/g, '_'), kind: kind, key: key, name: nm }); tm.claims[kind + ':' + key] = 'Jij'; }
    catch (e) { tm.claimErr = (e && e.code) || 'fout'; }
  }
  const N0 = (x) => (x > 0 && x < 0.005 ? '<1' : String(Math.round(100 * x)));
  const trow = (name, v, btn, cls) => '<div class="trow' + (cls ? ' ' + cls : '') + '"><span class="nm">' + name + '</span>' + v.map((x) => '<span class="num">' + x + '</span>').join('') + '<span class="act">' + (btn || '') + '</span></div>';
  const THEAD = '<div class="trow thead"><span class="nm">Naam</span><span class="num">Rest %</span><span class="num">Art. %</span><span class="num">Tit. %</span><span class="num">n</span><span class="num">Team %</span><span class="act"></span></div>';

  function renderTeam() {
    const songs = state.songs, maxP = tm.maxP;
    const members = tm.sel.filter((id) => byId(id));
    const steps = S.modelSteps(tm.fit, members);
    const team = S.knownUnion(members.map((id) => byId(id).known), maxP), tot = S.knownCount(team, songs);
    tm.team = team;
    const cov = steps.length ? steps[steps.length - 1].cov : 0;
    const warn = (n) => n < MIN_TESTED ? ' <em title="weinig data">⚠︎</em>' : '';
    const sel = steps.map((s, i) => trow('<b>' + (i + 1) + '</b> ' + S.esc(byId(s.id).name) + warn(s.tested),
      [N0(s.rest), N0(s.restA), N0(s.restT), s.tested, N0(s.cov)],
      '<button type="button" class="ghost small ic" data-rm="' + S.esc(s.id) + '" aria-label="' + S.esc(byId(s.id).name) + ' uit team halen">✕</button>')).join('');
    $('teamSel').innerHTML = THEAD + (sel || '<div class="empty">Nog niemand gekozen.</div>') +
      trow('<b>Team</b>', ['–', tot.played ? N0(tot.artist / tot.played) : '–', tot.played ? N0(tot.title / tot.played) : '–', 2 * tot.played, N0(cov)], '', 'tsum');

    const full = members.length >= TEAM_SIZE;
    const ranked = S.modelRank(tm.fit, members, tm.players.map((p) => p.id).filter((id) => members.indexOf(id) < 0));
    const sug = !full ? ranked.find((r) => r.tested >= MIN_TESTED) : null;
    $('teamCand').innerHTML = ranked.length ? THEAD + ranked.map((r) => trow((sug === r ? '★ ' : '') + S.esc(r.name) + warn(r.tested),
      [N0(r.rest), N0(r.restA), N0(r.restT), r.tested, N0(r.cov)],
      '<button type="button" class="ghost small ic" data-add="' + S.esc(r.id) + '"' + (full ? ' disabled' : '') + ' aria-label="' + S.esc(r.name) + ' toevoegen">+</button>', sug === r ? 'sug' : '')).join('') : '<div class="empty">Iedereen zit al in het team.</div>';
    const bt = tm.check;
    $('claimNote').hidden = !tm.claimErr;
    $('claimNote').textContent = tm.claimErr ? 'Markeringen werken nog niet (' + tm.claimErr + '): Firestore weigert toegang tot de lijst "claims". Publiceer de regels uit de README.' : '';
    const act = Object.keys(tm.claims || {}).map((k) => tm.claims[k] + ': ' + k.split(':')[1]);
    $('claimList').textContent = tm.claimErr ? '' : (act.length ? 'Bezig: ' + act.join(' · ') : 'Niemand is nu met een lijst vanaf deze pagina bezig.') + ' (app v' + APP_VERSION + ')';
    $('teamCheck').textContent = bt ? 'Modelcheck op ' + bt.n + ' achtergehouden antwoorden: voorspeld ' + N0(bt.predicted) + '% goed, werkelijk ' + N0(bt.actual) + '% (foutmaat ' + bt.brierModel.toFixed(3).replace('.', ',') + ' tegen ' + bt.brierBase.toFixed(3).replace('.', ',') + ' zonder moeilijkheid).' : 'Nog te weinig antwoorden voor een modelcheck.';

    // overzichten van het samengestelde team
    const merged = songs.filter((s) => team[s.p] & 4).map((s) => ({ id: 't' + s.p, p: s.p, y: s.y, a: !!(team[s.p] & 1), t: !!(team[s.p] & 2), ts: 0, pt: 0 }));
    $('teamOver').innerHTML = overviewHtml(merged, { total: true, noList: true, noTiles: true });
    const sum = S.summarize(merged), cover = tm.mode === 'cover';
    const kinds = ['both', 'artist', 'title', 'none'];
    $('teamLegend').innerHTML = kinds.map((k) => '<button type="button" class="tile tap t-' + k + (tm.off.has(k) ? ' off' : '') + '" data-f="' + k + '" aria-pressed="' + (!tm.off.has(k)) + '"><b>' + sum[k] + '</b><span>' + S.OUTCOME_LABEL[k] + '</span></button>').join('') +
      (cover ? '<button type="button" class="tile tap t-open' + (tm.off.has('open') ? ' off' : '') + '" data-f="open" aria-pressed="' + (!tm.off.has('open')) + '"><b>' + (songs.length - sum.n) + '</b><span>Niet gespeeld</span></button>' : '');
    document.querySelectorAll('#teamMode button').forEach((b) => b.classList.toggle('on', b.dataset.m === tm.mode));
    document.querySelectorAll('#teamSort button').forEach((b) => b.classList.toggle('on', b.dataset.s === tm.sort));
    const o = { off: tm.off, mode: tm.mode, sort: tm.sort };
    $('teamGenre').innerHTML = S.groupBarsHtml(S.groupStats(merged, songs, (s) => s.gn), Object.assign({ kind: 'genre', claims: tm.claims }, o)) || '<div class="empty">Nog geen data.</div>';
    $('teamDecade').innerHTML = S.groupBarsHtml(S.groupStats(merged, songs, (s) => S.decadeOf(s.y) + 's'), Object.assign({ kind: 'decade', claims: tm.claims }, o)) || '<div class="empty">Nog geen data.</div>';
  }

  function userCard(r) {
    const me = state.user && r.uid === state.user.uid ? ' (jij)' : '';
    const kn = r.known ? S.knownCount(S.knownDecode(r.known, maxPos()), state.songs) : null;   // totaalscore uit de samenvatting
    const el = document.createElement('div'); el.className = 'ucard';
    el.innerHTML = '<button type="button" class="uhead" aria-expanded="false"><span class="uname">' + S.esc(personName(r) + me) +
      '</span><b class="uscore">' + (kn && kn.played ? Math.round(100 * (kn.artist + kn.title) / (2 * kn.played)) + '%' : '–') + '</b><small>' + (kn && kn.played ? kn.played + ' nummers · ' : (r.count === null ? '' : r.count + ' antwoorden · ')) + 'laatst actief ' + fmtDate(r.updated) + '</small><i class="chev" aria-hidden="true">▾</i></button>' +
      '<div class="ubody" hidden><div class="card-head"><span class="ulabel hint"></span>' +
      '<div class="seg small" role="group" aria-label="Weergave"><button type="button" data-uscope="total" class="on">Totaal</button><button type="button" data-uscope="last">Laatste ronde</button></div></div>' +
      '<div class="uover"></div></div>';
    const head = el.querySelector('.uhead'), body = el.querySelector('.ubody');
    const u = { data: null, scope: 'total', loading: false };
    const render = () => {
      if (!u.data) return;
      const kk = S.knownCount(S.knownFrom(u.data.answers, maxPos()), state.songs);
      if (kk.played) el.querySelector('.uscore').textContent = Math.round(100 * (kk.artist + kk.title) / (2 * kk.played)) + '%';
      el.querySelectorAll('[data-uscope]').forEach((b) => b.classList.toggle('on', b.dataset.uscope === u.scope));
      const st = u.data.state || {}, answers = u.data.answers, label = el.querySelector('.ulabel'), over = el.querySelector('.uover');
      if (u.scope === 'last') {
        const all = (st.rounds || []).filter((x) => x.mode !== 'chain').concat(st.main ? [st.main] : [], st.current && !st.current.ref ? [st.current] : []);
        const rec = (x) => answers.reduce((m, y) => (y.r === x.id ? Math.max(m, y.ts || 0) : m), x.start);
        const rd = all.reduce((best, x) => (!best || rec(x) > rec(best) ? x : best), null);
        if (!rd) { label.textContent = 'Nog geen ronde gespeeld.'; over.innerHTML = overviewHtml([], {}); return; }
        label.textContent = rd.label + ' · ' + fmtDate(rd.start) + (rd.end ? '' : ' (bezig)');
        over.innerHTML = overviewHtml(answers.filter((x) => x.r === rd.id), {});
      } else { label.textContent = 'Alle antwoorden bij elkaar'; over.innerHTML = overviewHtml(answers, { total: true }); }
    };
    el.preload = async () => { if (u.data || u.loading) return; u.loading = true; try { u.data = await state.sync.loadUser(r.uid); render(); } catch (e) { /* score blijft – */ } u.loading = false; };
    head.addEventListener('click', async () => {
      const open = body.hidden;
      body.hidden = !open; head.setAttribute('aria-expanded', String(open)); el.classList.toggle('open', open);
      if (open && !u.data && !u.loading) {
        u.loading = true; el.querySelector('.ulabel').textContent = 'Laden…';
        try { u.data = await state.sync.loadUser(r.uid); render(); }
        catch (e) { el.querySelector('.ulabel').textContent = 'Laden mislukt: ' + (e && e.message ? e.message : e); }
        u.loading = false;
      }
    });
    el.querySelector('.seg').addEventListener('click', (e) => {
      const b = e.target.closest('button[data-uscope]'); if (b) { u.scope = b.dataset.uscope; render(); }
    });
    return el;
  }

  $('exportBtn').addEventListener('click', exportXlsx);
  $('teamTabs').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-tab]'); if (!b) return;
    tm.tab = b.dataset.tab;
    document.querySelectorAll('#teamTabs button').forEach((x) => x.classList.toggle('on', x === b));
    $('teamPane1').hidden = tm.tab !== 'sam'; $('teamPane2').hidden = tm.tab !== 'ov';
    if (tm.tab === 'ov') refreshClaims().then(renderTeam);
  });
  $('teamPane2').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-prac]'); if (!b || !tm.team) return;
    const kind = b.dataset.prac, key = b.dataset.key;
    const inCat = (s) => kind === 'genre' ? s.gn === key : S.decadeOf(s.y) + 's' === key;
    const list = state.songs.filter((s) => inCat(s) && (tm.team[s.p] & 3) !== 3);
    const claim = { id: kind + '_' + key.replace(/[^A-Za-z0-9]+/g, '_'), kind: kind, key: key, members: tm.sel.slice() };
    startRound(list, 'tile', ['team'], 'Team: ' + key + ' (niet of fout)', { claim: claim });
    if (state.current && state.current.claim && state.current.claim.id === claim.id) {
      claimList(kind, key); liveSync();
    }
  });
  $('teamAuto').addEventListener('click', () => { tm.sel = S.modelAuto(tm.fit, TEAM_SIZE, MIN_TESTED); renderTeam(); });
  $('teamSel').addEventListener('click', (e) => { const b = e.target.closest('button[data-rm]'); if (b) { tm.sel = tm.sel.filter((x) => x !== b.dataset.rm); renderTeam(); } });
  $('teamCand').addEventListener('click', (e) => { const b = e.target.closest('button[data-add]'); if (b && tm.sel.length < TEAM_SIZE) { tm.sel.push(b.dataset.add); renderTeam(); } });
  $('teamLegend').addEventListener('click', (e) => { const b = e.target.closest('button[data-f]'); if (!b) return; tm.off.has(b.dataset.f) ? tm.off.delete(b.dataset.f) : tm.off.add(b.dataset.f); renderTeam(); });
  $('teamMode').addEventListener('click', (e) => { const b = e.target.closest('button[data-m]'); if (b) { tm.mode = b.dataset.m; renderTeam(); } });
  $('teamSort').addEventListener('click', (e) => { const b = e.target.closest('button[data-s]'); if (b) { tm.sort = b.dataset.s; renderTeam(); } });
  $('menuBtn').addEventListener('click', (e) => {
    e.stopPropagation(); closeUserMenu();
    const m = $('menuList'); m.hidden = !m.hidden; $('menuBtn').setAttribute('aria-expanded', String(!m.hidden));
  });
  document.addEventListener('click', () => { $('menuList').hidden = true; $('menuBtn').setAttribute('aria-expanded', 'false'); });
  $('menuList').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-go]'); if (!b) return;
    $('menuList').hidden = true;
    if (b.dataset.go === 'users') openUsers(); else if (b.dataset.go === 'team') openTeam(); else goHome();
  });
  /* ---------- events ---------- */
  $('homeBtn').addEventListener('click', goHome);
  $('modeSeg').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-mode]');
    if (!b || b.dataset.mode === state.mode) return;
    state.mode = b.dataset.mode; state.values = []; renderHome();
  });
  $('scopeSeg').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-scope]');
    if (b) { state.scope = b.dataset.scope; renderLive(); }
  });
  $('homeScopeSeg').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-hscope]');
    if (b) { state.homeScope = b.dataset.hscope; store.set('homeScope', state.homeScope); renderHomeProgress(); }
  });
  $('resScopeSeg').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-rscope]');
    if (b) { state.resScope = b.dataset.rscope; renderResults(); }
  });
  $('startBtn').addEventListener('click', () => startRound());
  // Tegel op "Jouw voortgang": oefen precies de nummers achter die kleur (binnen Totaal of Laatste ronde)
  $('homeOverview').addEventListener('click', (e) => {
    const t = e.target.closest('button[data-outcome]'); if (!t) return;
    const k = t.dataset.outcome;
    const r = state.homeScope === 'last' ? lastRound() : null;
    const pool = r ? roundAnswers(r.id) : state.answers;
    const ps = Array.from(new Set(pool.filter((x) => S.outcome(x.a, x.t) === k).map((x) => x.p)));
    const list = ps.map((p) => state.byP.get(p)).filter(Boolean);
    startRound(list, 'tile', [k], S.OUTCOME_LABEL[k] + (r ? ' (laatste ronde)' : ''));
  });
  $('resumeBtn').addEventListener('click', () => { if (!state.current) state.current = state.main; if (!state.current) return; unlockAudio(); enterQuiz(); });
  $('endResumeBtn').addEventListener('click', () => { if (!state.current) state.current = state.main; finishRound(false); });
  $('finishBtn').addEventListener('click', () => finishRound(false));
  $('newRoundBtn').addEventListener('click', () => { renderHome(); show('homeView'); });
  $('nextBtn').addEventListener('click', () => { unlockAudio(); nextRound(); });
  $('swapBtn').addEventListener('click', () => {
    if (state.phase !== 'guessing' || !state.current) return;
    unlockAudio(); state.current.idx++; touchState(); state.phase = 'idle'; nextRound();
  });
  document.addEventListener('click', (e) => {
    if (e.target.closest('button[data-outcome]')) return;
    const t = e.target.closest('.ovtap'); if (!t || !ovStore.has(t.dataset.ov)) return;
    openOverview(ovStore.get(t.dataset.ov));
  });
  document.addEventListener('keydown', (e) => {
    if ((e.key === 'Enter' || e.key === ' ') && e.target.classList && e.target.classList.contains('ovtap') && ovStore.has(e.target.dataset.ov)) { e.preventDefault(); openOverview(ovStore.get(e.target.dataset.ov)); }
  });
  $('ovLegend').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-f]'); if (!b) return;
    const k = b.dataset.f; if (ov.off.has(k)) ov.off.delete(k); else ov.off.add(k);
    renderOverviewDlg();
  });
  $('ovMode').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-m]'); if (!b || b.disabled) return;
    ov.mode = b.dataset.m; renderOverviewDlg();
  });
  $('ovClose').addEventListener('click', () => $('ovDlg').close());
  $('ovDlg').addEventListener('click', (e) => { if (e.target === $('ovDlg')) $('ovDlg').close(); });
  $('swapOk').addEventListener('click', () => $('swapDlg').close());
  $('playBtn').addEventListener('click', togglePlay);
  $('guessForm').addEventListener('submit', (e) => {
    e.preventDefault();
    if (state.phase === 'guessing') reveal({ artist: $('artist').value, title: $('title').value, year: $('year').value });
  });

  $('setLength').value = String(state.settings.length);
  $('setYear').checked = !!state.settings.year; $('setLoop').checked = !!state.settings.loop;
  $('setLoop').addEventListener('change', (e) => { state.settings.loop = e.target.checked; touchState(); });
  $('setLength').addEventListener('change', (e) => { state.settings.length = Number(e.target.value); touchState(); });
  $('setMc').checked = !!state.settings.mc;
  $('setMc').addEventListener('change', (e) => { state.settings.mc = e.target.checked; touchState(); });
  $('setYear').addEventListener('change', (e) => { state.settings.year = e.target.checked; touchState(); });
  $('resetBtn').addEventListener('click', () => {
    if (!confirm('Alle voortgang op dit apparaat wissen?' + (state.user ? ' Opgeslagen voortgang in je account komt bij het volgende inloggen terug.' : ''))) return;
    state.answers = []; state.rounds = []; state.current = null; state.main = null; state.lastId = null;
    persistAnswers(); touchState(); renderHome();
  });

  /* ---------- inloggen (optioneel, Firebase) ---------- */
  const AUTH_HELP = {
    'auth/unauthorized-domain': 'Dit domein is nog niet toegestaan. Firebase → Authentication → Settings → Authorized domains → voeg reversedaan.github.io toe.',
    'auth/operation-not-allowed': 'Google-inloggen staat nog uit. Firebase → Authentication → Sign-in method → Google → Enable.',
    'auth/popup-blocked': 'Je browser blokkeerde het inlogvenster. Sta pop-ups toe voor deze site en probeer opnieuw.',
    'auth/popup-closed-by-user': 'Het inlogvenster is gesloten voordat je was ingelogd. Opent er geen venster, open de app dan in de browser in plaats van de geïnstalleerde app.',
    'auth/cancelled-popup-request': 'Het inlogvenster is gesloten of er werd al een ander venster geopend. Probeer opnieuw.',
    'auth/network-request-failed': 'Geen verbinding met Google. Probeer opnieuw als je online bent.',
    'auth/web-storage-unsupported': 'Deze browser blokkeert opslag die inloggen nodig heeft. Zet cookies/website-gegevens aan of gebruik een andere browser.'
  };
  function authMsg(e, fallback) {
    const code = e && e.code ? e.code : '';
    const box = $('authMsg');
    if (!e && !fallback) { box.hidden = true; return; }
    box.textContent = (AUTH_HELP[code] || fallback || 'Inloggen mislukt.') + (code ? ' (' + code + ')' : (e && e.message ? ' (' + e.message + ')' : ''));
    box.hidden = false;
    if (window.console) console.error('inloggen:', e);
  }
  function renderAuth() {
    const cfg = window.T2K_FIREBASE;
    const ab = $('authBtn');
    const who = state.user && (state.user.displayName || state.user.email);
    $('umAuth').textContent = state.user ? 'Uitloggen' : 'Inloggen';
    ab.title = who ? 'Gebruikersmenu (' + who + ')' : 'Gebruikersmenu';
    if (!cfg) $('syncInfo').textContent = 'Inloggen is nog niet ingesteld (zie README). Voortgang staat alleen op dit apparaat.';
    else if (!state.user) $('syncInfo').textContent = 'Niet ingelogd: voortgang staat alleen op dit apparaat.';
  }

  function mergeRemote(remote) {
    const have = new Set(state.answers.map((a) => a.id));
    const extra = (remote.answers || []).filter((a) => !have.has(a.id));
    if (extra.length) { state.answers = state.answers.concat(extra).sort((a, b) => a.ts - b.ts); persistAnswers(); }
    const rs = remote.state;
    if (rs) {
      const byId = new Map(state.rounds.map((r) => [r.id, r]));
      for (const r of rs.rounds || []) if (!byId.has(r.id) || (r.end && !byId.get(r.id).end)) byId.set(r.id, r);
      state.rounds = Array.from(byId.values()).sort((a, b) => a.start - b.start);
      if ((rs.stateUpdated || 0) > state.stateUpdated) {
        state.current = rs.current || null;
        if ('main' in rs) state.main = rs.main || null;
        fixRef();
        Object.assign(state.settings, rs.settings || {});
        $('setLength').value = String(state.settings.length); $('setYear').checked = !!state.settings.year; $('setLoop').checked = !!state.settings.loop; $('setMc').checked = !!state.settings.mc;
      }
      if (state.current && state.rounds.some((r) => r.id === state.current.id)) state.current = null;
      if (state.main && state.rounds.some((r) => r.id === state.main.id)) { if (state.current === state.main) state.current = null; state.main = null; }
    }
    touchState();
  }

  // Eenmalig, bij het eerste inloggen met een nieuw account: lokale punten meenemen of niet.
  function askMigrate(n) {
    return new Promise((resolve) => {
      const d = $('migDlg');
      $('migText').textContent = 'Op dit apparaat staan al ' + n + (n === 1 ? ' antwoord' : ' antwoorden') + '. Wil je die aan dit account koppelen?';
      const done = (v) => { d.close(); resolve(v); };
      $('migKeep').onclick = () => done(true);
      $('migFresh').onclick = () => done(false);
      d.addEventListener('cancel', (e) => e.preventDefault(), { once: true }); // niet wegklikken zonder keuze
      d.showModal();
    });
  }

  async function onUser(u) {
    state.user = u; renderAuth();
    if (!u) setAdmin(false);
    if (u) $('authMsg').hidden = true;
    if (!u) return;
    $('syncInfo').textContent = 'Synchroniseren…';
    try {
      if (state.answers.length && await state.sync.isNewAccount()) {
        const keep = await askMigrate(state.answers.length);
        if (!keep) { state.answers = []; state.rounds = []; state.current = null; state.main = null; state.lastId = null; persistAnswers(); touchState(); }
      }
      const remote = await state.sync.reconcile(state.answers);
      mergeRemote(remote);
      if (state.phase === 'idle' && !$('homeView').hidden) renderHome();
      state.sync.isAdmin().then(setAdmin);
      state.sync.pushKnown(knownStr()).catch(() => {});
      liveSync();
      $('syncInfo').textContent = 'Gesynchroniseerd als ' + (u.displayName || u.email || 'gebruiker') + '.';
    } catch (e) { $('syncInfo').textContent = 'Synchroniseren mislukt: ' + (e && e.message ? e.message : e); }
  }

  async function startSync() {
    renderAuth();
    if (!window.T2K_FIREBASE) return;
    try {
      const mod = await import('./sync.js');
      state.sync = await mod.init(window.T2K_FIREBASE, { onUser: onUser, onError: (e) => authMsg(e) });
    } catch (e) {
      state.syncError = e;
      $('syncInfo').textContent = 'Inloggen niet beschikbaar (offline?).';
    }
  }

  function openSettings() {
    stopChainTimer(); state.runId++; audio.pause();
    if (state.phase === 'loading' || state.phase === 'guessing') state.phase = 'idle';
    show('settingsView');
  }
  const closeUserMenu = () => { $('userMenu').hidden = true; $('authBtn').setAttribute('aria-expanded', 'false'); };
  $('authBtn').addEventListener('click', (e) => {
    e.stopPropagation(); $('menuList').hidden = true;
    const m = $('userMenu'); m.hidden = !m.hidden; $('authBtn').setAttribute('aria-expanded', String(!m.hidden));
  });
  document.addEventListener('click', closeUserMenu);
  $('userMenu').addEventListener('click', async (e) => {
    const b = e.target.closest('button[data-um]'); if (!b) return;
    closeUserMenu();
    if (b.dataset.um === 'settings') { openSettings(); return; }
    authMsg(null);
    if (!window.T2K_FIREBASE) { authMsg(null, 'Inloggen is nog niet ingesteld. Zie de README voor de Firebase-stappen.'); return; }
    if (!state.sync) { authMsg(state.syncError || null, 'Inloggen kon niet laden. Ben je online? Ververs de pagina en probeer opnieuw.'); return; }
    try {
      if (state.user) { if (confirm('Uitloggen?')) await state.sync.signOut(); }
      else { b.disabled = true; b.textContent = 'Bezig…'; await state.sync.signIn(); }
    } catch (err) { authMsg(err, 'Inloggen mislukt.'); }
    finally { b.disabled = false; renderAuth(); }
  });

  /* ---------- muziekquiz: vaste lijst voor de quizmaster (los van rondes, score en team) ---------- */
  const qa = $('qAudio'), qPicks = store.get('qPicks', null) || { chain: store.get('qPick', {}) };
  const QLS = window.Setlists.map((l) => Object.assign({ i: 0, open: new Set(), pick: qPicks[l.id] = qPicks[l.id] || {}, v: l.songs.map(() => null), loading: false, retried: false }, l));
  let q = QLS[0], qLen = store.get('qLen', 20);   // q = de geopende lijst
  const ANS = 10, ans = { on: false, back: 0 };     // antwoordscherm: 10 seconden per nummer
  const qMax = () => (ans.on ? ANS : qLen);
  const qCur = (i) => { const v = q.v[i]; return v && v.length ? v.find((x) => x.k === q.pick[i]) || v[0] : null; };
  const OTHER = /\b(live|remix|mix|acoustic|sped up|slowed|version|edit|unplugged|demo)\b/i;

  // Alle bruikbare versies van een nummer, beste eerst: Deezer, en iTunes als Deezer niets heeft.
  async function qVersions(song) {
    const first = song.a.split(/\s*(?:&|,|\bft\b\.?)\s*/i)[0], title = cleanTitle(song.t), out = new Map(), must = song.must && new RegExp(song.must, 'i');
    const add = (src, id, url, t, a, al) => {
      if (!url) return;
      const r = rank(song, t.replace(/\s*[([].*$/, ''), a, t + ' ' + al), k = src + id;
      if (r.tt < 0.6 || r.aa < 0.5 || out.has(k)) return;
      const ok = !must || must.test(a + ' ' + t + ' ' + al);
      out.set(k, { k: k, url: url.replace(/^http:/, 'https:'), name: a + ' – ' + t, album: al, warn: !ok, score: r.score - (OTHER.test(t) ? 0.4 : 0) - (ok ? 0 : 1) });
    };
    for (const s of ['artist:"' + song.a + '" track:"' + title + '"', 'artist:"' + first + '" track:"' + title + '"', song.a + ' ' + title]) {
      try {
        const res = await jsonp('https://api.deezer.com/search?limit=15&q=' + encodeURIComponent(s));
        for (const r of (res && res.data) || []) add('d', r.id, r.preview, r.title || '', (r.artist && r.artist.name) || '', (r.album && r.album.title) || '');
      } catch (e) { /* volgende bron */ }
      if ([...out.values()].some((x) => x.score >= 1.9)) break;
    }
    if (![...out.values()].some((x) => !x.warn)) {
      try {
        const res = await jsonp('https://itunes.apple.com/search?media=music&entity=song&limit=15&term=' + encodeURIComponent(song.a + ' ' + title));
        for (const r of (res && res.results) || []) add('i', r.trackId, r.previewUrl, r.trackName || '', r.artistName || '', r.collectionName || '');
      } catch (e) { /* volgende bron */ }
    }
    const list = [...out.values()].sort((x, y) => y.score - x.score).slice(0, 8);
    return list;
  }
  async function qLoad() {   // na elkaar ophalen, zodat Deezer niet te veel verzoeken tegelijk krijgt
    const l = q;   // blijft bij deze lijst, ook als je intussen een andere opent
    if (l.loading) return;
    l.loading = true;
    const draw = () => { if (l === q) qRender(); };
    try {
      for (let n = 0, from = l.i; n < l.songs.length; n++) {
        const i = (from + n) % l.songs.length;
        if (l.v[i] && l.v[i].length) continue;
        l.v[i] = null; draw();
        l.v[i] = await qVersions(l.songs[i]);
        if (l === q && i === l.i) { qSet(); if (ans.on) qPlay(true); }
        draw();
      }
    } finally { l.loading = false; draw(); }
  }
  function qSet() {   // fragment van het huidige nummer klaarzetten
    qa.pause(); q.retried = false;
    const c = qCur(q.i);
    if (c) { qa.src = c.url; qa.load(); } else qa.removeAttribute('src');
    qBar(0);
  }
  function qBar(t) { $('qFill').style.width = Math.min(100, t / qMax() * 100) + '%'; $('aFill').style.width = $('qFill').style.width; $('qTime').textContent = fmt(Math.min(t, qMax())) + ' / ' + fmt(qMax()); }
  function qGo(i) { if (i < 0 || i >= q.songs.length) return; q.i = i; $('qStatus').textContent = ''; qSet(); qRender(); }
  function qPlay(restart) {
    if (!qCur(q.i)) return;
    if (restart || qa.ended || qa.currentTime >= qMax() - 0.2) { try { qa.currentTime = 0; } catch (e) { /* nog niet geladen */ } }
    const p = qa.play();
    if (p && p.catch) p.catch((e) => { if (e.name === 'NotAllowedError') $('qStatus').textContent = 'Tik nog een keer op ▶'; });
  }
  function qRender() {
    const n = q.songs.length, s = q.songs[q.i], c = qCur(q.i), shown = q.open.has(q.i), all = q.open.size === n;
    $('qTitle').textContent = q.title;
    $('qNum').textContent = 'Nummer ' + (q.i + 1) + ' van ' + n;
    $('qPlay').disabled = $('qAgain').disabled = !c;
    $('qPlay').textContent = qa.paused ? '▶' : '❚❚'; $('qPlay').setAttribute('aria-label', qa.paused ? 'Speel fragment af' : 'Pauzeer');
    $('qPrev').disabled = q.i === 0; $('qNext').disabled = q.i === n - 1;
    $('qShow').textContent = shown ? 'Verberg antwoord' : 'Toon antwoord';
    $('qAnswer').hidden = !shown;
    $('qAnswer').innerHTML = '<b>' + S.esc(s.t) + '</b><span>' + S.esc(s.a) + ' · ' + s.y + '</span>';
    if (!c) $('qStatus').textContent = q.v[q.i] ? 'Geen fragment gevonden' : 'Fragment zoeken…';
    else if (/^(Geen|Fragment)/.test($('qStatus').textContent)) $('qStatus').textContent = '';
    const v = q.v[q.i] || [];
    $('qVer').hidden = v.length < 2;
    $('qFound').hidden = !shown || !c;
    if (c) $('qFound').textContent = 'Versie ' + (v.indexOf(c) + 1) + ' van ' + v.length + ': ' + c.name + ' (' + c.album + ')';
    $('qAll').textContent = all ? 'Verberg alles' : 'Toon alles';
    $('qRetry').hidden = q.loading || !q.v.some((x) => x && !x.length);
    document.querySelectorAll('#qLen button').forEach((b) => b.classList.toggle('on', Number(b.dataset.l) === qLen));
    $('qList').innerHTML = q.songs.map((x, i) => {
      const f = qCur(i), note = !q.v[i] ? 'zoeken…' : !f ? 'geen fragment' : f.warn ? '⚠︎ controleer versie' : '';
      return '<li><button type="button" data-i="' + i + '"' + (i === q.i ? ' class="on" aria-current="true"' : '') + '><i>' + (i + 1) + '</i><span>' +
        (q.open.has(i) ? '<b>' + S.esc(x.t) + '</b><small>' + S.esc(x.a) + ' · ' + x.y + '</small>' : 'Nummer ' + (i + 1)) + '</span><em>' + note + '</em></button></li>';
    }).join('');
    if (ans.on) aRender();
  }

  /* antwoordscherm: groot nummer, titel en artiest, met het fragment erbij */
  function aRender() {
    const s = q.songs[q.i], n = q.songs.length, c = qCur(q.i);
    $('aRound').textContent = 'Antwoorden · ' + q.title;
    $('aNum').textContent = q.i + 1; $('aNum').setAttribute('aria-label', 'Nummer ' + (q.i + 1));
    if ($('aTitle').textContent !== s.t) { $('aBody').classList.remove('in'); void $('aBody').offsetWidth; $('aBody').classList.add('in'); }
    $('aTitle').textContent = s.t; $('aArtist').textContent = s.a;
    $('aPrev').disabled = q.i === 0; $('aNext').disabled = q.i === n - 1;
    $('aPlay').disabled = !c; $('aPlay').textContent = qa.paused ? '▶ Speel af' : '❚❚ Pauze';
    $('aStatus').textContent = $('qStatus').textContent;
    $('aStops').innerHTML = q.songs.map((x, i) => '<button type="button" data-i="' + i + '" class="' + (i === q.i ? 'now' : i < q.i ? 'done' : '') + '" aria-label="Nummer ' + (i + 1) + '"' + (i === q.i ? ' aria-current="step"' : '') + '>' + (i + 1) + '</button>').join('');
  }
  function aGo(i) { if (i < 0 || i >= q.songs.length) return; qGo(i); qPlay(true); }
  function aOpen() {
    ans.on = true; ans.back = q.i;
    $('answers').hidden = false; document.body.classList.add('answering');
    aGo(0); $('aNext').focus({ preventScroll: true });
    const el = document.documentElement;
    if (el.requestFullscreen && !document.fullscreenElement) el.requestFullscreen().catch(() => {});
  }
  function aClose() {
    if (!ans.on) return;
    ans.on = false; $('answers').hidden = true; document.body.classList.remove('answering');
    qGo(ans.back); $('qAnswers').focus({ preventScroll: true });
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  }
  $('qAnswers').addEventListener('click', aOpen);
  $('aClose').addEventListener('click', aClose);
  $('aPrev').addEventListener('click', () => aGo(q.i - 1));
  $('aNext').addEventListener('click', () => aGo(q.i + 1));
  $('aPlay').addEventListener('click', () => { if (qa.paused) qPlay(); else qa.pause(); });
  $('aStops').addEventListener('click', (e) => { const b = e.target.closest('button[data-i]'); if (b) aGo(Number(b.dataset.i)); });
  document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement) aClose(); });
  document.addEventListener('keydown', (e) => {
    if (!ans.on) return;
    if (e.key === 'Escape') aClose();
    else if (e.key === 'ArrowRight' || e.key === 'PageDown') aGo(q.i + 1);
    else if (e.key === 'ArrowLeft' || e.key === 'PageUp') aGo(q.i - 1);
    else if (e.key === ' ' && !(e.target.closest && e.target.closest('#answers button'))) $('aPlay').click();
    else return;
    e.preventDefault();
  });
  $('setlinks').innerHTML = QLS.map((l, n) => '<button type="button" class="ghost setlink" data-n="' + n + '"><span><b>Muziekquiz: ' + S.esc(l.title) + '</b><small>' + l.songs.length + ' fragmenten op volgorde, voor de quizmaster</small></span><span aria-hidden="true">›</span></button>').join('');
  $('setlinks').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-n]'); if (!b) return;
    q = QLS[Number(b.dataset.n)]; $('qStatus').textContent = '';
    show('setlistView'); qSet(); qRender(); qLoad();
  });
  $('qBack').addEventListener('click', () => show('settingsView'));
  $('qPlay').addEventListener('click', () => { if (qa.paused) qPlay(); else qa.pause(); });
  $('qAgain').addEventListener('click', () => qPlay(true));
  $('qPrev').addEventListener('click', () => qGo(q.i - 1));
  $('qNext').addEventListener('click', () => qGo(q.i + 1));
  $('qRetry').addEventListener('click', qLoad);
  $('qShow').addEventListener('click', () => { if (!q.open.delete(q.i)) q.open.add(q.i); qRender(); });
  $('qAll').addEventListener('click', () => { q.open = new Set(q.open.size === q.songs.length ? [] : q.songs.keys()); qRender(); });
  $('qVer').addEventListener('click', () => {
    const v = q.v[q.i]; q.pick[q.i] = v[(v.indexOf(qCur(q.i)) + 1) % v.length].k; store.set('qPicks', qPicks);
    qSet(); qRender(); qPlay(true);
  });
  $('qLen').addEventListener('click', (e) => { const b = e.target.closest('button[data-l]'); if (!b) return; qLen = Number(b.dataset.l); store.set('qLen', qLen); qBar(qa.currentTime || 0); qRender(); });
  $('qList').addEventListener('click', (e) => { const b = e.target.closest('button[data-i]'); if (b) { qGo(Number(b.dataset.i)); window.scrollTo({ top: 0, behavior: 'smooth' }); } });
  ['play', 'pause', 'ended'].forEach((ev) => qa.addEventListener(ev, qRender));
  qa.addEventListener('timeupdate', () => { qBar(qa.currentTime); if (qa.currentTime >= qMax() && !qa.paused) qa.pause(); });
  qa.addEventListener('error', async () => {   // Deezer-links verlopen na een tijdje: één keer een verse link halen
    if (!qa.getAttribute('src')) return;
    const l = q, i = l.i;
    if (l.retried) { $('qStatus').textContent = 'Fragment werkt niet, probeer een andere versie'; return; }
    $('qStatus').textContent = 'Fragment opnieuw ophalen…';
    const v = await qVersions(q.songs[i]);
    if (v.length) l.v[i] = v;
    if (l !== q || i !== l.i) return;
    qSet(); q.retried = true; $('qStatus').textContent = 'Klaar: tik op ▶'; qRender(); if (ans.on) qPlay(true);
  });

  /* ---------- start ---------- */
  async function init() {
    try {
      const res = await fetch('data/top2000.json', { cache: 'no-cache' });
      const data = await res.json();
      state.songs = data.songs; state.meta = data.meta || {};
      state.byP = new Map(state.songs.concat(TUVA).map((s) => [s.p, s]));
    } catch (e) { $('modeHint').textContent = 'Lijst laden mislukt.'; return; }
    if (state.meta.demo) {
      const b = $('demoBanner');
      b.textContent = 'Demo-lijst met ' + state.songs.length + ' nummers. De volledige Top 2000 volgt.';
      b.hidden = false;
    }
    // een ronde die naar onbekende nummers verwijst (lijst vervangen) vervalt
    if (state.current && !state.current.order.every((p) => state.byP.has(p))) state.current = null;
    if (state.main && !state.main.order.every((p) => state.byP.has(p))) { if (state.current === state.main) state.current = null; state.main = null; }
    renderHome(); show('homeView');
    startSync();
  }

  if ('serviceWorker' in navigator) {
    // Een nieuwe versie van de app neemt het over: één keer automatisch herladen zodat je meteen de nieuwste ziet.
    const had = !!navigator.serviceWorker.controller; let reloaded = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (had && !reloaded) { reloaded = true; location.reload(); } });
    navigator.serviceWorker.register('sw.js').then((r) => r.update()).catch(() => {});
  }
  init();
})();
