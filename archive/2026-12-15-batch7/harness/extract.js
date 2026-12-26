// Refresh harness/cellz.js — the extracted game script — from the shipped HTML.
// Every other harness in this directory reads that file, so run this after editing
// cellz-game.html.
const fs = require('fs'), path = require('path');
const html = path.join(__dirname, '..', 'cellz-game.html');
const out = path.join(__dirname, 'cellz.js');
const h = fs.readFileSync(html, 'utf8');
const m = [...h.matchAll(/<script>([\s\S]*?)<\/script>/g)];
if (!m.length) throw new Error('no <script> block in ' + html);
const body = m[m.length - 1][1];
fs.writeFileSync(out, body);
const tag = /<meta name="build" content="([^"]+)"/.exec(h);
console.log('extracted', body.length, 'chars ->', out);
console.log('build tag', tag ? tag[1] : '(none)');
for (const need of ['tierOf', 'PREF', 'bodyPath', 'CFG', 'FEAT', 'setSeed'])
  if (!body.includes(need)) console.log('WARNING: script is missing', need);
