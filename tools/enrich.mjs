// Verrijkt data/top2000.json met: d (Deezer-track-id), gn (genre via Deezer), g (m/v/x via MusicBrainz).
// Gebruik: node tools/enrich.mjs [--limit N]   (Node 18+, internet nodig; duurt ~20-40 min voor 2000 nummers)
// Stopt je het script, dan hervat je door het opnieuw te starten: alleen ontbrekende velden worden gevuld.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
const require = createRequire(import.meta.url);
const M = require('../matching.js');

const UA = 'Top2000Quiz/1.0 (https://github.com/Reversedaan/Top2000Quiz)';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const last = {};
async function throttled(host, gap, url, fetchFn) {
  const wait = (last[host] || 0) + gap - Date.now();
  if (wait > 0) await sleep(wait);
  last[host] = Date.now();
  for (let attempt = 0; attempt < 4; attempt++) {
    const res = await fetchFn(url, { headers: { 'User-Agent': UA, Accept: 'application/json' } });
    if (res.status === 429 || res.status === 503) { await sleep(2000 * (attempt + 1)); continue; }
    return res.json();
  }
  throw new Error('te veel verzoeken: ' + url);
}

export function mapGender(mb) {
  if (!mb) return undefined;
  if (mb.type === 'Person') return mb.gender === 'Male' ? 'm' : mb.gender === 'Female' ? 'v' : undefined;
  if (mb.type === 'Group' || mb.type === 'Orchestra' || mb.type === 'Choir') return 'x';
  return undefined;
}

export async function findTrack(song, fetchFn = fetch) {
  const clean = song.t.replace(/\(.*?\)|\[.*?\]/g, '').replace(/\s-\s.*$/, '').trim();
  const q = encodeURIComponent('artist:"' + song.a + '" track:"' + clean + '"');
  const res = await throttled('deezer', 130, 'https://api.deezer.com/search?limit=10&q=' + q, fetchFn);
  let best = null;
  for (const r of res.data || []) {
    const tt = M.similarity(M.norm(song.t), M.norm(r.title_short || r.title));
    const aa = M.matchArtist(r.artist && r.artist.name, song.a) ? 1 : M.similarity(M.norm(song.a), M.norm(r.artist && r.artist.name));
    if (tt < 0.6 || aa < 0.5) continue;
    let score = tt + aa + (r.preview ? 0.3 : 0);
    if (/karaoke|tribute|instrumental|cover/i.test(r.title + ' ' + (r.album && r.album.title)) && !/karaoke|tribute|instrumental|cover/i.test(song.t)) score -= 0.6;
    if (!best || score > best.score) best = { score, id: r.id, albumId: r.album && r.album.id };
  }
  return best;
}

export async function genreOfAlbum(albumId, fetchFn = fetch) {
  if (!albumId) return undefined;
  const res = await throttled('deezer', 130, 'https://api.deezer.com/album/' + albumId, fetchFn);
  const g = res && res.genres && res.genres.data && res.genres.data[0];
  return g && g.name && g.id !== -1 ? g.name : undefined;
}

export async function genderOfArtist(name, fetchFn = fetch) {
  const url = 'https://musicbrainz.org/ws/2/artist/?fmt=json&limit=3&query=' + encodeURIComponent('artist:"' + name + '"');
  const res = await throttled('mb', 1100, url, fetchFn);
  const hit = (res.artists || []).find((a) => (a.score || 0) >= 90 && (M.norm(a.name) === M.norm(name) || (a['sort-name'] && M.norm(a['sort-name']) === M.norm(name))));
  return mapGender(hit);
}

export async function enrichAll(songs, { limit = Infinity, fetchFn = fetch, log = console.log } = {}) {
  const artistCache = new Map();
  let done = 0;
  for (const s of songs) {
    if (done >= limit) break;
    const need = !s.d || s.gn === undefined || s.g === undefined;
    if (!need) continue;
    done++;
    try {
      if (!s.d || s.gn === undefined) {
        const t = await findTrack(s, fetchFn);
        if (t) { s.d = s.d || t.id; if (s.gn === undefined) { const gn = await genreOfAlbum(t.albumId, fetchFn); if (gn) s.gn = gn; } }
      }
      if (s.g === undefined) {
        if (!artistCache.has(s.a)) artistCache.set(s.a, await genderOfArtist(s.a, fetchFn));
        const g = artistCache.get(s.a);
        if (g) s.g = g;
      }
    } catch (e) { log('overgeslagen #' + s.p + ' ' + s.t + ': ' + e.message); }
    if (done % 25 === 0) log(done + ' verwerkt (laatste: #' + s.p + ')');
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const file = new URL('../data/top2000.json', import.meta.url);
  const data = JSON.parse(readFileSync(file, 'utf8'));
  const li = process.argv.indexOf('--limit');
  const limit = li > 0 ? Number(process.argv[li + 1]) : Infinity;
  // elke 100 nummers tussentijds opslaan, zodat afbreken niets kost
  const orig = console.log;
  let n = 0;
  await enrichAll(data.songs, { limit, log: (m) => { orig(m); if (++n % 4 === 0) writeFileSync(file, JSON.stringify(data)); } });
  writeFileSync(file, JSON.stringify(data));
  const c = (k) => data.songs.filter((s) => s[k] !== undefined).length;
  orig('Klaar: ' + data.songs.length + ' nummers, Deezer-id ' + c('d') + ', genre ' + c('gn') + ', geslacht ' + c('g'));
}
