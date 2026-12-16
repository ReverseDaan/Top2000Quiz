const test = require('node:test'), assert = require('node:assert');
const S = require('../stats.js'), L = require('../setlist.js');
const key = (t, i) => S.chainTokens(t).at(i).key;
test('muziekquiz: 10 nummers die aansluiten (los: Lights → Light en Rain → Rainbow)', () => {
  assert.equal(L.songs.length, 10);
  const los = L.songs.slice(1).filter((s, i) => key(L.songs[i].t, -1) !== key(s.t, 0)).map((s) => s.t);
  assert.deepEqual(los, ['Light My Fire', 'Rainbow In The Sky']);
});
