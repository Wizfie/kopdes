// Scene -> SVG bergaya Enterprise Architect.
const { wrap, textW, cx, cy } = require('./layout');
const FILL = '#FFFFCC', LINE = '#8B0000', TXT = '#000';
const esc = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const f = v => Math.round(v * 10) / 10;

function t(str, x, y, o = {}) {
  return `<text x="${f(x)}" y="${f(y)}" font-size="${o.size || 11}" text-anchor="${o.a || 'start'}"${o.b ? ' font-weight="bold"' : ''}${o.i ? ' font-style="italic"' : ''}${o.halo ? ' stroke="#fff" stroke-width="3" paint-order="stroke" stroke-linejoin="round"' : ''} fill="${o.fill || TXT}">${esc(str)}</text>`;
}
const lines = (ls, x, y, o = {}) => { const lh = o.lh || 13; return ls.map((l, i) => t(l, x, y - ((ls.length - 1) * lh) / 2 + i * lh + 4, { a: 'middle', ...o })).join(''); };
const rect = (n, o = {}) => `<rect x="${f(n.x)}" y="${f(n.y)}" width="${f(n.w)}" height="${f(n.h)}" rx="${o.rx || 0}" fill="${o.fill || FILL}" stroke="${o.stroke || LINE}"/>`;

function head(p, q, kind) {
  const a = Math.atan2(q[1] - p[1], q[0] - p[0]);
  const L = kind === 'tri' ? 13 : kind === 'dia' ? 11 : 10, W = kind === 'tri' ? 0.45 : 0.42;
  const u = [q[0] - L * Math.cos(a - W), q[1] - L * Math.sin(a - W)], v = [q[0] - L * Math.cos(a + W), q[1] - L * Math.sin(a + W)];
  const P = r => r.map(f).join(',');
  if (kind === 'dia') { const e = [q[0] - 2 * L * Math.cos(a) * Math.cos(W), q[1] - 2 * L * Math.sin(a) * Math.cos(W)]; return `<polygon points="${P(q)} ${P(u)} ${P(e)} ${P(v)}" fill="${LINE}" stroke="${LINE}"/>`; }
  if (kind === 'tri') return `<polygon points="${P(q)} ${P(u)} ${P(v)}" fill="#fff" stroke="${LINE}"/>`;
  if (kind === 'fill') return `<polygon points="${P(q)} ${P(u)} ${P(v)}" fill="${LINE}" stroke="${LINE}"/>`;
  return `<polyline points="${P(u)} ${P(q)} ${P(v)}" fill="none" stroke="${LINE}"/>`;
}
const DASH = new Set(['include', 'extend', 'dep', 'reply', 'anchor']);
const HEAD = { include: 'open', extend: 'open', dep: 'open', gen: 'tri', flow: 'open', call: 'fill', self: 'fill', reply: 'open', trans: 'open', nav: 'open' };

function edge(e) {
  const p = e.pts, n = p.length;
  let o = `<polyline points="${p.map(q => q.map(f).join(',')).join(' ')}" fill="none" stroke="${LINE}"${DASH.has(e.type) ? ` stroke-dasharray="${e.type === 'anchor' ? '2,3' : '6,4'}"` : ''}/>`;
  if (HEAD[e.type]) o += head(p[n - 2], p[n - 1], HEAD[e.type]);
  if (e.type === 'comp') o += head(p[n - 2], p[n - 1], 'dia');
  return o;
}
function edgeLabel(e) {
  const p = e.pts;
  let o = '';
  if (e.type === 'call' || e.type === 'reply') {
    const x = (p[0][0] + p[1][0]) / 2;
    e.lines.forEach((l, i) => { o += t(l, x, p[0][1] - 5 - (e.lines.length - 1 - i) * 12, { a: 'middle', size: 10.5, halo: 1 }); });
  } else if (e.type === 'self') {
    e.lines.forEach((l, i) => { o += t(l, p[1][0] + 6, p[0][1] + 5 + i * 12, { size: 10.5, halo: 1 }); });
  } else if (e.type === 'flow' && e.label) {
    if (e.kind === 'right') o += t(e.label, p[0][0] + 4, p[0][1] - 5, { size: 10, halo: 1 });
    else if (p.length > 2 && e.kind === 'tree') { const c = p[p.length - 2]; o += t(e.label, c[0] + 5, c[1] + 14, { size: 10, halo: 1 }); }
    else o += t(e.label, p[0][0] + 5, p[0][1] + 13, { size: 10, halo: 1 });
  } else if (e.label) {
    const at = e.at || [(p[0][0] + p[1][0]) / 2, (p[0][1] + p[1][1]) / 2 - 4];
    wrap(e.label, e.lw || 260).forEach((l, i) => { o += t(l, at[0], at[1] + i * 12, { a: e.anchor || 'middle', size: 10, halo: 1 }); });
  }
  const mult = (a, b, txt, flip) => {
    const dx = Math.sign(Math.round(b[0] - a[0])), dy = Math.sign(Math.round(b[1] - a[1]));
    return t(txt, a[0] + (dx ? dx * 6 : 6), a[1] + (dy ? (dy > 0 ? 14 : -6) : (flip ? -5 : 14)), { a: dx < 0 ? 'end' : 'start', size: 10, halo: 1 });
  };
  if (e.ma) o += mult(p[0], p[1], e.ma, e.mflip);
  if (e.mb) o += mult(p[p.length - 1], p[p.length - 2], e.mb, e.mflip);
  return o;
}

