// Renderer diagram UML bergaya Enterprise Architect (SVG).
// Gaya EA klasik: elemen krem (#FFFFCC), garis merah marun, font Tahoma,
// bingkai diagram dengan label segi lima ("uc", "class", "sd", "act").

const S = {
  fill: '#FFFFCC',
  stroke: '#8B0000',
  line: '#8B0000',
  text: '#000000',
  font: 'Tahoma, Verdana, "Segoe UI", Arial, sans-serif',
  fs: 11,
  cw: 6.15,     // perkiraan lebar karakter 11px Tahoma
  cwb: 6.75,    // tebal
  lh: 14
};

const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const tw = (t, bold) => String(t).length * (bold ? S.cwb : S.cw);

function wrap(text, maxW, bold) {
  const out = [];
  for (const para of String(text).split('\n')) {
    let cur = '';
    for (const w of para.split(' ')) {
      const test = cur ? cur + ' ' + w : w;
      if (tw(test, bold) > maxW && cur) { out.push(cur); cur = w; } else cur = test;
    }
    out.push(cur);
  }
  return out;
}

function textLines(lines, cx, cy, opts = {}) {
  const { anchor = 'middle', bold = false, italic = false, size = S.fs, fill = S.text, lh = S.lh } = opts;
  const y0 = cy - ((lines.length - 1) * lh) / 2 + size * 0.35;
  return lines.map((l, i) =>
    `<text x="${cx}" y="${(y0 + i * lh).toFixed(1)}" text-anchor="${anchor}" font-size="${size}"${bold ? ' font-weight="bold"' : ''}${italic ? ' font-style="italic"' : ''} fill="${fill}">${esc(l)}</text>`
  ).join('');
}

function txt(t, x, y, opts = {}) {
  const { anchor = 'start', bold, italic, size = S.fs, fill = S.text, bg } = opts;
  let out = '';
  if (bg) {
    const w = tw(t, bold) * (size / S.fs) + 4;
    const x0 = anchor === 'middle' ? x - w / 2 : anchor === 'end' ? x - w : x - 2;
    out += `<rect x="${x0.toFixed(1)}" y="${(y - size + 1).toFixed(1)}" width="${w.toFixed(1)}" height="${size + 4}" fill="${bg}"/>`;
  }
  return out + `<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" text-anchor="${anchor}" font-size="${size}"${bold ? ' font-weight="bold"' : ''}${italic ? ' font-style="italic"' : ''} fill="${fill}">${esc(t)}</text>`;
}

// ---------- Panah ----------
function arrowHead(x1, y1, x2, y2, kind) {
  // ujung di (x2,y2), arah dari (x1,y1)
  const a = Math.atan2(y2 - y1, x2 - x1);
  const L = kind === 'triangle' ? 13 : 10;
  const W = kind === 'triangle' ? 0.45 : 0.42;
  const p1 = [x2 - L * Math.cos(a - W), y2 - L * Math.sin(a - W)];
  const p2 = [x2 - L * Math.cos(a + W), y2 - L * Math.sin(a + W)];
  if (kind === 'triangle') return `<polygon points="${x2},${y2} ${p1.join(',')} ${p2.join(',')}" fill="#FFFFFF" stroke="${S.line}" stroke-width="1"/>`;
  if (kind === 'filled') return `<polygon points="${x2},${y2} ${p1.join(',')} ${p2.join(',')}" fill="${S.line}" stroke="${S.line}" stroke-width="1"/>`;
  return `<polyline points="${p1.join(',')} ${x2},${y2} ${p2.join(',')}" fill="none" stroke="${S.line}" stroke-width="1"/>`;
}

function poly(pts, { dashed, head, tail } = {}) {
  const d = pts.map(p => p.map(v => v.toFixed(1)).join(',')).join(' ');
  let out = `<polyline points="${d}" fill="none" stroke="${S.line}" stroke-width="1"${dashed ? ' stroke-dasharray="6,4"' : ''}/>`;
  if (head) { const a = pts[pts.length - 2], b = pts[pts.length - 1]; out += arrowHead(a[0], a[1], b[0], b[1], head); }
  if (tail) { const a = pts[1], b = pts[0]; out += arrowHead(a[0], a[1], b[0], b[1], tail); }
  return out;
}

// ---------- Bingkai diagram EA ----------
function frame(kind, name, w, h) {
  const label = `${kind} ${name}`;
  const lw = tw(label, true) + 22;
  return `<rect x="8.5" y="8.5" width="${w - 17}" height="${h - 17}" fill="none" stroke="#000" stroke-width="1"/>` +
    `<path d="M8.5,8.5 H${8.5 + lw} V${8.5 + 14} L${8.5 + lw - 8},${8.5 + 22} H8.5 Z" fill="#FFFFFF" stroke="#000" stroke-width="1"/>` +
    txt(label, 15, 24.5, { bold: true });
}

function svgDoc(w, h, body) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" font-family='${S.font}'>` +
    `<rect width="${w}" height="${h}" fill="#FFFFFF"/>${body}</svg>`;
}

