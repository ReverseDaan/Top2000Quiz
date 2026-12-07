const test = require('node:test'), assert = require('node:assert');
const S = require('../stats.js');
const songs = [1, 2, 3, 4].map((p) => ({ p: p, y: 1980, gn: 'Pop' })), MAXP = 4;
const mk = (rows) => S.knownFrom(rows.map(([p, a, t]) => ({ p: p, a: a, t: t })), MAXP);
const A = { id: 'A', name: 'A', known: mk([[1, 1, 1], [2, 1, 1], [3, 1, 0], [4, 0, 0]]) };   // 5 van 8 onderdelen
const B = { id: 'B', name: 'B', known: mk([[3, 0, 1], [4, 1, 1], [1, 0, 0], [2, 0, 0]]) };   // 3 van 8, complementair aan A
const C = { id: 'C', name: 'C', known: mk([[4, 1, 0], [1, 0, 0]]) };                         // 1 van 8
test('codering heen en terug', () => { const k = A.known; assert.deepEqual(Array.from(S.knownDecode(S.knownEncode(k), MAXP)), Array.from(k)); });
test('gainOf telt artiest en titel apart en geeft de rest', () => {
  const g = S.gainOf(A.known, B.known, songs);
  assert.equal(g.rem, 3); assert.equal(g.gain, 3); assert.equal(g.pct, 100); assert.equal(g.ga, 1); assert.equal(g.gt, 2);
});
test('voorstel: hoogste totaal eerst, daarna de aanvuller', () => { assert.deepEqual(S.autoPlan([C, B, A], songs, 2, 0, MAXP), ['A', 'B']); });
test('ranking: complementaire speler wint van speler met minder nieuws', () => {
  const r = S.rankCandidates(A.known, [C, B], songs); assert.equal(r[0].player.id, 'B'); assert.equal(r[1].gain, 1);
});
test('minimaal aantal gespeelde nummers voor het voorstel', () => { assert.equal(S.autoPlan([C, A], songs, 1, 4, MAXP)[0], 'A'); });
test('teamdekking is de vereniging', () => { const t = S.knownUnion([A.known, B.known], MAXP), c = S.knownCount(t, songs); assert.equal(c.items, 8); assert.equal(c.complete, 4); });
