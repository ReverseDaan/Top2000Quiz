const test = require('node:test');
const assert = require('node:assert/strict');

test('verrijken met nagebootste Deezer/MusicBrainz', async () => {
  const { enrichAll } = await import('../tools/enrich.mjs');

  const calls = [];
  const fakeFetch = async (url) => {
    calls.push(url);
    const json = (o) => ({ status: 200, json: async () => o });
    if (url.includes('api.deezer.com/search')) return json({ data: [
      { id: 111, title: 'Karaoke Hit', artist: { name: 'Sing Along' }, album: { id: 5, title: 'Karaoke' }, preview: 'x' },
      { id: 222, title: 'Hit', artist: { name: 'Taylor Swift' }, album: { id: 9, title: '1989' }, preview: 'x' }] });
    if (url.includes('/album/9')) return json({ genres: { data: [{ id: 132, name: 'Pop' }] } });
    throw new Error('onverwacht ' + url);
  };
  const songs = [{ p: 1, t: 'Hit', a: 'Taylor Swift', y: 2014 }, { p: 2, t: 'Hit', a: 'Taylor Swift', y: 2014 }];
  await enrichAll(songs, { fetchFn: fakeFetch, log: () => {} });
  assert.deepEqual([songs[0].d, songs[0].gn], [222, 'Pop']);
  assert.equal(songs[1].gn, 'Pop');
  assert.ok(!calls.some((u) => u.includes('musicbrainz')));
});
