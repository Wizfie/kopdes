// Membuat docs/uml/skenario-use-case.docx (Word) dari isi-skenario.js.
// Tanpa dependensi: XML WordprocessingML + penulis ZIP kecil (zlib bawaan Node).
const fs = require('fs'), path = require('path'), zlib = require('zlib');
const { UC, daftar } = require('./isi-usecase');
const { DAFTAR } = require('./susunan');
const SK = require('./isi-skenario');

// aktor untuk use case extend yang tidak punya garis asosiasi langsung
const AKTOR = { login: 'Pelanggan, Kasir, Super Admin', registrasi: 'Calon Pelanggan', struk: 'Pelanggan', bayar: 'Pelanggan, Kasir, Midtrans («system»)', strukKasir: 'Kasir' };
const info = Object.fromEntries(daftar().map(q => [q.id, q]));
const urut = [...new Set(DAFTAR.map(q => q[0]))];
const relasi = id => {
  const r = info[id].rel === '-' ? [] : info[id].rel.split('; ');
  const oleh = daftar().filter(q => q.rel.includes(UC[id][0])).map(q => q.name);
  if (id === 'login') return [`«include» oleh: ${daftar().filter(q => q.rel.includes('«include» Melakukan Login')).map(q => q.name).join(', ')}`, `«extend» oleh: Melakukan Registrasi`];
  if (oleh.length) r.push(`«extend» oleh: ${oleh.filter(n => daftar().find(q => q.name === n).rel.includes('«extend» ' + UC[id][0])).join(', ')}`);
  return r.length ? r : ['-'];
};

// ---------------------------------------------------------------- WordprocessingML
const x = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const run = (t, b) => `<w:r>${b ? '<w:rPr><w:b/></w:rPr>' : ''}<w:t xml:space="preserve">${x(t)}</w:t></w:r>`;
const para = (t, o = {}) => `<w:p><w:pPr>${o.style ? `<w:pStyle w:val="${o.style}"/>` : ''}${o.center ? '<w:jc w:val="center"/>' : ''}${o.keep ? '<w:keepNext/>' : ''}<w:spacing w:before="0" w:after="${o.after ?? 0}"/></w:pPr>${run(t, o.b)}</w:p>`;
const cell = (w, content, o = {}) => `<w:tc><w:tcPr><w:tcW w:w="${w}" w:type="dxa"/><w:tcBorders>${['top', 'left', 'bottom', 'right'].map(k => `<w:${k} w:val="single" w:sz="4" w:space="0" w:color="000000"/>`).join('')}</w:tcBorders>${o.span ? `<w:gridSpan w:val="${o.span}"/>` : ''}${o.fill ? `<w:shd w:val="clear" w:color="auto" w:fill="${o.fill}"/>` : ''}</w:tcPr>${[].concat(content).map(t => para(t, { b: o.b, center: o.center })).join('')}</w:tc>`;
const row = (cells, head) => `<w:tr>${head ? '<w:trPr><w:tblHeader/><w:cantSplit/></w:trPr>' : '<w:trPr><w:cantSplit/></w:trPr>'}${cells.join('')}</w:tr>`;
const table = (widths, rows) => `<w:tbl><w:tblPr><w:tblW w:w="${widths.reduce((a, b) => a + b)}" w:type="dxa"/><w:tblBorders>${['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map(k => `<w:${k} w:val="single" w:sz="4" w:space="0" w:color="000000"/>`).join('')}</w:tblBorders><w:tblLayout w:type="fixed"/><w:tblCellMar><w:left w:w="80" w:type="dxa"/><w:right w:w="80" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>${widths.map(w => `<w:gridCol w:w="${w}"/>`).join('')}</w:tblGrid>${rows.join('')}</w:tbl>`;
const HEAD = 'D9D9D9', W = 9020;

let body = para('SKENARIO USE CASE', { b: true, center: true, after: 120 }) +
  para('Sistem Informasi Kopdes Merah Putih (Point of Sale & Pre-Order Sembako)', { center: true, after: 240 });
