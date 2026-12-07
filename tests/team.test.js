const test = require('node:test'), assert = require('node:assert');
const S = require('../stats.js');
const songs = [1, 2, 3, 4].map((p) => ({ p: p, y: 1980, gn: 'Pop' })), MAXP = 4;
const mk = (rows) => S.knownFrom(rows.map(([p, a, t]) => ({ p: p, a: a, t: t })), MAXP);
const A = { id: 'A', name: 'A', known: mk([[1, 1, 1], [2, 1, 1], [3, 1, 0], [4, 0, 0]]) };   // 5 van 8 getoetst
const B = { id: 'B', name: 'B', known: mk([[3, 0, 1], [4, 1, 1], [1, 0, 0], [2, 0, 0]]) };   // 3 van 8, vult A aan
const C = { id: 'C', name: 'C', known: mk([[4, 1, 0], [1, 0, 0]]) };                         // 1 van 4 getoetst
const D = { id: 'D', name: 'D', known: mk([[4, 1, 1]]) };                                    // 2 van 2: hoog percentage, kleine steekproef
test('codering heen en terug', () => { assert.deepEqual(Array.from(S.knownDecode(S.knownEncode(A.known), MAXP)), Array.from(A.known)); });
test('percentage telt alleen wat getoetst is, niet de hele lijst', () => {
  const r = S.rateOf(new Uint8Array(MAXP + 1), C.known, songs);
  assert.equal(r.tested, 4); assert.equal(r.ok, 1); assert.equal(r.raw, 0.25); assert.equal(r.rate, 0.25); assert.equal(r.rem, 8);
});
test('rest: wat het team al kent telt niet mee, ongetoetste nummers tellen niet als fout', () => {
  const r = S.rateOf(A.known, C.known, songs);   // rest = titel 3, artiest 4, titel 4; C is getoetst op artiest 4 (goed) en titel 4 (fout)
  assert.equal(r.rem, 3); assert.equal(r.tested, 2); assert.equal(r.ok, 1); assert.equal(r.raw, 0.5);
  assert.equal(S.rateOf(A.known, B.known, songs).raw, 1);
});
test('voorstel: hoogste percentage eerst, daarna de beste aanvuller', () => { assert.deepEqual(S.autoPlan([C, B, A], songs, 2, 0, MAXP), ['A', 'B']); });
test('geschatte teamdekking trekt het percentage door naar de rest', () => {
  const st = S.teamSteps([A, B], songs, MAXP);
  const near = (x, y) => assert.ok(Math.abs(x - y) < 1e-9, x + ' vs ' + y);
  const rB = (3 + 5 * 0.375) / (3 + 5), rC = (1 + 5 * 0.25) / (2 + 5);
  near(st[0].cov, 0.625); near(st[1].cov, 0.625 + 0.375 * rB);
  near(S.teamSteps([A, C], songs, MAXP)[1].cov, 0.625 + 0.375 * rC);
});
test('kleine steekproef komt niet in het voorstel', () => { assert.deepEqual(S.autoPlan([D, A], songs, 1, 4, MAXP), ['A']); assert.deepEqual(S.autoPlan([D, A], songs, 1, 0, MAXP), ['D']); });
test('ranking: hoogste percentage wint, steekproef beslist bij gelijkspel', () => {
  const r = S.rankCandidates(A.known, [C, B], songs); assert.equal(r[0].player.id, 'B');
});
test('kleine steekproef wordt teruggetrokken naar het eigen totaal', () => {
  const r = S.rateOf(A.known, B.known, songs);   // B: 3 van 3 goed op de rest, maar eigen totaal is 3 van 8
  assert.equal(r.raw, 1); assert.ok(r.rate > 0.6 && r.rate < 0.62, String(r.rate));
  assert.equal(S.rateOf(A.known, B.known, songs, 0).rate, 1);
});
