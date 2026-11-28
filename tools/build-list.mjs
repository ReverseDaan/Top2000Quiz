// Gebruik: node tools/build-list.mjs lijst.csv [editie]
// CSV met kolommen: positie;titel;artiest;jaar  (komma of puntkomma, optionele kopregel, aanhalingstekens ok)
import { readFileSync, writeFileSync } from 'node:fs';
const [file, edition = '2025'] = process.argv.slice(2);
if (!file) { console.error('Gebruik: node tools/build-list.mjs lijst.csv [editie]'); process.exit(1); }
const text = readFileSync(file, 'utf8').replace(/^﻿/, '');
const delim = text.split('\n')[0].includes(';') ? ';' : ',';
function parseLine(line) {
  const out = []; let cur = '', q = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (q) { if (ch === '"' && line[i + 1] === '"') { cur += '"'; i++; } else if (ch === '"') q = false; else cur += ch; }
    else if (ch === '"') q = true; else if (ch === delim) { out.push(cur); cur = ''; } else cur += ch;
  }
  out.push(cur); return out.map((s) => s.trim());
}
const songs = [];
for (const line of text.split(/\r?\n/)) {
  if (!line.trim()) continue;
  const [p, t, a, y] = parseLine(line);
  if (!/^\d+$/.test(p)) continue; // kopregel overslaan
  songs.push({ p: +p, t, a, y: +y });
}
songs.sort((x, y) => x.p - y.p);
const bad = songs.filter((s) => !s.t || !s.a || !(s.y > 1900 && s.y < 2100));
console.log(songs.length + ' nummers, ' + bad.length + ' met ontbrekende/ongeldige velden');
bad.slice(0, 10).forEach((s) => console.log(' ?', JSON.stringify(s)));
writeFileSync(new URL('../data/top2000.json', import.meta.url), JSON.stringify({ meta: { edition: +edition }, songs }, null, 0));
