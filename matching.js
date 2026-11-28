/* Tolerant vergelijking van titel / artiest / jaar. Werkt in browser (window.Matching) en Node (require). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Matching = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  function norm(s) {
    s = String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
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

  function artistParts(artist) {
    const parts = String(artist || '')
      .split(/\s*(?:&|,|\/|\+|\bfeat\.?|\bft\.?|\bfeaturing\b|\bvs\.?|\ben\b|\band\b)\s*/i)
      .map(norm).filter(Boolean);
    return [norm(artist)].concat(parts);
  }

  function matchTitle(guess, title) {
    return close(norm(guess), norm(title));
  }

  function matchArtist(guess, artist) {
    const g = norm(guess);
    return artistParts(artist).some(function (a) { return close(g, a); });
  }

  function matchYear(guess, year) {
    const g = parseInt(String(guess || '').trim(), 10);
    return Number.isFinite(g) && g === Number(year);
  }

  return { norm: norm, similarity: similarity, matchTitle: matchTitle, matchArtist: matchArtist, matchYear: matchYear };
});
