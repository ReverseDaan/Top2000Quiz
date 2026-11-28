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
