const test = require('node:test'), assert = require('node:assert');
const S = require('../stats.js');
const raw = require('../data/top2000.json'), songs = Array.isArray(raw) ? raw : raw.songs;
test('meerkeuze: 4 unieke opties met het goede antwoord erbij', () => {
  for (let i = 0; i < 300; i++) {
    const s = songs[Math.floor(Math.random() * songs.length)], o = S.mcOptions(songs, s);
    for (const k of ['artists', 'titles', 'years']) { assert.equal(o[k].length, 4, k); assert.equal(new Set(o[k]).size, 4, k); }
    assert.ok(o.artists.includes(s.a) && o.titles.includes(s.t) && o.years.includes(s.y));
  }
});
test('meerkeuze: afleiders zijn vergelijkbaar (genre en tijd)', () => {
  let near = 0, same = 0, n = 0;
  for (let i = 0; i < 200; i++) {
    const s = songs[Math.floor(Math.random() * songs.length)], o = S.mcOptions(songs, s);
    o.years.forEach((y) => { n++; if (Math.abs(y - s.y) <= 8) near++; });
    o.titles.filter((t) => t !== s.t).forEach((t) => { const x = songs.find((q) => q.t === t); if (x && x.gn === s.gn) same++; });
  }
  assert.ok(near / n > 0.95, 'jaren dichtbij ' + near / n); assert.ok(same / 600 > 0.4, 'zelfde genre ' + same / 600);
});
