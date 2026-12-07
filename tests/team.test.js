const test = require('node:test'), assert = require('node:assert');
const S = require('../stats.js');

// Synthetische data: 100 nummers met oplopende moeilijkheid, 8 spelers met verschillende vaardigheid, ieder test ~70%.
const N = 100, songs = Array.from({ length: N }, (_, i) => ({ p: i + 1, y: 1980, gn: 'Pop' })), MAXP = N;
let seed = 7; const rnd = () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };
const sig = (z) => 1 / (1 + Math.exp(-z));
const ability = [2, 1, 0.5, 0, -0.5, -1, 1.5, -2];
const players = ability.map((th, k) => {
  const rows = [];
  songs.forEach((s, j) => { if (rnd() < 0.7) { const b = (j % 10 - 4.5) / 1.5; rows.push({ p: s.p, a: rnd() < sig(th - b + 0.5), t: rnd() < sig(th - b) }); } });
  return { id: 'P' + k, name: 'P' + k, known: S.knownFrom(rows, MAXP) };
});
const fit = S.modelFit(players, songs);

test('codering heen en terug', () => { const k = players[0].known; assert.deepEqual(Array.from(S.knownDecode(S.knownEncode(k), MAXP)), Array.from(k)); });
test('model: getoetst blijft gemeten, ongetoetst is een kans tussen 0 en 1', () => {
  fit.Q.forEach((q) => q.forEach((v) => assert.ok(v >= 0 && v <= 1)));
});
test('model: moeilijke nummers krijgen lagere kans dan makkelijke voor dezelfde speler', () => {
  // nummer j%10==0 is makkelijk, j%10==9 moeilijk; kijk naar een speler met veel ongetoetste nummers
  let easy = 0, hard = 0, ne = 0, nh = 0;
  const idx = fit.idx.P3; const x = S.knownFrom([], MAXP);
  for (let j = 0; j < N; j++) { const v = players[3].known[j + 1]; if (v & 4) continue; const q = fit.Q[idx][2 * j]; if (j % 10 <= 1) { easy += q; ne++; } if (j % 10 >= 8) { hard += q; nh++; } }
  assert.ok(ne && nh); assert.ok(easy / ne > hard / nh + 0.1, easy / ne + ' vs ' + hard / nh);
});
test('model: sterke spelers krijgen een hogere verwachte dekking dan zwakke', () => {
  const a = S.modelSteps(fit, ['P0'])[0].cov, b = S.modelSteps(fit, ['P7'])[0].cov; assert.ok(a > b + 0.2, a + ' vs ' + b);
});
test('team: dekking stijgt bij elke toevoeging en blijft onder 1', () => {
  const st = S.modelSteps(fit, ['P0', 'P1', 'P2', 'P3']);
  for (let i = 1; i < st.length; i++) assert.ok(st[i].cov >= st[i - 1].cov); assert.ok(st[3].cov <= 1);
  assert.equal(st[0].rest, st[0].cov);   // eerste speler: percentage van de rest = eigen dekking
});
test('voorstel begint bij de speler met de hoogste dekking, geen dubbelen', () => {
  const sel = S.modelAuto(fit, 3, 0);
  assert.equal(sel.length, 3); assert.equal(new Set(sel).size, 3); assert.equal(sel[0], 'P0');
});
test('ranking is aflopend op percentage van de rest', () => {
  const r = S.modelRank(fit, ['P0'], ['P1', 'P2', 'P3', 'P7']);
  for (let i = 1; i < r.length; i++) assert.ok(r[i - 1].rest >= r[i].rest);
});
test('minimaal aantal getoetste onderdelen houdt kleine steekproeven uit het voorstel', () => {
  const few = { id: 'F', name: 'F', known: S.knownFrom([{ p: 1, a: 1, t: 1 }, { p: 2, a: 1, t: 1 }], MAXP) };
  const f2 = S.modelFit(players.concat([few]), songs);
  assert.ok(!S.modelAuto(f2, 3, 20).includes('F'));
});
test('controle: model voorspelt achtergehouden antwoorden beter dan het simpele model', () => {
  const bt = S.modelBacktest(players, songs);
  assert.ok(bt && bt.n > 100); assert.ok(bt.brierModel < bt.brierBase, bt.brierModel + ' vs ' + bt.brierBase);
  assert.ok(Math.abs(bt.predicted - bt.actual) < 0.08);
});
