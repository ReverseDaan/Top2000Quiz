const test = require('node:test');
const assert = require('node:assert/strict');
const M = require('../matching.js');

test('titel: hoofdletters, leestekens en haakjes maken niet uit', () => {
  assert.ok(M.matchTitle('bohemian rhapsody', 'Bohemian Rhapsody'));
  assert.ok(M.matchTitle('Dont stop believin', "Don't Stop Believin'"));
  assert.ok(M.matchTitle('satisfaction', "(I Can't Get No) Satisfaction"));
  assert.ok(M.matchTitle('Jolene', 'Jolene - Remastered 2011'));
  assert.ok(M.matchTitle('We Are Never Ever Getting Back Together', "We Are Never Ever Getting Back Together (Taylor's Version)"));
});

test('titel: kleine typfout ok, ander nummer niet', () => {
  assert.ok(M.matchTitle('Bohemian Rapsody', 'Bohemian Rhapsody'));
  assert.ok(!M.matchTitle('Piano Girl', 'Piano Man'));
  assert.ok(!M.matchTitle('', 'Piano Man'));
});

test('korte titels moeten exact zijn', () => {
  assert.ok(M.matchTitle('Zij', 'Zij'));
  assert.ok(!M.matchTitle('Zig', 'Zij'));
});

test('artiest: "The" en samenwerkingen', () => {
  assert.ok(M.matchArtist('rolling stones', 'The Rolling Stones'));
  assert.ok(M.matchArtist('Queen', 'Queen & David Bowie'));
  assert.ok(M.matchArtist('David Bowie', 'Queen & David Bowie'));
  assert.ok(M.matchArtist('Suzan en Freek', 'Suzan & Freek'));
  assert.ok(M.matchArtist('Beyonce', 'Beyoncé'));
  assert.ok(!M.matchArtist('Eagles', 'Queen'));
});

test('jaar: exact, leeg telt niet', () => {
  assert.ok(M.matchYear('1975', 1975));
  assert.ok(M.matchYear(' 1975 ', 1975));
  assert.ok(!M.matchYear('1976', 1975));
  assert.ok(!M.matchYear('', 1975));
});

test('artiest: scheidingstekens en volgorde maken niet uit', () => {
  assert.ok(M.matchArtist('Suzan en Freek', 'Suzan & Freek'));
  assert.ok(M.matchArtist('Suzan and Freek', 'Suzan & Freek'));
  assert.ok(M.matchArtist('Freek featuring Suzan', 'Suzan & Freek'));
  assert.ok(M.matchArtist('Lady Gaga feat. Beyoncé', 'Lady Gaga ft. Beyoncé'));
  assert.ok(M.matchArtist('Lady Gaga & Beyonce', 'Lady Gaga ft. Beyoncé'));
  assert.ok(M.matchArtist('Earth Wind and Fire', 'Earth, Wind & Fire'));
  assert.ok(M.matchArtist('Simon and Garfunkel', 'Simon & Garfunkel'));
  assert.ok(M.matchArtist('Florence and the Machine', 'Florence + The Machine'));
  assert.ok(M.matchArtist('Coldplay en BTS', 'Coldplay x BTS'));
  assert.ok(!M.matchArtist('Suzan & Piet', 'Suzan & Freek'));
  assert.ok(!M.matchArtist('Queen en Madonna', 'Queen & David Bowie'));
});

test('artiest: elke samenwerking in de lijst werkt met andere scheidingswoorden', () => {
  const songs = JSON.parse(require('node:fs').readFileSync(__dirname + '/../data/top2000.json', 'utf8')).songs;
  const fails = [];
  for (const a of new Set(songs.map((s) => s.a))) {
    const variants = [a.replace(/&/g, 'en'), a.replace(/&/g, 'and'), a.replace(/\bft\.?/gi, 'featuring'), a.replace(/\bft\.?/gi, '&'), a.replace(/\bft\.?/gi, 'feat.')];
    for (const v of variants) if (!M.matchArtist(v, a)) fails.push(v + ' <> ' + a);
  }
  assert.deepEqual(fails, []);
});

test('artiest: volgorde maakt niet uit, ook zonder scheidingstekens', () => {
  const M = require('../matching.js');
  assert.ok(M.matchArtist('Garfunkel Simon', 'Simon & Garfunkel'));
  assert.ok(M.matchArtist('Borsato Marco Smit Jan', 'Jan Smit & Marco Borsato'));
  assert.ok(M.matchArtist('Freek en Suzan', 'Suzan & Freek'));
  assert.ok(M.matchArtist('Blowfish and Hootie', 'Hootie & the Blowfish'));
  assert.ok(M.matchArtist('Gabriel Peter', 'Peter Gabriel'));
  assert.ok(!M.matchArtist('Peter', 'Peter Gabriel'));
});

test('accenten en bijzondere letters tellen als gewone letters', () => {
  assert.ok(M.matchArtist('Blof', 'BLØF'));
  assert.ok(M.matchArtist('bløf', 'Bløf'));
  assert.ok(M.matchArtist('Beyonce', 'Beyoncé'));
  assert.ok(M.matchTitle('Motley Crue', 'Mötley Crüe'));
  assert.ok(M.matchTitle('Dont stop believin', "Don't Stop Believin'"));
  assert.ok(M.matchArtist('S10 en Blof', 'S10 & BLØF'));
});

test('getallen en cijferwoorden zijn uitwisselbaar in titels en artiesten', () => {
  assert.ok(M.matchTitle('7 nation army', 'Seven Nation Army'));
  assert.ok(M.matchTitle('Seven Nation Army', '7 Nation Army'));
  assert.ok(M.matchTitle('twenty one guns', '21 Guns'));
  assert.ok(M.matchTitle('Summer of sixty nine', "Summer Of '69"));
  assert.ok(M.matchTitle('ninety nine luftballons', '99 Luftballons'));
  assert.ok(M.matchArtist('Three Doors Down', '3 Doors Down'));
  assert.ok(M.matchArtist('Maroon Five', 'Maroon 5'));
  assert.ok(M.matchTitle('One', '1'));
  assert.ok(!M.matchTitle('Two', '3'));
});
