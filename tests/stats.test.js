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

test('zwakke plek: categorieën sluiten elkaar uit en nummers verplaatsen', () => {
  const ans = [
    { p: 1, ts: 1, a: 0, t: 0 }, { p: 2, ts: 1, a: 1, t: 0 }, { p: 3, ts: 1, a: 0, t: 1 }, { p: 4, ts: 1, a: 1, t: 1 },
    { p: 1, ts: 2, a: 1, t: 0 },   // was beide fout, nu alleen titel fout: verplaatst naar titel
    { p: 3, ts: 2, a: 1, t: 1 }    // was artiest fout, nu alles goed: weg
  ];
  const w = S.weakSets(ans);
  assert.deepEqual([...w.title].sort(), [1, 2]);
  assert.deepEqual([...w.artist], []);
  assert.deepEqual([...w.both], []);
  const first = S.weakSets(ans.slice(0, 4));
  assert.deepEqual([...first.title], [2]); assert.deepEqual([...first.artist], [3]); assert.deepEqual([...first.both], [1]);
  const o = S.options(songs, 'weak', ans);
  assert.deepEqual(o.map((x) => [x.value, x.count]), [['title', 2]]);
  assert.deepEqual(S.filterSongs(songs, 'weak', ['title'], ans).map((s) => s.p), [1, 2]);
  assert.equal(S.roundLabel('weak', ['title', 'both']), 'Zwakke plek: Titel fout, Beide fout');
});

test('jaartal-inschatting per decennium: gemiddelde afwijking en richting', () => {
  const m = S.decadeYearStats([
    { y: 1975, yg: 1978 }, { y: 1976, yg: 1974 }, { y: 1985, yg: 1985 }, { y: 1985, yg: null }
  ]);
  assert.equal(m.size, 2);
  assert.deepEqual(m.get(1970), { n: 2, mean: 0.5, abs: 2.5 });
  assert.equal(m.get(1980).abs, 0);
  const L = S.layoutPlot([{ y: 1975, yg: 1978, a: 1, t: 1 }], [1950, 2025], { yearBands: true });
  assert.equal(L.bands.length, 1); assert.match(L.bands[0].text, /^→3/);
  const L2 = S.layoutPlot([{ y: 1985, yg: 1985, a: 1, t: 1 }, { y: 1965, yg: 1962, a: 1, t: 1 }, { y: 1955, yg: 1954, a: 1, t: 1 }, { y: 1955, yg: 1956, a: 1, t: 1 }], [1950, 2025], { yearBands: true });
  assert.deepEqual(L2.bands.map((b) => b.text).sort(), ['→1', '←3', '•'].sort());
});

test('jaartal-inschatting: oudere data (tekst, leeg, onzinwaarden) breekt niets', () => {
  const m = S.decadeYearStats([
    { y: 1975, yg: '1978' }, { y: 1975, yg: '' }, { y: 1975, yg: 75 }, { y: 1975, yg: 0 }, { y: 1975 }, { y: 1975, yg: null }
  ]);
  assert.equal(m.size, 1);
  assert.deepEqual(m.get(1970), { n: 1, mean: 3, abs: 3 });
});

test('relatief: aandeel per jaar t.o.v. alle gevraagde nummers van dat jaar', () => {
  const all = [{ y: 1975, a: 1, t: 1 }, { y: 1975, a: 0, t: 0 }, { y: 1975, a: 1, t: 1 }, { y: 1980, a: 0, t: 0 }];
  const shown = all.filter((x) => S.outcome(x.a, x.t) === 'both');
  const m = S.relativeByYear(all, shown);
  assert.deepEqual(m.get(1975), { n: 3, k: 2, pct: 67 });
  assert.deepEqual(m.get(1980), { n: 1, k: 0, pct: 0 });
  const svg = S.relativePlotSvg(all, shown, [1950, 2025], 'both', {});
  assert.match(svg, /bar-both/); assert.match(svg, /2 van 3/);
});

test('totaaloverzicht: gesorteerd op kleur en de grafiek groeit mee', () => {
  const mk = (n, a, t, ts) => Array.from({ length: n }, (_, i) => ({ y: 1975, a, t, ts: ts + i }));
  const all = [].concat(mk(5, 0, 0, 100), mk(5, 1, 1, 200), mk(5, 1, 0, 300), mk(5, 0, 1, 400));
  const L = S.layoutPlot(all, [1950, 2025], { sortByColor: true });
  const cls = L.dots.slice().sort((p, q) => q.y - p.y).map((d) => d.cls);   // van onder naar boven
  assert.deepEqual([...new Set(cls)], ['both', 'artist', 'title', 'none']);
  const many = Array.from({ length: 300 }, (_, i) => ({ y: 1975, a: 1, t: 1, ts: i }));
  const capped = S.layoutPlot(many, [1950, 2025], {}), grown = S.layoutPlot(many, [1950, 2025], { grow: true });
  assert.ok(grown.height > capped.height);
  assert.ok(grown.dots[0].r >= capped.dots[0].r);
});
