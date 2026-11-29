// Tata letak diagram UML -> "scene" (kotak + garis dengan koordinat pasti).
// Scene dipakai bersama oleh gambar (svg.js) dan model Enterprise Architect (xmi.js).
const CW = 6.2, LH = 14;

function wrap(text, maxW) {
  const out = [];
  for (const para of String(text).split('\n')) {
    let cur = '';
    for (const w of para.split(' ')) {
      const t = cur ? cur + ' ' + w : w;
      if (t.length * CW > maxW && cur) { out.push(cur); cur = w; } else cur = t;
    }
    out.push(cur);
  }
  return out;
}
const textW = s => Math.max(...String(s).split('\n').map(l => l.length)) * CW;

function scene(kind, def) {
  const s = { kind, key: def.key, title: def.title, caption: def.caption || '', nodes: [], edges: [], def };
  s.add = n => { s.nodes.push(n); return n; };
  s.link = e => { e.id = e.id || `e${s.edges.length + 1}`; s.edges.push(e); return e; };
  s.get = id => s.nodes.find(n => n.id === id);
  return s;
}
function finish(s, pad = 30) {
  let w = 0, h = 0;
  for (const n of s.nodes) { w = Math.max(w, n.x + n.w); h = Math.max(h, n.y + n.h + (n.below || 0)); }
  for (const e of s.edges) for (const p of e.pts) { w = Math.max(w, p[0]); h = Math.max(h, p[1]); }
  s.w = Math.ceil(w + pad); s.h = Math.ceil(h + pad);
  return s;
}
const cx = n => n.x + n.w / 2, cy = n => n.y + n.h / 2;
function side(n, k) {
  return k === 'top' ? [cx(n), n.y] : k === 'bottom' ? [cx(n), n.y + n.h]
    : k === 'left' ? [n.x, cy(n)] : [n.x + n.w, cy(n)];
}
function clip(n, tx, ty) {
  const dx = tx - cx(n), dy = ty - cy(n);
  if (n.t === 'uc') {
    const k = 1 / Math.sqrt((dx / (n.w / 2)) ** 2 + (dy / (n.h / 2)) ** 2);
    return [cx(n) + dx * k, cy(n) + dy * k];
  }
  const k = Math.min((n.w / 2) / Math.abs(dx || 1e-9), (n.h / 2) / Math.abs(dy || 1e-9));
  return [cx(n) + dx * k, cy(n) + dy * k];
}

// ------------------------------------------------------------------ USE CASE
function ucSize(name) {
  const lines = wrap(name, 165);
  return { w: Math.max(130, Math.max(...lines.map(l => l.length)) * CW + 50), h: 30 + lines.length * 13 };
}
const ACT = { w: 30, h: 56, below: 34 };

function ucLink(s, l) {
  const a = s.get(l.a), b = s.get(l.b);
  if (!a || !b) throw new Error(`use case link ${s.key}: ${l.a} -> ${l.b}`);
  if (l.pts) { s.link({ type: l.type, from: l.a, to: l.b, pts: l.pts, label: '' }); return; }
  let p1, p2;
  if (l.type === 'assoc') {
    const right = cx(b) > cx(a);
    p2 = l.vert ? side(b, cy(a) > cy(b) ? 'bottom' : 'top') : side(b, right ? 'left' : 'right');
    p1 = l.vert ? (cy(a) > cy(b) ? [cx(a), a.y - 16] : [cx(a), a.y + a.h + 22]) : [right ? a.x + a.w : a.x, a.y + 24];
  } else {
    // titik di anak = ujung kirinya, supaya garis tidak menembus elips saudara
    const child = cx(a) > cx(b) ? a : b, main = child === a ? b : a;
    const pc = [child.x, cy(child)], pm = clip(main, pc[0], pc[1]);
    p1 = child === a ? pc : pm; p2 = child === a ? pm : pc;
  }
  s.link({ type: l.type, from: l.a, to: l.b, pts: [p1, p2], label: l.type === 'include' || l.type === 'extend' ? `«${l.type}»` : '' });
}

