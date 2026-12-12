const test = require('node:test'), assert = require('node:assert');
const S = require('../stats.js');
const raw = require('../data/top2000.json'), songs = Array.isArray(raw) ? raw : raw.songs;
test('meerkeuze: 4 unieke opties met het goede antwoord erbij', () => {
  for (let i = 0; i < 300; i++) {
    const s = songs[Math.floor(Math.random() * songs.length)], o = S.mcOptions(songs, s);
    for (const k of ['artists', 'years']) { assert.equal(o[k].length, 4, k); assert.equal(new Set(o[k]).size, 4, k); }
    assert.ok(o.artists.includes(s.a) && o.years.includes(s.y));
    o.artists.forEach((a) => { const t = S.mcPick(o.ownFor[a].concat(['x1', 'x2', 'x3', 'x4']), s, a === s.a); assert.equal(t.length, 4); assert.equal(new Set(t).size, 4); assert.equal(t.includes(s.t), a === s.a); });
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
test('meerkeuze: titels komen alleen uit de lijst van de gekozen artiest, zonder varianten van het goede nummer', () => {
  const s = { p: 1, t: 'Bohemian Rhapsody', a: 'Queen', y: 1975 };
  const pool = ['Bohemian Rhapsody (Live)', 'Under Pressure', 'Radio Ga Ga', 'Bohemian Rhapsody', 'Killer Queen', 'Somebody To Love'];
  for (let i = 0; i < 50; i++) {
    const r = S.mcPick(pool, s, true), w = S.mcPick(pool, s, false);
    assert.equal(r.length, 4); assert.ok(r.includes('Bohemian Rhapsody')); assert.ok(r.every((x) => x === s.t || pool.includes(x)));
    assert.equal(w.length, 4); assert.ok(w.every((x) => !/bohemian/i.test(x) && pool.includes(x)));
  }
  assert.equal(S.mcPick(['Alleen Dit'], s, false).length, 1);
});

test('taal: titels en artiesten van meerkeuze sluiten aan bij de taal van het nummer', () => {
  assert.equal(S.langOf('Ik Leef Niet Meer Voor Jou'), 'nl');
  assert.equal(S.langOf("Don't Stop Believin'"), 'en');
  assert.equal(S.langOf('Je Ne Regrette Rien'), 'fr');
  assert.equal(S.langOf('Alie'), null);
  const L = S.songLangs(songs); let bad = 0, n = 0;
  for (let i = 0; i < 400; i++) {
    const s = songs[Math.floor(Math.random() * songs.length)], sl = L.of(s); if (!sl) continue;
    S.mcOptions(songs, s).artists.filter((a) => a !== s.a).forEach((a) => { n++; const al = L.artist(a); if (al && al !== sl) bad++; });
  }
  assert.equal(bad, 0, bad + ' van ' + n + ' afleiders in een andere taal');
  const q = { p: 1, t: 'Radio Ga Ga', a: 'Queen', y: 1984 };
  for (let i = 0; i < 30; i++) assert.ok(S.mcPick(['Ik Hou Van Jou', 'Zonder Jou', 'Killer Queen', 'Under Pressure', 'Somebody To Love', 'Bicycle Race'], q, true, null, 'en').every((t) => !/jou/i.test(t)));
});

test('taal: Zoutelande en Sterrenstof zijn Nederlands, Zombie niet', () => {
  const L = S.songLangs(songs), f = (t) => songs.find((x) => x.t === t);
  assert.equal(L.of(f('Zoutelande')), 'nl'); assert.equal(L.of(f('Sterrenstof')), 'nl'); assert.equal(L.of(f('Oude Maasweg')), 'nl');
  assert.notEqual(L.of(f('Zombie')), 'nl'); assert.equal(L.of(f('Bohemian Rhapsody')), 'en');
  const unknown = songs.filter((x) => !L.of(x)).length; assert.ok(unknown < songs.length * 0.1, 'onbekend ' + unknown);
});
