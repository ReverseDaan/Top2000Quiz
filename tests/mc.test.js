const test = require('node:test'), assert = require('node:assert');
const S = require('../stats.js');
const raw = require('../data/top2000.json'), songs = Array.isArray(raw) ? raw : raw.songs;
test('meerkeuze: 4 unieke opties met het goede antwoord erbij', () => {
  for (let i = 0; i < 300; i++) {
    const s = songs[Math.floor(Math.random() * songs.length)], o = S.mcOptions(songs, s);
    for (const k of ['artists', 'years']) { assert.equal(o[k].length, 4, k); assert.equal(new Set(o[k]).size, 4, k); }
    assert.ok(o.artists.includes(s.a) && o.years.includes(s.y));
    o.artists.forEach((a) => { const t = o.titlesFor[a]; assert.equal(t.length, 4); assert.equal(new Set(t).size, 4); assert.equal(t.includes(s.t), a === s.a); });
  }
});
test('meerkeuze: afleiders zijn vergelijkbaar (genre en tijd)', () => {
  let near = 0, same = 0, n = 0;
  for (let i = 0; i < 200; i++) {
    const s = songs[Math.floor(Math.random() * songs.length)], o = S.mcOptions(songs, s);
    o.years.forEach((y) => { n++; if (Math.abs(y - s.y) <= 8) near++; });
    o.artists.filter((a) => a !== s.a).forEach((a) => { const x = songs.find((q) => q.a === a); if (x && x.gn === s.gn) same++; });
  }
  assert.ok(near / n > 0.95, 'jaren dichtbij ' + near / n); assert.ok(same / 600 > 0.5, 'zelfde genre ' + same / 600);
});
test('meerkeuze: titels van een afleider-artiest zijn echt van die artiest als hij genoeg nummers heeft', () => {
  const s = songs.find((x) => x.a === 'Queen'), o = S.mcOptions(songs, s);
  const own = new Set(songs.filter((x) => x.a === 'Queen').map((x) => x.t));
  assert.ok(o.titlesFor['Queen'].every((t) => own.has(t)));
  o.artists.filter((a) => a !== 'Queen' && songs.filter((x) => x.a === a).length >= 4).forEach((a) => {
    const mine = new Set(songs.filter((x) => x.a === a).map((x) => x.t)); assert.ok(o.titlesFor[a].every((t) => mine.has(t)));
  });
});