// ---------- Aktor ----------
function actorFig(x, y, name, opts = {}) {
  // (x,y) = pusat kepala
  const st = S.stroke;
  let o = `<circle cx="${x}" cy="${y}" r="8" fill="${S.fill}" stroke="${st}" stroke-width="1.2"/>` +
    `<line x1="${x}" y1="${y + 8}" x2="${x}" y2="${y + 30}" stroke="${st}" stroke-width="1.2"/>` +
    `<line x1="${x - 14}" y1="${y + 16}" x2="${x + 14}" y2="${y + 16}" stroke="${st}" stroke-width="1.2"/>` +
    `<line x1="${x}" y1="${y + 30}" x2="${x - 12}" y2="${y + 46}" stroke="${st}" stroke-width="1.2"/>` +
    `<line x1="${x}" y1="${y + 30}" x2="${x + 12}" y2="${y + 46}" stroke="${st}" stroke-width="1.2"/>`;
  const lines = wrap(name, 110, false);
  o += textLines(lines, x, y + 60 + ((lines.length - 1) * S.lh) / 2, {});
  if (opts.stereo) o += txt(`«${opts.stereo}»`, x, y - 14, { anchor: 'middle', size: 10 });
  return o;
}

// ---------- Geometri klip ----------
function clipRect(cx, cy, w, h, tx, ty) {
  const dx = tx - cx, dy = ty - cy;
  if (dx === 0 && dy === 0) return [cx, cy];
  const sx = (w / 2) / Math.abs(dx || 1e-9), sy = (h / 2) / Math.abs(dy || 1e-9);
  const s = Math.min(sx, sy);
  return [cx + dx * s, cy + dy * s];
}
function clipEllipse(cx, cy, rx, ry, tx, ty) {
  const dx = tx - cx, dy = ty - cy;
  const t = 1 / Math.sqrt((dx * dx) / (rx * rx) + (dy * dy) / (ry * ry));
  return [cx + dx * t, cy + dy * t];
}

// =====================================================================
// USE CASE
// =====================================================================
function layoutUseCase(def) {
  const ucSize = name => {
    const lines = wrap(name, 175, false);
    const w = Math.max(...lines.map(l => tw(l))) ;
    return { lines, rx: Math.max(62, w / 2 + 22), ry: Math.max(20, 12 + lines.length * 7) };
  };
  // Elips diratakan KIRI per kolom; garis aktor masuk ke titik paling kiri
  // elips, sehingga tidak pernah menembus elips lain di kolom yang sama.
  const mainW = Math.max(...def.sections.flatMap(s => s.groups.map(g => 2 * ucSize(g.name).rx)));
  const kidsAll = def.sections.flatMap(s => s.groups.flatMap(g => g.children || []));
  const childW = kidsAll.length ? Math.max(...kidsAll.map(k => 2 * ucSize(k.name).rx)) : 0;
  const X = { actor: 80, bLeft: 175, mainL: 215 };
  X.childL = X.mainL + mainW + 80;
  const bRight = kidsAll.length ? X.childL + childW + 25 : X.mainL + mainW + 25;
  const extX = bRight + 95;
  const rowH = def.rowH || 54;
  const nodes = {};
  const links = [];
  let y = 95;
  const actors = [];
  X.main = X.mainL; X.child = X.childL;

  for (const sec of def.sections) {
    const yStart = y;
    for (const g of sec.groups) {
      const kids = g.children || [];
      const gTop = y;
      const ms = ucSize(g.name);
      // jarak antar elips anak mengikuti tingginya (elips 3 baris tidak menempel)
      const kidY = [];
      let ky = gTop, prevRy = null;
      for (const k of kids) {
        const ks = ucSize(k.name);
        if (prevRy !== null) ky += Math.max(rowH, prevRy + ks.ry + 12);
        kidY.push(ky); prevRy = ks.ry;
      }
      const span = kids.length ? kidY[kidY.length - 1] - gTop : 0;
      const mainY = gTop + span / 2;
      nodes[g.id] = { kind: 'uc', id: g.id, name: g.name, x: X.mainL + ms.rx, y: mainY, ...ms, doc: g.doc };
      if (!g.noActor && sec.actor) links.push({ type: 'assoc', a: sec.actor.id, b: g.id });
      kids.forEach((k, i) => {
        const ks = ucSize(k.name);
        nodes[k.id] = { kind: 'uc', id: k.id, name: k.name, x: X.childL + ks.rx, y: kidY[i], ...ks, doc: k.doc };
        if (k.rel === 'include') links.push({ type: 'include', a: g.id, b: k.id });
        else links.push({ type: 'extend', a: k.id, b: g.id });
      });
      y += span + Math.max(rowH, 2 * ms.ry + 14) + (def.groupGap || 8);
    }
    if (sec.actor) {
      const ay = sec.actorY || (yStart + (y - yStart - rowH) / 2 - 24);
      nodes[sec.actor.id] = { kind: 'actor', id: sec.actor.id, name: sec.actor.name, x: X.actor, y: ay, stereo: sec.actor.stereo, doc: sec.actor.doc };
      actors.push(sec.actor.id);
    }
    y += def.sectionGap || 22;
  }
  for (const ex of def.externals || []) {
    const ys = ex.links.map(id => nodes[id].y);
    // sejajar use case paling bawah: semua garis naik/lurus, tidak menimpa label aktor
    const ay = ex.y != null ? ex.y : Math.max(...ys) - 18;
    nodes[ex.id] = { kind: 'actor', id: ex.id, name: ex.name, x: ex.x || extX, y: ay, stereo: ex.stereo, doc: ex.doc };
    ex.links.forEach(t => links.push({ type: 'assoc', a: ex.id, b: t }));
  }
  for (const ex of def.extraActors || []) {
    nodes[ex.id] = { kind: 'actor', id: ex.id, name: ex.name, x: X.actor, y: ex.y, stereo: ex.stereo, doc: ex.doc };
    ex.links.forEach(t => links.push({ type: 'assoc', a: ex.id, b: t }));
  }
  for (const [c, p] of def.gens || []) links.push({ type: 'gen', a: c, b: p });

  const boundary = { x: X.bLeft, y: 48, w: bRight - X.bLeft, h: y - 48 - (def.sectionGap || 22) + 10, label: def.boundary };
  const maxActorX = Math.max(...Object.values(nodes).filter(n => n.kind === 'actor').map(n => n.x));
  const W = Math.max(bRight, maxActorX) + 90;
  const H = Math.max(boundary.y + boundary.h + 40, ...Object.values(nodes).filter(n => n.kind === 'actor').map(n => n.y + 90));
  return { nodes, links, boundary, W, H };
}

