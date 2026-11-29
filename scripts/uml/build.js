// Membuat semua diagram UML: node scripts/uml/build.js   (keluaran: docs/uml/)
// Tidak menyentuh kode aplikasi. Butuh Google Chrome untuk membuat PNG.
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const L = require('./layout');
const { render } = require('./svg');
const { periksa } = require('./periksa');
const S = require('./isi-struktur');
const UCB = require('./isi-usecase');
const { activity: actDefs, sequence: seqDefs } = require('./susunan').susun();

const CHROME = process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const out = path.resolve(process.argv[2] || path.join(__dirname, '..', '..', 'docs', 'uml'));
['png', 'svg'].forEach(d => { fs.rmSync(path.join(out, d), { recursive: true, force: true }); fs.mkdirSync(path.join(out, d), { recursive: true }); });

const b = S.build();
const groups = { useCase: [UCB.build()], kelas: b.kelas.slice(0, 2), activity: actDefs.map(L.layoutActivity), sequence: seqDefs.map(L.layoutSequence), lampiran: [...b.state, b.kelas[2], ...b.lain] };
const TITLE = { useCase: 'Use Case Diagram', kelas: 'Class Diagram', activity: 'Activity Diagram', sequence: 'Sequence Diagram', lampiran: 'Lampiran: State Machine, Modul, Package, Component & Deployment' };
const all = Object.values(groups).flat();
const salah = all.flatMap(periksa);
if (salah.length) { console.error('Tata letak bermasalah:\n' + salah.join('\n')); process.exit(1); }
const judulAct = actDefs.map(d => d.title).join('|'), judulSeq = seqDefs.map(d => d.title).join('|');
if (judulAct !== judulSeq) { console.error('Judul activity dan sequence tidak sama'); process.exit(1); }

let no = 0;
for (const s of all) {
  s.file = `${String(++no).padStart(2, '0')}-${s.key}`;
  const svg = render(s), m = svg.match(/width="(\d+)" height="(\d+)"/);
  fs.writeFileSync(path.join(out, 'svg', s.file + '.svg'), svg);
  const tmp = path.join(out, 'svg', s.file + '.tmp.html');
  fs.writeFileSync(tmp, `<meta charset="utf-8"><body style="margin:0">${svg}`);
  execFileSync(CHROME, ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--force-device-scale-factor=2', `--window-size=${m[1]},${m[2]}`,
    `--screenshot=${path.join(out, 'png', s.file + '.png')}`, 'file:///' + tmp.split(path.sep).join('/')], { stdio: 'ignore' });
  fs.unlinkSync(tmp);
}
fs.writeFileSync(path.join(out, 'kopdes-merah-putih.xmi'), require('./xmi').build({ useCase: groups.useCase, kelas: b.kelas, activity: groups.activity, sequence: groups.sequence, state: b.state, lain: b.lain }));

// ------------------------------------------------------------------ index.html
const e = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
let uc = '', n = 0;
UCB.daftar().forEach(q => { uc += `<tr><td>${++n}</td><td>${e(q.name)}</td><td>${e(q.aktor)}</td><td>${e(q.rel)}</td><td>${e(q.doc)}</td></tr>`; });

function skenario(d) {
  const lane = Object.fromEntries(d.lanes.map(l => [l.id, l.name]));
  const utama = [], lain = [];
  const jalan = (steps, p) => steps.forEach(st => {
    if (Array.isArray(st)) utama.push(`${p}${lane[st[0]]}: ${st[1]}`);
    else if (st.d) lain.push(`${st.q} [${st.no.g}]: ${st.no.t}${st.no.to === 'end' ? ' (selesai)' : st.no.to === 'next' || st.no.to === 'join' ? '' : ' (kembali)'}`);
    else if (st.b) st.br.forEach(q => jalan(q.s, `${p}[${q.g}] `));
  });
  jalan(d.steps, '');
  const li = a => a.map(t => `<li>${e(t)}</li>`).join('');
  return `<details><summary>${e(d.no)}. ${e(d.title)}</summary><table><tr><th>Aktor</th><td>${e(d.lanes.filter(l => l.id !== 'S').map(l => l.name).join(', '))}</td></tr><tr><th>Keterangan</th><td>${e(d.caption)}</td></tr><tr><th>Alur utama</th><td><ol>${li(utama)}</ol></td></tr><tr><th>Alur alternatif</th><td><ul>${li(lain) || '<li>-</li>'}</ul></td></tr></table></details>`;
}
const fig = s => `<figure id="${s.key}"><figcaption><b>${e(s.title)}</b><br>${e(s.caption)}</figcaption><a href="png/${s.file}.png"><img loading="lazy" src="png/${s.file}.png" alt="${e(s.title)}"></a></figure>`;
fs.writeFileSync(path.join(out, 'index.html'), `<!DOCTYPE html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Diagram UML Kopdes Merah Putih</title><style>
body{font-family:Tahoma,Verdana,sans-serif;margin:0;background:#f4f4f4;color:#222;font-size:14px}header{background:#8B0000;color:#fff;padding:18px 24px}main{max-width:1250px;margin:auto;padding:16px}
h2{color:#8B0000;border-bottom:2px solid #8B0000;margin-top:36px}figure,.box,details{background:#fff;border:1px solid #ddd;border-radius:6px;margin:14px 0;padding:14px}figure img{max-width:100%;border:1px solid #eee;margin-top:8px}
.t{overflow-x:auto}table{border-collapse:collapse;width:100%;font-size:12.5px;background:#fff}th,td{border:1px solid #ccc;padding:6px 8px;text-align:left;vertical-align:top}th{background:#FFFFCC}summary{cursor:pointer;font-weight:bold}details table{margin-top:10px}details th{width:120px}</style></head><body>
<header><h1 style="margin:0;font-size:21px">Diagram UML Kopdes Merah Putih</h1><p style="margin:6px 0 0">${no} diagram. Versi yang bisa diedit: kopdes-merah-putih.xmi (Enterprise Architect).</p></header><main>
<div class="box"><b>Daftar isi</b><ol>${Object.entries(groups).map(([k, v]) => `<li>${TITLE[k]}<ol>${v.map(s => `<li><a href="#${s.key}">${e(s.title)}</a></li>`).join('')}</ol></li>`).join('')}</ol></div>
${Object.entries(groups).map(([k, v]) => `<h2>${TITLE[k]}</h2>${v.map(fig).join('')}${k === 'useCase' ? `<h3>Daftar use case</h3><div class="t"><table><tr><th>No</th><th>Use case</th><th>Aktor</th><th>Relasi</th><th>Keterangan</th></tr>${uc}</table></div><h3>Skenario use case</h3>${actDefs.map(skenario).join('')}` : ''}`).join('')}
</main></body></html>`);
console.log(`${no} diagram, ${n} use case rinci -> ${out}`);
