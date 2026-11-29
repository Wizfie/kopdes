// Pemeriksa tata letak: kotak bertumpuk dan garis yang menembus kotak lain.
const WADAH = new Set(['boundary', 'lane', 'package', 'device', 'frag', 'lifeline', 'bar']);
function seg(p, q, n, pad) {
  // Liang-Barsky: apakah ruas p-q memotong bagian dalam kotak n
  const x0 = n.x + pad, x1 = n.x + n.w - pad, y0 = n.y + pad, y1 = n.y + n.h - pad;
  const dx = q[0] - p[0], dy = q[1] - p[1];
  let a = 0, b = 1;
  for (const [pp, qq] of [[-dx, p[0] - x0], [dx, x1 - p[0]], [-dy, p[1] - y0], [dy, y1 - p[1]]]) {
    if (Math.abs(pp) < 1e-9) { if (qq < 0) return false; continue; }
    const r = qq / pp;
    if (pp < 0) a = Math.max(a, r); else b = Math.min(b, r);
    if (a > b) return false;
  }
  return b - a > 1e-6;
}
function periksa(s) {
  const out = [];
  const box = s.nodes.filter(n => !WADAH.has(n.t));
  for (let i = 0; i < box.length; i++) for (let j = i + 1; j < box.length; j++) {
    const a = box[i], b = box[j];
    if (a.x < b.x + b.w - 1 && b.x < a.x + a.w - 1 && a.y < b.y + b.h - 1 && b.y < a.y + a.h - 1) out.push(`${s.key}: bertumpuk ${a.text || a.name || a.id} / ${b.text || b.name || b.id}`);
  }
  if (s.kind !== 'sd') for (const e of s.edges) for (const n of box) {
    if (n.id === e.from || n.id === e.to) continue;
    const pad = n.t === 'uc' ? Math.min(n.w, n.h) * 0.2 : 3;
    for (let i = 1; i < e.pts.length; i++) if (seg(e.pts[i - 1], e.pts[i], n, pad)) { out.push(`${s.key}: garis ${e.from}->${e.to} menembus ${n.text || n.name || n.id}`); break; }
  }
  for (const n of s.nodes) if (n.x < 9 || n.y < 9) out.push(`${s.key}: ${n.id} keluar bingkai`);
  return out;
}
module.exports = { periksa };
