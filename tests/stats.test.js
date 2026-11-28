const test = require('node:test');
const assert = require('node:assert/strict');
const S = require('../stats.js');

const songs = [
  { p: 1, t: 'A', a: 'X', y: 1975, g: 'x', gn: 'Rock' },
  { p: 2, t: 'B', a: 'Y', y: 1983, g: 'm', gn: 'Pop' },
  { p: 3, t: 'C', a: 'Z', y: 1989, g: 'v', gn: 'Pop' },
  { p: 4, t: 'D', a: 'W', y: 2005 }
];

test('uitkomst: kleurcategorieën', () => {
  assert.equal(S.outcome(1, 0), 'artist');
  assert.equal(S.outcome(0, 1), 'title');
  assert.equal(S.outcome(1, 1), 'both');
  assert.equal(S.outcome(0, 0), 'none');
});

test('summarize telt categorieën en percentages', () => {
  const s = S.summarize([
    { a: 1, t: 0, yo: null, pt: 1 }, { a: 0, t: 1, yo: 1, pt: 2 },
    { a: 1, t: 1, yo: 0, pt: 2 }, { a: 0, t: 0, yo: null, pt: 0 }
  ]);
  assert.deepEqual([s.n, s.artist, s.title, s.both, s.none], [4, 1, 1, 1, 1]);
  assert.equal(s.artistPct, 50);
  assert.equal(s.titlePct, 50);
  assert.equal(s.yearGiven, 2);
  assert.equal(s.points, 5);
});

test('opties en filter per spelmodus', () => {
  assert.deepEqual(S.options(songs, 'decade').map((o) => o.value), [1970, 1980, 2000]);
  assert.deepEqual(S.options(songs, 'genre').map((o) => o.label), ['Pop', 'Rock']);
  assert.deepEqual(S.options(songs, 'gender').map((o) => o.label), ['Voor mannen', 'Voor vrouwen']); // alleen m/v
  assert.deepEqual(S.filterSongs(songs, 'decade', [1980]).map((s) => s.p), [2, 3]);
  assert.deepEqual(S.filterSongs(songs, 'genre', ['Pop']).map((s) => s.p), [2, 3]);
  assert.deepEqual(S.filterSongs(songs, 'gender', ['v']).map((s) => s.p), [3]);
  assert.equal(S.filterSongs(songs, 'all', []).length, 4);
});

test('grafiek: dots stapelen per jaartal en blijven binnen het vlak', () => {
  const answers = [
    { id: 'a', y: 1983, a: 1, t: 1 }, { id: 'b', y: 1983, a: 0, t: 0 }, { id: 'c', y: 2005, a: 1, t: 0 }
  ];
  const L = S.layoutPlot(answers, [1970, 2010]);
  assert.equal(L.dots.length, 3);
  const [d1, d2] = L.dots.filter((d) => d.answer.y === 1983);
  assert.equal(d1.x, d2.x);
  assert.ok(d2.y < d1.y); // tweede dot ligt boven de eerste
  for (const d of L.dots) assert.ok(d.y > 0 && d.y < L.height && d.x > 0 && d.x < L.width);
  assert.deepEqual(L.ticks.map((t) => t.label), ['1970', '1980', '1990', '2000', '2010']);
  assert.match(S.plotSvg(answers, [1970, 2010]), /dot-both/);
});

test('grafiek: veel antwoorden blijven binnen maximale hoogte', () => {
  const many = Array.from({ length: 300 }, (_, i) => ({ id: 'i' + i, y: 1980, a: 1, t: 0 }));
  const L = S.layoutPlot(many, [1950, 2025], { maxHeight: 170 });
  assert.ok(L.height <= 175);
});

test('rondelabel', () => {
  assert.equal(S.roundLabel('decade', [1980, 1990]), 'Decennium: 1980s, 1990s');
  assert.equal(S.roundLabel('gender', ['v']), 'Geslacht: Voor vrouwen');
  assert.equal(S.roundLabel('all', []), 'Alle nummers');
});

test('zwakke plek: laatste antwoord bepaalt de categorieën', () => {
  const ans = [
    { p: 1, ts: 1, a: 0, t: 0 }, { p: 2, ts: 1, a: 1, t: 0 }, { p: 3, ts: 1, a: 0, t: 1 }, { p: 4, ts: 1, a: 1, t: 1 },
    { p: 1, ts: 2, a: 1, t: 0 },   // artiest nu goed: weg uit artiest/beide, blijft titel fout
    { p: 2, ts: 2, a: 1, t: 1 }    // alles goed: nergens meer
  ];
  const w = S.weakSets(ans);
  assert.deepEqual([...w.title].sort(), [1]);
  assert.deepEqual([...w.artist].sort(), [3]);
  assert.deepEqual([...w.both], []);
  const o = S.options(songs, 'weak', ans);
  assert.deepEqual(o.map((x) => [x.value, x.count]), [['title', 1], ['artist', 1]]);
  assert.deepEqual(S.filterSongs(songs, 'weak', ['title', 'artist'], ans).map((s) => s.p), [1, 3]);
  assert.equal(S.roundLabel('weak', ['title', 'both']), 'Zwakke plek: Titel fout, Beide fout');
});

test('zwakke plek: eerste keer fout in beide = in alle drie', () => {
  const w = S.weakSets([{ p: 2, ts: 1, a: 0, t: 0 }]);
  assert.ok(w.title.has(2) && w.artist.has(2) && w.both.has(2));
});