function renderUseCase(def) {
  const L = layoutUseCase(def);
  const { nodes, links, boundary, W, H } = L;
  let body = frame('uc', def.title, W, H);
  body += `<rect x="${boundary.x}" y="${boundary.y}" width="${boundary.w}" height="${boundary.h}" fill="#FFFFFF" stroke="${S.stroke}" stroke-width="1"/>`;
  body += txt(boundary.label, boundary.x + 8, boundary.y + 16, { bold: true });

  // Kotak aktor termasuk label nama di bawahnya
  const actorClip = (n, tx, ty) => clipRect(n.x, n.y + 34, 36, 92, tx, ty);
  const anchor = (n, tx, ty) => n.kind === 'actor'
    ? actorClip(n, tx, ty)
    : clipEllipse(n.x, n.y, n.rx, n.ry, tx, ty);

  let linkSvg = '';
  for (const l of links) {
    const a = nodes[l.a], b = nodes[l.b];
    let p1, p2;
    if (l.type === 'assoc' && a.kind === 'actor' && b.kind === 'uc') {
      // aktor kiri -> titik paling kiri elips; aktor kanan -> titik paling kanan
      p2 = a.x < b.x ? [b.x - b.rx, b.y] : [b.x + b.rx, b.y];
      p1 = actorClip(a, p2[0], p2[1]);
      if (a.x < b.x) p1 = [a.x + 18, Math.max(a.y + 2, Math.min(a.y + 44, p1[1]))];
      else p1 = [a.x - 18, Math.max(a.y + 2, Math.min(a.y + 44, p1[1]))];
    } else {
      const ac = a.kind === 'actor' ? [a.x, a.y + 34] : [a.x, a.y];
      const bc = b.kind === 'actor' ? [b.x, b.y + 34] : [b.x, b.y];
      p1 = anchor(a, bc[0], bc[1]);
      p2 = anchor(b, ac[0], ac[1]);
    }
    if (l.type === 'assoc') linkSvg += poly([p1, p2]);
    else if (l.type === 'gen') linkSvg += poly([p1, p2], { head: 'triangle' });
    else {
      linkSvg += poly([p1, p2], { dashed: true, head: 'open' });
      const mx = (p1[0] + p2[0]) / 2, my = (p1[1] + p2[1]) / 2;
      linkSvg += txt(`«${l.type}»`, mx, my - 3, { anchor: 'middle', size: 10, bg: '#FFFFFF' });
    }
  }
  let nodeSvg = '';
  for (const n of Object.values(nodes)) {
    if (n.kind === 'actor') nodeSvg += actorFig(n.x, n.y, n.name, { stereo: n.stereo });
    else {
      nodeSvg += `<ellipse cx="${n.x}" cy="${n.y}" rx="${n.rx}" ry="${n.ry}" fill="${S.fill}" stroke="${S.stroke}" stroke-width="1"/>`;
      nodeSvg += textLines(n.lines, n.x, n.y);
    }
  }
  return { svg: svgDoc(W, H, body + linkSvg + nodeSvg), layout: L };
}

