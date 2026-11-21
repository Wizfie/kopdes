/**
 * Build script: README.md -> panduan.html (berdiri sendiri, tanpa server).
 *
 * Jalankan: node scripts/build-panduan.js
 *
 * Hasil: d:\kopdes\panduan.html — satu berkas HTML mandiri, bisa dibuka
 * langsung lewat file:// (klik dua kali) tanpa Node, MySQL, atau internet.
 * Semua isi README.md dirender saat build, jadi tidak ada fetch/CDN.
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const README = path.join(ROOT, 'README.md');
const OUTPUT = path.join(ROOT, 'panduan.html');

function escapeHtml(s) {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function inline(text) {
  let s = escapeHtml(text);
  s = s.replace(/`([^`]+)`/g, (m, code) => '<code>' + code + '</code>');
  s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  s = s.replace(/(^|[^*\w])\*([^*\n]+)\*/g, '$1<em>$2</em>');
  s = s.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, '<a href="$2">$1</a>');
  return s;
}

function slugify(text, used) {
  const base =
    text
      .toLowerCase()
      .replace(/[^\w\s-]/g, '')
      .trim()
      .replace(/\s+/g, '-') || 'bagian';
  let slug = base;
  let n = 2;
  while (used[slug]) {
    slug = base + '-' + n;
    n += 1;
  }
  used[slug] = true;
  return slug;
}

const ALERTS = {
  NOTE: { cls: 'alert-note', label: 'Catatan' },
  TIP: { cls: 'alert-tip', label: 'Tips' },
  IMPORTANT: { cls: 'alert-important', label: 'Penting' },
  WARNING: { cls: 'alert-warning', label: 'Peringatan' },
  CAUTION: { cls: 'alert-caution', label: 'Hati-hati' }
};

/* ---------------- Inline helpers ---------------- */

function parseTable(lines) {
  const rows = lines.map((line) =>
    line
      .trim()
      .replace(/^\|/, '')
      .replace(/\|$/, '')
      .split('|')
      .map((c) => c.trim())
  );
  const head = rows[0];
  const body = rows.filter((r, i) => i > 1); // baris ke-2 adalah separator |---|---|
  let html = '<table><thead><tr>';
  head.forEach((c) => (html += '<th>' + inline(c) + '</th>'));
  html += '</tr></thead><tbody>';
  body.forEach((row) => {
    html += '<tr>';
    head.forEach((_, i) => (html += '<td>' + inline(row[i] || '') + '</td>'));
    html += '</tr>';
  });
  html += '</tbody></table>';
  return html;
}

function parseBlockquote(lines) {
  const inner = lines.map((l) => l.replace(/^>\s?/, ''));
  const first = (inner[0] || '').trim();
  const marker = first.match(/^\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\]$/i);
  if (marker) {
    const info = ALERTS[marker[1].toUpperCase()];
    const body = inner.slice(1).filter((l) => l.trim() !== '');
    return (
      '<div class="callout ' + info.cls + '">' +
      '<div class="callout-label">' + info.label + '</div>' +
      '<div class="callout-body">' + body.map((l) => '<p>' + inline(l.trim()) + '</p>').join('') + '</div>' +
      '</div>'
    );
  }
  return '<blockquote>' + inner.map((l) => '<p>' + inline(l.trim()) + '</p>').join('') + '</blockquote>';
}

/* Daftar bertingkat (ordered & unordered) berdasarkan indentasi. */
function parseList(items) {
  let html = '';
  const stack = []; // { indent, tag }

  items.forEach((item) => {
    const tag = item.ordered ? 'ol' : 'ul';
    while (stack.length && item.indent < stack[stack.length - 1].indent) {
      html += '</li></' + stack.pop().tag + '>';
    }
    const top = stack[stack.length - 1];
    if (!top) {
      html += '<' + tag + '>';
      html += '<li>' + item.content;
      stack.push({ indent: item.indent, tag, open: true });
      return;
    }
    if (item.indent > top.indent || (item.indent === top.indent && tag !== top.tag && stack.length)) {
      // sublist
      html += '<' + tag + '><li>' + item.content;
      stack.push({ indent: item.indent, tag, open: true });
      return;
    }
    html += '</li><li>' + item.content;
  });

  while (stack.length) html += '</li></' + stack.pop().tag + '>';
  return html;
}

