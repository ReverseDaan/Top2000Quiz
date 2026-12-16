const test = require('node:test'), assert = require('node:assert');
const S = require('../stats.js'), A = require('../setlist.js'), L = A.find((l) => l.id === 'chain');
const key = (t, i) => S.chainTokens(t).at(i).key;
test('muziekquiz: 10 nummers die aansluiten (los: Lights → Light en Rain → Rainbow)', () => {
  assert.equal(L.songs.length, 10);
  const los = L.songs.slice(1).filter((s, i) => key(L.songs[i].t, -1) !== key(s.t, 0)).map((s) => s.t);
  assert.deepEqual(los, ['Light My Fire', 'Rainbow In The Sky']);
});
test('muziekquiz: elke lijst heeft een eigen id en complete nummers', () => {
  assert.equal(new Set(A.map((l) => l.id)).size, A.length);
  for (const l of A) { assert.equal(l.songs.length, 10); for (const s of l.songs) assert.ok(s.a && s.t && s.y > 1900); }
});
