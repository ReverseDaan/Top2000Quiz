const test = require('node:test'), assert = require('node:assert');
const S = require('../stats.js');
const raw = require('../data/top2000.json'), songs = Array.isArray(raw) ? raw : raw.songs;
const g = S.chainGraph(songs), byP = new Map(songs.map((s) => [s.p, s]));
const key = (t, w) => { const k = S.chainTokens(t); return k[w === 'first' ? 0 : k.length - 1].key; };
const linked = (c) => c.every((p, i) => i === 0 || key(byP.get(c[i - 1]).t, 'last') === key(byP.get(p).t, 'first'));

test('woorden: haakjes, streepje-toevoegingen en leestekens tellen niet mee', () => {
  assert.equal(S.chainWord('Hotel California (Live)', 'last'), 'California');
  assert.equal(S.chainWord('Love Me Do - Remastered', 'last'), 'Do');
  assert.equal(S.chainWord("Don't Stop Believin'", 'last'), "Believin");
  assert.equal(S.chainWord('Ça plane pour moi', 'first'), 'Ça');
});
test('er zijn genoeg beginpunten voor een keten van minstens 5', () => { assert.ok(g.starts.length > 200, String(g.starts.length)); });
test('elke keten: 5 tot 7 unieke nummers, elk laatste woord is het eerste woord van het volgende', () => {
  for (let i = 0; i < 100; i++) {
    const c = S.chainMake(g, new Map());
    assert.ok(c.length >= 5 && c.length <= 7, String(c.length)); assert.equal(new Set(c).size, c.length); assert.ok(linked(c));
  }
});
test('niet steeds dezelfde keten: met geschiedenis blijft de overlap met recente ketens laag', () => {
  const hist = []; let overlap = 0, same = 0; const N = 60;
  for (let i = 0; i < N; i++) {
    const recent = new Map(); hist.slice(-15).forEach((c) => c.forEach((p) => recent.set(p, (recent.get(p) || 0) + 1)));
    const c = S.chainMake(g, recent); overlap += c.filter((p) => recent.has(p)).length;
    if (hist.slice(-15).some((h) => h.join() === c.join())) same++;
    hist.push(c);
  }
  assert.equal(same, 0); assert.ok(overlap / N < 2.5, 'gem. overlap ' + overlap / N);
});