urut.forEach((id, i) => {
  const s = SK[id], nama = UC[id][0];
  if (!s) throw new Error('skenario belum ada: ' + id);
  body += para(`${i + 1}. Skenario Use Case ${nama}`, { style: 'Heading2', keep: true, after: 80 });
  body += para(`Tabel ${i + 1}. Skenario use case ${nama}`, { center: true, keep: true, after: 60 });
  const ident = [['Nama Use Case', nama], ['Aktor', AKTOR[id] || info[id].aktor], ['Deskripsi', s.tujuan], ['Relasi', relasi(id)], ['Kondisi Awal', s.pre], ['Kondisi Akhir', s.post]];
  const rows = ident.map(([k, v]) => row([cell(2400, k, { b: true, fill: HEAD }), cell(W - 2400, v, { span: 2 })]));
  rows.push(row([cell(W, 'Skenario Utama', { b: true, center: true, fill: HEAD, span: 3 })]));
  rows.push(row([cell(2400, 'Aksi Aktor', { b: true, center: true, fill: HEAD }), cell(W - 2400, 'Reaksi Sistem', { b: true, center: true, fill: HEAD, span: 2 })]));
  let n = 0;
  s.utama.forEach(([a, r]) => { n++; rows.push(row([cell(2400, a ? `${n}. ${a}` : ''), cell(W - 2400, r ? `${a ? '' : n + '. '}${r}` : '', { span: 2 })])); });
  rows.push(row([cell(W, 'Skenario Alternatif', { b: true, center: true, fill: HEAD, span: 3 })]));
  rows.push(row([cell(2400, 'Kondisi', { b: true, center: true, fill: HEAD }), cell(3310, 'Aksi Aktor', { b: true, center: true, fill: HEAD }), cell(W - 5710, 'Reaksi Sistem', { b: true, center: true, fill: HEAD })]));
  s.alternatif.forEach(([k, a, r]) => rows.push(row([cell(2400, k), cell(3310, a || '-'), cell(W - 5710, r)])));
  body += table([2400, 3310, W - 5710], rows) + para('', { after: 240 });
});

const doc = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${body}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440" w:header="708" w:footer="708" w:gutter="0"/></w:sectPr></w:body></w:document>`;
const styles = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:cs="Times New Roman"/><w:sz w:val="22"/><w:lang w:val="id-ID"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="0" w:line="252" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style><w:style w:type="paragraph" w:styleId="Heading2"><w:name w:val="heading 2"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:keepNext/><w:spacing w:before="240"/><w:outlineLvl w:val="1"/></w:pPr><w:rPr><w:b/><w:sz w:val="24"/></w:rPr></w:style></w:styles>`;
const files = {
  '[Content_Types].xml': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/></Types>`,
  '_rels/.rels': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`,
  'word/_rels/document.xml.rels': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`,
  'word/document.xml': doc,
  'word/styles.xml': styles
};

// ---------------------------------------------------------------- ZIP
function zip(entries) {
  const local = [], central = []; let off = 0;
  for (const [name, text] of Object.entries(entries)) {
    const raw = Buffer.from(text, 'utf8'), data = zlib.deflateRawSync(raw), nm = Buffer.from(name), crc = zlib.crc32(raw);
    const h = Buffer.alloc(30); h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(20, 4); h.writeUInt16LE(0x0800, 6); h.writeUInt16LE(8, 8);
    h.writeUInt32LE(0, 10); h.writeUInt32LE(crc, 14); h.writeUInt32LE(data.length, 18); h.writeUInt32LE(raw.length, 22); h.writeUInt16LE(nm.length, 26); h.writeUInt16LE(0, 28);
    const c = Buffer.alloc(46); c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(20, 4); c.writeUInt16LE(20, 6); c.writeUInt16LE(0x0800, 8); c.writeUInt16LE(8, 10);
    c.writeUInt32LE(0, 12); c.writeUInt32LE(crc, 16); c.writeUInt32LE(data.length, 20); c.writeUInt32LE(raw.length, 24); c.writeUInt16LE(nm.length, 28); c.writeUInt32LE(off, 42);
    local.push(h, nm, data); central.push(c, nm); off += 30 + nm.length + data.length;
  }
  const cd = Buffer.concat(central), e = Buffer.alloc(22), n = Object.keys(entries).length;
  e.writeUInt32LE(0x06054b50, 0); e.writeUInt16LE(n, 8); e.writeUInt16LE(n, 10); e.writeUInt32LE(cd.length, 12); e.writeUInt32LE(off, 16);
  return Buffer.concat([...local, cd, e]);
}
const out = path.join(__dirname, '..', '..', 'docs', 'uml', 'skenario-use-case.docx');
fs.writeFileSync(out, zip(files));
console.log(`${urut.length} skenario -> ${out}`);
