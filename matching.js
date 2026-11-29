/* Tolerant vergelijking van titel / artiest / jaar. Werkt in browser (window.Matching) en Node (require). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Matching = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  function norm(s) {
    s = String(s || '').toLowerCase();
    // letters die niet in een grondletter + accent uiteenvallen
    s = s.replace(/[øð]/g, 'o').replace(/æ/g, 'ae').replace(/œ/g, 'oe').replace(/ß/g, 'ss').replace(/[đ]/g, 'd').replace(/ł/g, 'l').replace(/þ/g, 'th').replace(/ı/g, 'i');
    s = s.normalize('NFD').replace(/[̀-ͯ]/g, '');
    s = s.replace(/\(.*?\)|\[.*?\]/g, ' '); // (Remastered), (Taylor's Version), [Live]
    s = s.replace(/\s-\s.*$/, ' ');          // " - 2011 Remaster"
    s = s.replace(/&/g, ' and ');
    s = s.replace(/['’`´]/g, '');            // don't -> dont
    s = s.replace(/[^a-z0-9]+/g, ' ').trim();
    s = s.replace(/^(the|de|het|a)\s+/, '');
    return s.replace(/\s+/g, ' ');
  }

  function lev(a, b) {
    const m = a.length, n = b.length;
    if (!m) return n;
    if (!n) return m;
    let prev = Array.from({ length: n + 1 }, (_, j) => j);
    for (let i = 1; i <= m; i++) {
      const cur = [i];
      for (let j = 1; j <= n; j++) {
        cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      }
      prev = cur;
    }
    return prev[n];
  }

  function similarity(a, b) {
    if (a === b) return 1;
    const max = Math.max(a.length, b.length);
    return max ? 1 - lev(a, b) / max : 1;
  }

  function close(g, a) {
    if (!g || !a) return false;
    if (g === a) return true;
    const gc = g.replace(/ /g, ''), ac = a.replace(/ /g, '');
    if (gc === ac) return true;
    if (ac.length <= 4) return false;               // korte namen: exact
    const thr = ac.length <= 8 ? 0.8 : 0.84;        // 1 typfout bij 5+ tekens
    return similarity(gc, ac) >= thr;
  }

  // Scheidingstekens tussen artiesten: & , / + feat. ft. featuring vs en and met with x
  const SEP = /\s*(?:&|,|\/|\+|\bfeaturing\b|\bfeat\b\.?|\bft\b\.?|\bvs\b\.?|\ben\b|\band\b|\bmet\b|\bwith\b|\bx\b)\s*/i;
  const SEP_WORDS = new Set(['and', 'en', 'feat', 'ft', 'featuring', 'vs', 'met', 'with', 'x']);

  function splitParts(artist) {
    return String(artist || '').split(SEP).map(norm).filter(Boolean);
  }

  function artistParts(artist) {
    return [norm(artist)].concat(splitParts(artist));
  }

  // zonder scheidingswoorden: "earth wind and fire" en "earth, wind & fire" worden hetzelfde
  function stripSep(n) {
    return n.split(' ').filter((w) => !SEP_WORDS.has(w)).join(' ');
  }

  // Woordenbak: zonder scheidingstekens en in willekeurige volgorde. De woorden van het antwoord moeten
  // precies de woorden van één of meer hele artiesten van het nummer zijn (dus niet maar een deel van een naam).
  function tokens(parts) {
    const out = [];
    parts.forEach(function (p) { p.split(' ').forEach(function (w) { if (w && !SEP_WORDS.has(w)) out.push(w); }); });
    return out;
  }
  function sameBag(gt, at) {
    if (!gt.length || !at.length) return false;
    return gt.every(function (g) { return at.some(function (a) { return close(g, a); }); }) &&
      at.every(function (a) { return gt.some(function (g) { return close(g, a); }); });
  }
  function bagMatch(guess, artist) {
    const gt = tokens(splitParts(guess));
    const ap = splitParts(artist);
    if (ap.length > 6) return false;
    for (let mask = 1; mask < (1 << ap.length); mask++) {
      const sel = [];
      for (let i = 0; i < ap.length; i++) if (mask & (1 << i)) sel.push(ap[i]);
      if (sameBag(gt, tokens(sel))) return true;
    }
    return false;
  }

  function matchTitle(guess, title) {
    return close(norm(guess), norm(title));
  }

  // Maakt niet uit of artiesten gescheiden zijn met &, en, and, feat./ft./featuring of een komma,
  // en ook niet in welke volgorde. Eén van de artiesten noemen mag ook.
  function matchArtist(guess, artist) {
    const g = norm(guess);
    if (!g) return false;
    const answers = artistParts(artist);
    if (answers.some(function (a) { return close(g, a); })) return true;
    if (close(stripSep(g), stripSep(norm(artist)))) return true;
    const gp = splitParts(guess);
    const ap = splitParts(artist);
    if (gp.length > 0 && gp.every(function (x) { return ap.some(function (a) { return close(x, a); }); })) return true;
    return bagMatch(guess, artist);
  }

  function matchYear(guess, year) {
    const g = parseInt(String(guess || '').trim(), 10);
    return Number.isFinite(g) && g === Number(year);
  }

  return { norm: norm, similarity: similarity, matchTitle: matchTitle, matchArtist: matchArtist, matchYear: matchYear };
});