/* ---------------- Block parser ---------------- */

function render(markdown) {
  const lines = markdown.replace(/\r\n/g, '\n').split('\n');
  const used = {};
  const toc = [];
  const out = [];

  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    /* Fenced code block */
    const fence = trimmed.match(/^```(\w*)$/);
    if (fence) {
      const lang = fence[1];
      const buf = [];
      i += 1;
      while (i < lines.length && !/^```$/.test(lines[i].trim())) {
        buf.push(lines[i]);
        i += 1;
      }
      i += 1; // lewati ``` penutup
      out.push(
        '<pre' + (lang ? ' data-lang="' + escapeHtml(lang) + '"' : '') + '><code>' +
        escapeHtml(buf.join('\n')) +
        '</code></pre>'
      );
      continue;
    }

    /* Heading */
    const heading = trimmed.match(/^(#{1,6})\s+(.*)$/);
    if (heading) {
      const level = heading[1].length;
      const text = heading[2].trim();
      if (level === 2 || level === 3) {
        const id = slugify(text, used);
        toc.push({ level, text, id });
        out.push(
          '<h' + level + ' id="' + id + '">' + inline(text) +
          '<a class="anchor" href="#' + id + '" aria-label="Tautan ke bagian ' + escapeHtml(text) + '">&para;</a>' +
          '</h' + level + '>'
        );
      } else {
        out.push('<h' + level + '>' + inline(text) + '</h' + level + '>');
      }
      i += 1;
      continue;
    }

    /* Horizontal rule */
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
      out.push('<hr>');
      i += 1;
      continue;
    }

    /* Tabel */
    if (/^\|/.test(trimmed)) {
      const buf = [];
      while (i < lines.length && /^\|/.test(lines[i].trim())) {
        buf.push(lines[i]);
        i += 1;
      }
      out.push(parseTable(buf));
      continue;
    }

    /* Blockquote / callout */
    if (/^>/.test(trimmed)) {
      const buf = [];
      while (i < lines.length && /^>/.test(lines[i].trim())) {
        buf.push(lines[i]);
        i += 1;
      }
      out.push(parseBlockquote(buf));
      continue;
    }

    /* Daftar */
    if (/^(\s*)([-*+]|\d+\.)\s+/.test(line)) {
      const items = [];
      while (i < lines.length) {
        const raw = lines[i];
        if (raw.trim() === '') break;
        const m = raw.match(/^(\s*)([-*+]|\d+\.)\s+(.*)$/);
        if (!m) break;
        items.push({
          indent: m[1].replace(/\t/g, '  ').length,
          ordered: /\d+\./.test(m[2]),
          content: inline(m[3].trim())
        });
        i += 1;
      }
      out.push(parseList(items));
      continue;
    }

    /* Paragraf */
    if (trimmed === '') {
      i += 1;
      continue;
    }
    const para = [];
    while (i < lines.length) {
      const t = lines[i].trim();
      if (
        t === '' ||
        /^#{1,6}\s/.test(t) ||
        /^```/.test(t) ||
        /^\|/.test(t) ||
        /^>/.test(t) ||
        /^(\s*)([-*+]|\d+\.)\s+/.test(lines[i]) ||
        /^(-{3,}|\*{3,}|_{3,})$/.test(t)
      ) break;
      para.push(t);
      i += 1;
    }
    out.push('<p>' + inline(para.join(' ')) + '</p>');
  }

  return { html: out.join('\n'), toc };
}

/* ---------------- Template ---------------- */

function buildTocHtml(toc) {
  return toc
    .map(
      (h) =>
        '<li><a href="#' + h.id + '" data-target="' + h.id + '"' +
        (h.level === 3 ? ' class="lvl-3"' : '') + '>' + escapeHtml(h.text) + '</a></li>'
    )
    .join('\n        ');
}

function template(bodyHtml, tocHtml, generatedAt) {
  return `<!DOCTYPE html>
<!--
  BERKAS HASIL GENERATE — JANGAN DIEDIT MANUAL.
  Sumber isi: README.md.  Regenerate: node scripts/build-panduan.js
  Dibuat: ${generatedAt}
  Berdiri sendiri: bisa dibuka lewat file:// tanpa server & tanpa internet.
-->
<html lang="id">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>Panduan Kopdes Merah Putih POS</title>
<style>
  :root{
    --brand:#dc2626;
    --brand-dark:#991b1b;
    --ink:#1e293b;
    --ink-soft:#475569;
    --muted:#64748b;
    --line:#e2e8f0;
    --bg:#f8fafc;
    --card:#ffffff;
    --code-bg:#f1f5f9;
    --header-h:64px;
    --sidebar-w:292px;
  }

  *{box-sizing:border-box}
  html{scroll-behavior:smooth; scroll-padding-top:calc(var(--header-h) + 20px)}
  body{
    margin:0;
    font-family:"Segoe UI",-apple-system,BlinkMacSystemFont,"Helvetica Neue",Arial,sans-serif;
    background:var(--bg);
    color:var(--ink);
    line-height:1.7;
    -webkit-font-smoothing:antialiased;
  }

  /* ---------- Header ---------- */
  header.topbar{
    position:fixed; inset:0 0 auto 0; height:var(--header-h); z-index:50;
    display:flex; align-items:center; gap:16px; padding:0 20px;
    background:linear-gradient(100deg,var(--brand-dark),var(--brand));
    color:#fff; box-shadow:0 2px 14px rgba(153,27,27,.28);
  }
  header.topbar .brand{display:flex; align-items:center; gap:11px; min-width:0}
  header.topbar .logo{
    width:36px;height:36px;flex:0 0 36px;border-radius:10px;
    background:rgba(255,255,255,.16);display:grid;place-items:center;font-size:18px;
  }
  header.topbar h1{
    font-size:16px; font-weight:700; margin:0;
    white-space:nowrap; overflow:hidden; text-overflow:ellipsis;
  }
  header.topbar .sub{font-size:10.5px;opacity:.85;letter-spacing:.04em;text-transform:uppercase;white-space:nowrap}
  header.topbar .spacer{flex:1}
  header.topbar .actions{display:flex;align-items:center;gap:8px}
  header.topbar button.btn{
    appearance:none;border:1px solid rgba(255,255,255,.32);
    background:rgba(255,255,255,.12);color:#fff;font:inherit;
    font-size:12.5px;font-weight:700;padding:8px 13px;border-radius:9px;
    cursor:pointer;display:inline-flex;align-items:center;gap:6px;
    transition:.15s;white-space:nowrap;
  }
  header.topbar button.btn:hover{background:rgba(255,255,255,.24)}
  header.topbar button.btn.solid{background:#fff;color:var(--brand-dark);border-color:#fff}
  header.topbar button.btn.solid:hover{background:#fef2f2}
  #menuToggle{display:none}

  /* ---------- Layout ---------- */
  .shell{display:flex; align-items:flex-start; padding-top:var(--header-h); max-width:1500px; margin:0 auto}

  /* ---------- Sidebar TOC ---------- */
  aside.toc{
    position:sticky; top:var(--header-h);
    flex:0 0 var(--sidebar-w); width:var(--sidebar-w);
    height:calc(100vh - var(--header-h)); overflow-y:auto;
    padding:22px 14px 40px 20px;
    border-right:1px solid var(--line); background:var(--card);
  }
  aside.toc .toc-label{
    font-size:11px; font-weight:700; letter-spacing:.09em; text-transform:uppercase;
    color:var(--muted); margin:0 0 12px 10px;
  }
  aside.toc ol{list-style:none;margin:0;padding:0}
  aside.toc a{
    display:block; padding:7px 11px; margin-bottom:2px;
    font-size:13.2px; font-weight:600; color:var(--ink-soft);
    text-decoration:none; border-radius:8px;
    border-left:3px solid transparent; transition:.14s;
  }
  aside.toc a:hover{background:#fef2f2; color:var(--brand-dark)}
  aside.toc a.active{background:#fef2f2; color:var(--brand-dark); border-left-color:var(--brand)}
  aside.toc a.lvl-3{font-size:12.3px; font-weight:500; padding-left:24px; color:var(--muted)}
  aside.toc a.lvl-3.active{color:var(--brand-dark)}

  /* ---------- Article ---------- */
  main.content{flex:1 1 auto; min-width:0; padding:28px 30px 90px}
  .doc{
    background:var(--card); border:1px solid var(--line); border-radius:16px;
    padding:38px 44px 46px; max-width:900px;
    box-shadow:0 1px 3px rgba(15,23,42,.05), 0 12px 32px -18px rgba(15,23,42,.14);
  }

  /* ---------- Typography ---------- */
  .doc h1{
    font-size:29px; line-height:1.25; font-weight:800; margin:0 0 6px;
    color:#0f172a; letter-spacing:-.015em;
  }
  .doc h1:first-child{padding-bottom:18px;border-bottom:3px solid var(--brand);margin-bottom:26px}
  .doc h2{
    font-size:21px; font-weight:700; color:#0f172a; margin:44px 0 14px;
    padding-bottom:9px; border-bottom:1px solid var(--line);
    scroll-margin-top:calc(var(--header-h) + 18px); letter-spacing:-.01em;
  }
  .doc h2:first-of-type{margin-top:8px}
  .doc h3{
    font-size:16.5px; font-weight:700; color:#1e293b; margin:30px 0 10px;
    scroll-margin-top:calc(var(--header-h) + 18px);
  }
  .doc p{margin:0 0 15px}
  .doc strong{color:#0f172a; font-weight:800}
  .doc a{color:var(--brand-dark); font-weight:700; text-decoration:none; border-bottom:1px solid #fca5a5}
  .doc a:hover{background:#fef2f2; border-bottom-color:var(--brand)}
  .doc ul,.doc ol{margin:0 0 16px; padding-left:24px}
  .doc li{margin-bottom:7px}
  .doc li>ul,.doc li>ol{margin-top:7px}
  .doc hr{border:0;border-top:1px solid var(--line);margin:34px 0}

  .doc blockquote{
    margin:20px 0; padding:15px 20px; background:#fffbeb;
    border-left:4px solid #f59e0b; border-radius:0 10px 10px 0;
    color:#78350f; font-size:13.8px;
  }
  .doc blockquote p:last-child{margin-bottom:0}

  .callout{
    margin:20px 0; padding:14px 18px 15px; border-radius:10px;
    border-left:4px solid; font-size:13.6px;
  }
  .callout-label{font-size:11px;font-weight:800;letter-spacing:.07em;text-transform:uppercase;margin-bottom:5px}
  .callout p{margin:0 0 6px}
  .callout p:last-child{margin-bottom:0}
  .alert-note{background:#eff6ff;border-color:#3b82f6;color:#1e3a8a}
  .alert-note .callout-label{color:#1d4ed8}
  .alert-tip{background:#ecfdf5;border-color:#10b981;color:#065f46}
  .alert-tip .callout-label{color:#047857}
  .alert-important{background:#f5f3ff;border-color:#8b5cf6;color:#4c1d95}
  .alert-important .callout-label{color:#6d28d9}
  .alert-warning{background:#fffbeb;border-color:#f59e0b;color:#78350f}
  .alert-warning .callout-label{color:#b45309}
  .alert-caution{background:#fef2f2;border-color:#ef4444;color:#7f1d1d}
  .alert-caution .callout-label{color:#b91c1c}

  .doc code{
    font-family:Consolas,"SF Mono",Menlo,monospace;
    font-size:.875em; background:var(--code-bg); color:#be123c;
    padding:2px 6px; border-radius:5px; border:1px solid var(--line);
    word-break:break-word;
  }
  .doc pre{
    background:#0f172a; color:#e2e8f0; padding:17px 20px;
    border-radius:11px; overflow-x:auto; margin:18px 0;
    font-size:13px; line-height:1.62; border:1px solid #1e293b;
  }
  .doc pre code{background:none;color:inherit;padding:0;border:0;font-size:13px;white-space:pre}

  .doc table{
    width:100%; border-collapse:collapse; margin:20px 0; font-size:13.4px;
    display:block; overflow-x:auto; border:1px solid var(--line); border-radius:10px;
  }
  .doc table thead{background:#f1f5f9}
  .doc table th{
    text-align:left; padding:11px 14px; font-weight:800; color:#0f172a;
    border-bottom:2px solid var(--line); white-space:nowrap;
  }
  .doc table td{padding:10px 14px; border-bottom:1px solid #eef2f7; vertical-align:top}
  .doc table tbody tr:last-child td{border-bottom:0}
  .doc table tbody tr:hover{background:#f8fafc}

  .doc .anchor{
    opacity:0; margin-left:8px; font-size:.68em; font-weight:600;
    color:#94a3b8; text-decoration:none; border:0; transition:.15s;
  }
  .doc h2:hover .anchor,.doc h3:hover .anchor{opacity:1}

  #toTop{
    position:fixed; right:22px; bottom:22px; z-index:40;
    width:44px; height:44px; border-radius:12px; border:0; cursor:pointer;
    background:var(--brand); color:#fff; font-size:18px; font-weight:700;
    box-shadow:0 8px 22px -6px rgba(220,38,38,.6);
    opacity:0; pointer-events:none; transition:.2s;
  }
  #toTop.show{opacity:1; pointer-events:auto}
  #toTop:hover{background:var(--brand-dark)}

  .backdrop{display:none}

  @media (max-width:1024px){
    :root{--sidebar-w:264px}
    .doc{padding:30px 28px 38px}
  }
  @media (max-width:860px){
    #menuToggle{display:inline-flex}
    aside.toc{
      position:fixed; top:var(--header-h); left:0; z-index:45;
      width:min(84vw,310px); flex-basis:auto;
      transform:translateX(-102%); transition:transform .24s ease;
      box-shadow:6px 0 26px -12px rgba(15,23,42,.35);
    }
    aside.toc.open{transform:translateX(0)}
    .backdrop{
      display:block; position:fixed; inset:var(--header-h) 0 0 0; z-index:44;
      background:rgba(15,23,42,.42); opacity:0; pointer-events:none; transition:opacity .24s;
    }
    .backdrop.show{opacity:1; pointer-events:auto}
    main.content{padding:18px 14px 70px}
    .doc{padding:24px 19px 32px; border-radius:12px}
    .doc h1{font-size:23px}
    .doc h2{font-size:18.5px; margin-top:34px}
    .doc h3{font-size:15.5px}
    header.topbar h1{font-size:14px}
    header.topbar .sub{display:none}
    header.topbar button.btn span.lbl{display:none}
  }
  @media (prefers-reduced-motion:reduce){
    html{scroll-behavior:auto}
    *{transition:none!important; animation:none!important}
  }

  @media print{
    :root{--header-h:0px}
    body{background:#fff}
    header.topbar,aside.toc,.backdrop,#toTop,#menuToggle{display:none!important}
    .shell{padding-top:0; display:block}
    main.content{padding:0}
    .doc{border:0;box-shadow:none;border-radius:0;padding:0;max-width:none}
    .doc h2{page-break-after:avoid}
    .doc pre,.doc table,.doc blockquote,.callout{page-break-inside:avoid}
    .doc pre{background:#f8fafc;color:#0f172a;border:1px solid #cbd5e1}
    .doc pre code{color:#0f172a}
    .doc .anchor{display:none}
    .doc a{color:#0f172a!important;border:0!important}
  }
</style>
</head>

<body>

<header class="topbar">
  <button class="btn" id="menuToggle" type="button" aria-label="Buka daftar isi">&#9776;</button>
  <div class="brand">
    <div class="logo">&#128216;</div>
    <div>
      <h1>Panduan Kopdes Merah Putih POS</h1>
      <div class="sub">Dokumentasi README.md</div>
    </div>
  </div>
  <div class="spacer"></div>
  <div class="actions">
    <button class="btn solid" type="button" id="printBtn"><span>&#128424;</span><span class="lbl">Cetak</span></button>
  </div>
</header>

<div class="backdrop" id="backdrop"></div>

<div class="shell">
  <aside class="toc" id="toc" aria-label="Daftar isi">
    <p class="toc-label">Daftar Isi</p>
    <ol id="tocList">
        ${tocHtml}
    </ol>
  </aside>

  <main class="content">
    <article class="doc" id="doc">
${bodyHtml}
    </article>
  </main>
</div>

<button id="toTop" type="button" aria-label="Kembali ke atas">&#8593;</button>

<script>
(function () {
  'use strict';

  var toc = document.getElementById('toc');
  var tocList = document.getElementById('tocList');
  var backdrop = document.getElementById('backdrop');
  var menuToggle = document.getElementById('menuToggle');
  var toTop = document.getElementById('toTop');
  var doc = document.getElementById('doc');

  /* Daftar isi versi mobile */
  function openToc() { toc.classList.add('open'); backdrop.classList.add('show'); }
  function closeToc() { toc.classList.remove('open'); backdrop.classList.remove('show'); }

  menuToggle.addEventListener('click', function () {
    toc.classList.contains('open') ? closeToc() : openToc();
  });
  backdrop.addEventListener('click', closeToc);
  tocList.addEventListener('click', function (e) {
    if (e.target.tagName === 'A') closeToc();
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') closeToc();
  });

  document.getElementById('printBtn').addEventListener('click', function () { window.print(); });

  window.addEventListener('scroll', function () {
    toTop.classList.toggle('show', window.scrollY > 420);
  }, { passive: true });
  toTop.addEventListener('click', function () { window.scrollTo({ top: 0, behavior: 'smooth' }); });

  /* Scrollspy: tandai bagian yang sedang dibaca */
  var links = Array.prototype.slice.call(tocList.querySelectorAll('a'));
  if (links.length && 'IntersectionObserver' in window) {
    var byId = {};
    links.forEach(function (a) { byId[a.getAttribute('data-target')] = a; });
    var current = null;

    var observer = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        var link = byId[entry.target.id];
        if (!link || link === current) return;
        if (current) current.classList.remove('active');
        link.classList.add('active');
        current = link;
        if (window.innerWidth <= 860) return;
        var box = link.getBoundingClientRect();
        var pane = toc.getBoundingClientRect();
        if (box.top < pane.top + 40 || box.bottom > pane.bottom - 40) {
          toc.scrollTop += box.top - pane.top - pane.height / 2;
        }
      });
    }, { rootMargin: '-72px 0px -72% 0px', threshold: 0 });

    doc.querySelectorAll('h2[id], h3[id]').forEach(function (h) { observer.observe(h); });
  }
})();
</script>
</body>
</html>
`;
}

/* ---------------- Main ---------------- */

const markdown = fs.readFileSync(README, 'utf8');
const { html, toc } = render(markdown);
const generatedAt = new Date().toLocaleString('id-ID', {
  dateStyle: 'long',
  timeStyle: 'short'
});
fs.writeFileSync(OUTPUT, template(html, buildTocHtml(toc), generatedAt), 'utf8');

console.log('OK   ' + path.relative(ROOT, OUTPUT));
console.log('     ' + toc.length + ' bagian pada daftar isi');
console.log('     ' + (fs.statSync(OUTPUT).size / 1024).toFixed(1) + ' KB, tanpa server/CDN');