function layoutUseCase(def) {
  const s = scene('uc', def);
  const cols = [[], [], []];
  const walk = (g, d) => { cols[d].push(ucSize(g.name).w); (g.kids || []).forEach(k => walk(k, d + 1)); };
  def.sections.forEach(sec => sec.groups.forEach(g => walk(g, 0)));
  const cw = cols.map(c => (c.length ? Math.max(...c) : 0));
  const X = [215];
  X[1] = X[0] + cw[0] + 110; X[2] = X[1] + cw[1] + 110;
  const bR = cw[2] ? X[2] + cw[2] : cw[1] ? X[1] + cw[1] : X[0] + cw[0];
  s.add({ id: 'boundary', t: 'boundary', x: 170, y: 50, w: bR + 25 - 170, h: 10, text: def.boundary });
  const links = [];
  let y = 95;
  const place = (g, depth, top) => {
    const sz = ucSize(g.name);
    let yy = top;
    const kids = (g.kids || []).map(k => { const r = place(k, depth + 1, yy); yy = r.bottom + 12; return r; });
    const h = kids.length ? Math.max(sz.h, yy - 12 - top) : sz.h;
    const n = s.add({ id: g.id, t: 'uc', x: X[depth], y: top + h / 2 - sz.h / 2, w: sz.w, h: sz.h, text: g.name, doc: g.doc });
    (g.kids || []).forEach(k => {
      if (k.rel === 'include') links.push({ type: 'include', a: g.id, b: k.id });
      else if (k.rel === 'gen') links.push({ type: 'gen', a: k.id, b: g.id });
      else links.push({ type: 'extend', a: k.id, b: g.id });
    });
    return { n, bottom: top + h };
  };
  for (const sec of def.sections) {
    const y0 = y;
    for (const g of sec.groups) {
      const r = place(g, 0, y);
      if (!g.noActor) links.push({ type: 'assoc', a: sec.actor.id, b: g.id });
      y = r.bottom + 20;
    }
    s.add({ id: sec.actor.id, t: 'actor', x: 65, y: (y0 + y - 20) / 2 - 30, ...ACT, text: sec.actor.name, doc: sec.actor.doc });
    y += 24;
  }
  s.get('boundary').h = y - 24 - 50;
  for (const ex of def.externals || []) {
    const ys = ex.links.map(id => cy(s.get(id)));
    s.add({ id: ex.id, t: 'actor', x: bR + 110, y: (ex.low ? Math.max(...ys) : (Math.min(...ys) + Math.max(...ys)) / 2) - 24, ...ACT, text: ex.name, stereo: 'system', doc: ex.doc });
    ex.links.forEach(id => links.push({ type: 'assoc', a: ex.id, b: id }));
  }
  for (const ex of def.extra || []) {
    s.add({ id: ex.id, t: 'actor', x: 65, y: s.get('boundary').y + s.get('boundary').h - 90 + (ex.dy || 0), ...ACT, text: ex.name, doc: ex.doc });
    ex.links.forEach(id => links.push({ type: 'assoc', a: ex.id, b: id }));
  }
  (def.gens || []).forEach(([a, b]) => {
    const A = s.get(a), B = s.get(b);
    links.push({ type: 'gen', a, b, pts: cy(A) > cy(B) ? [[cx(A), A.y], [cx(B), B.y + B.h + 24]] : [[cx(A), A.y + A.h + 24], [cx(B), B.y]] });
  });
  links.forEach(l => ucLink(s, l));
  return finish(s, 60);
}

// Use case dengan posisi kolom/baris eksplisit (diagram gabungan)
function layoutUseCaseGrid(def) {
  const s = scene('uc', def);
  const rowH = 62, top = def.top || 190;
  s.add({ id: 'boundary', t: 'boundary', x: def.bx[0], y: top - 50, w: def.bx[1] - def.bx[0], h: def.rows * rowH + 70, text: def.boundary });
  def.ucs.forEach(([id, name, col, row]) => {
    const z = ucSize(name);
    s.add({ id, t: 'uc', x: def.cols[col] - z.w / 2, y: top + row * rowH - z.h / 2 + 20, w: z.w, h: z.h, text: name });
  });
  def.actors.forEach(a => s.add({ id: a.id, t: 'actor', x: a.x, y: a.row != null ? top + a.row * rowH - 8 : a.y, ...ACT, text: a.name, stereo: a.stereo, doc: a.doc }));
  def.links.forEach(([a, b, o]) => ucLink(s, { type: 'assoc', a, b, ...(o || {}) }));
  (def.gens || []).forEach(([a, b, mk]) => ucLink(s, { type: 'gen', a, b, pts: mk(s) }));
  return finish(s, 60);
}

