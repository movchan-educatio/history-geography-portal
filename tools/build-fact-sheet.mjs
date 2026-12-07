// Builds a verified fact sheet for a topic from Wikidata (CC0) + a Ukrainian
// Wikipedia intro. The fact sheet is the ONLY source an LLM may use when
// drafting topic text; tools/verify-content.mjs then checks the draft against it.
//
// Usage:
//   node tools/build-fact-sheet.mjs Q1899 [Q5402 ...]
// Output: content/raw/<QID>.json
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const qids = process.argv.slice(2).filter((a) => /^Q\d+$/.test(a));
if (!qids.length) {
  console.log('usage: node tools/build-fact-sheet.mjs Q1899 [Q5402 ...]');
  process.exit(2);
}

const UA = 'HistoryGeographyPortalImport/1.0 (non-commercial school site)';
const SPARQL = 'https://query.wikidata.org/sparql';
const PROPS = { 'P571': 'inception', 'P585': 'point in time', 'P569': 'birth', 'P570': 'death', 'P576': 'dissolution', 'P580': 'start time', 'P582': 'end time' };

async function sparql(query) {
  const url = SPARQL + '?format=json&query=' + encodeURIComponent(query);
  const res = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'application/sparql-results+json' } });
  if (!res.ok) throw new Error('Wikidata HTTP ' + res.status);
  return (await res.json()).results.bindings;
}

async function wikiIntro(title) {
  const url = 'https://uk.wikipedia.org/w/api.php?action=query&prop=extracts&exintro=1&explaintext=1&redirects=1&format=json&titles=' + encodeURIComponent(title);
  try {
    const res = await fetch(url, { headers: { 'User-Agent': UA } });
    if (!res.ok) return '';
    const data = await res.json();
    const page = Object.values(data.query?.pages || {})[0];
    return (page?.extract || '').trim();
  } catch (e) {
    return '';
  }
}

fs.mkdirSync(path.join(root, 'content', 'raw'), { recursive: true });

for (const qid of qids) {
  const rows = await sparql(`
SELECT ?prop ?value ?label ?desc ?article WHERE {
  VALUES ?item { wd:${qid} }
  OPTIONAL { ?item rdfs:label ?label . FILTER(LANG(?label) = "uk") }
  OPTIONAL { ?item schema:description ?desc . FILTER(LANG(?desc) = "uk") }
  OPTIONAL { ?article schema:about ?item ; schema:isPartOf <https://uk.wikipedia.org/> . }
  VALUES ?prop { wdt:P571 wdt:P585 wdt:P569 wdt:P570 wdt:P576 wdt:P580 wdt:P582 }
  OPTIONAL { ?item ?prop ?value . }
}`);

  const label = rows.find((r) => r.label)?.label.value || qid;
  const desc = rows.find((r) => r.desc)?.desc.value || '';
  const article = rows.find((r) => r.article)?.article.value || '';
  const facts = [];
  const seen = new Set();
  for (const row of rows) {
    if (!row.prop || !row.value) continue;
    const prop = row.prop.value.split('/').pop();
    const kind = PROPS[prop];
    if (!kind) continue;
    const date = row.value.value.slice(0, 10);
    const yearMatch = date.match(/^(-?\d+)-/);
    const year = yearMatch ? String(Number(yearMatch[1])) : '';
    if (!year || seen.has(date)) continue;
    seen.add(date);
    facts.push({
      claim: year,
      date,
      kind,
      label,
      source: `https://www.wikidata.org/wiki/${qid}`,
      verified: true
    });
  }
  facts.sort((a, b) => a.date.localeCompare(b.date));

  const title = article ? decodeURIComponent(article.split('/wiki/')[1] || '').replace(/_/g, ' ') : label;
  const intro = article ? await wikiIntro(title) : '';

  const sheet = {
    qid,
    label,
    description: desc,
    wikipedia: article,
    wikipediaIntro: intro,
    retrievedAt: new Date().toISOString().slice(0, 10),
    license: 'Wikidata: CC0 · Wikipedia text: CC BY-SA 4.0',
    facts
  };
  const file = path.join(root, 'content', 'raw', qid + '.json');
  fs.writeFileSync(file, JSON.stringify(sheet, null, 2) + '\n', 'utf8');
  console.log(`${qid} ${label}: ${facts.length} facts, intro ${intro.length} chars -> content/raw/${qid}.json`);
}
