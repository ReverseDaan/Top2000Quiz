const test = require('node:test'), assert = require('node:assert');
const S = require('../stats.js'), L = require('../setlist.js');
const key = (t, i) => S.chainTokens(t).at(i).key;
test('muziekquiz: 15 nummers die aansluiten (alleen Lights → Light is los)', () => {
  assert.equal(L.songs.length, 15);
  const los = L.songs.slice(1).filter((s, i) => key(L.songs[i].t, -1) !== key(s.t, 0)).map((s) => s.t);
  assert.deepEqual(los, ['Light My Fire']);
});