// =====================================================================
// CLASS
// =====================================================================
function classBox(c) {
  const head = (c.stereo ? 1 : 0) + 1;
  const pad = 6;
  const allText = [c.name, ...(c.attrs || []), ...(c.ops || [])].concat(c.stereo ? [`«${c.stereo}»`] : []);
  const w = c.w || Math.max(140, ...allText.map(t => tw(t, t === c.name) + 2 * pad + 6));
  const hHead = head * S.lh + 10;
  const hAttr = Math.max(1, (c.attrs || []).length) * S.lh + 8;
  const hOps = c.noOps ? 0 : Math.max(1, (c.ops || []).length) * S.lh + 8;
  return { ...c, w, h: hHead + hAttr + hOps, hHead, hAttr, hOps };
}

function renderClassBox(b) {
  let o = `<rect x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}" fill="${S.fill}" stroke="${S.stroke}" stroke-width="1"/>`;
  let y = b.y + 5;
  if (b.stereo) { o += txt(`«${b.stereo}»`, b.x + b.w / 2, y + 10, { anchor: 'middle', size: 10 }); y += S.lh; }
  o += txt(b.name, b.x + b.w / 2, y + 11, { anchor: 'middle', bold: true, italic: b.abstract });
  const yA = b.y + b.hHead;
  o += `<line x1="${b.x}" y1="${yA}" x2="${b.x + b.w}" y2="${yA}" stroke="${S.stroke}"/>`;
  (b.attrs || []).forEach((a, i) => { o += txt(a, b.x + 6, yA + 14 + i * S.lh, { size: 10.5 }); });
  if (!b.noOps) {
    const yO = yA + b.hAttr;
    o += `<line x1="${b.x}" y1="${yO}" x2="${b.x + b.w}" y2="${yO}" stroke="${S.stroke}"/>`;
    (b.ops || []).forEach((a, i) => { o += txt(a, b.x + 6, yO + 14 + i * S.lh, { size: 10.5 }); });
  }
  return o;
}

function renderNote(n) {
  const lines = n.lines;
  const w = n.w || Math.max(...lines.map(l => tw(l))) + 20;
  const h = lines.length * 13 + 14;
  const f = 10;
  let o = `<path d="M${n.x},${n.y} H${n.x + w - f} L${n.x + w},${n.y + f} V${n.y + h} H${n.x} Z" fill="#FFFFFF" stroke="${S.stroke}"/>` +
    `<path d="M${n.x + w - f},${n.y} V${n.y + f} H${n.x + w}" fill="none" stroke="${S.stroke}"/>`;
  lines.forEach((l, i) => { o += txt(l, n.x + 7, n.y + 15 + i * 13, { size: 10, bold: l.endsWith(':') }); });
  return { svg: o, w, h };
}