// --------------------------------------------------------------------- CLASS
function classSize(c) {
  const rows = [c.name, c.stereo ? `«${c.stereo}»` : '', ...(c.attrs || []), ...(c.ops || [])];
  const head = c.stereo ? 36 : 24;
  return {
    w: c.w || Math.max(120, Math.max(...rows.map(r => r.length)) * 6.05 + 18),
    head, rowH: 15,
    h: head + (c.attrs || []).length * 15 + (c.attrs && c.attrs.length ? 6 : 0) + (c.ops && c.ops.length ? c.ops.length * 15 + 6 : 0)
  };
}
function addClass(s, c) { return s.add({ ...c, t: 'class', ...classSize(c) }); }

// ------------------------------------------------------------------ SEQUENCE
function layoutSequence(def) {
  const s = scene('sd', def);
  const ids = def.parts.map(p => p.id);
  const gaps = ids.map(() => 125);
  const lab = (n, t) => wrap(`${n}: ${t}`, 205);
  let num = 0;
  for (const st of def.steps) {
    const m = st.m || st.r;
    if (m) {
      num++;
      const a = ids.indexOf(m[0]), b = ids.indexOf(m[1]);
      if (a < 0 || b < 0) throw new Error(`${def.key}: ${m}`);
      if (Math.abs(a - b) === 1) {
        const w = Math.max(...lab(num, m[2]).map(l => l.length)) * 5.9 + 26;
        const i = Math.max(a, b);
        gaps[i] = Math.max(gaps[i], w);
      }
    } else if (st.self) {
      num++;
      const a = ids.indexOf(st.self[0]);
      if (a + 1 < ids.length) gaps[a + 1] = Math.max(gaps[a + 1], Math.max(...wrap(`${num}: ${st.self[1]}`, 150).map(l => l.length)) * 5.9 + 60);
    }
  }
  const X = {};
  let x = 95;
  ids.forEach((id, i) => { if (i) x += gaps[i]; X[id] = x; });
  const top = 50;
  let y = top + 112;
  const ev = [], frags = [], stack = [];
  num = 0;
  const touch = (...p) => stack.forEach(f => p.forEach(q => f.parts.add(q)));
  for (const st of def.steps) {
    if (st.frag) { const f = { type: st.frag, guard: st.guard, y0: y - 8, parts: new Set(), elses: [], depth: stack.length, idx: frags.length }; frags.push(f); stack.push(f); y += 40; continue; }
    if (st.else !== undefined) { stack[stack.length - 1].elses.push({ y: y - 6, guard: st.else }); y += 34; continue; }
    if (st.end) { const f = stack.pop(); f.y1 = y - 8; y += 14; continue; }
    if (st.self) {
      num++;
      const lines = wrap(`${num}: ${st.self[1]}`, 150);
      ev.push({ kind: 'self', a: st.self[0], b: st.self[0], y, text: st.self[1], label: `${num}: ${st.self[1]}`, lines, num });
      touch(st.self[0]); y += Math.max(42, lines.length * 12 + 24); continue;
    }
    const m = st.m || st.r;
    num++;
    const span = Math.abs(X[m[0]] - X[m[1]]);
    const lines = wrap(`${num}: ${m[2]}`, Math.max(205, span - 60));
    y += (lines.length - 1) * 12;
    ev.push({ kind: st.r ? 'reply' : 'call', a: m[0], b: m[1], y, text: m[2], label: `${num}: ${m[2]}`, lines, num });
    touch(m[0], m[1]); y += 35;
  }
  if (stack.length) throw new Error(`${def.key}: fragmen belum ditutup`);
  const bottom = y + 14;
  const bars = []; const open = {};
  const close = (id, yy) => { if (open[id]) { bars.push({ id, y0: open[id].y0, y1: Math.max(yy, open[id].last + 10) }); delete open[id]; } };
  const isActor = id => def.parts.find(p => p.id === id).kind === 'actor';
  for (const e of ev) {
    for (const id of Object.keys(open)) {
      if (open[id] && open[id].caller === e.a && e.b !== id && e.a !== id) close(id, open[id].last + 10);
    }
    if (!isActor(e.a)) { if (!open[e.a]) open[e.a] = { y0: e.y - 6, last: e.y, caller: null }; open[e.a].last = e.y + (e.kind === 'self' ? 20 : 0); }
    if (e.kind === 'call' && !isActor(e.b)) { if (!open[e.b]) open[e.b] = { y0: e.y - 6, last: e.y, caller: e.a }; else open[e.b].last = e.y; }
    if (e.kind === 'reply') { if (!isActor(e.b)) { if (!open[e.b]) open[e.b] = { y0: e.y - 6, last: e.y, caller: null }; open[e.b].last = e.y; } close(e.a, e.y + 6); }
  }
  Object.keys(open).forEach(id => close(id, open[id].last + 10));
  def.parts.forEach(p => s.add({ id: p.id, t: 'lifeline', kind: p.kind, x: X[p.id] - 50, y: top, w: 100, h: bottom - top, text: p.name }));
  frags.forEach((f, i) => {
    const xs = [...f.parts].map(p => X[p]);
    const selfR = ev.filter(e => e.kind === 'self' && e.y > f.y0 && e.y < f.y1).map(e => X[e.a] + 45 + Math.max(...e.lines.map(l => l.length)) * 5.9 + 12);
    const lo = Math.min(...xs) - 62;
    let hi = Math.max(Math.max(...xs) + 62, ...selfR);
    const need = Math.max(textW(f.guard || '') + 80, ...f.elses.map(e => textW(e.guard) + 34));
    if (hi - lo < need) hi = lo + need;
    s.add({ id: `f${i + 1}`, t: 'frag', x: lo, y: f.y0, w: hi - lo, h: f.y1 - f.y0, text: f.type, guard: f.guard || '', elses: f.elses.map(e => ({ dy: e.y - f.y0, guard: e.guard })) });
  });
  const fs = s.nodes.filter(n => n.t === 'frag');
  for (let pass = 0; pass < 4; pass++) for (const o of fs) for (const n of fs) {
    if (n !== o && n.y > o.y && n.y + n.h < o.y + o.h) {
      const r = Math.max(o.x + o.w, n.x + n.w + 9), l = Math.min(o.x, n.x - 9);
      o.x = l; o.w = r - l;
    }
  }
  bars.forEach((b, i) => s.add({ id: `b${i + 1}`, t: 'bar', of: b.id, x: X[b.id] - 5, y: b.y0, w: 10, h: b.y1 - b.y0 }));
  const barAt = (id, yy) => s.nodes.find(n => n.t === 'bar' && n.of === id && yy >= n.y - 0.5 && yy <= n.y + n.h + 0.5);
  ev.forEach(e => {
    const A = barAt(e.a, e.y), B = barAt(e.b, e.y);
    const base = { pA: e.a, pB: e.b, num: e.num, text: e.text, label: e.label, lines: e.lines };
    if (e.kind === 'self') {
      const x0 = X[e.a] + 5;
      s.link({ ...base, type: 'self', from: e.a, to: e.a, pts: [[x0, e.y], [x0 + 28, e.y], [x0 + 28, e.y + 18], [x0, e.y + 18]] });
      return;
    }
    const dir = X[e.b] > X[e.a] ? 1 : -1;
    s.link({ ...base, type: e.kind, from: e.a, to: e.b, pts: [[X[e.a] + (A ? 5 * dir : 0), e.y], [X[e.b] - (B ? 5 * dir : 0), e.y]] });
  });
  const minX = Math.min(...s.nodes.map(n => n.x));
  if (minX < 30) shift(s, 30 - minX, 0);
  return finish(s, 45);
}
function shift(s, dx, dy) {
  s.nodes.forEach(n => { n.x += dx; n.y += dy; });
  s.edges.forEach(e => { e.pts = e.pts.map(p => [p[0] + dx, p[1] + dy]); });
}

