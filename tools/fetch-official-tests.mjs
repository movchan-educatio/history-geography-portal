// Downloads official ZNO (history/geography) test booklets and answer keys
// from UTSOYAO for local, non-commercial school use. Attribution is stored in
// content/official-tests.json and shown on nmt.html.
//
// Usage: node tools/fetch-official-tests.mjs
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const destRoot = path.join(root, 'assets', 'official-tests');
const UA = 'HistoryGeographyPortalImport/1.0 (non-commercial school site)';
const SRC = 'https://testportal.gov.ua';

const FILES = [
  // Історія України
  { subject: 'history', year: 2016, kind: 'test', url: '/wp-content/uploads/2017/01/ist_test_2016.pdf' },
  { subject: 'history', year: 2016, kind: 'keys', url: '/wp-content/uploads/2017/01/vidpov_ist_2016.pdf' },
  { subject: 'history', year: 2017, kind: 'test', url: '/wp-content/uploads/2017/06/ist_ukr_test_2017.pdf' },
  { subject: 'history', year: 2017, kind: 'keys', url: '/wp-content/uploads/2017/01/ist_ukr_vidpov_17.pdf' },
  { subject: 'history', year: 2018, kind: 'test', url: '/wp-content/uploads/2017/01/Ist_Ukr-Osnovne-ZNO_2018-Zoshyt_1.pdf' },
  { subject: 'history', year: 2018, kind: 'keys', url: '/wp-content/uploads/2017/01/Ist_Ukr-ZNO_2018-Klyuchi.pdf' },
  { subject: 'history', year: 2019, kind: 'test', url: '/wp-content/uploads/2019/06/Ist_Ukr-ZNO_2019-Zoshyt_1-1.pdf' },
  { subject: 'history', year: 2019, kind: 'keys', url: '/wp-content/uploads/2019/06/Ist_Ukr-ZNO_2019-Klyuchi-onovleni.pdf' },
  { subject: 'history', year: 2020, kind: 'test', url: '/wp-content/uploads/2020/07/Ist_Ukr-ZNO_2020-Zoshyt_1_osnovna-sesiya.pdf' },
  { subject: 'history', year: 2020, kind: 'keys', url: '/wp-content/uploads/2020/07/Ist_Ukr-ZNO_2020-Klyuchi-osnovna-sesiya.pdf' },
  { subject: 'history', year: 2021, kind: 'test', url: '/wp-content/uploads/2021/06/Ist_Ukr-ZNO_2021-osn_sesiya.pdf' },
  { subject: 'history', year: 2021, kind: 'keys', url: '/wp-content/uploads/2021/06/Ist_Ukr-ZNO_2021-Klyuchi.pdf' },
  // Географія
  { subject: 'geography', year: 2016, kind: 'test', url: '/wp-content/uploads/2017/01/geo_test_2016.pdf' },
  { subject: 'geography', year: 2016, kind: 'keys', url: '/wp-content/uploads/2017/01/geo_vidpov_2016.pdf' },
  { subject: 'geography', year: 2017, kind: 'test', url: '/wp-content/uploads/2017/01/geo_test_2017.pdf' },
  { subject: 'geography', year: 2017, kind: 'keys', url: '/wp-content/uploads/2017/06/geo_vidpovidi_2017.pdf' },
  { subject: 'geography', year: 2018, kind: 'test', url: '/wp-content/uploads/2017/01/Geografiya-Osnovne-ZNO_2018-Zoshyt_1.pdf' },
  { subject: 'geography', year: 2018, kind: 'keys', url: '/wp-content/uploads/2018/06/Geografiya-ZNO_2018-Klyuchi.pdf' },
  { subject: 'geography', year: 2019, kind: 'test', url: '/wp-content/uploads/2019/06/Geografiya-ZNO_2019-Zoshyt_1.pdf' },
  { subject: 'geography', year: 2019, kind: 'keys', url: '/wp-content/uploads/2019/06/Geografiya-ZNO_2019-Klyuchi.pdf' },
  { subject: 'geography', year: 2020, kind: 'test', url: '/wp-content/uploads/2020/07/Geografiya-ZNO_2020-Zoshyt_1.pdf' },
  { subject: 'geography', year: 2020, kind: 'keys', url: '/wp-content/uploads/2020/07/Geografiya-ZNO_2020-Klyuchi_osnovna-sesiya.pdf' },
  { subject: 'geography', year: 2021, kind: 'test', url: '/wp-content/uploads/2021/06/Geografiya-ZNO_2021-osn_sesiya.pdf' },
  { subject: 'geography', year: 2021, kind: 'keys', url: '/wp-content/uploads/2021/06/Geografiya-ZNO_2021-Klyuchi.pdf' }
];

const manifest = [];
for (const f of FILES) {
  const dir = path.join(destRoot, f.subject);
  fs.mkdirSync(dir, { recursive: true });
  const name = `${f.year}-${f.kind}.pdf`;
  const file = path.join(dir, name);
  if (!fs.existsSync(file)) {
    const url = SRC + f.url;
    let buf = null;
    for (let attempt = 1; attempt <= 4 && !buf; attempt++) {
      try {
        const res = await fetch(url, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(60000) });
        if (!res.ok) { console.log('try', attempt, f.subject, f.year, f.kind, 'HTTP', res.status); continue; }
        const candidate = Buffer.from(await res.arrayBuffer());
        if (candidate.subarray(0, 4).toString() !== '%PDF') { console.log('try', attempt, f.subject, f.year, f.kind, 'not a PDF'); continue; }
        buf = candidate;
      } catch (e) {
        console.log('try', attempt, f.subject, f.year, f.kind, String(e.cause?.code || e.name || e).slice(0, 60));
        await new Promise(r => setTimeout(r, 1500 * attempt));
      }
    }
    if (!buf) { console.log('FAILED', f.subject, f.year, f.kind); continue; }
    fs.writeFileSync(file, buf);
    console.log('saved', f.subject, f.year, f.kind, Math.round(buf.length / 1024) + ' KB');
  } else {
    console.log('exists', f.subject, f.year, f.kind);
  }
  manifest.push({
    subject: f.subject,
    year: f.year,
    kind: f.kind,
    file: `assets/official-tests/${f.subject}/${name}`,
    source: SRC + f.url,
    rights: '© Український центр оцінювання якості освіти (УЦОЯО). Використано з посиланням на УЦОЯО для некомерційної освітньої мети.'
  });
}
fs.writeFileSync(path.join(root, 'content', 'official-tests.json'), JSON.stringify({
  note: 'Офіційні тестові зошити та ключі УЦОЯО. Використання матеріалів УЦОЯО передбачає посилання на УЦОЯО. Не для комерційного використання.',
  items: manifest
}, null, 2) + '\n', 'utf8');
console.log('manifest items:', manifest.length);