function renderClassDiagram(def) {
  const boxes = {};
  for (const c of def.classes) boxes[c.id] = classBox(c);
  let pkgSvg = '';
  for (const p of def.packages || []) {
    const members = p.members.map(id => boxes[id]);
    const x0 = Math.min(...members.map(b => b.x)) - 14, y0 = Math.min(...members.map(b => b.y)) - 34;
    const x1 = Math.max(...members.map(b => b.x + b.w)) + 14, y1 = Math.max(...members.map(b => b.y + b.h)) + 14;
    const tabW = tw(p.name, true) + 20;
    pkgSvg += `<path d="M${x0},${y0 - 16} H${x0 + tabW} V${y0} H${x1} V${y1} H${x0} Z" fill="#FFFFF0" stroke="${S.stroke}"/>` +
      `<line x1="${x0}" y1="${y0}" x2="${x0 + tabW}" y2="${y0}" stroke="${S.stroke}"/>` +
      txt(p.name, x0 + 8, y0 - 4, { bold: true });
    p.bounds = { x0, y0: y0 - 16, x1, y1 };
    if (p.doc) pkgSvg += txt(p.doc, x0 + 8, y0 + 14, { size: 10, italic: true, fill: '#444' });
  }
  const center = id => {
    const b = boxes[id];
    if (b) return [b.x + b.w / 2, b.y + b.h / 2, b.w, b.h];
    const p = (def.packages || []).find(q => q.id === id);
    return [(p.bounds.x0 + p.bounds.x1) / 2, (p.bounds.y0 + p.bounds.y1) / 2, p.bounds.x1 - p.bounds.x0, p.bounds.y1 - p.bounds.y0];
  };
  let linkSvg = '';
  const linkPts = [];
  for (const l of def.links || []) {
    const [ax, ay, aw, ah] = center(l.a), [bx, by, bw, bh] = center(l.b);
    const aOff = l.aOff || [0, 0], bOff = l.bOff || [0, 0];
    const via = l.via || [];
    const firstT = via[0] || [bx + bOff[0], by + bOff[1]];
    const lastT = via[via.length - 1] || [ax + aOff[0], ay + aOff[1]];
    const p1 = l.aPt || clipRect(ax + aOff[0], ay + aOff[1], aw, ah, ...firstT);
    const p2 = l.bPt || clipRect(bx + bOff[0], by + bOff[1], bw, bh, ...lastT);
    const geo = {
      box: id => boxes[id],
      pkg: id => (def.packages || []).find(q => q.id === id).bounds
    };
    const pts = l.route ? l.route(geo) : [p1, ...via, p2];
    linkPts.push(...pts);
    if (l.type === 'dep') linkSvg += poly(pts, { dashed: true, head: 'open' });
    else if (l.type === 'gen') linkSvg += poly(pts, { head: 'triangle' });
    else linkSvg += poly(pts, { head: l.nav ? 'open' : null });
    // label & multiplisitas
    if (l.label) {
      const m = (typeof l.labelAt === 'function' ? l.labelAt(pts) : l.labelAt) || [(pts[0][0] + pts[1][0]) / 2, (pts[0][1] + pts[1][1]) / 2 - 4];
      linkSvg += txt(l.label, m[0], m[1], { anchor: 'middle', size: 10, bg: '#FFFFFF' });
    }
    const multAt = (p, q, s, off) => {
      const dx = q[0] - p[0], dy = q[1] - p[1], len = Math.hypot(dx, dy) || 1;
      const ux = dx / len, uy = dy / len;
      const px = p[0] + ux * 14 + (-uy) * (off || 10), py = p[1] + uy * 14 + ux * (off || 10) + 4;
      return txt(s, px, py, { anchor: 'middle', size: 10 });
    };
    if (l.aMult) linkSvg += multAt(pts[0], pts[1], l.aMult, l.aMultOff);
    if (l.bMult) linkSvg += multAt(pts[pts.length - 1], pts[pts.length - 2], l.bMult, l.bMultOff);
  }
  let boxSvg = Object.values(boxes).map(renderClassBox).join('');
  let noteSvg = '';
  for (const n of def.notes || []) {
    const r = renderNote(n);
    noteSvg += r.svg;
    n.w = r.w; n.h = r.h;
    if (n.attach) {
      const [bx, by, bw, bh] = center(n.attach);
      const nc = [n.x + r.w / 2, n.y + r.h / 2];
      const p1 = clipRect(nc[0], nc[1], r.w, r.h, bx, by), p2 = clipRect(bx, by, bw, bh, nc[0], nc[1]);
      noteSvg += `<line x1="${p1[0]}" y1="${p1[1]}" x2="${p2[0]}" y2="${p2[1]}" stroke="${S.stroke}" stroke-dasharray="3,3"/>`;
    }
  }
  const allX = Object.values(boxes).map(b => b.x + b.w).concat((def.packages || []).map(p => p.bounds.x1), (def.notes || []).map(n => n.x + n.w), linkPts.map(p => p[0]));
  const allY = Object.values(boxes).map(b => b.y + b.h).concat((def.packages || []).map(p => p.bounds.y1), (def.notes || []).map(n => n.y + n.h), linkPts.map(p => p[1] + 10));
  const W = Math.max(...allX) + 40, H = Math.max(...allY) + 40;
  return { svg: svgDoc(W, H, frame('class', def.title, W, H) + pkgSvg + linkSvg + boxSvg + noteSvg), layout: { boxes, W, H } };
}

// =====================================================================
// SEQUENCE
// =====================================================================
function lifelineHead(p, x, y) {
  const st = S.stroke;
  let o = '';
  const cy = y + 18;
  if (p.kind === 'actor') {
    o += actorFig(x, y + 4, '', {});
  } else if (p.kind === 'boundary') {
    o += `<circle cx="${x + 5}" cy="${cy}" r="14" fill="${S.fill}" stroke="${st}"/>` +
      `<line x1="${x - 17}" y1="${cy - 14}" x2="${x - 17}" y2="${cy + 14}" stroke="${st}"/>` +
      `<line x1="${x - 17}" y1="${cy}" x2="${x - 9}" y2="${cy}" stroke="${st}"/>`;
  } else if (p.kind === 'control') {
    o += `<circle cx="${x}" cy="${cy}" r="14" fill="${S.fill}" stroke="${st}"/>` +
      `<polyline points="${x + 5},${cy - 19} ${x - 1},${cy - 14} ${x + 5},${cy - 9}" fill="none" stroke="${st}"/>`;
  } else if (p.kind === 'entity') {
    o += `<circle cx="${x}" cy="${cy}" r="14" fill="${S.fill}" stroke="${st}"/>` +
      `<line x1="${x - 14}" y1="${cy + 15}" x2="${x + 14}" y2="${cy + 15}" stroke="${st}"/>`;
  } else {
    const w = Math.max(90, tw(p.name) + 16);
    o += `<rect x="${x - w / 2}" y="${y}" width="${w}" height="36" fill="${S.fill}" stroke="${st}"/>`;
  }
  const lines = wrap(p.name, 130);
  o += textLines(lines, x, y + 52 + ((lines.length - 1) * 13) / 2, { lh: 13, size: 10.5 });
  return o;
}

