(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const M = window.Matching;

  /* ---------- opslag (veilig) ---------- */
  const store = {
    get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* negeren */ } },
    del(k) { try { localStorage.removeItem(k); } catch (e) { /* negeren */ } }
  };

  const state = {
    songs: [], meta: {},
    settings: Object.assign({ length: 30, range: 0, year: true }, store.get('t2k.settings', {})),
    score: store.get('t2k.score', 0), rounds: store.get('t2k.rounds', 0),
    deck: [], deckIdx: 0,
    song: null, phase: 'idle', // idle | loading | guessing | revealed
    clipStart: 0, clipLen: 30
  };

  const audio = $('audio');

  /* ---------- Deezer / iTunes (JSONP: geen CORS-problemen) ---------- */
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

  function rank(song, title, artist, penaltyText) {
    const tt = M.similarity(M.norm(song.t), M.norm(title));
    const aa = Math.max.apply(null, [M.similarity(M.norm(song.a), M.norm(artist))]
      .concat(M.matchArtist(artist, song.a) ? [1] : []));
    let s = tt + aa;
    if (BAD_WORDS.test(penaltyText) && !BAD_WORDS.test(song.t)) s -= 0.6;
    return { score: s, tt: tt, aa: aa };
  }

  async function findDeezer(song) {
    const clean = song.t.replace(/\(.*?\)|\[.*?\]/g, '').replace(/\s-\s.*$/, '').trim();
    const queries = [
      'artist:"' + song.a + '" track:"' + clean + '"',
      song.a + ' ' + clean
    ];
    let best = null;
    for (const q of queries) {
      let res;
      try { res = await jsonp('https://api.deezer.com/search?limit=15&q=' + encodeURIComponent(q)); }
      catch (e) { continue; }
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

  async function findItunes(song) {
    const clean = song.t.replace(/\(.*?\)|\[.*?\]/g, '').replace(/\s-\s.*$/, '').trim();
    let res;
    try { res = await jsonp('https://itunes.apple.com/search?media=music&entity=song&limit=15&term=' + encodeURIComponent(song.a + ' ' + clean)); }
    catch (e) { return null; }
    let best = null;
    for (const r of (res && res.results) || []) {
      if (!r.previewUrl) continue;
      const sc = rank(song, r.trackName, r.artistName, r.trackName + ' ' + (r.collectionName || ''));
      if (sc.tt < 0.6 || sc.aa < 0.5) continue;
      if (!best || sc.score > best.sc.score) best = { sc: sc, url: r.previewUrl, cover: r.artworkUrl100 };
    }
    return best && { url: best.url, cover: best.cover };
  }

  async function findPreview(song) {
    return (await findDeezer(song)) || (await findItunes(song));
  }

  /* ---------- deck ---------- */
  function filtered() {
    const r = Number(state.settings.range);
    return state.songs.filter((s) => !r || s.p <= r);
  }

  function buildDeck(force) {
    const key = 't2k.deck.' + state.settings.range + '.' + state.songs.length;
    const saved = force ? null : store.get(key, null);
    if (saved && saved.order && saved.idx < saved.order.length) {
      state.deck = saved.order; state.deckIdx = saved.idx;
    } else {
      const order = filtered().map((s) => s.p);
      for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
      state.deck = order; state.deckIdx = 0;
    }
    state.deckKey = key;
  }

  function takeNext() {
    if (state.deckIdx >= state.deck.length) buildDeck(true);
    const p = state.deck[state.deckIdx++];
    store.set(state.deckKey, { order: state.deck, idx: state.deckIdx });
    return state.songs.find((s) => s.p === p);
  }

  /* ---------- UI ---------- */
  function fmt(t) { t = Math.max(0, Math.floor(t)); return Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0'); }
  function setStatus(t) { $('status').textContent = t; }

  function renderScore() {
    $('scoreTotal').textContent = state.score;
    $('roundNo').textContent = state.rounds;
  }

  function setInputs(enabled) {
    ['artist', 'title', 'year', 'checkBtn', 'skipBtn'].forEach((id) => { $(id).disabled = !enabled; });
  }

  function setPlayIcon() { $('playBtn').textContent = audio.paused ? '▶' : '❚❚'; }

  async function nextRound() {
    if (state.phase === 'loading') return;
    state.phase = 'loading';
    $('result').hidden = true;
    $('nextBtn').disabled = true;
    $('nextBtn').textContent = 'Laden…';
    $('playBtn').disabled = true;
    setInputs(false);
    audio.pause();
    ['artist', 'title', 'year'].forEach((id) => { $(id).value = ''; });
    setStatus('Fragment zoeken…');

    let song = null, preview = null;
    for (let tries = 0; tries < 8 && !preview; tries++) {
      song = takeNext();
      preview = await findPreview(song);
    }
    if (!preview) {
      state.phase = 'idle';
      setStatus('Geen fragment gevonden. Controleer je verbinding.');
      $('nextBtn').disabled = false;
      $('nextBtn').textContent = 'Opnieuw proberen';
      return;
    }

    state.song = song; state.cover = preview.cover;
    state.clipLen = Number(state.settings.length) || 30;
    state.clipStart = state.clipLen < 30 ? Math.random() * (30 - state.clipLen) : 0;
    audio.src = preview.url;
    audio.load();
    state.phase = 'guessing';
    setInputs(true);
    $('playBtn').disabled = false;
    $('nextBtn').hidden = true;
    $('artist').focus({ preventScroll: true });
    setStatus('Luister…');
    startClip();
  }

  function startClip() {
    const go = () => {
      try { audio.currentTime = state.clipStart; } catch (e) { /* later opnieuw */ }
      audio.play().then(setPlayIcon).catch(() => { setStatus('Tik op ▶ om te luisteren'); setPlayIcon(); });
    };
    if (audio.readyState >= 1) go(); else audio.addEventListener('loadedmetadata', go, { once: true });
  }

  function togglePlay() {
    if (audio.paused) {
      if (audio.currentTime >= state.clipStart + state.clipLen - 0.2) audio.currentTime = state.clipStart;
      audio.play().catch(() => {});
    } else audio.pause();
  }

  audio.addEventListener('play', setPlayIcon);
  audio.addEventListener('pause', setPlayIcon);
  audio.addEventListener('timeupdate', () => {
    const el = audio.currentTime - state.clipStart;
    if (el >= state.clipLen) { audio.pause(); audio.currentTime = state.clipStart; $('barFill').style.width = '100%'; $('timeLabel').textContent = fmt(state.clipLen); setStatus('Einde fragment · tik ▶ voor herhalen'); return; }
    $('barFill').style.width = Math.max(0, Math.min(100, (el / state.clipLen) * 100)) + '%';
    $('timeLabel').textContent = fmt(Math.max(0, el));
  });
  audio.addEventListener('error', () => { if (state.phase === 'guessing') setStatus('Afspelen mislukt, probeer ‘Geen idee’ en volgende'); });

  function reveal(guess) {
    const s = state.song;
    const okA = guess ? M.matchArtist(guess.artist, s.a) : false;
    const okT = guess ? M.matchTitle(guess.title, s.t) : false;
    const yearGiven = guess && String(guess.year).trim() !== '';
    const okY = yearGiven ? M.matchYear(guess.year, s.y) : false;
    const pts = (okA ? 1 : 0) + (okT ? 1 : 0) + (state.settings.year && okY ? 1 : 0);

    state.score += pts; state.rounds += 1;
    store.set('t2k.score', state.score); store.set('t2k.rounds', state.rounds);
    renderScore();

    $('revTitle').textContent = s.t;
    $('revArtist').textContent = s.a;
    $('revMeta').textContent = s.y + ' · positie ' + s.p + ' in de Top 2000 ' + (state.meta.edition || '');
    const img = $('cover');
    if (state.cover) { img.src = state.cover; img.hidden = false; } else img.hidden = true;

    mark('chkArtist', guess ? (okA ? 'ok' : 'bad') : 'bad', 'Artiest' + (guess && guess.artist ? ': ' + guess.artist : ''));
    mark('chkTitle', guess ? (okT ? 'ok' : 'bad') : 'bad', 'Titel' + (guess && guess.title ? ': ' + guess.title : ''));
    mark('chkYear', yearGiven ? (okY ? 'ok' : 'bad') : 'na',
      'Jaar' + (yearGiven ? ': ' + guess.year : ' (niet ingevuld)') + (state.settings.year ? '' : ' (telt niet mee)'));
    $('points').textContent = '+' + pts + ' ' + (pts === 1 ? 'punt' : 'punten');

    $('result').hidden = false;
    state.phase = 'revealed';
    setInputs(false);
    $('nextBtn').hidden = false; $('nextBtn').disabled = false; $('nextBtn').textContent = 'Volgende';
    $('nextBtn').focus({ preventScroll: true });
    $('result').scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }

  function mark(id, cls, text) { const el = $(id); el.className = cls; el.textContent = text; }

  /* ---------- events ---------- */
  $('guessForm').addEventListener('submit', (e) => {
    e.preventDefault();
    if (state.phase !== 'guessing') return;
    reveal({ artist: $('artist').value, title: $('title').value, year: $('year').value });
  });
  $('skipBtn').addEventListener('click', () => { if (state.phase === 'guessing') reveal(null); });
  $('nextBtn').addEventListener('click', nextRound);
  $('playBtn').addEventListener('click', togglePlay);

  $('setLength').value = String(state.settings.length);
  $('setRange').value = String(state.settings.range);
  $('setYear').checked = !!state.settings.year;
  function saveSettings() { store.set('t2k.settings', state.settings); }
  $('setLength').addEventListener('change', (e) => { state.settings.length = Number(e.target.value); saveSettings(); });
  $('setRange').addEventListener('change', (e) => { state.settings.range = Number(e.target.value); saveSettings(); buildDeck(false); });
  $('setYear').addEventListener('change', (e) => { state.settings.year = e.target.checked; saveSettings(); });
  $('resetBtn').addEventListener('click', () => {
    if (!confirm('Score en volgorde resetten?')) return;
    state.score = 0; state.rounds = 0;
    store.set('t2k.score', 0); store.set('t2k.rounds', 0);
    store.del(state.deckKey); buildDeck(true); renderScore();
  });

  /* ---------- start ---------- */
  async function init() {
    renderScore();
    try {
      const res = await fetch('data/top2000.json', { cache: 'no-cache' });
      const data = await res.json();
      state.songs = data.songs; state.meta = data.meta || {};
    } catch (e) {
      setStatus('Lijst laden mislukt'); return;
    }
    if (state.meta.demo) {
      const b = $('demoBanner');
      b.textContent = 'Demo-lijst met ' + state.songs.length + ' nummers. De volledige Top 2000 volgt.';
      b.hidden = false;
    }
    buildDeck(false);
  }

  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
  init();
})();
