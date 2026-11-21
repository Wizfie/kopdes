// Render diagram tertentu ke SVG + PNG (Chrome headless) untuk dicek.
// node preview.js <outDir> [filterKey]
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const lib = require('./lib');
const out = path.resolve(process.argv[2] || 'uml-preview');
const filter = process.argv[3] || '';
if (require.main === module) fs.mkdirSync(out, { recursive: true });
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';

function all() {
  const s = require('./defs-struct');
  const list = [];
  s.useCases.forEach(d => list.push([d, lib.renderUseCase(d)]));
  s.classDiagrams.forEach(d => list.push([d, lib.renderClassDiagram(d)]));
  try { require('./defs-seq').forEach(d => list.push([d, lib.renderSequence(d)])); } catch (e) { if (e.code !== 'MODULE_NOT_FOUND') throw e; }
  try { require('./defs-act').forEach(d => list.push([d, lib.renderActivity(d)])); } catch (e) { if (e.code !== 'MODULE_NOT_FOUND') throw e; }
  return list;
}

function toPng(svgFile, pngFile, w, h) {
  const html = svgFile.replace(/\.svg$/, '.tmp.html');
  fs.writeFileSync(html, `<html><body style="margin:0">${fs.readFileSync(svgFile, 'utf8')}</body></html>`);
  execFileSync(CHROME, ['--headless=new', '--disable-gpu', '--hide-scrollbars', `--window-size=${w},${h}`, '--force-device-scale-factor=1.5',
    `--screenshot=${pngFile}`, 'file:///' + html.replace(/\\/g, '/')], { stdio: 'ignore' });
  fs.unlinkSync(html);
}

module.exports = { all, toPng };

if (require.main === module) {
  for (const [d, r] of all()) {
    if (filter && !d.key.includes(filter)) continue;
    const f = path.join(out, d.key + '.svg');
    fs.writeFileSync(f, r.svg);
    const m = r.svg.match(/width="(\d+(?:\.\d+)?)" height="(\d+(?:\.\d+)?)"/);
    toPng(f, path.join(out, d.key + '.png'), Math.ceil(+m[1]), Math.ceil(+m[2]));
    console.log('ok', d.key, m[1] + 'x' + m[2]);
  }
}