function renderSequence(def) {
  const parts = def.parts;
  const xs = {};
  let x = 70;
  parts.forEach((p, i) => {
    const w = Math.max(p.gap || 150, tw(p.name) * 0.8 + 50);
    if (i > 0) x += w;
    xs[p.id] = x;
  });
  const top = 42, headH = 78;
  let y = top + headH + 22;
  const stepH = 30;
  let msgSvg = '';
  const touch = {};
  const fragStack = [];
  const frags = [];
  let num = 0;
  const mark = (id, yy) => {
    touch[id] = touch[id] || { min: yy, max: yy };
    touch[id].min = Math.min(touch[id].min, yy); touch[id].max = Math.max(touch[id].max, yy);
    fragStack.forEach(f => f.parts.add(id));
  };
  for (const s of def.steps) {
    if (s.frag) {
      fragStack.push({ type: s.frag, guard: s.guard, y0: y - 6, parts: new Set(), elses: [], depth: fragStack.length });
      y += 36; continue;
    }
    if (s.else !== undefined) {
      const f = fragStack[fragStack.length - 1];
      f.elses.push({ y: y - 4, guard: s.else });
      y += 32; continue;
    }
    if (s.end) {
      const f = fragStack.pop();
      f.y1 = y - 6;
      frags.push(f);
      y += 12; continue;
    }
    if (s.self) {
      const [p, label] = s.self;
      const px = xs[p] + 5;
      num++;
      msgSvg += poly([[px, y], [px + 30, y], [px + 30, y + 16], [px + 2, y + 16]], { head: 'filled' });
      msgSvg += txt(`${num}: ${label}`, px + 36, y + 6, { size: 10.5, bg: '#FFFFFF' });
      mark(p, y); mark(p, y + 16);
      y += stepH + 10; continue;
    }
    if (s.note) {
      const [p, label] = s.note;
      const lines = wrap(label, 210);
      const r = renderNote({ x: xs[p] + 14, y: y - 8, lines });
      msgSvg += r.svg;
      y += r.h + 8; continue;
    }
    const [a, b, label] = s.m || s.r;
    const isRet = !!s.r;
    const x1 = xs[a], x2 = xs[b];
    const dir = x2 > x1 ? 1 : -1;
    const sx = x1 + dir * 5, ex = x2 - dir * 5;
    num++;
    // label boleh lebih lebar dari jarak lifeline (seperti EA); ruang baris
    // tambahan disediakan DI ATAS panah agar tidak menimpa pesan sebelumnya
    const lines = wrap(`${num}: ${label}`, Math.max(250, Math.abs(x2 - x1) - 20));
    y += (lines.length - 1) * 12;
    msgSvg += poly([[sx, y], [ex, y]], { dashed: isRet, head: isRet ? 'open' : 'filled' });
    const lx = (x1 + x2) / 2;
    lines.forEach((l, i) => { msgSvg += txt(l, lx, y - 5 - (lines.length - 1 - i) * 12, { anchor: 'middle', size: 10.5 }); });
    mark(a, y); mark(b, y);
    y += stepH;
  }
  const bottom = y + 20;
  // fragmen
  let fragSvg = '';
  for (const f of frags) {
    const ids = [...f.parts];
    const minX = Math.min(...ids.map(i => xs[i])) - 42 + f.depth * 8;
    const maxX = Math.max(...ids.map(i => xs[i])) + 155 - f.depth * 8;
    const lw = tw(f.type, true) + 18;
    fragSvg += `<rect x="${minX}" y="${f.y0}" width="${maxX - minX}" height="${f.y1 - f.y0}" fill="none" stroke="#000" stroke-width="1"/>` +
      `<path d="M${minX},${f.y0} H${minX + lw} V${f.y0 + 11} L${minX + lw - 7},${f.y0 + 18} H${minX} Z" fill="#FFFFFF" stroke="#000"/>` +
      txt(f.type, minX + 6, f.y0 + 13, { bold: true, size: 10.5 });
    if (f.guard) fragSvg += txt(`[${f.guard}]`, minX + lw + 8, f.y0 + 14, { size: 10.5 });
    for (const e of f.elses) {
      fragSvg += `<line x1="${minX}" y1="${e.y}" x2="${maxX}" y2="${e.y}" stroke="#000" stroke-dasharray="6,4"/>`;
      fragSvg += txt(`[${e.guard}]`, minX + 8, e.y + 14, { size: 10.5 });
    }
  }
  // lifeline + aktivasi
  let lifeSvg = '';
  for (const p of parts) {
    const px = xs[p.id];
    lifeSvg += `<line x1="${px}" y1="${top + headH}" x2="${px}" y2="${bottom}" stroke="#555" stroke-dasharray="5,4"/>`;
    if (touch[p.id] && p.kind !== 'actor') {
      lifeSvg += `<rect x="${px - 5}" y="${touch[p.id].min - 8}" width="10" height="${touch[p.id].max - touch[p.id].min + 16}" fill="${S.fill}" stroke="${S.stroke}"/>`;
    }
    lifeSvg += lifelineHead(p, px, top);
  }
  const W = Math.max(...Object.values(xs)) + 190;
  const H = bottom + 30;
  return { svg: svgDoc(W, H, frame('sd', def.title, W, H) + lifeSvg + fragSvg + msgSvg), layout: { W, H } };
}

