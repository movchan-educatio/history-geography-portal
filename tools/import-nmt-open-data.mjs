// Adds curated open-data cards (Wikidata/Wikipedia, CC0/CC BY-SA) to the NMT guide
// inside nmt.html. Re-runnable: duplicates are skipped by `wiki` + `title`.
//
// Usage: node tools/import-nmt-open-data.mjs
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const htmlPath = path.join(root, 'nmt.html');
const dataPath = path.join(root, 'content', 'nmt-open-data.json');

const html = fs.readFileSync(htmlPath, 'utf8');
const incoming = JSON.parse(fs.readFileSync(dataPath, 'utf8'));

const start = html.indexOf('const ITEMS = [');
if (start < 0) throw new Error('ITEMS array not found');
const arrStart = html.indexOf('[', start);

// Bracket matching, ignoring brackets inside strings.
let depth = 0, end = -1, inStr = false, quote = '', esc = false;
for (let i = arrStart; i < html.length; i++) {
  const ch = html[i];
  if (inStr) {
    if (esc) esc = false;
    else if (ch === '\\') esc = true;
    else if (ch === quote) inStr = false;
    continue;
  }
  if (ch === '"' || ch === "'") { inStr = true; quote = ch; continue; }
  if (ch === '[') depth++;
  else if (ch === ']') { depth--; if (depth === 0) { end = i; break; } }
}
if (end < 0) throw new Error('end of ITEMS array not found');

const current = JSON.parse(html.slice(arrStart, end + 1));
const seen = new Set(current.map(x => `${x.type}|${x.title}|${x.wiki}`));
const added = [];
for (const item of incoming) {
  const key = `${item.type}|${item.title}|${item.wiki}`;
  if (seen.has(key)) continue;
  seen.add(key);
  added.push(item);
}

const next = current.concat(added);
const pretty = JSON.stringify(next, null, 2).split('\n').map((line, i) => (i === 0 ? line : '  ' + line)).join('\n');
const updated = html.slice(0, arrStart) + pretty + html.slice(end + 1);
fs.writeFileSync(htmlPath, updated, 'utf8');
console.log(`ITEMS: ${current.length} -> ${next.length} (+${added.length})`);
for (const a of added) console.log(`  + ${a.type}: ${a.title} — ${a.wiki}`);