function actor(n) {
  const x = cx(n), y = n.y + 10;
  return `<g stroke="${LINE}" stroke-width="1.2" fill="none"><circle cx="${f(x)}" cy="${f(y)}" r="8" fill="${FILL}"/><path d="M${f(x)},${f(y + 8)} V${f(y + 29)} M${f(x - 14)},${f(y + 15)} H${f(x + 14)} M${f(x)},${f(y + 29)} L${f(x - 12)},${f(y + 45)} M${f(x)},${f(y + 29)} L${f(x + 12)},${f(y + 45)}"/></g>`;
}
function classBox(n) {
  let o = rect(n), y = n.y + 14;
  if (n.stereo) { o += t(`«${n.stereo}»`, cx(n), y, { a: 'middle', size: 10 }); y += 14; }
  o += t(n.name, cx(n), y + 1, { a: 'middle', b: 1, i: n.abs });
  let yy = n.y + n.head;
  for (const list of [n.attrs, n.ops]) {
    if (!list || !list.length) continue;
    o += `<line x1="${f(n.x)}" x2="${f(n.x + n.w)}" y1="${f(yy)}" y2="${f(yy)}" stroke="${LINE}"/>`;
    list.forEach((l, i) => { o += t(l, n.x + 6, yy + 14 + i * 15, { size: 10.5 }); });
    yy += list.length * 15 + 6;
  }
  return o;
}
function node(n) {
  switch (n.t) {
    case 'boundary': return rect(n, { fill: '#fff' }) + t(n.text, n.x + 8, n.y + 17, { b: 1 });
    case 'actor': return actor(n) + wrap(n.text, 120).map((l, i) => t(l, cx(n), n.y + n.h + 14 + i * 13, { a: 'middle' })).join('') + (n.stereo ? t(`«${n.stereo}»`, cx(n), n.y - 4, { a: 'middle', size: 10 }) : '');
    case 'uc': return `<ellipse cx="${f(cx(n))}" cy="${f(cy(n))}" rx="${f(n.w / 2)}" ry="${f(n.h / 2)}" fill="${FILL}" stroke="${LINE}"/>` + lines(wrap(n.text, 165), cx(n), cy(n));
    case 'class': return classBox(n);
    case 'package': {
      const tw = textW(n.text) + 26;
      return `<path d="M${f(n.x)},${f(n.y)} h${f(tw)} v18 H${f(n.x + n.w)} V${f(n.y + n.h)} H${f(n.x)} Z" fill="#FFFFF2" stroke="${LINE}"/><line x1="${f(n.x)}" x2="${f(n.x + tw)}" y1="${f(n.y + 18)}" y2="${f(n.y + 18)}" stroke="${LINE}"/>` + t(n.text, n.x + 8, n.y + 13, { b: 1 }) + (n.sub ? t(n.sub, n.x + 8, n.y + 34, { i: 1, size: 10, fill: '#444' }) : '');
    }
    case 'note': {
      const k = 10;
      return `<path d="M${f(n.x)},${f(n.y)} H${f(n.x + n.w - k)} L${f(n.x + n.w)},${f(n.y + k)} V${f(n.y + n.h)} H${f(n.x)} Z M${f(n.x + n.w - k)},${f(n.y)} V${f(n.y + k)} H${f(n.x + n.w)}" fill="#fff" stroke="${LINE}"/>` + n.lines.map((l, i) => t(l, n.x + 7, n.y + 16 + i * 13, { size: 10 })).join('');
    }
    case 'lane': return rect(n, { fill: '#fff', stroke: '#000' }) + `<rect x="${f(n.x)}" y="${f(n.y)}" width="${f(n.w)}" height="26" fill="#F2F2F2" stroke="#000"/>` + t(n.text, cx(n), n.y + 17, { a: 'middle', b: 1 });
    case 'action': return rect(n, { rx: 10 }) + lines(wrap(n.text, n.w - 26), cx(n), cy(n), { lh: 14 });
    case 'decision': case 'merge': case 'choice': {
      let o = `<polygon points="${f(cx(n))},${f(n.y)} ${f(n.x + n.w)},${f(cy(n))} ${f(cx(n))},${f(n.y + n.h)} ${f(n.x)},${f(cy(n))}" fill="${FILL}" stroke="${LINE}"/>`;
      if (n.qLines) n.qLines.forEach((l, i) => { o += t(l, n.x - 6, cy(n) + 4 - ((n.qLines.length - 1) * 13) / 2 + i * 13, { a: 'end', size: 10, i: 1, halo: 1 }); });
      return o;
    }
    case 'initial': return `<circle cx="${f(cx(n))}" cy="${f(cy(n))}" r="${f(n.w / 2)}" fill="#000"/>`;
    case 'final': return `<circle cx="${f(cx(n))}" cy="${f(cy(n))}" r="${f(n.w / 2)}" fill="#fff" stroke="#000" stroke-width="1.2"/><circle cx="${f(cx(n))}" cy="${f(cy(n))}" r="${f(n.w / 2 - 4.5)}" fill="#000"/>`;
    case 'state': {
      let o = rect(n, { rx: 12 }) + t(n.text, cx(n), n.y + (n.inner ? 17 : n.h / 2 + 4), { a: 'middle', b: 1 });
      if (n.inner) { o += `<line x1="${f(n.x)}" x2="${f(n.x + n.w)}" y1="${f(n.y + 25)}" y2="${f(n.y + 25)}" stroke="${LINE}"/>`; n.inner.forEach((l, i) => { o += t(l, n.x + 8, n.y + 40 + i * 13, { size: 10 }); }); }
      return o;
    }
    case 'component': {
      const X = n.x + n.w - 22, Y = n.y + 8;
      return rect(n) + `<g fill="${FILL}" stroke="${LINE}"><rect x="${f(X)}" y="${f(Y)}" width="13" height="15"/><rect x="${f(X - 4)}" y="${f(Y + 2)}" width="8" height="4"/><rect x="${f(X - 4)}" y="${f(Y + 9)}" width="8" height="4"/></g>` +
        t(`«${n.stereo || 'component'}»`, cx(n) - 8, n.y + 18, { a: 'middle', size: 10 }) + t(n.text, cx(n) - 4, n.y + 33, { a: 'middle', b: 1 }) + (n.sub || []).map((l, i) => t(l, n.x + 9, n.y + 51 + i * 13, { size: 10 })).join('');
    }
    case 'device': {
      const k = 14;
      return `<path d="M${f(n.x)},${f(n.y)} l${k},-${k} H${f(n.x + n.w + k)} V${f(n.y + n.h - k)} l-${k},${k} Z" fill="#F7F7D0" stroke="${LINE}"/><path d="M${f(n.x + n.w)},${f(n.y)} l${k},-${k}" stroke="${LINE}"/>` + rect(n, { fill: '#FFFFF2' }) + t(`«${n.stereo}»`, n.x + 8, n.y + 15, { size: 10 }) + t(n.text, n.x + 8, n.y + 29, { b: 1 });
    }
    case 'artifact': return rect(n) + t(`«${n.stereo || 'artifact'}»`, cx(n), n.y + 14, { a: 'middle', size: 10 }) + t(n.text, cx(n), n.y + 28, { a: 'middle', b: 1 }) + (n.sub || []).map((l, i) => t(l, cx(n), n.y + 42 + i * 13, { a: 'middle', size: 10 })).join('');
    case 'lifeline': {
      const x = cx(n), y = n.y + 22;
      let o = `<line x1="${f(x)}" x2="${f(x)}" y1="${f(n.y + 80)}" y2="${f(n.y + n.h)}" stroke="#555" stroke-dasharray="5,4"/>`;
      if (n.kind === 'actor') o += actor({ x: n.x, w: n.w, y: n.y - 4 });
      else {
        o += `<circle cx="${f(x)}" cy="${f(y)}" r="15" fill="${FILL}" stroke="${LINE}"/>`;
        if (n.kind === 'boundary') o += `<path d="M${f(x - 24)},${f(y - 13)} V${f(y + 13)} M${f(x - 24)},${f(y)} H${f(x - 15)}" stroke="${LINE}"/>`;
        if (n.kind === 'control') o += `<path d="M${f(x + 6)},${f(y - 20)} L${f(x - 1)},${f(y - 15)} L${f(x + 6)},${f(y - 10)}" fill="none" stroke="${LINE}"/>`;
        if (n.kind === 'entity') o += `<path d="M${f(x - 15)},${f(y + 16)} H${f(x + 15)}" stroke="${LINE}"/>`;
      }
      return o + wrap(n.text, 120).map((l, i) => t(l, x, n.y + 60 + i * 13, { a: 'middle', size: 10.5 })).join('');
    }
    case 'bar': return rect(n);
    case 'frag': {
      const w = textW(n.text) + 22;
      let o = `<rect x="${f(n.x)}" y="${f(n.y)}" width="${f(n.w)}" height="${f(n.h)}" fill="none" stroke="#000"/><path d="M${f(n.x)},${f(n.y)} h${f(w)} v11 l-7,7 H${f(n.x)} Z" fill="#fff" stroke="#000"/>` + t(n.text, n.x + 6, n.y + 13, { b: 1, size: 10.5 });
      if (n.guard) o += t(`[${n.guard}]`, n.x + w + 8, n.y + 14, { size: 10.5, halo: 1 });
      n.elses.forEach(e => { o += `<line x1="${f(n.x)}" x2="${f(n.x + n.w)}" y1="${f(n.y + e.dy)}" y2="${f(n.y + e.dy)}" stroke="#000" stroke-dasharray="6,4"/>` + t(`[${e.guard}]`, n.x + 8, n.y + e.dy + 14, { size: 10.5, halo: 1 }); });
      return o;
    }
    default: throw new Error('node ' + n.t);
  }
}
const ORDER = { boundary: 0, package: 0, lane: 0, device: 0, lifeline: 1, bar: 2, frag: 3 };
const PRE = { uc: 'uc', class: 'class', sd: 'sd', act: 'act', stm: 'stm', cmp: 'cmp', dep: 'deployment', pkg: 'pkg' };

function render(s) {
  const label = `${PRE[s.kind]} ${s.title}`, lw = label.length * 6.9 + 24;
  const back = s.nodes.filter(n => ORDER[n.t] !== undefined).sort((a, b) => ORDER[a.t] - ORDER[b.t]);
  const front = s.nodes.filter(n => ORDER[n.t] === undefined);
  const W = Math.max(s.w, Math.ceil(lw + 40));
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${s.h}" viewBox="0 0 ${W} ${s.h}" font-family='Tahoma, Verdana, "Segoe UI", Arial, sans-serif'><rect width="${W}" height="${s.h}" fill="#fff"/>` +
    `<rect x="8.5" y="8.5" width="${W - 17}" height="${s.h - 17}" fill="none" stroke="#000"/><path d="M8.5,8.5 h${f(lw)} v14 l-8,8 H8.5 Z" fill="#fff" stroke="#000"/>` + t(label, 15, 24, { b: 1 }) +
    back.map(node).join('') + s.edges.map(edge).join('') + front.map(node).join('') + s.edges.map(edgeLabel).join('') + '</svg>';
}
module.exports = { render };