// =====================================================================
// ACTIVITY (dengan swimlane)
// =====================================================================
function renderActivity(def) {
  const laneX = {};
  let x = 30;
  const laneTop = 44, headH = 26;
  for (const l of def.lanes) { laneX[l.id] = { x, w: l.w || 300 }; x += l.w || 300; }
  const W = x + 30;
  const rowH = def.rowH || 68;
  const top = laneTop + headH + 30;
  const N = {};
  for (const n of def.nodes) {
    const lane = laneX[n.lane];
    const cx = lane.x + lane.w / 2 + (n.dx || 0);
    const cy = top + n.row * rowH + (n.dy || 0);
    let w, h, lines;
    if (n.t === 'start') { w = h = 20; }
    else if (n.t === 'end') { w = h = 24; }
    else if (n.t === 'flowend') { w = h = 20; }
    else if (n.t === 'dec' || n.t === 'merge') { w = 30; h = 30; }
    else if (n.t === 'fork') { w = n.w || 120; h = 6; }
    else if (n.t === 'note') {
      lines = wrap(n.text, n.maxw || 170);
      w = Math.max(...lines.map(l => tw(l, false) * 0.92)) + 20;
      h = lines.length * 13 + 14;
    }
    else {
      lines = wrap(n.text, n.maxw || 185);
      w = Math.max(...lines.map(l => tw(l))) + 22;
      h = lines.length * S.lh + 16;
    }
    N[n.id] = { ...n, x: cx, y: cy, w, h, lines };
  }
  const side = (n, s) => {
    if (s === 'top') return [n.x, n.y - n.h / 2];
    if (s === 'bottom') return [n.x, n.y + n.h / 2];
    if (s === 'left') return [n.x - n.w / 2, n.y];
    return [n.x + n.w / 2, n.y];
  };
  // Koordinat simbolik untuk jalur garis:
  //  x: angka | 'a' | 'b' | 'R:lane:off' (tepi kanan lajur − off) | 'L:lane:off' | 'C:lane:dx'
  //  y: angka | 'a' | 'b' | 'r:baris' (baris boleh pecahan)
  const rx = (v, a, b) => {
    if (typeof v === 'number') return v;
    if (v === 'a') return a.x;
    if (v === 'b') return b.x;
    const [k, lane, off] = v.split(':');
    const L = laneX[lane];
    if (k === 'R') return L.x + L.w - Number(off);
    if (k === 'L') return L.x + Number(off);
    return L.x + L.w / 2 + Number(off);
  };
  const ry = (v, a, b) => {
    if (typeof v === 'number') return v;
    if (v === 'a') return a.y;
    if (v === 'b') return b.y;
    return top + Number(v.split(':')[1]) * rowH;
  };
  let edgeSvg = '';
  for (const e of def.edges) {
    const a = N[e.from], b = N[e.to];
    if (!a || !b) throw new Error(`edge ${e.from}->${e.to}`);
    let pts;
    if (e.pts) {
      pts = [side(a, e.exit || 'bottom'), ...e.pts.map(p => [rx(p[0], a, b), ry(p[1], a, b)]), side(b, e.enter || 'top')];
    } else if (e.midY !== undefined && e.exit === 'bottom') {
      const mid = ry(e.midY, a, b);
      pts = [side(a, 'bottom'), [a.x, mid], [b.x, mid], side(b, e.enter || 'top')];
      if (e.enter === 'left' || e.enter === 'right') pts = [side(a, 'bottom'), [a.x, b.y], side(b, e.enter)];
    } else if (Math.abs(a.x - b.x) < 2 && b.y > a.y) {
      pts = [side(a, 'bottom'), side(b, 'top')];
    } else if (Math.abs(a.y - b.y) < 2) {
      pts = b.x > a.x ? [side(a, 'right'), side(b, 'left')] : [side(a, 'left'), side(b, 'right')];
    } else if (b.y > a.y) {
      if (e.exit === 'bottom') {
        const mid = e.midY || (a.y + a.h / 2 + 16);
        pts = [side(a, 'bottom'), [a.x, mid], [b.x, mid], side(b, 'top')];
      } else {
        const s = e.exit || (b.x > a.x ? 'right' : 'left');
        const p0 = side(a, s);
        pts = [p0, [b.x, p0[1]], side(b, 'top')];
      }
    } else {
      // ke atas (perulangan)
      const s = e.exit || 'right';
      const en = e.enter || s;
      const p0 = side(a, s), p3 = side(b, en);
      const vx = e.viaX != null ? e.viaX : (s === 'left' ? Math.min(p0[0], p3[0]) - 30 : Math.max(p0[0], p3[0]) + 30);
      pts = [p0, [vx, p0[1]], [vx, p3[1]], p3];
    }
    edgeSvg += poly(pts, { head: 'open' });
    {
      const pa = pts[pts.length - 2], pb = pts[pts.length - 1];
      if (Math.abs(pa[1] - pb[1]) < 1 && pa[0] < pb[0]) b.inLeft = true; // masuk dari kiri
    }
    if (e.label) {
      const [p, q] = [pts[0], pts[1]];
      let lx, ly, anchor = 'start';
      if (e.labelAt && e.labelAt[0] === 0 && e.labelAt[1] === 0) {
        // label di segmen terakhir (dekat tujuan) — untuk cabang bertingkat
        const q2 = pts[pts.length - 2];
        if (e.labelSide === 'left') { lx = q2[0] - 5; anchor = 'end'; } else lx = q2[0] + 5;
        ly = q2[1] - 5; // di atas garis, dekat belokan menuju tujuan
      } else if (e.labelAt) { [lx, ly] = e.labelAt; anchor = e.labelAnchor || 'start'; }
      else if (Math.abs(p[0] - q[0]) < 1) { lx = p[0] + 5; ly = p[1] + 14; }
      else { lx = (p[0] < q[0] ? p[0] + 6 : p[0] - 6); ly = p[1] - 5; anchor = p[0] < q[0] ? 'start' : 'end'; }
      edgeSvg += txt(`[${e.label}]`, lx, ly, { size: 10, anchor, bg: '#FFFFFF' });
    }
  }
  let nodeSvg = '';
  for (const n of Object.values(N)) {
    if (n.t === 'start') nodeSvg += `<circle cx="${n.x}" cy="${n.y}" r="10" fill="#000"/>`;
    else if (n.t === 'end') nodeSvg += `<circle cx="${n.x}" cy="${n.y}" r="12" fill="#FFF" stroke="#000" stroke-width="1.2"/><circle cx="${n.x}" cy="${n.y}" r="7.5" fill="#000"/>`;
    else if (n.t === 'flowend') nodeSvg += `<circle cx="${n.x}" cy="${n.y}" r="10" fill="#FFF" stroke="#000"/><path d="M${n.x - 7},${n.y - 7} L${n.x + 7},${n.y + 7} M${n.x + 7},${n.y - 7} L${n.x - 7},${n.y + 7}" stroke="#000"/>`;
    else if (n.t === 'dec' || n.t === 'merge') {
      nodeSvg += `<polygon points="${n.x},${n.y - 15} ${n.x + 15},${n.y} ${n.x},${n.y + 15} ${n.x - 15},${n.y}" fill="${S.fill}" stroke="${S.stroke}"/>`;
      if (n.text) {
        const lines = wrap(n.text, n.tw || 150);
        let pos = n.tpos || 'right';
        if (pos === 'left' && n.inLeft) pos = 'topleft';
        // teks pertanyaan di SAMPING belah ketupat (tidak menabrak kotak di atasnya)
        const y0 = n.y + 4 - ((lines.length - 1) * 12) / 2;
        if (pos === 'right') lines.forEach((l, i) => { nodeSvg += txt(l, n.x + 22, y0 + i * 12, { size: 10, italic: true }); });
        else if (pos === 'left') lines.forEach((l, i) => { nodeSvg += txt(l, n.x - 22, y0 + i * 12, { size: 10, italic: true, anchor: 'end' }); });
        else if (pos === 'topleft') lines.forEach((l, i) => { nodeSvg += txt(l, n.x - 12, n.y - 24 - (lines.length - 1 - i) * 12, { size: 10, italic: true, anchor: 'end' }); });
        else lines.forEach((l, i) => { nodeSvg += txt(l, n.x, n.y - 21 - (lines.length - 1 - i) * 12, { size: 10, italic: true, anchor: 'middle' }); });
      }
    } else if (n.t === 'fork') nodeSvg += `<rect x="${n.x - n.w / 2}" y="${n.y - 3}" width="${n.w}" height="6" fill="#000"/>`;
    else if (n.t === 'note') nodeSvg += renderNote({ x: n.x - n.w / 2, y: n.y - n.h / 2, lines: n.lines, w: n.w }).svg;
    else {
      nodeSvg += `<rect x="${(n.x - n.w / 2).toFixed(1)}" y="${(n.y - n.h / 2).toFixed(1)}" width="${n.w.toFixed(1)}" height="${n.h}" rx="9" ry="9" fill="${S.fill}" stroke="${S.stroke}"/>`;
      nodeSvg += textLines(n.lines, n.x, n.y);
    }
  }
  const maxY = Math.max(...Object.values(N).map(n => n.y + n.h / 2)) + 40;
  const H = maxY + 20;
  let laneSvg = '';
  for (const l of def.lanes) {
    const L = laneX[l.id];
    laneSvg += `<rect x="${L.x}" y="${laneTop}" width="${L.w}" height="${maxY - laneTop}" fill="#FFFFFF" stroke="#000"/>` +
      `<rect x="${L.x}" y="${laneTop}" width="${L.w}" height="${headH}" fill="#F2F2F2" stroke="#000"/>` +
      txt(l.name, L.x + L.w / 2, laneTop + 17, { anchor: 'middle', bold: true });
  }
  return { svg: svgDoc(W, H, frame('act', def.title, W, H) + laneSvg + edgeSvg + nodeSvg), layout: { N, laneX, W, H } };
}

module.exports = { S, renderUseCase, renderClassDiagram, renderSequence, renderActivity, layoutUseCase, classBox, wrap, tw };