// ------------------------------------------------------------------ ACTIVITY
// Langkah:
//  ['U','teks']                     aksi di lajur U
//  {m:'label'}                      merge (tujuan perulangan)
//  {d:'S', q:'Valid?', ok:'ya', no:{g:'tidak', t:'...', to:'label'|'end'|'next'|'join'}}
//  {b:'S', q:'Jenis?', br:[{g:'..', s:[...]}]}   percabangan lalu bergabung
//  {end:'U'}                        selesai
const AW = 178, GAP = 34, DIA = 30;
function aSize(t, w = AW) { const l = wrap(t, w - 26); return { w, h: Math.max(34, l.length * LH + 14) }; }

function layoutActivity(def) {
  const s = scene('act', def);
  let seq = 0;
  const nid = p => `${p}${++seq}`;
  const N = []; const E = [];
  const ext = {}; def.lanes.forEach(l => { ext[l.id] = { l: 115, r: 115, loops: 0 }; });
  const grow = (lane, l, r) => { ext[lane].l = Math.max(ext[lane].l, -l); ext[lane].r = Math.max(ext[lane].r, r); };
  const labels = {};
  const put = n => { N.push(n); grow(n.lane, n.dx - n.w / 2 - 14, n.dx + n.w / 2 + 14); return n; };

  const colExt = steps => {
    let l = AW / 2, r = AW / 2;
    const nj = steps.filter(q => q.d && q.no.to === 'join').length;
    for (const st of steps) {
      if (st.d) { l = Math.max(l, 150); r = Math.max(r, DIA / 2 + 66 + 150 + (st.no.to === 'end' ? 70 : 0) + (nj ? 12 + nj * 12 : 0)); }
      if (st.b) { const es = st.br.map(b => colExt(b.s)); const tot = es.reduce((q, e) => q + e.l + e.r, 0) + (es.length - 1) * 24; l = Math.max(l, tot / 2); r = Math.max(r, tot / 2); }
    }
    return { l, r };
  };

  function run(steps, lane0, dx, y, prev, joins) {
    let lane = lane0;
    const connect = n => prev.forEach(p => E.push({ a: p.n, b: n, g: p.g, kind: p.kind || 'down', busY: p.busY }));
    for (let i = 0; i < steps.length; i++) {
      const st = steps[i];
      if (st.m) {
        const nx = steps.slice(i + 1).find(q => Array.isArray(q) || q.d || q.b);
        lane = Array.isArray(nx) ? nx[0] : nx.d || nx.b;
        const n = put({ id: nid('m'), t: 'merge', lane, dx, y: y + 15, w: DIA, h: DIA, text: '' });
        connect(n); labels[st.m] = n; prev = [{ n }]; y += DIA + GAP; continue;
      }
      if (st.end) {
        const n = put({ id: nid('z'), t: 'final', lane: st.end, dx: st.end === lane0 ? dx : 0, y: y + 12, w: 24, h: 24, text: '' });
        connect(n); prev = []; y += 24 + GAP; continue;
      }
      if (Array.isArray(st)) {
        const L = st[0], z = aSize(st[1]);
        const n = put({ id: nid('a'), t: 'action', lane: L, dx: joins && L !== lane0 ? 0 : dx, y: y + z.h / 2, ...z, text: st[1] });
        connect(n); prev = [{ n }]; lane = L; y += z.h + GAP; continue;
      }
      if (st.d) {
        lane = st.d;
        const z = aSize(st.no.t, 150);
        const ql = wrap(st.q, 118);
        const H = Math.max(DIA, z.h, ql.length * 13);
        const n = put({ id: nid('d'), t: 'decision', lane, dx, y: y + H / 2, w: DIA, h: DIA, text: st.q, qLines: ql });
        grow(lane, dx - 145, dx + 15);
        connect(n);
        const sx = dx + DIA / 2 + 62 + z.w / 2;
        const sn = put({ id: nid('a'), t: 'action', lane, dx: sx, y: y + H / 2, ...z, text: st.no.t });
        E.push({ a: n, b: sn, g: st.no.g, kind: 'right' });
        const to = st.no.to;
        if (to === 'end') {
          const f = put({ id: nid('z'), t: 'final', lane, dx: sx + z.w / 2 + 42, y: y + H / 2, w: 24, h: 24, text: '' });
          E.push({ a: sn, b: f, kind: 'right' });
        } else if (to === 'join') { if (!joins) throw new Error(`${def.key}: join di luar cabang`); joins.push({ n: sn, side: 1 }); }
        else if (to !== 'next') E.push({ a: sn, bLabel: to, kind: 'loop', lane });
        y += H + GAP;
        if (to === 'next') {
          const mg = put({ id: nid('m'), t: 'merge', lane, dx, y: y + 15, w: DIA, h: DIA, text: '' });
          E.push({ a: n, b: mg, g: st.ok, kind: 'down' }); E.push({ a: sn, b: mg, kind: 'downLeft' });
          prev = [{ n: mg }]; y += DIA + GAP;
        } else prev = [{ n, g: st.ok }];
        continue;
      }
      if (st.b) {
        lane = st.b;
        const n = put({ id: nid('d'), t: 'decision', lane, dx, y: y + 15, w: DIA, h: DIA, text: st.q, qLines: wrap(st.q, 118) });
        grow(lane, dx - 145, dx + 15);
        connect(n);
        y += DIA + 24;
        const busTop = y;
        y += 34;
        const es = st.br.map(b => colExt(b.s));
        const tot = es.reduce((q, e) => q + e.l + e.r, 0) + (es.length - 1) * 24;
        let left = dx - tot / 2, maxY = y;
        const outs = [];
        st.br.forEach((b, k) => {
          const c = left + es[k].l; left += es[k].l + es[k].r + 24;
          const jn = [];
          const r = run(b.s, lane, c, y, [{ n, g: b.g, kind: 'tree', busY: busTop }], jn);
          maxY = Math.max(maxY, r.y);
          r.prev.forEach(p => outs.push(p)); jn.forEach((p, q) => outs.push({ ...p, off: jn.length - 1 - q }));
        });
        grow(lane, dx - tot / 2 - 14, dx + tot / 2 + 14);
        const bus = maxY - GAP + 22;
        if (outs.length) {
          const mg = put({ id: nid('m'), t: 'merge', lane, dx, y: bus + 30 + 15, w: DIA, h: DIA, text: '' });
          outs.forEach(p => E.push({ a: p.n, b: mg, g: p.g, kind: p.side ? 'busR' : 'bus', off: p.off, busY: bus }));
          prev = [{ n: mg }]; y = bus + 30 + DIA + GAP;
        } else { prev = []; y = maxY; }
        continue;
      }
      throw new Error(`${def.key}: langkah tidak dikenal ${JSON.stringify(st)}`);
    }
    return { y, prev };
  }

  const first = def.steps.find(q => Array.isArray(q))[0];
  const st0 = put({ id: nid('s'), t: 'initial', lane: first, dx: 0, y: 12, w: 20, h: 20, text: '' });
  const res = run(def.steps, first, 0, 20 + GAP, [{ n: st0 }], null);
  if (res.prev.length) throw new Error(`${def.key}: alur belum berakhir`);

  E.filter(q => q.kind === 'loop').forEach(q => {
    q.b = labels[q.bLabel];
    if (!q.b) throw new Error(`${def.key}: label ${q.bLabel}`);
    q.ch = ext[q.lane].loops++;
  });
  const top = 78;
  let x = 30;
  const laneBox = {};
  for (const l of def.lanes) {
    const e = ext[l.id];
    const w = e.l + e.r + (e.loops ? 14 + e.loops * 12 : 0);
    laneBox[l.id] = { x, w, c: x + e.l, r: x + w };
    x += w;
  }
  const H = res.y + top - GAP + 30;
  def.lanes.forEach(l => s.add({ id: `lane_${l.id}`, t: 'lane', x: laneBox[l.id].x, y: 44, w: laneBox[l.id].w, h: H - 44, text: l.name }));
  N.forEach(n => {
    const c = laneBox[n.lane].c + n.dx, yy = top + n.y;
    s.add({ ...n, x: c - n.w / 2, y: yy - n.h / 2, parent: `lane_${n.lane}` });
  });
  E.forEach(q => {
    const a = s.get(q.a.id), b = s.get(q.b.id);
    const straight = Math.abs(cx(a) - cx(b)) < 1;
    let pts;
    if (q.kind === 'right') pts = [side(a, 'right'), side(b, 'left')];
    else if (q.kind === 'downLeft') pts = [side(a, 'bottom'), [cx(a), cy(b)], side(b, 'right')];
    else if (q.kind === 'tree' || q.kind === 'bus') {
      const by = top + q.busY;
      pts = straight ? [side(a, 'bottom'), side(b, 'top')] : [side(a, 'bottom'), [cx(a), by], [cx(b), by], side(b, 'top')];
    } else if (q.kind === 'busR') {
      const by = top + q.busY, vx = a.x + a.w + 10 + q.off * 12;
      pts = [side(a, 'right'), [vx, cy(a)], [vx, by], [cx(b), by], side(b, 'top')];
    } else if (q.kind === 'loop') {
      const lx = laneBox[q.lane].r - 10 - q.ch * 12;
      pts = [side(a, 'right'), [lx, cy(a)], [lx, cy(b)], side(b, lx > cx(b) ? 'right' : 'left')];
    } else if (straight) pts = [side(a, 'bottom'), side(b, 'top')];
    else { const my = (a.y + a.h + b.y) / 2; pts = [side(a, 'bottom'), [cx(a), my], [cx(b), my], side(b, 'top')]; }
    s.link({ type: 'flow', from: a.id, to: b.id, pts, guard: q.g || '', label: q.g ? `[${q.g}]` : '', kind: q.kind });
  });
  return finish(s, 30);
}

module.exports = { wrap, textW, scene, finish, side, clip, cx, cy, layoutUseCase, layoutUseCaseGrid, addClass, classSize, layoutSequence, layoutActivity };
