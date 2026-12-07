// Verifies topic JSON files before they go live.
// Checks structure, sources, quiz answers, review status and - most importantly -
// that every 3-4 digit number in the text is backed by a verified fact.
//
// Usage:
//   node tools/verify-content.mjs                 # content/topics/*.json + example
//   node tools/verify-content.mjs path/to/file.json
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const args = process.argv.slice(2);
let files = args.map((a) => path.resolve(a));
if (!files.length) {
  const dir = path.join(root, 'content', 'topics');
  if (fs.existsSync(dir)) files = fs.readdirSync(dir).filter((f) => f.endsWith('.json')).map((f) => path.join(dir, f));
  const example = path.join(root, 'content', 'topic.example.json');
  if (fs.existsSync(example)) files.push(example);
}

const isHttp = (value) => typeof value === 'string' && /^https?:\/\/\S+$/.test(value);
const isDate = (value) => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value);
const numberRe = /\b\d{3,4}\b/g;
const seenIds = new Map();
let failed = 0;

for (const file of files) {
  const rel = path.relative(root, file);
  const errors = [];
  let data;
  try {
    data = JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (e) {
    console.log(`FAIL ${rel}: invalid JSON (${e.message})`);
    failed++;
    continue;
  }

  if (!data.id || typeof data.id !== 'string') errors.push('id is required');
  else if (seenIds.has(data.id)) errors.push(`duplicate id "${data.id}" also in ${seenIds.get(data.id)}`);
  else seenIds.set(data.id, rel);
  if (!['history', 'geography'].includes(data.subject)) errors.push('subject must be history or geography');
  if (!Array.isArray(data.grade) || !data.grade.length || data.grade.some((g) => !Number.isInteger(g) || g < 1 || g > 12)) errors.push('grade must be an array of 1-12');
  if (!data.title) errors.push('title is required');
  if (!data.summary) errors.push('summary is required');

  const facts = Array.isArray(data.facts) ? data.facts : [];
  if (!facts.length) errors.push('facts[] is required');
  const factClaims = new Set();
  for (const [i, fact] of facts.entries()) {
    if (!fact || typeof fact.claim !== 'string' || !fact.claim.trim()) errors.push(`facts[${i}].claim is required`);
    else factClaims.add(fact.claim.trim());
    if (fact && !isHttp(fact.source)) errors.push(`facts[${i}].source must be an http(s) URL`);
    if (fact && typeof fact.verified !== 'boolean') errors.push(`facts[${i}].verified must be true/false`);
  }

  const sections = Array.isArray(data.sections) ? data.sections : [];
  if (!sections.length) errors.push('sections[] is required');
  for (const [i, section] of sections.entries()) {
    if (!section.heading) errors.push(`sections[${i}].heading is required`);
    if (!section.body) errors.push(`sections[${i}].body is required`);
    if (!Array.isArray(section.sources) || !section.sources.length || section.sources.some((s) => !isHttp(s))) {
      errors.push(`sections[${i}].sources must contain http(s) URLs`);
    }
  }

  const visuals = Array.isArray(data.visuals) ? data.visuals : [];
  for (const [i, visual] of visuals.entries()) {
    if (!['timeline', 'map', 'chart', 'table'].includes(visual.type)) errors.push(`visuals[${i}].type must be timeline/map/chart/table`);
    if (visual.type === 'timeline') {
      for (const [j, item] of (visual.items || []).entries()) {
        if (!Number.isInteger(item.year)) errors.push(`visuals[${i}].items[${j}].year must be a year`);
        if (!isHttp(item.source)) errors.push(`visuals[${i}].items[${j}].source must be an http(s) URL`);
      }
    }
  }

  const quiz = Array.isArray(data.quiz) ? data.quiz : [];
  for (const [i, q] of quiz.entries()) {
    if (!q.q) errors.push(`quiz[${i}].q is required`);
    if (!Array.isArray(q.options) || q.options.length < 2) errors.push(`quiz[${i}].options must have 2+ items`);
    if (!Number.isInteger(q.answer) || !q.options || q.answer < 0 || q.answer >= q.options.length) errors.push(`quiz[${i}].answer must be a valid option index`);
    if (!q.explanation) errors.push(`quiz[${i}].explanation is required`);
    if (!isHttp(q.source)) errors.push(`quiz[${i}].source must be an http(s) URL`);
  }

  if (!['draft', 'verified'].includes(data.status)) errors.push('status must be draft or verified');
  if (data.status === 'verified') {
    if (!data.reviewedBy) errors.push('verified content needs reviewedBy');
    if (!isDate(data.reviewedAt)) errors.push('verified content needs reviewedAt as YYYY-MM-DD');
  }

  // Fact guard: every 3-4 digit number in prose must be a verified fact.
  const texts = [
    data.title,
    data.summary,
    ...sections.map((s) => `${s.heading} ${s.body}`),
    ...visuals.flatMap((v) => v.type === 'timeline' ? (v.items || []).map((it) => it.label) : []),
    ...quiz.flatMap((q) => [q.q, q.explanation, ...(q.options || [])])
  ].filter(Boolean).join(' ');
  const numbers = new Set(texts.match(numberRe) || []);
  for (const n of numbers) {
    if (!factClaims.has(n)) errors.push(`number "${n}" in the text has no verified fact with claim "${n}"`);
  }

  if (errors.length) {
    failed++;
    console.log(`FAIL ${rel}`);
    for (const error of errors) console.log('  - ' + error);
  } else {
    console.log(`OK   ${rel} (${facts.length} facts, ${quiz.length} quiz items, status=${data.status})`);
  }
}

console.log(`\n${files.length - failed}/${files.length} files passed`);
process.exit(failed ? 1 : 0);
