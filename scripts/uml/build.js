// Bangun ulang semua diagram UML: node scripts/uml/build.js  (keluaran: docs/uml/)
// node build.js <outDir>
const fs = require('fs');
const path = require('path');
const lib = require('./lib');
const { toPng } = require('./preview');
const struct = require('./defs-struct');
const sequences = require('./defs-seq');
const activities = require('./defs-act');
const { build: buildXmi } = require('./xmi');

const out = path.resolve(process.argv[2] || path.join(__dirname, '..', '..', 'docs', 'uml'));
fs.mkdirSync(path.join(out, 'svg'), { recursive: true });
fs.mkdirSync(path.join(out, 'png'), { recursive: true });

const groups = [
  { name: 'Use Case Diagram', items: struct.useCases.map(d => [d, lib.renderUseCase(d)]) },
  { name: 'Class Diagram', items: struct.classDiagrams.map(d => [d, lib.renderClassDiagram(d)]) },
  { name: 'Sequence Diagram', items: sequences.map(d => [d, lib.renderSequence(d)]) },
  { name: 'Activity Diagram', items: activities.map(d => [d, lib.renderActivity(d)]) }
];

let n = 0;
for (const g of groups) {
  for (const [d, r] of g.items) {
    n++;
    d.file = `${String(n).padStart(2, '0')}-${d.key}`;
    const svgFile = path.join(out, 'svg', d.file + '.svg');
    fs.writeFileSync(svgFile, r.svg);
    const m = r.svg.match(/width="(\d+(?:\.\d+)?)" height="(\d+(?:\.\d+)?)"/);
    toPng(svgFile, path.join(out, 'png', d.file + '.png'), Math.ceil(+m[1]), Math.ceil(+m[2]));
    console.log('ok', d.file);
  }
}

// ---------------------------------------------------- tabel deskripsi use case
const esc = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
let ucRows = '';
let no = 0;
for (const d of struct.useCases) {
  for (const sec of d.sections) {
    for (const gr of sec.groups) {
      const actor = gr.noActor ? 'Midtrans' : (sec.actor ? sec.actor.name : '');
      const extra = d.key === 'uc-kasir' && gr.id === 'uc_kelola' ? ', Admin' : '';
      ucRows += `<tr><td>${++no}</td><td>${esc(d.title)}</td><td><b>${esc(gr.name)}</b></td><td>${esc(actor + extra)}</td><td>—</td><td>${esc(gr.doc || '')}</td></tr>`;
      for (const k of gr.children || []) {
        ucRows += `<tr><td>${++no}</td><td>${esc(d.title)}</td><td>${esc(k.name)}</td><td>${esc(actor + extra)}</td><td>«${k.rel}» ${esc(gr.name)}</td><td>${esc(k.doc || '')}</td></tr>`;
      }
    }
  }
}

const toc = groups.map(g => `<li><b>${g.name}</b><ol>` + g.items.map(([d]) => `<li><a href="#${d.key}">${esc(d.title)}</a></li>`).join('') + '</ol></li>').join('');
const sections = groups.map(g => `<h2>${g.name}</h2>` + g.items.map(([d]) => `
  <figure id="${d.key}">
    <figcaption><b>${esc(d.title)}</b><br><span>${esc(d.caption || '')}</span></figcaption>
    <a href="png/${d.file}.png" target="_blank"><img src="png/${d.file}.png" alt="${esc(d.title)}" loading="lazy"></a>
    <div class="files">File: <a href="png/${d.file}.png">png/${d.file}.png</a> · <a href="svg/${d.file}.svg">svg/${d.file}.svg</a></div>
  </figure>`).join('') + (g.name === 'Use Case Diagram' ? `
  <h3>Daftar & Deskripsi Use Case</h3>
  <div class="tbl"><table><thead><tr><th>No</th><th>Diagram</th><th>Use Case</th><th>Aktor</th><th>Relasi</th><th>Deskripsi</th></tr></thead><tbody>${ucRows}</tbody></table></div>` : '')).join('');

const html = `<!DOCTYPE html>
<html lang="id"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Diagram UML — Kopdes Merah Putih POS</title>
<style>
  body{font-family:Tahoma,Verdana,"Segoe UI",sans-serif;margin:0;background:#f4f4f4;color:#222}
  header{background:#8B0000;color:#fff;padding:20px 24px}
  header h1{margin:0;font-size:22px} header p{margin:6px 0 0;opacity:.9;font-size:13px}
  main{max-width:1200px;margin:0 auto;padding:16px}
  .box{background:#fff;border:1px solid #ddd;border-radius:8px;padding:16px 20px;margin:16px 0}
  h2{color:#8B0000;border-bottom:2px solid #8B0000;padding-bottom:4px;margin-top:36px}
  figure{background:#fff;border:1px solid #ddd;border-radius:8px;margin:18px 0;padding:14px}
  figcaption{margin-bottom:10px;font-size:14px} figcaption span{color:#555;font-size:13px}
  figure img{max-width:100%;height:auto;border:1px solid #eee;display:block}
  .files{font-size:12px;color:#666;margin-top:6px}
  .tbl{overflow-x:auto} table{border-collapse:collapse;width:100%;font-size:12.5px;background:#fff}
  th,td{border:1px solid #ccc;padding:6px 8px;vertical-align:top;text-align:left} th{background:#FFFFCC}
  code{background:#f0f0f0;padding:1px 4px;border-radius:3px}
  ol{margin:4px 0 8px} li{margin:2px 0}
</style></head><body>
<header><h1>Diagram UML — Kopdes Merah Putih POS</h1>
<p>Sistem POS & Pre-Order Toko Sembako Koperasi Desa · ${n} diagram · dibuat dari kode program & skema database</p></header>
<main>
<div class="box"><b>Isi:</b><ol>${toc}</ol>
<p style="font-size:13px;color:#444">Klik gambar untuk membuka ukuran penuh. Untuk laporan Word: <i>Insert → Pictures</i> lalu pilih file di folder <code>png/</code> (resolusi tinggi) atau <code>svg/</code> (tajam di semua ukuran, Word 365).
File <code>kopdes-merah-putih.xmi</code> bisa dibuka di Enterprise Architect lewat <i>Publish → Import (XMI)</i>.</p></div>
${sections}
</main></body></html>`;
fs.writeFileSync(path.join(out, 'index.html'), html);

fs.writeFileSync(path.join(out, 'kopdes-merah-putih.xmi'), buildXmi({
  useCases: struct.useCases, classDiagrams: struct.classDiagrams, sequences, activities, tables: struct.tables, fks: struct.fks
}));
console.log(`Selesai: ${n} diagram → ${out}`);
