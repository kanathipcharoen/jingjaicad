/* Jingjai CAD — ฟังก์ชันเพิ่ม: วาด (วงรี/ร่างมือ/Leader/เมฆ/แบ่งส่วน/Hatch), แก้ไข (Fillet/Chamfer),
   บอกขนาด (เชิงเส้น/มุม/รัศมี/เส้นผ่านศก./ความยาวโค้ง), วัด, เลเยอร์ด่วน, สี, ค้นหา, บุ๊กมาร์ก, สถิติ, วางรูปภาพ, เมนูมือถือ */
'use strict';
const mfac = () => S.set.mfac || 1;
const fmtM = v => (v * mfac()).toFixed(S.set.dec);
const UNIT = () => S.set.units === 'mm' ? 'มม.' : 'ม.';
function addMeas(kind, val, note = '') {
  if (!S.meas) S.meas = [];
  S.meas.push({ t: new Date().toLocaleString('th-TH'), kind, val: +(+val).toFixed(6), note });
  if (S.meas.length > 500) S.meas.shift();
  if (typeof IO !== 'undefined') IO.scheduleSave();
}
const V = {
  sub: (a, b) => ({ x: a.x - b.x, y: a.y - b.y }), add: (a, b) => ({ x: a.x + b.x, y: a.y + b.y }), mul: (a, k) => ({ x: a.x * k, y: a.y * k }),
  len: a => Math.hypot(a.x, a.y), unit: a => { const l = Math.hypot(a.x, a.y) || 1; return { x: a.x / l, y: a.y / l }; }, perp: a => ({ x: -a.y, y: a.x }),
  dot: (a, b) => a.x * b.x + a.y * b.y
};
const curLayerEnsure = (n, c) => { if (!S.layers[n]) S.layers[n] = { color: c, on: true, lock: false }; return n; };

// ======================= เส้นบอกขนาดชนิดอื่น (dim2) =======================
// เก็บเป็นจุดล้วน P[] เพื่อให้ย้าย/หมุน/สเกล/AL ได้ทันที
//  lin: [p1,p2,q] dir h|v · ang: [v,p1,p2,q] · rad/dia: [c,q] · arcl: [c,s,e,q]
function dimLin(p1, p2, d1, d2, txt, h) {   // เส้นช่วย + เส้นบอกระยะ + ขีดเฉียง + ตัวเลข (แบบ CAD)
  const lines = [], gap = h * 0.4, ext = h * 0.6, tk = h * 0.45, ov = h * 0.6;
  const L = (a, b) => lines.push({ x1: a.x, y1: a.y, x2: b.x, y2: b.y });
  for (const [p, d] of [[p1, d1], [p2, d2]]) { const v = V.sub(d, p), l = V.len(v); if (l > gap) { const u = V.unit(v); L(V.add(p, V.mul(u, gap)), V.add(d, V.mul(u, ext))); } }
  const u = V.unit(V.sub(d2, d1)), n = V.perp(u);
  L(V.sub(d1, V.mul(u, ov)), V.add(d2, V.mul(u, ov)));
  const tv = V.unit(V.add(u, n)); for (const d of [d1, d2]) L(V.sub(d, V.mul(tv, tk)), V.add(d, V.mul(tv, tk)));
  let a = Math.atan2(u.y, u.x), nn = n; if (a > Math.PI / 2 + 1e-9 || a <= -Math.PI / 2 + 1e-9) { a += Math.PI; nn = V.mul(n, -1); }
  const m = V.add(V.mul(V.add(d1, d2), 0.5), V.mul(nn, h * 0.35));
  return { lines, arcs: [], solids: [], text: { x: m.x, y: m.y, h, rot: a, ha: 1, va: 1, s: txt } };
}
function arrowHead(tip, from, h) { const u = V.unit(V.sub(tip, from)), al = h * 0.9, aw = al * 0.3, b = V.sub(tip, V.mul(u, al)), n = V.perp(u); return [tip, V.add(b, V.mul(n, aw)), V.sub(b, V.mul(n, aw))]; }
const readable = a => { a = Geo.normA(a); return (a > Math.PI / 2 && a <= 3 * Math.PI / 2) ? a + Math.PI : a; };
function dim2Parts(e) {
  const h = e.h || dimH(), P = e.P, dd = S.set.dimDec ?? 2;
  if (e.k === 'lin') {
    const [p1, p2, q] = P; let d1, d2, val;
    if (e.dir === 'v') { d1 = { x: q.x, y: p1.y }; d2 = { x: q.x, y: p2.y }; val = Math.abs(p2.y - p1.y); }
    else { d1 = { x: p1.x, y: q.y }; d2 = { x: p2.x, y: q.y }; val = Math.abs(p2.x - p1.x); }
    if (Math.abs(val) < 1e-12) d2 = V.add(d1, { x: 1e-9, y: 0 });
    return dimLin(p1, p2, d1, d2, e.txt || (val * mfac()).toFixed(dd), h);
  }
  if (e.k === 'ang') {
    const [v, p1, p2, q] = P, r = Math.max(V.len(V.sub(q, v)), h);
    let a1 = Math.atan2(p1.y - v.y, p1.x - v.x), a2 = Math.atan2(p2.y - v.y, p2.x - v.x), aq = Math.atan2(q.y - v.y, q.x - v.x);
    // เลือกส่วนโค้งที่มีจุด q อยู่ (มุมใน หรือมุมนอก)
    if (!Geo.angIn(aq, a1, a2)) [a1, a2] = [a2, a1];
    const span = Geo.normA(a2 - a1), am = a1 + span / 2, A = a => ({ x: v.x + r * Math.cos(a), y: v.y + r * Math.sin(a) });
    const lines = [], e1 = A(a1), e2 = A(a2);
    for (const [p, ee] of [[p1, e1], [p2, e2]]) { const lp = V.len(V.sub(p, v)); if (lp < r) lines.push({ x1: p.x, y1: p.y, x2: ee.x + Math.cos(Math.atan2(ee.y - v.y, ee.x - v.x)) * h * 0.4, y2: ee.y + Math.sin(Math.atan2(ee.y - v.y, ee.x - v.x)) * h * 0.4 }); }
    const t1 = { x: -Math.sin(a1), y: Math.cos(a1) }, t2 = { x: Math.sin(a2), y: -Math.cos(a2) };
    const solids = [arrowHead(e1, V.add(e1, V.mul(t1, h)), h), arrowHead(e2, V.add(e2, V.mul(t2, h)), h)];
    const tp = { x: v.x + (r + h * 0.7) * Math.cos(am), y: v.y + (r + h * 0.7) * Math.sin(am) };
    return { lines, arcs: [{ x: v.x, y: v.y, r, a1, a2 }], solids, text: { x: tp.x, y: tp.y, h, rot: readable(am - Math.PI / 2), ha: 1, va: 2, s: e.txt || Geo.toDMS(span * Geo.R2D) } };
  }
  if (e.k === 'rad' || e.k === 'dia') {
    const [c, q] = P, r = V.len(V.sub(q, c)), u = V.unit(V.sub(q, c)), lines = [], solids = [];
    const a = Math.atan2(u.y, u.x), out = V.add(q, V.mul(u, h * 3)), o = e.k === 'dia' ? V.sub(c, V.mul(u, r)) : c;
    lines.push({ x1: o.x, y1: o.y, x2: out.x, y2: out.y });
    solids.push(arrowHead(q, c, h)); if (e.k === 'dia') solids.push(arrowHead(o, c, h));
    const ra = readable(a), flip = Math.abs(Geo.normA(ra - a)) > 1e-6;
    const tp = V.add(out, V.mul(u, h * 0.3));
    return { lines, arcs: [], solids, text: { x: tp.x, y: tp.y, h, rot: ra, ha: flip ? 2 : 0, va: 2, s: e.txt || (e.k === 'rad' ? 'R' : 'Ø') + (e.k === 'rad' ? r : 2 * r).toFixed(S.set.dimDec ?? 2).replace(/^/, '') } };
  }
  if (e.k === 'arcl') {
    const [c, s0, e0, q] = P, r0 = V.len(V.sub(s0, c)), r = Math.max(V.len(V.sub(q, c)), r0 * 0.2);
    const a1 = Math.atan2(s0.y - c.y, s0.x - c.x), a2 = Math.atan2(e0.y - c.y, e0.x - c.x), span = Geo.normA(a2 - a1), am = a1 + span / 2;
    const A = (a, rr) => ({ x: c.x + rr * Math.cos(a), y: c.y + rr * Math.sin(a) }), lines = [];
    const sg = r >= r0 ? 1 : -1;
    lines.push({ ...((p, d) => ({ x1: p.x, y1: p.y, x2: d.x, y2: d.y }))(A(a1, r0 + sg * h * 0.4), A(a1, r + sg * h * 0.6)) });
    lines.push({ ...((p, d) => ({ x1: p.x, y1: p.y, x2: d.x, y2: d.y }))(A(a2, r0 + sg * h * 0.4), A(a2, r + sg * h * 0.6)) });
    const e1 = A(a1, r), e2 = A(a2, r), t1 = { x: -Math.sin(a1), y: Math.cos(a1) }, t2 = { x: Math.sin(a2), y: -Math.cos(a2) };
    const solids = [arrowHead(e1, V.add(e1, V.mul(t1, h)), h), arrowHead(e2, V.add(e2, V.mul(t2, h)), h)];
    const tp = A(am, r + h * 0.7);
    return { lines, arcs: [{ x: c.x, y: c.y, r, a1, a2 }], solids, text: { x: tp.x, y: tp.y, h, rot: readable(am - Math.PI / 2), ha: 1, va: 2, s: e.txt || '⌒' + (r0 * span * mfac()).toFixed(S.set.dimDec ?? 2) } };
  }
  return { lines: [], arcs: [], solids: [], text: null };
}
EXT.dim2 = {
  bb(e, fromPts) { const D = dim2Parts(e), P = [...e.P]; D.lines.forEach(l => P.push({ x: l.x1, y: l.y1 }, { x: l.x2, y: l.y2 })); D.arcs.forEach(a => P.push(arcPt(a, a.a1), arcPt(a, a.a2), arcPt(a, a.a1 + Geo.normA(a.a2 - a.a1) / 2))); if (D.text) P.push(D.text); return fromPts(P); },
  prims(e, S_) { const D = dim2Parts(e); return [...D.lines.map(l => S_({ x: l.x1, y: l.y1 }, { x: l.x2, y: l.y2 })), ...D.arcs.map(a => ({ t: 'c', c: { x: a.x, y: a.y }, r: a.r, a1: a.a1, a2: a.a2 }))]; },
  xform(e, P, s, det) { e.P = e.P.map(q => P(q.x, q.y)); if (e.h) e.h *= s; if (e.k === 'arcl' && det < 0) { const t = e.P[1]; e.P[1] = e.P[2]; e.P[2] = t; } },
  draw(e, color, hl) {
    const D = dim2Parts(e); ctx.beginPath(); for (const l of D.lines) { ctx.moveTo(sx(l.x1), sy(l.y1)); ctx.lineTo(sx(l.x2), sy(l.y2)); } ctx.stroke();
    for (const a of D.arcs) { ctx.beginPath(); ctx.arc(sx(a.x), sy(a.y), Math.max(0.5, a.r * view.k), -a.a1, -a.a2, true); ctx.stroke(); }
    for (const t of D.solids) { ctx.beginPath(); t.forEach((q, i) => i ? ctx.lineTo(sx(q.x), sy(q.y)) : ctx.moveTo(sx(q.x), sy(q.y))); ctx.closePath(); ctx.fill(); }
    if (D.text) drawTextW(D.text.x, D.text.y, D.text.s, D.text.h, D.text.rot, D.text.ha, D.text.va);
  },
  explode(e) { const D = dim2Parts(e); return [...D.lines.map(l => ({ type: 'line', ...l })), ...D.arcs.map(a => ({ type: 'arc', ...a })), ...D.solids.map(t => ({ type: 'pline', closed: true, solid: true, pts: t })), ...(D.text ? [{ type: 'text', ...D.text }] : [])]; },
  grips(e, G) { return e.P.map((q, i) => G(q.x, q.y, p => { e.P[i] = { x: p.x, y: p.y }; })); },
  snaps(e, os, add) { if (os.end) e.P.forEach(q => add(q, 'end')); }
};

// ======================= Hatch =======================
const HATCH_PATS = { solid: 'ทึบ', ansi31: 'เส้นเฉียง 45°', net: 'ตาราง', ansi37: 'ตารางเฉียง', horiz: 'เส้นนอน', dots: 'จุด' };
function hatchLines(e, cap = 6000) {   // เส้นลายที่ตัดตามขอบเขต (หน่วยโลก)
  const out = [], sp = Math.max(e.sp || 1, 1e-6), dirs = { ansi31: [45], net: [0, 90], ansi37: [45, 135], horiz: [0], dots: [0] }[e.pat] || [45];
  const all = e.loops.flat(); let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; for (const p of all) { x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y); x1 = Math.max(x1, p.x); y1 = Math.max(y1, p.y); }
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, R = Math.hypot(x1 - x0, y1 - y0) / 2 + sp;
  for (const d of dirs) {
    const a = (d + (e.ang || 0)) * Geo.D2R, u = { x: Math.cos(a), y: Math.sin(a) }, n = { x: -u.y, y: u.x };
    const k0 = Math.floor((-R + (cx * n.x + cy * n.y)) / sp), k1 = Math.ceil((R + (cx * n.x + cy * n.y)) / sp);
    for (let k = k0; k <= k1 && out.length < cap; k++) {
      const off = k * sp, o = { x: n.x * off, y: n.y * off }, ts = [];
      for (const L of e.loops) for (let i = 0; i < L.length; i++) {
        const A = L[i], B = L[(i + 1) % L.length], da = (A.x * n.x + A.y * n.y) - off, db = (B.x * n.x + B.y * n.y) - off;
        if ((da > 0) === (db > 0) || da === db) continue; const t = da / (da - db), q = { x: A.x + (B.x - A.x) * t, y: A.y + (B.y - A.y) * t };
        ts.push((q.x - o.x) * u.x + (q.y - o.y) * u.y);
      }
      ts.sort((p, q) => p - q);
      for (let i = 0; i + 1 < ts.length; i += 2) {
        if (e.pat === 'dots') { for (let t = Math.ceil(ts[i] / sp) * sp; t <= ts[i + 1] && out.length < cap; t += sp) { const q = { x: o.x + u.x * t, y: o.y + u.y * t }; out.push({ x1: q.x, y1: q.y, x2: q.x + sp * 0.02, y2: q.y }); } }
        else out.push({ x1: o.x + u.x * ts[i], y1: o.y + u.y * ts[i], x2: o.x + u.x * ts[i + 1], y2: o.y + u.y * ts[i + 1] });
      }
    }
  }
  return out;
}
function earClip(P) {   // แบ่งรูปหลายเหลี่ยมเป็นสามเหลี่ยม (สำหรับ hatch ทึบใน DXF)
  const pts = P.map(p => ({ ...p })); if (signedArea(pts) < 0) pts.reverse();
  const tris = []; let guard = 0;
  while (pts.length > 3 && guard++ < 5000) {
    let cut = false;
    for (let i = 0; i < pts.length; i++) {
      const a = pts[(i + pts.length - 1) % pts.length], b = pts[i], c = pts[(i + 1) % pts.length];
      if ((b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x) <= 1e-12) continue;
      if (pts.some(p => p !== a && p !== b && p !== c && pointInPoly(p, [a, b, c]))) continue;
      tris.push([a, b, c]); pts.splice(i, 1); cut = true; break;
    }
    if (!cut) break;
  }
  if (pts.length === 3) tris.push(pts.slice());
  return tris;
}
function signedArea(P) { let s = 0; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length]; s += a.x * b.y - b.x * a.y; } return s / 2; }
EXT.hatch = {
  bb(e, fromPts) { return fromPts(e.loops.flat()); },
  prims(e, S_) { const o = []; for (const L of e.loops) for (let i = 0; i < L.length; i++) o.push(S_(L[i], L[(i + 1) % L.length])); return o; },
  xform(e, P, s, det) { e.loops = e.loops.map(L => L.map(q => P(q.x, q.y))); e.sp *= s; const a = P(0, 0), b = P(Math.cos((e.ang || 0) * Geo.D2R), Math.sin((e.ang || 0) * Geo.D2R)); e.ang = Math.atan2(b.y - a.y, b.x - a.x) * Geo.R2D; },
  draw(e, color, hl) {
    ctx.save(); ctx.beginPath(); for (const L of e.loops) { L.forEach((q, i) => i ? ctx.lineTo(sx(q.x), sy(q.y)) : ctx.moveTo(sx(q.x), sy(q.y))); ctx.closePath(); }
    if (e.pat === 'solid' || e.sp * view.k < 3) { ctx.globalAlpha = e.pat === 'solid' ? 0.55 : 0.25; ctx.fill('evenodd'); ctx.globalAlpha = 1; }
    else { ctx.clip('evenodd'); ctx.lineWidth = 0.8; ctx.beginPath(); for (const l of hatchLines(e, 4000)) { ctx.moveTo(sx(l.x1), sy(l.y1)); ctx.lineTo(sx(l.x2) + (e.pat === 'dots' ? 1 : 0), sy(l.y2)); } ctx.stroke(); }
    ctx.restore();
    if (hl) { ctx.beginPath(); for (const L of e.loops) { L.forEach((q, i) => i ? ctx.lineTo(sx(q.x), sy(q.y)) : ctx.moveTo(sx(q.x), sy(q.y))); ctx.closePath(); } ctx.stroke(); }
  },
  explode(e) {
    if (e.pat === 'solid') return e.loops.flatMap(L => earClip(L)).map(t => ({ type: 'pline', closed: true, solid: true, pts: t }));
    return hatchLines(e).map(l => ({ type: 'line', ...l }));
  },
  svg(e, X, Y, f, k) {
    const d = e.loops.map(L => 'M' + L.map(q => X(q.x) + ' ' + Y(q.y)).join('L') + 'Z').join('');
    if (e.pat === 'solid') return `<path d="${d}" fill="${k}" fill-opacity=".55" stroke="none" fill-rule="evenodd"/>`;
    return hatchLines(e).map(l => `<line x1="${X(l.x1)}" y1="${Y(l.y1)}" x2="${X(l.x2)}" y2="${Y(l.y2)}" stroke="${k}" stroke-width=".1"/>`).join('');
  },
  grips() { return []; }
};

// ======================= รูปภาพ =======================
const imgCache = new Map();
function imgOf(key) {
  if (imgCache.has(key)) return imgCache.get(key);
  const src = S.imgs && S.imgs[key]; if (!src) return null;
  const im = new Image(); im.onload = () => redraw(); im.src = src; imgCache.set(key, im); return im;
}
const imgCorners = e => { const c = Math.cos(e.rot || 0), s = Math.sin(e.rot || 0), P = (u, v) => ({ x: e.x + u * c - v * s, y: e.y + u * s + v * c }); return [P(0, 0), P(e.w, 0), P(e.w, e.h), P(0, e.h)]; };
EXT.image = {
  bb(e, fromPts) { return fromPts(imgCorners(e)); },
  prims(e, S_) { const C = imgCorners(e); return C.map((q, i) => S_(q, C[(i + 1) % 4])); },
  xform(e, P, s, det) { const a = P(e.x, e.y), b = P(e.x + Math.cos(e.rot || 0), e.y + Math.sin(e.rot || 0)); e.x = a.x; e.y = a.y; e.rot = Math.atan2(b.y - a.y, b.x - a.x); e.w *= s; e.h *= s; },
  draw(e, color, hl) {
    const im = imgOf(e.key);
    ctx.save(); ctx.translate(sx(e.x), sy(e.y)); ctx.rotate(-(e.rot || 0));
    if (im && im.complete && im.naturalWidth) { ctx.globalAlpha = e.alpha ?? 1; ctx.drawImage(im, 0, -e.h * view.k, e.w * view.k, e.h * view.k); ctx.globalAlpha = 1; }
    if (hl || !im) { ctx.strokeRect(0, -e.h * view.k, e.w * view.k, e.h * view.k); }
    ctx.restore();
  },
  explode(e) { const C = imgCorners(e); return C.map((q, i) => ({ type: 'line', x1: q.x, y1: q.y, x2: C[(i + 1) % 4].x, y2: C[(i + 1) % 4].y })); },
  svg(e, X, Y, f) { const src = S.imgs && S.imgs[e.key]; if (!src) return ''; const x = X(e.x), y = Y(e.y); return `<image href="${src}" x="${x}" y="${(y - e.h * f).toFixed(3)}" width="${(e.w * f).toFixed(3)}" height="${(e.h * f).toFixed(3)}" opacity="${e.alpha ?? 1}" preserveAspectRatio="none" transform="rotate(${(-(e.rot || 0) * Geo.R2D).toFixed(4)} ${x} ${y})"/>`; },
  grips(e, G) { const C = imgCorners(e); return [G(C[0].x, C[0].y, p => { e.x = p.x; e.y = p.y; })]; },
  snaps(e, os, add) { if (os.end) imgCorners(e).forEach(q => add(q, 'end')); }
};

// ======================= ตัวช่วย =======================
function lenOf(e) {
  switch (e.type) {
    case 'line': return Math.hypot(e.x2 - e.x1, e.y2 - e.y1);
    case 'pline': return Geo.polyLen(e.pts, e.closed);
    case 'circle': return 2 * Math.PI * e.r;
    case 'arc': return e.r * Geo.normA(e.a2 - e.a1);
  }
  return 0;
}
function pathPts(e) {   // จุดตามแนววัตถุ (สำหรับแบ่งส่วน)
  if (e.type === 'line') return [{ x: e.x1, y: e.y1 }, { x: e.x2, y: e.y2 }];
  if (e.type === 'pline') return e.closed ? [...e.pts, e.pts[0]] : e.pts;
  return null;
}
function ptAtLen(e, d) {
  if (e.type === 'circle') { const a = d / e.r; return arcPt(e, a); }
  if (e.type === 'arc') return arcPt(e, e.a1 + d / e.r);
  const P = pathPts(e); let acc = 0;
  for (let i = 0; i < P.length - 1; i++) { const L = Geo.dist(P[i], P[i + 1]); if (acc + L >= d - 1e-9 || i === P.length - 2) { const t = L ? (d - acc) / L : 0; return { x: P[i].x + (P[i + 1].x - P[i].x) * t, y: P[i].y + (P[i + 1].y - P[i].y) * t }; } acc += L; }
  return P[P.length - 1];
}
function closedLoop(e) {
  if (e.type === 'pline' && e.pts.length >= 3) { const P = e.pts.slice(); if (!e.closed && Geo.dist(P[0], P[P.length - 1]) > 1e-9) return null; if (Geo.dist(P[0], P[P.length - 1]) < 1e-9) P.pop(); return P; }
  if (e.type === 'circle') return Array.from({ length: 96 }, (_, i) => arcPt(e, i * Math.PI * 2 / 96));
  if (e.type === 'hatch') return e.loops[0];
  return null;
}
const isLine = e => e.type === 'line';
function lineX(a1, a2, b1, b2) { return Geo.segSeg(a1, a2, b1, b2, true); }
const ACI_HEX = i => DXF.aciHex(i);

// ======================= คำสั่ง =======================
Object.assign(COMMANDS, {
  // ---------- วาด ----------
  ELLIPSE: { th: 'วงรี', fn: async () => {
    const c = await getPoint('จุดศูนย์กลางวงรี'); if (!c) return;
    const a = await getPoint('ปลายแกนที่ 1', { base: c }); if (!a) return;
    const R1 = Geo.dist(c, a), ang = Geo.ang(c, a);
    const mk = r2 => { r2 = Math.abs(r2) || 1e-9; return { type: 'pline', closed: true, pts: Array.from({ length: 96 }, (_, i) => { const t = i * Math.PI * 2 / 96, x = R1 * Math.cos(t), y = r2 * Math.sin(t); return { x: c.x + x * Math.cos(ang) - y * Math.sin(ang), y: c.y + x * Math.sin(ang) + y * Math.cos(ang) }; }) }; };
    let r2 = await getNum('ระยะครึ่งแกนที่ 2 (พิมพ์ หรือคลิก)', { base: c, allowPt: true, preview: q => [mk(Math.abs((q.x - c.x) * -Math.sin(ang) + (q.y - c.y) * Math.cos(ang)))] }); if (r2 === null) return;
    if (typeof r2 === 'object') r2 = Math.abs((r2.x - c.x) * -Math.sin(ang) + (r2.y - c.y) * Math.cos(ang));
    mark(); addEnt(mk(r2));
  } },
  SKETCH: { th: 'เส้นวาดด้วยมือ', fn: async () => {
    const wasT = S.set.tcur; if (IS_TOUCH && !S.set.tcur) { S.set.tcur = true; Mobile.sync(); }
    Sk.on = true; Sk.cur = []; Sk.n = 0;
    try {
      for (;;) {
        const r = await getPoint('ลากนิ้ว/เมาส์เพื่อวาด (ยกนิ้ว = จบเส้น) · Enter = จบคำสั่ง', { preview: () => Sk.cur.length > 1 ? [{ type: 'pline', pts: Sk.cur, closed: false }] : [] });
        if (!r) break;
      }
    } finally { Sk.finish(); Sk.on = false; if (IS_TOUCH && !wasT) { S.set.tcur = false; Mobile.sync(); } log(`วาดด้วยมือ ${Sk.n} เส้น`); }
  } },
  LEADER: { th: 'เส้นชี้พร้อมข้อความ (Leader)', fn: async () => {
    const p = await getPoint('จุดหัวลูกศร'); if (!p) return;
    const c = await getPoint('จุดหักเส้นชี้', { base: p }); if (!c) return;
    const s = await getStr('ข้อความ (ขึ้นบรรทัดใหม่ใช้ \\n)'); if (!s) return;
    const h = S.set.lastTH || pm(S.set.textMM || 2.5), right = c.x >= p.x, dir = right ? 1 : -1, txt = s.replace(/\\n/g, '\n'), w = Math.max(...txt.split('\n').map(l => textW(l, h)));
    mark();
    addEnt({ type: 'line', x1: p.x, y1: p.y, x2: c.x, y2: c.y });
    addEnt({ type: 'line', x1: c.x, y1: c.y, x2: c.x + dir * (w + h * 0.4), y2: c.y });
    addEnt({ type: 'pline', closed: true, solid: true, pts: arrowHead(p, c, h) });
    addEnt({ type: 'text', x: c.x + dir * h * 0.2, y: c.y + h * 0.3 + (txt.split('\n').length - 1) * 1.4 * h + h, h, rot: 0, s: txt, ha: right ? 0 : 2, va: 3 });
  } },
  REVCLOUD: { th: 'เส้นเมฆ (Revision cloud)', fn: async () => {
    const L0 = S.set.cloudL || pm(8);
    let arcL = await getNum(`ความยาวช่วงโค้ง <${fmt(L0)}>`, { def: L0 }); if (arcL === null) return; arcL = Math.abs(arcL) || L0; S.set.cloudL = arcL;
    let pts = [];
    const p0 = await getPoint('จุดแรก หรือ [เลือกวัตถุปิด(O)]', { kw: [['O', 'เลือกวัตถุ(O)']] }); if (!p0) return;
    if (p0 === 'O') { const h = await getEnt('เลือกโพลีไลน์ปิด/วงกลม/สี่เหลี่ยม'); if (!h) return; pts = closedLoop(h.e); if (!pts) return log('ต้องเป็นรูปปิด', 'e'); }
    else { pts = [p0]; for (;;) { const p = await getPoint(`จุดถัดไป (${pts.length} จุด, Enter ปิดรูป)`, { base: pts[pts.length - 1], preview: q => [{ type: 'pline', pts: [...pts, q], closed: true }] }); if (!p) break; pts.push(p); } if (pts.length < 3) return; }
    const ccw = signedArea(pts) > 0, out = [];
    for (let i = 0; i < pts.length; i++) {
      const A = pts[i], B = pts[(i + 1) % pts.length], L = Geo.dist(A, B), n = Math.max(1, Math.round(L / arcL));
      for (let k = 0; k < n; k++) {
        const a = { x: A.x + (B.x - A.x) * k / n, y: A.y + (B.y - A.y) * k / n }, b = { x: A.x + (B.x - A.x) * (k + 1) / n, y: A.y + (B.y - A.y) * (k + 1) / n };
        const ch = Geo.dist(a, b), sag = ch * 0.35, r = (ch * ch / 4 + sag * sag) / (2 * sag), m = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
        const u = V.unit(V.sub(b, a)), nOut = ccw ? { x: u.y, y: -u.x } : { x: -u.y, y: u.x };   // ออกนอกรูป
        const cc = V.sub(m, V.mul(nOut, r - sag)), aa = Math.atan2(a.y - cc.y, a.x - cc.x), ab = Math.atan2(b.y - cc.y, b.x - cc.x);
        out.push(ccw ? { type: 'arc', x: cc.x, y: cc.y, r, a1: ab, a2: aa } : { type: 'arc', x: cc.x, y: cc.y, r, a1: aa, a2: ab });
      }
    }
    mark(); out.forEach(addEnt); log(`เส้นเมฆ ${out.length} ช่วง`);
  } },
  DIVIDE: { th: 'แบ่งส่วนเท่ากัน', fn: async () => {
    const h = await getEnt('เลือกเส้น/โพลีไลน์/โค้ง/วงกลม ที่จะแบ่ง', { filter: e => editable(e) && ['line', 'pline', 'arc', 'circle'].includes(e.type) }); if (!h) return;
    sel.clear(); sel.add(h.e); redraw();
    const L = lenOf(h.e);
    const r = await getStr(`ความยาว ${fmtM(L)} ${UNIT()} — จำนวนช่วง หรือ [ระยะต่อช่วง(D)] <4>`, { kw: [['D', 'ระยะต่อช่วง(D)']] });
    let ds = [];
    if ((r || '').toUpperCase() === 'D') { const d = await getNum('ระยะต่อช่วง'); if (!d) return; const dd = Math.abs(d) / mfac(); for (let t = dd; t < L - 1e-9; t += dd) ds.push(t); }
    else { const n = Math.max(2, Math.min(10000, parseInt(r || '4', 10) || 4)); for (let i = 1; i < n; i++) ds.push(L * i / n); if (h.e.type === 'circle') ds.push(0); }
    const num = await yesNo('ใส่เลขจุดต่อเนื่องด้วยไหม', 'N');
    sel.clear(); mark();
    for (const d of ds) { const q = ptAtLen(h.e, d); addEnt({ type: 'point', x: q.x, y: q.y, z: '', pn: num ? String(nextPN()) : '', d: '' }); }
    log(`วางจุดแบ่ง ${ds.length} จุด`, 'r');
  } },
  HATCH: { th: 'แรเงา / Hatch', sel: true, fn: async () => {
    const L = (await getSel('เลือกรูปปิด (โพลีไลน์ปิด/วงกลม) ที่จะแรเงา')).map(closedLoop).filter(Boolean);
    if (!L.length) return log('ไม่มีรูปปิดที่เลือก (โพลีไลน์ต้องปิด)', 'e');
    const pat = await UI.choose('Hatch', 'เลือกลาย', Object.entries(HATCH_PATS).map(([k, v]) => [k, v])); if (!pat) return;
    let sp = pm(2.5);
    if (pat !== 'solid') { const v = await getNum(`ระยะห่างของลาย <${fmt(sp)}>`, { def: sp }); if (v === null) return; sp = Math.abs(v) || sp; }
    mark(); addEnt({ type: 'hatch', loops: L, pat, sp, ang: 0 }); log(`แรเงา ${HATCH_PATS[pat]} ${L.length} รูป`);
  } },

  // ---------- แก้ไข ----------
  FILLET: { th: 'มุมโค้งมน (Fillet)', fn: async () => cornerCmd('F') },
  CHAMFER: { th: 'มุมเฉียง (Chamfer)', fn: async () => cornerCmd('C') },

  // ---------- บอกขนาด ----------
  DIMLINEAR: { th: 'บอกระยะแนวนอน/ตั้ง', fn: async () => {
    for (;;) {
      const a = await getPoint('จุดที่ 1 (Enter จบ)'); if (!a) return; const b = await getPoint('จุดที่ 2', { base: a }); if (!b) return;
      const mk = q => { const x0 = Math.min(a.x, b.x), x1 = Math.max(a.x, b.x), y0 = Math.min(a.y, b.y), y1 = Math.max(a.y, b.y), inX = q.x >= x0 && q.x <= x1, inY = q.y >= y0 && q.y <= y1;
        const dx = q.x < x0 ? x0 - q.x : q.x - x1, dy = q.y < y0 ? y0 - q.y : q.y - y1, dir = inX ? 'h' : inY ? 'v' : (dx > dy ? 'v' : 'h'); return { type: 'dim2', k: 'lin', dir, P: [a, b, q], h: dimH(), layer: curLayerEnsure('DIM', '#00ff00') }; };
      const q = await getPoint('ตำแหน่งเส้นบอกระยะ (ลากขึ้นลง = แนวนอน, ซ้ายขวา = แนวตั้ง)', { base: b, rubber: false, preview: q => [mk(q)] }); if (!q) return;
      mark(); addEnt(mk(q)); redraw();
    }
  } },
  DIMANGULAR: { th: 'บอกมุม', fn: async () => {
    const r = await getPoint('จุดยอดมุม หรือ [เลือก 2 เส้น(L)]', { kw: [['L', 'เลือก 2 เส้น(L)']] }); if (!r) return;
    let v, p1, p2;
    if (r === 'L') {
      const h1 = await getEnt('เส้นที่ 1', { filter: e => e.type === 'line' }); if (!h1) return; const h2 = await getEnt('เส้นที่ 2', { filter: e => e.type === 'line' }); if (!h2) return;
      const A = h1.e, B = h2.e; v = lineX({ x: A.x1, y: A.y1 }, { x: A.x2, y: A.y2 }, { x: B.x1, y: B.y1 }, { x: B.x2, y: B.y2 }); if (!v) return log('สองเส้นขนานกัน', 'e');
      p1 = h1.p; p2 = h2.p;
    } else { v = r; p1 = await getPoint('จุดบนแขนมุมที่ 1', { base: v }); if (!p1) return; p2 = await getPoint('จุดบนแขนมุมที่ 2', { base: v }); if (!p2) return; }
    const mk = q => ({ type: 'dim2', k: 'ang', P: [v, p1, p2, q], h: dimH(), layer: curLayerEnsure('DIM', '#00ff00') });
    const q = await getPoint('ตำแหน่งเส้นโค้งบอกมุม', { base: v, rubber: false, preview: q => [mk(q)] }); if (!q) return;
    mark(); addEnt(mk(q));
  } },
  DIMRADIUS: { th: 'บอกรัศมี', fn: async () => radDim('rad') },
  DIMDIAMETER: { th: 'บอกเส้นผ่านศูนย์กลาง', fn: async () => radDim('dia') },
  DIMARC: { th: 'บอกความยาวส่วนโค้ง', fn: async () => {
    const h = await getEnt('เลือกส่วนโค้ง', { filter: e => e.type === 'arc' }); if (!h) return; const A = h.e;
    const mk = q => ({ type: 'dim2', k: 'arcl', P: [{ x: A.x, y: A.y }, arcPt(A, A.a1), arcPt(A, A.a2), q], h: dimH(), layer: curLayerEnsure('DIM', '#00ff00') });
    const q = await getPoint('ตำแหน่งเส้นบอกความยาวโค้ง', { rubber: false, preview: q => [mk(q)] }); if (!q) return;
    mark(); addEnt(mk(q));
  } },

  // ---------- วัด ----------
  MEASURE: { th: 'วัดต่อเนื่อง', fn: async () => {
    const pts = []; let tot = 0;
    const a = await getPoint('จุดเริ่ม'); if (!a) return; pts.push(a);
    for (;;) {
      const p = await getPoint(`จุดถัดไป (รวม ${fmtM(tot)} ${UNIT()}) Enter = จบ`, { base: pts[pts.length - 1], preview: q => [{ type: 'pline', pts: [...pts, q], closed: false }] }); if (!p) break;
      const d = Geo.dist(pts[pts.length - 1], p); tot += d; pts.push(p); log(`ช่วง ${pts.length - 1}: ${fmtM(d)}  รวม ${fmtM(tot)} ${UNIT()}`, 'r');
    }
    if (pts.length < 2) return; const msg = `วัดต่อเนื่อง ${pts.length - 1} ช่วง\nรวม = ${fmtM(tot)} ${UNIT()}`; toast(msg); addMeas('วัดต่อเนื่อง', tot * mfac(), `${pts.length - 1} ช่วง`);
  } },
  MBATCH: { th: 'วัดหลายเส้นรวม (Batch)', sel: true, fn: async () => {
    const L = (await getSel('เลือกเส้น/โพลีไลน์/โค้ง/วงกลม')).filter(e => lenOf(e) > 0); if (!L.length) return;
    const by = {}; let tot = 0; for (const e of L) { const l = lenOf(e); tot += l; by[e.layer] = (by[e.layer] || 0) + l; }
    const msg = `วัด ${L.length} เส้น รวม ${fmtM(tot)} ${UNIT()}\n` + Object.entries(by).map(([k, v]) => `  ${k}: ${fmtM(v)}`).join('\n');
    log(msg, 'r'); toast(msg); addMeas('ความยาวรวม', tot * mfac(), `${L.length} เส้น`);
  } },
  MANGLE: { th: 'วัดมุม', fn: async () => {
    const v = await getPoint('จุดยอดมุม'); if (!v) return; const a = await getPoint('จุดบนแขนที่ 1', { base: v }); if (!a) return; const b = await getPoint('จุดบนแขนที่ 2', { base: v }); if (!b) return;
    let d = Math.abs(Geo.normA(Geo.ang(v, b) - Geo.ang(v, a)) * Geo.R2D); if (d > 180) d = 360 - d;
    const msg = `มุม = ${Geo.toDMS(d)}  (${d.toFixed(4)}°)  มุมนอก ${Geo.toDMS(360 - d)}`; log(msg, 'r'); toast(msg); addMeas('มุม', d, Geo.toDMS(d));
  } },
  MARC: { th: 'วัดความยาวส่วนโค้ง', fn: async () => {
    const h = await getEnt('เลือกส่วนโค้ง/วงกลม', { filter: e => e.type === 'arc' || e.type === 'circle' }); if (!h) return; const e = h.e;
    const L = lenOf(e), msg = `${e.type === 'arc' ? 'ความยาวโค้ง' : 'เส้นรอบวง'} = ${fmtM(L)} ${UNIT()}\nรัศมี = ${fmtM(e.r)}${e.type === 'arc' ? `  มุมโค้ง ${Geo.toDMS(Geo.normA(e.a2 - e.a1) * Geo.R2D)}  คอร์ด ${fmtM(Geo.dist(arcPt(e, e.a1), arcPt(e, e.a2)))}` : ''}`;
    log(msg, 'r'); toast(msg); addMeas('ความยาวโค้ง', L * mfac(), 'R ' + fmtM(e.r));
  } },
  MSCALE: { th: 'ตั้งอัตราส่วนการวัด', fn: async () => {
    const r = await getStr(`อัตราส่วนปัจจุบัน ×${mfac()} — [เทียบจากระยะจริง(C)/ใส่ตัวคูณ(F)/คืนค่า 1(R)] <C>`, { kw: [['C', 'เทียบระยะ(C)'], ['F', 'ตัวคูณ(F)'], ['R', 'คืนค่า(R)']] });
    const k = (r || 'C').toUpperCase();
    if (k === 'R') S.set.mfac = 1;
    else if (k === 'F') { const f = await getNum('ตัวคูณ (ระยะจริง = ระยะในแบบ × ตัวคูณ)', { def: mfac() }); if (!f) return; S.set.mfac = Math.abs(f); }
    else { const a = await getPoint('จุดที่ 1 ของระยะที่รู้ค่า'); if (!a) return; const b = await getPoint('จุดที่ 2', { base: a }); if (!b) return; const real = await getNum(`ระยะจริง (ในแบบ ${fmt(Geo.dist(a, b))})`); if (!real) return; S.set.mfac = Math.abs(real) / (Geo.dist(a, b) || 1); }
    IO.scheduleSave(); S.ents.forEach(touch); redraw(); log(`อัตราส่วนการวัด ×${mfac().toPrecision(8)} (ใช้กับ วัดระยะ/วัดต่อเนื่อง/บอกระยะ)`, 'r'); toast(`อัตราส่วนการวัด ×${mfac().toPrecision(8)}`);
  } },
  MUNITS: { th: 'หน่วย/ความแม่นยำการวัด', instant: true, fn: async () => {
    const s = S.set;
    const r = await UI.modal('หน่วยและความแม่นยำ', `<div class="frm"><label>หน่วยของแบบ</label><select id="muU"><option value="m" ${s.units !== 'mm' ? 'selected' : ''}>เมตร</option><option value="mm" ${s.units === 'mm' ? 'selected' : ''}>มิลลิเมตร</option></select>
      <label>ทศนิยมการวัด/พิกัด</label><input id="muD" type="number" min="0" max="8" value="${s.dec}"><label>ทศนิยมบอกระยะ</label><input id="muDD" type="number" min="0" max="6" value="${s.dimDec ?? 2}">
      <label>อัตราส่วนการวัด ×</label><input id="muF" type="number" step="any" value="${mfac()}"></div>`, [{ label: 'ยกเลิก', value: 0 }, { label: 'ตกลง', cls: 'pri', value: 1, onClick: () => { s.units = $('#muU').value; s.dec = Math.max(0, +$('#muD').value || 0); s.dimDec = Math.max(0, +$('#muDD').value || 0); s.mfac = Math.abs(+$('#muF').value) || 1; } }]);
    if (r === 1) { S.ents.forEach(touch); changed(); }
  } },
  MRESULT: { th: 'ดูผลการวัด', instant: true, fn: async () => {
    const M = S.meas || [];
    const rows = M.slice().reverse().map(m => [m.t, m.kind, m.val.toFixed(S.set.dec), m.note]);
    const r = await UI.modal(`ผลการวัด (${M.length})`, M.length ? Survey.table(['เวลา', 'ชนิด', 'ค่า', 'หมายเหตุ'], rows) : '<p class="muted">ยังไม่มีผลการวัด — ใช้คำสั่งวัดระยะ/วัดต่อเนื่อง/พื้นที่/มุม แล้วผลจะเก็บไว้ที่นี่</p>',
      [{ label: 'ปิด', value: 0 }, { label: 'ล้างทั้งหมด', value: 2 }, { label: 'ดาวน์โหลด CSV', cls: 'pri', value: 1 }]);
    if (r === 1 && M.length) Survey.csvDownload('ผลการวัด.csv', ['เวลา', 'ชนิด', 'ค่า', 'หมายเหตุ'], rows);
    if (r === 2 && await UI.confirm('ล้างผลการวัด', 'ลบผลการวัดทั้งหมด?')) { S.meas = []; IO.scheduleSave(); }
  } },

  // ---------- เลเยอร์ ----------
  LAYNEW: { th: 'เลเยอร์ใหม่', instant: true, fn: async () => {
    const n = (await UI.prompt('ชื่อเลเยอร์ใหม่ (จะตั้งเป็นเลเยอร์ปัจจุบัน)', '')); if (!n || !n.trim()) return;
    const k = n.trim(); if (!S.layers[k]) S.layers[k] = { color: '#ffffff', on: true, lock: false }; S.cur = k; changed(); log(`เลเยอร์ปัจจุบัน: ${k}`, 'r');
  } },
  LAYOFF: { th: 'ปิดเลเยอร์ (แตะวัตถุ)', fn: async () => {
    for (;;) {
      const h = await getEnt('แตะวัตถุ หรือลากกรอบคลุมหลายชิ้น บนเลเยอร์ที่จะปิด (Enter จบ)', { filter: visible, multi: true }); if (!h) break;
      const lays = [...new Set(entsOf(h, visible).map(e => e.layer))], off = lays.filter(l => l !== S.cur);
      if (lays.includes(S.cur)) log(`ข้ามเลเยอร์ปัจจุบัน "${S.cur}" (ปิดไม่ได้ — เปลี่ยนเลเยอร์ปัจจุบันก่อน)`, 'e');
      if (!off.length) continue; layPush(); off.forEach(l => S.layers[l].on = false); sel.clear(); changed(); log(`ปิดเลเยอร์ ${off.join(', ')}`);
    }
  } },
  LAYISO: { th: 'แยกเลเยอร์ (ปิดเลเยอร์อื่น)', sel: true, fn: async () => {
    const L = await getSel('เลือกวัตถุบนเลเยอร์ที่ต้องการเก็บไว้'); if (!L.length) return;
    const keep = new Set(L.map(e => e.layer)); layPush();
    for (const [k, v] of Object.entries(S.layers)) v.on = keep.has(k);
    if (!keep.has(S.cur)) S.cur = [...keep][0]; changed(); log(`แสดงเฉพาะ ${[...keep].join(', ')} (ใช้ "เลเยอร์ก่อนหน้า" เพื่อคืนค่า)`, 'r');
  } },
  LAYP: { th: 'เลเยอร์ก่อนหน้า', instant: true, fn: () => {
    const st = LP.pop(); if (!st) return log('ไม่มีสถานะเลเยอร์ก่อนหน้า');
    for (const [k, on] of Object.entries(st)) if (S.layers[k]) S.layers[k].on = on; changed(); log('คืนสถานะเลเยอร์ก่อนหน้าแล้ว');
  } },
  LAYON: { th: 'เปิดเลเยอร์ทั้งหมด', instant: true, fn: () => { layPush(); Object.values(S.layers).forEach(v => v.on = true); changed(); log('เปิดเลเยอร์ทั้งหมด'); } },
  LAYMCUR: { th: 'ตั้งเลเยอร์ปัจจุบันจากวัตถุ', fn: async () => {
    const h = await getEnt('แตะวัตถุ', { filter: visible }); if (!h) return; S.cur = h.e.layer; changed(); log(`เลเยอร์ปัจจุบัน: ${S.cur}`, 'r');
  } },
  LAYLOCK: { th: 'ล็อกเลเยอร์ (แตะวัตถุ)', fn: async () => {
    for (;;) {
      const h = await getEnt('แตะวัตถุ หรือลากกรอบคลุมหลายชิ้น บนเลเยอร์ที่จะล็อก/ปลดล็อก (Enter จบ)', { filter: visible, multi: true }); if (!h) break;
      const lays = [...new Set(entsOf(h, visible).map(e => e.layer))]; if (!lays.length) continue;
      const lock = !S.layers[lays[0]].lock; lays.forEach(l => S.layers[l].lock = lock); sel.clear(); changed(); log(`${lock ? 'ล็อก' : 'ปลดล็อก'}เลเยอร์ ${lays.join(', ')}`);
    }
  } },

  // ---------- สี ----------
  COLOR: { th: 'สี', instant: true, fn: () => colorDialog() },

  // ---------- เครื่องมือ ----------
  FIND: { th: 'ค้นหาข้อความ', instant: true, fn: () => findDialog() },
  STATS: { th: 'สถิติแบบ', instant: true, fn: () => statsDialog() },
  VIEWS: { th: 'บุ๊กมาร์กมุมมอง', instant: true, fn: () => viewsDialog() },
  IMAGE: { th: 'วางทับรูปภาพ', fn: async () => {
    const f = await pickFile('image/*'); if (!f) return;
    const url = await shrinkImage(f), im = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
    const key = 'im' + Date.now().toString(36); S.imgs[key] = url; imgCache.set(key, im);
    const ar = im.naturalHeight / im.naturalWidth;
    const a = await getPoint(`มุมซ้ายล่างของรูป (${im.naturalWidth}×${im.naturalHeight} px)`); if (!a) { delete S.imgs[key]; return; }
    const W0 = Math.max(pm(100), 1e-3);
    const mk = q => { const w = typeof q === 'number' ? q : Geo.dist(a, q), rot = typeof q === 'number' ? 0 : Geo.ang(a, q); return { type: 'image', x: a.x, y: a.y, w: w || W0, h: (w || W0) * ar, rot, key, alpha: 1 }; };
    let w = await getNum(`ความกว้างรูป (${UNIT()}) หรือคลิกมุมขวาล่าง <${fmt(W0)}>`, { base: a, def: W0, allowPt: true, preview: q => [mk(q)] }); if (w === null) { delete S.imgs[key]; return; }
    mark(); addEnt(mk(w)); log('วางรูปแล้ว — ใช้ AL (จัดแนว) ปรับตำแหน่งให้ตรงจุดควบคุม 2 จุดได้, ปรับความจางในคุณสมบัติ', 'r');
  } },
  IMGALPHA: { th: 'ความจางรูปภาพ', sel: true, fn: async () => {
    const L = (await getSel('เลือกรูปภาพ')).filter(e => e.type === 'image'); if (!L.length) return log('ไม่ได้เลือกรูปภาพ', 'e');
    const v = await getNum('ความทึบ 0.1–1 <0.6>', { def: 0.6 }); if (v === null) return; mark(); L.forEach(e => e.alpha = Math.max(0.05, Math.min(1, v)));
  } }
});
Object.assign(ALIAS, { EL: 'ELLIPSE', SK: 'SKETCH', LE: 'LEADER', REVC: 'REVCLOUD', DIV: 'DIVIDE', H: 'HATCH', BH: 'HATCH', F: 'FILLET', CHA: 'CHAMFER',
  DLI: 'DIMLINEAR', DAN: 'DIMANGULAR', DRA: 'DIMRADIUS', DDI: 'DIMDIAMETER', DAR: 'DIMARC', DAL: 'DIMALIGNED', ME: 'MEASURE', MEA: 'MEASURE',
  LAYOFF: 'LAYOFF', LAYISO: 'LAYISO', COL: 'COLOR', FI: 'FIND', IM: 'IMAGE', BM: 'VIEWS' });

// ---------- Fillet / Chamfer ----------
const isLinePl = e => e.type === 'line' || (e.type === 'pline' && !e.solid && e.pts.length >= 2);
// ช่วงของโพลีไลน์ที่ใกล้จุดแตะที่สุด
function plSegAt(e, p) {
  const P = e.pts, n = e.closed ? P.length : P.length - 1; let bi = 0, bd = Infinity;
  for (let i = 0; i < n; i++) { const d = Geo.nearSeg(p, P[i], P[(i + 1) % P.length]).d; if (d < bd) { bd = d; bi = i; } }
  return bi;
}
// แทนมุมที่จุด Q (ระหว่าง P กับ R) ด้วยส่วนโค้ง/เส้นเฉียง → {pts, tA, tB} หรือข้อความผิดพลาด
function cornerPts(P, Q, R, fillet, d1, d2) {
  const LA = Geo.dist(P, Q), LB = Geo.dist(R, Q); if (LA < 1e-12 || LB < 1e-12) return 'ช่วงยาวศูนย์';
  const uA = V.unit(V.sub(P, Q)), uB = V.unit(V.sub(R, Q)), th = Math.acos(Math.max(-1, Math.min(1, V.dot(uA, uB))));
  if (th < 1e-6 || Math.abs(th - Math.PI) < 1e-6) return 'แนวเดียวกัน';
  if (fillet) {
    const r = d1 || 0; if (!r) return { pts: [Q], tA: 0, tB: 0 };
    const t = r / Math.tan(th / 2), TA = V.add(Q, V.mul(uA, t)), TB = V.add(Q, V.mul(uB, t)), C = V.add(Q, V.mul(V.unit(V.add(uA, uB)), r / Math.sin(th / 2)));
    const s1 = Math.atan2(TA.y - C.y, TA.x - C.x); let d = Geo.normA(Math.atan2(TB.y - C.y, TB.x - C.x) - s1); if (d > Math.PI) d -= 2 * Math.PI;
    const n = Math.max(4, Math.ceil(Math.abs(d) / (2 * Math.PI / 180)));
    const pts = Array.from({ length: n + 1 }, (_, k) => k === 0 ? TA : k === n ? TB : { x: C.x + r * Math.cos(s1 + d * k / n), y: C.y + r * Math.sin(s1 + d * k / n) });
    return { pts, tA: t, tB: t };
  }
  if (!d1 && !d2) return { pts: [Q], tA: 0, tB: 0 };
  return { pts: [V.add(Q, V.mul(uA, d1)), V.add(Q, V.mul(uB, d2))], tA: d1, tB: d2 };
}
const clean = pts => pts.filter((q, i) => i === 0 || Geo.dist(q, pts[i - 1]) > 1e-9);
// มุมเดียวในโพลีไลน์เดียวกัน (ช่วง i กับ j ติดกัน)
function plCorner(e, i, j, fillet, d1, d2) {
  const P = e.pts, N = P.length, nS = e.closed ? N : N - 1;
  let v, first;   // v = จุดยอดร่วม
  if (j === (i + 1) % nS && (e.closed || j === i + 1)) { v = (i + 1) % N; first = 'A'; }
  else if (i === (j + 1) % nS && (e.closed || i === j + 1)) { v = (j + 1) % N; first = 'B'; }
  else return 'เลือกสองช่วงที่ต่อกันของโพลีไลน์ (หรือใช้ ทั้งเส้น(P))';
  const prev = P[(v - 1 + N) % N], next = P[(v + 1) % N];
  // ระยะเส้นที่ 1 ใช้กับช่วงที่แตะก่อน
  const r = cornerPts(prev, P[v], next, fillet, first === 'A' ? d1 : d2, first === 'A' ? d2 : d1);
  if (typeof r === 'string') return r === 'แนวเดียวกัน' ? 'สองช่วงอยู่แนวเดียวกัน' : r;
  if (r.pts.length === 1) return null;
  if (r.tA > Geo.dist(prev, P[v]) + 1e-9 || r.tB > Geo.dist(next, P[v]) + 1e-9) return fillet ? 'รัศมีใหญ่เกินความยาวช่วง' : 'ระยะใหญ่เกินความยาวช่วง';
  mark(); e.pts = clean([...P.slice(0, v), ...r.pts, ...P.slice(v + 1)]); touch(e); return null;
}
// ทุกมุมของโพลีไลน์
function plAll(e, fillet, d1, d2) {
  const P = e.pts.slice(); if (e.closed && P.length > 3 && Geo.dist(P[0], P[P.length - 1]) < 1e-9) P.pop();
  const N = P.length, res = []; let done = 0, skip = 0;
  for (let v = 0; v < N; v++) {
    if (!e.closed && (v === 0 || v === N - 1)) { res.push(null); continue; }
    const r = cornerPts(P[(v - 1 + N) % N], P[v], P[(v + 1) % N], fillet, d1, d2); res.push(typeof r === 'string' || r.pts.length === 1 ? null : r);
  }
  // ตรวจความยาวช่วง: ระยะที่กินจากสองปลายต้องไม่เกินความยาวช่วง
  for (let pass = 0; pass < 2; pass++) for (let v = 0; v < N; v++) {
    const r = res[v]; if (!r) continue; const nv = (v + 1) % N, pv = (v - 1 + N) % N;
    const okA = r.tA + (res[pv] ? res[pv].tB : 0) <= Geo.dist(P[pv], P[v]) + 1e-9, okB = r.tB + (res[nv] ? res[nv].tA : 0) <= Geo.dist(P[v], P[nv]) + 1e-9;
    if (!okA || !okB) { res[v] = null; skip++; }
  }
  const out = []; for (let v = 0; v < N; v++) { if (res[v]) { out.push(...res[v].pts); done++; } else out.push(P[v]); }
  if (!done) return { done, skip };
  mark(); e.pts = clean(out); touch(e); return { done, skip };
}
// ช่วงที่แตะ → ตัวจัดการปลายเส้น (เส้นตรง หรือช่วงปลายของโพลีไลน์เปิด)
function segHandle(h) {
  const e = h.e;
  if (e.type === 'line') return { a1: { x: e.x1, y: e.y1 }, a2: { x: e.x2, y: e.y2 }, set: (end, T) => { if (end === 1) { e.x1 = T.x; e.y1 = T.y; } else { e.x2 = T.x; e.y2 = T.y; } }, can: () => true };
  const P = e.pts, i = plSegAt(e, h.p), last = P.length - 2;
  if (e.closed || (i !== 0 && i !== last)) return null;
  return { a1: P[i], a2: P[i + 1], can: end => (end === 1 && i === 0) || (end === 2 && i === last),
    set: (end, T) => { const k = end === 1 ? i : i + 1; P[k] = { ...P[k], x: T.x, y: T.y }; } };
}
async function cornerCmd(kind) {
  const F = kind === 'F';
  for (;;) {
    const st = F ? `รัศมี ${fmt(S.set.filletR)}` : `ระยะ ${fmt(S.set.chamD1)}, ${fmt(S.set.chamD2)}`;
    const h1 = await getEnt(`เลือกเส้น/ช่วงโพลีไลน์ที่ 1 (${st}) หรือ [${F ? 'รัศมี(R)' : 'ระยะ(D)'}/ทั้งเส้น(P)] Enter จบ`, { kw: [[F ? 'R' : 'D', F ? 'รัศมี(R)' : 'ระยะ(D)'], ['P', 'ทั้งโพลีไลน์(P)']], filter: e => editable(e) && isLinePl(e) });
    if (!h1) return;
    if (h1 === 'R') { const r = await getNum(`รัศมี <${fmt(S.set.filletR)}>`, { def: S.set.filletR }); if (r !== null) S.set.filletR = Math.abs(r); continue; }
    if (h1 === 'D') { const a = await getNum(`ระยะเส้นที่ 1 <${fmt(S.set.chamD1)}>`, { def: S.set.chamD1 }); if (a === null) continue; const b = await getNum(`ระยะเส้นที่ 2 <${fmt(a)}>`, { def: a }); if (b === null) continue; S.set.chamD1 = Math.abs(a); S.set.chamD2 = Math.abs(b); continue; }
    if (h1 === 'P') {
      const h = await getEnt(`แตะโพลีไลน์ที่จะทำ${F ? 'มุมโค้ง' : 'มุมเฉียง'}ทุกมุม`, { filter: e => editable(e) && e.type === 'pline' && !e.solid && e.pts.length >= 3 }); if (!h) continue;
      const r = plAll(h.e, F, F ? S.set.filletR : S.set.chamD1, F ? null : S.set.chamD2);
      if (r.done) { Cmd.marked = false; changed(); } log(`ทำ ${r.done} มุม${r.skip ? ` · ข้าม ${r.skip} มุม (ช่วงสั้นเกิน)` : ''}`, r.done ? 'r' : 'e'); continue;
    }
    sel.clear(); sel.add(h1.e); redraw();
    const h2 = await getEnt('เลือกเส้น/ช่วงโพลีไลน์ที่ 2', { filter: e => editable(e) && isLinePl(e) && (e !== h1.e || e.type === 'pline') }); sel.clear(); if (!h2) return;
    let r;
    if (h1.e === h2.e) { const i = plSegAt(h1.e, h1.p), j = plSegAt(h1.e, h2.p); r = i === j ? 'แตะช่วงเดียวกัน — เลือกอีกช่วงที่ต่อกัน' : plCorner(h1.e, i, j, F, F ? S.set.filletR : S.set.chamD1, F ? null : S.set.chamD2); }
    else r = corner(h1, h2, F ? S.set.filletR : S.set.chamD1, F ? null : S.set.chamD2, F);
    if (r) log(r, 'e'); else { Cmd.marked = false; changed(); }
  }
}
function corner(h1, h2, d1, d2, fillet) {
  const A = segHandle(h1), B = segHandle(h2);
  if (!A || !B) return 'ช่วงโพลีไลน์ที่แตะต้องเป็นช่วงปลายของโพลีไลน์เปิด (ถ้าเป็นมุมในโพลีไลน์เดียวกัน ให้แตะทั้งสองช่วงของโพลีไลน์นั้น)';
  const { a1, a2 } = A, { a1: b1, a2: b2 } = B;
  const X = lineX(a1, a2, b1, b2); if (!X) return 'สองเส้นขนานกัน';
  // ปลายที่เก็บไว้ = ด้านที่แตะเลือก
  const keep = (p1, p2, pick) => { const u = V.unit(V.sub(p2, p1)), t = V.dot(V.sub(pick, X), u); return t >= 0 ? (V.dot(V.sub(p2, X), u) >= V.dot(V.sub(p1, X), u) ? 'b' : 'a') : (V.dot(V.sub(p2, X), u) >= V.dot(V.sub(p1, X), u) ? 'a' : 'b'); };
  const kA = keep(a1, a2, h1.p), kB = keep(b1, b2, h2.p);
  const mvA = kA === 'a' ? 2 : 1, mvB = kB === 'a' ? 2 : 1;
  if (!A.can(mvA) || !B.can(mvB)) return 'ตัดได้เฉพาะด้านปลายเปิดของโพลีไลน์ — แตะฝั่งที่ต้องการเก็บไว้';
  const KA = kA === 'a' ? a1 : a2, KB = kB === 'a' ? b1 : b2;
  const uA = V.unit(V.sub(KA, X)), uB = V.unit(V.sub(KB, X)), th = Math.acos(Math.max(-1, Math.min(1, V.dot(uA, uB))));
  if (th < 1e-6 || Math.abs(th - Math.PI) < 1e-6) return 'สองเส้นอยู่แนวเดียวกัน';
  const E1 = h1.e;
  let TA, TB, extra = null;
  if (fillet) {
    const r = d1 || 0, t = r ? r / Math.tan(th / 2) : 0;
    TA = V.add(X, V.mul(uA, t)); TB = V.add(X, V.mul(uB, t));
    if (r) {
      if (t > V.len(V.sub(KA, X)) + 1e-9 || t > V.len(V.sub(KB, X)) + 1e-9) return 'รัศมีใหญ่เกินความยาวเส้น';
      const bis = V.unit(V.add(uA, uB)), C = V.add(X, V.mul(bis, r / Math.sin(th / 2)));
      let s1 = Math.atan2(TA.y - C.y, TA.x - C.x), s2 = Math.atan2(TB.y - C.y, TB.x - C.x); if (Geo.normA(s2 - s1) > Math.PI) [s1, s2] = [s2, s1];
      extra = { type: 'arc', x: C.x, y: C.y, r, a1: s1, a2: s2, layer: E1.layer, color: E1.color };
    }
  } else {
    TA = V.add(X, V.mul(uA, d1)); TB = V.add(X, V.mul(uB, d2));
    if (d1 > V.len(V.sub(KA, X)) + 1e-9 || d2 > V.len(V.sub(KB, X)) + 1e-9) return 'ระยะใหญ่เกินความยาวเส้น';
    if (d1 > 0 || d2 > 0) extra = { type: 'line', x1: TA.x, y1: TA.y, x2: TB.x, y2: TB.y, layer: E1.layer, color: E1.color };
  }
  mark();
  A.set(mvA, TA); B.set(mvB, TB);
  touch(h1.e); touch(h2.e); if (extra) addEnt(extra);
  return null;
}
async function radDim(k) {
  const h = await getEnt('เลือกวงกลม/ส่วนโค้ง', { filter: e => e.type === 'arc' || e.type === 'circle' }); if (!h) return; const C = h.e, c = { x: C.x, y: C.y };
  const mk = q => { const a = Math.atan2(q.y - c.y, q.x - c.x); return { type: 'dim2', k, P: [c, { x: c.x + C.r * Math.cos(a), y: c.y + C.r * Math.sin(a) }], h: dimH(), layer: curLayerEnsure('DIM', '#00ff00') }; };
  const q = await getPoint('ตำแหน่ง/ทิศของเส้นบอก', { base: c, rubber: false, preview: q => [mk(q)] }); if (!q) return;
  mark(); addEnt(mk(q));
}
const LP = []; function layPush() { const st = {}; for (const [k, v] of Object.entries(S.layers)) st[k] = v.on; LP.push(st); if (LP.length > 20) LP.shift(); }

// ---------- ร่างมือ (SKETCH): เก็บตำแหน่งเคอร์เซอร์ระหว่างลาก ----------
const Sk = {
  on: false, cur: [], n: 0,
  finish() { if (this.cur.length > 1) { mark(); addEnt({ type: 'pline', pts: this.cur.slice(), closed: false }); this.n++; Cmd.marked = false; changed(); } this.cur = []; }
};
cv.addEventListener('pointermove', ev => {
  if (!Sk.on || Cmd.active !== 'SKETCH') return;
  const down = ev.pointerType === 'mouse' ? (ev.buttons & 1) : (gest && (gest.mode === 'tc' || gest.mode === 'none'));
  if (!down) return;
  const w = s2w(cursorS), last = Sk.cur[Sk.cur.length - 1];
  if (!last || Math.hypot((w.x - last.x) * view.k, (w.y - last.y) * view.k) > 3) { Sk.cur.push(w); redraw(); }
});
['pointerup', 'pointercancel'].forEach(t => cv.addEventListener(t, () => { if (Sk.on && Cmd.active === 'SKETCH') Sk.finish(); }));

// ---------- ไฟล์รูป ----------
function pickFile(accept) {
  return new Promise(res => { const i = document.createElement('input'); i.type = 'file'; i.accept = accept; i.onchange = () => res(i.files[0] || null); i.click(); setTimeout(() => window.addEventListener('focus', () => setTimeout(() => res(i.files[0] || null), 800), { once: true }), 100); });
}
async function shrinkImage(f, max = 3000) {
  const url = await new Promise(r => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.readAsDataURL(f); });
  const im = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
  const k = Math.min(1, max / Math.max(im.naturalWidth, im.naturalHeight));
  if (k >= 1 && f.size < 2.5e6) return url;
  const c = document.createElement('canvas'); c.width = Math.round(im.naturalWidth * k); c.height = Math.round(im.naturalHeight * k);
  c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); return c.toDataURL('image/jpeg', 0.85);
}

// ---------- หน้าต่างสี ----------
async function colorDialog() {
  const tgt = [...sel];
  const row1 = [1, 2, 3, 4, 5, 6, 7, 11, 51, 91, 131, 171, 211, 9], row2 = [12, 52, 92, 132, 172, 212, 8, 14, 54, 94, 134, 174, 214, 250];
  const cur = tgt.length ? (tgt[0].color || 'BYLAYER') : (S.curColor || 'BYLAYER');
  const dot = i => `<button class="cdot" data-aci="${i}" title="สี ${i}" style="background:${ACI_HEX(i)}"></button>`;
  const html = `<p class="muted">${tgt.length ? `เปลี่ยนสีวัตถุที่เลือก ${tgt.length} ชิ้น` : 'ตั้งสีปัจจุบัน (ใช้กับวัตถุที่วาดใหม่)'}</p>
    <div class="cgrid">${row1.map(dot).join('')}</div><div class="cgrid">${row2.map(dot).join('')}</div>
    <div class="row" style="margin-top:10px;gap:8px;align-items:center"><button id="cByL">ByLayer</button><span>เลขสี</span><input id="cAci" type="number" min="1" max="255" style="width:70px" placeholder="1-255"><input id="cHex" type="color" value="${cur.startsWith('#') ? cur : '#ffffff'}"><span id="cPrev" class="cprev"></span></div>`;
  let val = cur;
  const pr = UI.modal('การตั้งค่าสี', html, [{ label: 'ยกเลิก', value: null }, { label: 'ตกลง', cls: 'pri', value: 'ok' }]);
  const show = () => { $('#cPrev').textContent = val === 'BYLAYER' ? 'ByLayer' : val; $('#cPrev').style.background = val === 'BYLAYER' ? 'transparent' : val; $('#modalBody').querySelectorAll('.cdot').forEach(b => b.classList.toggle('on', ACI_HEX(+b.dataset.aci).toLowerCase() === String(val).toLowerCase())); };
  $('#modalBody').querySelectorAll('.cdot').forEach(b => b.onclick = () => { val = ACI_HEX(+b.dataset.aci); $('#cAci').value = b.dataset.aci; show(); });
  $('#cByL').onclick = () => { val = 'BYLAYER'; show(); };
  $('#cAci').oninput = () => { const i = +$('#cAci').value; if (i >= 1 && i <= 255) { val = ACI_HEX(i); show(); } };
  $('#cHex').oninput = () => { val = $('#cHex').value; show(); };
  show();
  if (await pr !== 'ok') return;
  if (tgt.length) { pushUndo(); tgt.forEach(e => { if (val === 'BYLAYER') delete e.color; else e.color = val; }); changed(); log(`เปลี่ยนสี ${tgt.length} วัตถุ → ${val === 'BYLAYER' ? 'ByLayer' : val}`); }
  else { S.curColor = val === 'BYLAYER' ? null : val; log(`สีปัจจุบัน: ${S.curColor || 'ByLayer'}`); }
  menuSync();
}

// ---------- ค้นหาข้อความ ----------
async function findDialog() {
  const pr = UI.modal('ค้นหาข้อความ', `<div class="row"><input id="fdQ" placeholder="คำที่ค้นหา เช่น C1, P12, F2A" style="flex:1"><button id="fdGo" class="pri">ค้นหา</button></div>
    <div class="row" style="margin-top:6px"><input id="fdR" placeholder="แทนที่ด้วย (ถ้าต้องการ)" style="flex:1"><button id="fdRep">แทนที่ทั้งหมด</button></div><div id="fdRes" style="margin-top:8px"></div>`, [{ label: 'ปิด', value: 0 }]);
  const hits = () => { const q = $('#fdQ').value.trim().toLowerCase(); if (!q) return []; return S.ents.filter(e => (e.type === 'text' && String(e.s).toLowerCase().includes(q)) || (e.type === 'point' && (String(e.pn).toLowerCase() === q || String(e.d || '').toLowerCase().includes(q)))); };
  const go = () => {
    const H = hits(); const box = $('#fdRes');
    box.innerHTML = H.length ? `<div class="muted">พบ ${H.length} รายการ (แตะเพื่อซูมไปดู)</div>` + H.slice(0, 300).map((e, i) => `<button class="fdItem" data-i="${i}">${UI.esc(e.type === 'point' ? 'จุด ' + e.pn + ' ' + (e.d || '') : String(e.s).replace(/\n/g, ' / '))} <span class="muted">· ${UI.esc(e.layer)}</span></button>`).join('') : '<div class="muted">ไม่พบ</div>';
    box.querySelectorAll('.fdItem').forEach(b => b.onclick = () => { const e = H[+b.dataset.i], bx = bb(e), pad = Math.max(bx[2] - bx[0], bx[3] - bx[1], pm(20)); zoomBox([bx[0] - pad, bx[1] - pad, bx[2] + pad, bx[3] + pad]); sel.clear(); sel.add(e); uiSync(); UI.closeModal(0); redraw(); });
  };
  $('#fdGo').onclick = go; $('#fdQ').addEventListener('keydown', ev => { if (ev.key === 'Enter') go(); }); setTimeout(() => $('#fdQ') && $('#fdQ').focus(), 50);
  $('#fdRep').onclick = () => { const q = $('#fdQ').value.trim(); if (!q) return; const H = hits().filter(e => e.type === 'text'); if (!H.length) return; pushUndo(); const re = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi'); H.forEach(e => { e.s = String(e.s).replace(re, $('#fdR').value); touch(e); }); changed(); toast(`แทนที่ ${H.length} ข้อความ`); go(); };
  await pr;
}
// ---------- สถิติ ----------
async function statsDialog() {
  const byT = {}, byL = {}, lenL = {}, txt = {};
  for (const e of S.ents) { byT[e.type] = (byT[e.type] || 0) + 1; byL[e.layer] = (byL[e.layer] || 0) + 1; const l = lenOf(e); if (l) lenL[e.layer] = (lenL[e.layer] || 0) + l; if (e.type === 'text' && String(e.s).length <= 12) txt[e.s] = (txt[e.s] || 0) + 1; }
  const tn = { line: 'เส้น', pline: 'โพลีไลน์', circle: 'วงกลม', arc: 'ส่วนโค้ง', point: 'จุดพิกัด', text: 'ข้อความ', dim: 'บอกระยะ', dim2: 'บอกขนาด', hatch: 'แรเงา', image: 'รูปภาพ' };
  const topT = Object.entries(txt).filter(([, n]) => n > 1).sort((a, b) => b[1] - a[1]).slice(0, 40);
  await UI.modal('สถิติแบบ', `<p>วัตถุทั้งหมด ${S.ents.length.toLocaleString()} · เลเยอร์ ${Object.keys(S.layers).length}</p>
    <h4>ตามชนิด</h4>${Survey.table(['ชนิด', 'จำนวน'], Object.entries(byT).map(([k, n]) => [tn[k] || k, n]))}
    <h4>ตามเลเยอร์</h4>${Survey.table(['เลเยอร์', 'จำนวน', `ความยาวเส้นรวม (${UNIT()})`], Object.entries(byL).map(([k, n]) => [k, n, lenL[k] ? fmtM(lenL[k]) : '']))}
    ${topT.length ? `<h4>ป้ายที่ซ้ำกัน (นับบล็อก เช่น เสาเข็ม/ฐานราก)</h4>${Survey.table(['ข้อความ', 'จำนวน'], topT)}` : ''}`, [{ label: 'ปิด' }]);
}
// ---------- บุ๊กมาร์กมุมมอง ----------
async function viewsDialog() {
  const render = () => {
    const L = S.views || [];
    $('#vwList').innerHTML = L.length ? L.map((v, i) => `<div class="row" style="margin:4px 0"><button class="vwGo" data-i="${i}" style="flex:1;text-align:left">📌 ${UI.esc(v.name)}</button><button class="vwDel danger" data-i="${i}">ลบ</button></div>`).join('') : '<div class="muted">ยังไม่มีบุ๊กมาร์ก</div>';
    $('#vwList').querySelectorAll('.vwGo').forEach(b => b.onclick = () => { const v = S.views[+b.dataset.i]; view.x = v.x; view.y = v.y; view.k = v.k; redraw(); UI.closeModal(0); });
    $('#vwList').querySelectorAll('.vwDel').forEach(b => b.onclick = () => { S.views.splice(+b.dataset.i, 1); IO.scheduleSave(); render(); });
  };
  const pr = UI.modal('บุ๊กมาร์กมุมมอง', `<div class="row"><input id="vwName" placeholder="ชื่อ เช่น ฐานราก F1, หมุด BM1" style="flex:1"><button id="vwAdd" class="pri">บันทึกมุมมองนี้</button></div><div id="vwList" style="margin-top:8px"></div>`, [{ label: 'ปิด', value: 0 }]);
  $('#vwAdd').onclick = () => { if (!S.views) S.views = []; S.views.push({ name: $('#vwName').value.trim() || `มุมมอง ${S.views.length + 1}`, x: view.x, y: view.y, k: view.k }); $('#vwName').value = ''; IO.scheduleSave(); render(); };
  render(); await pr;
}

// ======================= ขนาดตัวอักษร =======================
const decOpt = d => [0, 1, 2, 3, 4, 5, 6].map(i => `<option value="${i}" ${+d === i ? 'selected' : ''}>${i} ตำแหน่ง (${(1234.5678912).toFixed(i)})</option>`).join('');
async function textSizeDialog() {
  const s = S.set, u1 = pm(1), mmOf = h => +(h / u1).toFixed(2), lblMM = s.lbl.h > 0 ? mmOf(+s.lbl.h) : 2.0;
  const pxOpt = [0, 10, 12, 15, 18, 22, 28, 36].map(v => `<option value="${v}" ${(s.ptPx || 0) === v ? 'selected' : ''}>${v ? v + ' px' : 'อัตโนมัติ (15)'}</option>`).join('');
  const html = `<p class="muted">ขนาดเป็น <b>มม. บนกระดาษ</b> ที่มาตราส่วน 1:${s.scale} (1 มม. = ${fmt(u1)} ${UNIT()} ในแบบ) — ถ้าอยากให้ตัวหนังสือใหญ่ขึ้นทั้งแบบ เปลี่ยนมาตราส่วนก็ได้</p>
    <div class="frm">
      <label>เลขจุด / ระดับ (มม.)</label><input id="tsPt" type="number" step="0.1" min="0.1" value="${s.txtMM}">
      <label>เลขจุดบนจอสูงสุด</label><select id="tsPx">${pxOpt}</select>
      <label>ข้อความใหม่ (มม.)</label><input id="tsTx" type="number" step="0.1" min="0.1" value="${s.lastTH ? mmOf(s.lastTH) : (s.textMM || 2.5)}">
      <label>ตัวเลขบอกระยะ (มม.)</label><input id="tsDm" type="number" step="0.1" min="0.1" value="${s.dimMM || s.txtMM}">
      <label>ป้ายพิกัด N/E/EL (มม.)</label><input id="tsLb" type="number" step="0.1" min="0.1" value="${lblMM}">
    </div>
    <h4>ทศนิยมการแสดงผล</h4>
    <div class="frm">
      <label>พิกัด / ระดับ / การวัด</label><select id="tsDc">${decOpt(s.dec)}</select>
      <label>ตัวเลขบอกระยะ</label><select id="tsDd">${decOpt(s.dimDec ?? 2)}</select>
      <label>ป้ายพิกัด N/E/EL</label><select id="tsDl">${decOpt(+s.lbl.dec)}</select>
    </div>
    <h4>ปรับของที่มีอยู่แล้วด้วย</h4>
    <div class="row" style="flex-wrap:wrap;gap:10px"><label><input type="checkbox" id="tsAT"> ข้อความ</label><label><input type="checkbox" id="tsAD" checked> ตัวเลขบอกระยะ</label><label><input type="checkbox" id="tsAL" checked> ป้ายพิกัด</label></div>
    ${sel.size ? `<div class="row" style="margin-top:6px"><label><input type="checkbox" id="tsSel" checked> เฉพาะที่เลือกไว้ (${sel.size} ชิ้น)</label></div>` : ''}
    <div class="row" style="margin-top:8px;gap:6px">ปรับเร็ว: <button data-f="0.5">×0.5</button><button data-f="0.8">×0.8</button><button data-f="1.25">×1.25</button><button data-f="1.5">×1.5</button><button data-f="2">×2</button></div>`;
  const pr = UI.modal('ขนาดตัวอักษร / ทศนิยม', html, [{ label: 'ยกเลิก', value: 0 }, { label: 'ตกลง', cls: 'pri', value: 1 }]);
  $('#modalBody').querySelectorAll('[data-f]').forEach(b => b.onclick = () => ['#tsPt', '#tsTx', '#tsDm', '#tsLb'].forEach(id => { const el = $(id); el.value = +(+el.value * +b.dataset.f).toFixed(2); }));
  const v = id => { const x = +$(id).value; return isFinite(x) && x > 0 ? x : null; };
  let R = null;
  const grab = () => { R = { pt: v('#tsPt'), px: +$('#tsPx').value, tx: v('#tsTx'), dm: v('#tsDm'), lb: v('#tsLb'), aT: $('#tsAT').checked, aD: $('#tsAD').checked, aL: $('#tsAL').checked, only: !!($('#tsSel') && $('#tsSel').checked), dc: +$('#tsDc').value, dd: +$('#tsDd').value, dl: +$('#tsDl').value }; };
  $('#modalBtns').lastChild.addEventListener('click', grab, true);
  if (await pr !== 1 || !R) return;
  const lblDecCh = +s.lbl.dec !== R.dl; s.dec = R.dc; s.dimDec = R.dd; s.lbl.dec = R.dl;
  if (R.pt) s.txtMM = R.pt; s.ptPx = R.px; if (R.tx) { s.textMM = R.tx; s.lastTH = 0; } if (R.dm) s.dimMM = R.dm; if (R.lb) s.lbl.h = pm(R.lb);
  const L = R.only ? [...sel] : S.ents, isLbl = e => e.layer === Survey.LBL_LAYER || e.grp;
  let nT = 0, nD = 0;
  if (R.aT || R.aD || R.aL || lblDecCh) {
    pushUndo(); const m0 = Cmd.marked; Cmd.marked = true;
    for (const e of L) {
      if (R.aT && e.type === 'text' && !isLbl(e) && R.tx) { e.h = pm(R.tx); touch(e); nT++; }
      if (R.aD && (e.type === 'dim' || e.type === 'dim2') && R.dm) { e.h = dimH(); touch(e); nD++; }
    }
    if (((R.aL && R.lb) || lblDecCh) && S.ents.some(isLbl)) Survey.restyleAll();
    Cmd.marked = m0;
  }
  S.ents.forEach(touch); changed(); menuSync();
  log(`ตั้งขนาดตัวอักษรแล้ว${nT ? ` · ปรับข้อความ ${nT}` : ''}${nD ? ` · ปรับบอกระยะ ${nD}` : ''}`, 'r');
}

// ======================= ส่งออกพิกัดจากโพลีไลน์ =======================
const PLCSV_FMT = ['PNEZ', 'PENZ', 'PNE', 'PEN', 'NEZ', 'ENZ', 'NE', 'EN', 'PNEZD', 'PENZD'];
function plcsvRows(L, o) {
  const tol = S.set.units === 'mm' ? 0.5 : 0.0005, g = new Map(), key = (x, y) => Math.round(x / tol / 4) + ',' + Math.round(y / tol / 4);
  for (const e of S.ents) if (e.type === 'point' && e.z !== '' && e.z != null && isFinite(e.z)) { const k = key(e.x, e.y); if (!g.has(k)) g.set(k, []); g.get(k).push(e); }
  const zAt = p => { if (p.z != null && p.z !== '' && isFinite(p.z)) return +p.z; const bx = Math.round(p.x / tol / 4), by = Math.round(p.y / tol / 4);
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const e of g.get((bx + i) + ',' + (by + j)) || []) if (Math.abs(e.x - p.x) <= tol && Math.abs(e.y - p.y) <= tol) return +e.z; return null; };
  const f = o.toM && S.set.units === 'mm' ? 0.001 : 1, rows = []; let n = o.start, prev = null;
  for (const it of L) {
    const P = it.pts.slice(); if (it.closed && o.closeRep) P.push(P[0]);
    for (const p of P) {
      if (o.dedup && prev && Math.abs(prev.x - p.x) < 1e-9 && Math.abs(prev.y - p.y) < 1e-9) continue; prev = p;
      const z = zAt(p), zs = z !== null ? (z * (o.toM && S.set.units === 'mm' && Math.abs(z) > 1000 ? 0.001 : 1)).toFixed(o.dec) : o.zFill;
      const val = { P: o.prefix + n, N: (p.y * f).toFixed(o.dec), E: (p.x * f).toFixed(o.dec), Z: zs, D: it.e.layer };
      rows.push([...o.fmt].map(c => val[c])); n++;
    }
  }
  return rows;
}
async function plcsvDialog(L) {
  const s = S.set, mm = s.units === 'mm', st = s.plcsv || {};
  const html = `<div class="frm">
      <label>รูปแบบ</label><select id="pcF">${PLCSV_FMT.map(k => `<option ${k === (st.fmt || 'PNEZ') ? 'selected' : ''}>${k}</option>`).join('')}</select>
      <label>เลขจุดเริ่ม</label><input id="pcS" type="number" value="${st.start ?? 1}">
      <label>คำนำหน้าเลขจุด</label><input id="pcP" value="${UI.esc(st.prefix || '')}" placeholder="เช่น P, BM (ว่างได้)">
      <label>ทศนิยม</label><input id="pcD" type="number" min="0" max="8" value="${st.dec ?? s.dec}">
      <label>Z ที่หาไม่พบ</label><input id="pcZ" value="${UI.esc(st.zFill ?? '')}" placeholder="ว่าง หรือใส่ค่า เช่น 0.000">
      <label>ชื่อไฟล์</label><input id="pcN" value="${UI.esc((S.name || 'พิกัด') + '_โพลีไลน์')}">
    </div>
    <div class="row" style="flex-wrap:wrap;gap:10px;margin-top:6px">
      <label><input type="checkbox" id="pcH" ${st.head ? 'checked' : ''}> แถวหัวตาราง</label>
      <label><input type="checkbox" id="pcDu" ${st.dedup !== false ? 'checked' : ''}> ตัดจุดซ้ำที่เส้นต่อกัน</label>
      <label><input type="checkbox" id="pcC" ${st.closeRep ? 'checked' : ''}> รูปปิด: ใส่จุดแรกซ้ำท้าย</label>
      ${mm ? '<label><input type="checkbox" id="pcM" checked> แปลง มม. → เมตร</label>' : ''}
      <label><input type="checkbox" id="pcPt"> สร้างจุดพิกัดในแบบด้วย</label>
    </div>
    <p class="muted" style="margin:6px 0 2px">Z ใช้ค่าระดับของจุดพิกัดที่อยู่ตรงจุดยอดนั้น · D = ชื่อเลเยอร์</p>
    <div id="pcPrev"></div>`;
  let o = null;
  const read = () => ({ fmt: $('#pcF').value, start: parseInt($('#pcS').value, 10) || 0, prefix: $('#pcP').value.trim(), dec: Math.max(0, Math.min(8, +$('#pcD').value || 0)), zFill: $('#pcZ').value.trim(),
    head: $('#pcH').checked, dedup: $('#pcDu').checked, closeRep: $('#pcC').checked, toM: !!($('#pcM') && $('#pcM').checked), mkPt: $('#pcPt').checked, name: $('#pcN').value.trim() || 'พิกัด' });
  const csv = o => { const rows = plcsvRows(L, o), q = v => /[",\n]/.test(String(v)) ? '"' + String(v).replace(/"/g, '""') + '"' : v; return { rows, text: '\ufeff' + [...(o.head ? [[...o.fmt]] : []), ...rows].map(r => r.map(q).join(',')).join('\r\n') }; };
  const prev = () => { const x = read(), { rows } = csv(x); $('#pcPrev').innerHTML = `<div class="muted">${rows.length} จุด จาก ${L.length} เส้น</div>` + Survey.table([...x.fmt], rows.slice(0, 8)) + (rows.length > 8 ? `<div class="muted">… อีก ${rows.length - 8} แถว</div>` : ''); };
  const pr = UI.modal('ส่งออกพิกัดจากโพลีไลน์ (CSV)', html, [{ label: 'ยกเลิก', value: 0 }, { label: 'คัดลอก', value: 2, onClick: async () => { const x = read(); try { await navigator.clipboard.writeText(csv(x).text.slice(1)); toast('คัดลอกแล้ว'); } catch (e) { toast('คัดลอกไม่ได้ในเครื่องนี้'); } return false; } },
    { label: 'ดาวน์โหลด CSV', cls: 'pri', value: 1, onClick: () => { o = read(); } }]);
  $('#modalBody').querySelectorAll('input,select').forEach(el => { el.oninput = prev; el.onchange = prev; });
  prev();
  if (await pr !== 1 || !o) return;
  S.set.plcsv = { fmt: o.fmt, start: o.start, prefix: o.prefix, dec: o.dec, zFill: o.zFill, head: o.head, dedup: o.dedup, closeRep: o.closeRep }; IO.scheduleSave();
  const { rows, text } = csv(o);
  if (o.mkPt) {
    pushUndo(); const ip = o.fmt.indexOf('P'), iz = o.fmt.indexOf('Z'); let k = 0, prevP = null;
    for (const it of L) { const P = it.pts.slice(); if (it.closed && o.closeRep) P.push(P[0]);
      for (const p of P) { if (o.dedup && prevP && Math.abs(prevP.x - p.x) < 1e-9 && Math.abs(prevP.y - p.y) < 1e-9) continue; prevP = p; const r = rows[k++]; if (it.closed && o.closeRep && p === P[P.length - 1] && P.length > 1) continue;
        const z = iz >= 0 && r[iz] !== '' && isFinite(r[iz]) ? +r[iz] / (o.toM && S.set.units === 'mm' ? 0.001 : 1) : ''; addEnt({ type: 'point', x: p.x, y: p.y, z: iz >= 0 ? (r[iz] === '' ? '' : z) : '', pn: ip >= 0 ? r[ip] : String(o.prefix + (o.start + k - 1)), d: '' }); } }
    changed(); bumpPN();
  }
  await IO.download(o.name.replace(/[\\/:*?"<>|]/g, '_') + '.csv', text, 'text/csv');
  log(`ส่งออก ${rows.length} จุด (${o.fmt}) จาก ${L.length} เส้น`, 'r');
}
Object.assign(COMMANDS, {
  TEXTSIZE: { th: 'ขนาดตัวอักษร / ทศนิยม', instant: true, fn: () => textSizeDialog() },
  PLCSV: { th: 'ส่งออกพิกัดจากโพลีไลน์ (CSV)', fn: async () => {
    const L = [], hl = () => { sel.clear(); L.forEach(o => sel.add(o.e)); redraw(); };
    try {
      for (;;) {
        const n = L.reduce((a, o) => a + o.pts.length, 0);
        const h = await getEnt(`แตะเส้นตามลำดับ (แตะใกล้ปลายที่จะเป็นจุดเริ่ม) — ได้ ${L.length} เส้น ${n} จุด · Enter = ส่งออก`, { kw: L.length ? [['R', 'กลับทิศเส้นล่าสุด(R)'], ['U', 'ยกเลิกเส้นล่าสุด(U)']] : [], filter: e => visible(e) && (e.type === 'line' || (e.type === 'pline' && !e.solid && e.pts.length >= 2)) });
        if (!h) break;
        if (h === 'R') { const o = L[L.length - 1]; o.pts.reverse(); if (o.closed) o.pts.unshift(o.pts.pop()); log(`กลับทิศแล้ว — เริ่มที่ E ${fmt(o.pts[0].x)} N ${fmt(o.pts[0].y)}`); continue; }
        if (h === 'U') { L.pop(); hl(); continue; }
        if (L.some(o => o.e === h.e)) { log('เลือกเส้นนี้ไปแล้ว', 'e'); continue; }
        const e = h.e, closed = e.type === 'pline' && !!e.closed;
        let pts = e.type === 'line' ? [{ x: e.x1, y: e.y1 }, { x: e.x2, y: e.y2 }] : e.pts.map(p => ({ ...p }));
        if (closed && pts.length > 2 && Geo.dist(pts[0], pts[pts.length - 1]) < 1e-9) pts.pop();
        if (closed) { let k = 0; pts.forEach((p, i) => { if (Geo.dist(p, h.p) < Geo.dist(pts[k], h.p)) k = i; }); pts = [...pts.slice(k), ...pts.slice(0, k)]; }
        else if (Geo.dist(h.p, pts[pts.length - 1]) < Geo.dist(h.p, pts[0])) pts.reverse();
        L.push({ e, pts, closed }); hl();
      }
    } finally { sel.clear(); redraw(); }
    if (!L.length) return;
    await plcsvDialog(L);
  } }
});
Object.assign(ALIAS, { TS: 'TEXTSIZE', DEC: 'TEXTSIZE', UNITS: 'TEXTSIZE', PLC: 'PLCSV', PLEX: 'PLCSV' });

// ======================= ไอคอน + เมนู =======================
Object.assign(ICONS, {
  ELLIPSE: '<ellipse cx="12" cy="12" rx="9" ry="5.5"/>',
  SKETCH: '<path d="M3 17c3-6 5 2 8-3s4-6 7-2 2 6 3 5"/>',
  LEADER: '<path d="M4 20l8-8h8"/><path d="M4 20l1-4 3 3z" fill="currentColor"/><path d="M13 8h7M13 5h5"/>',
  REVCLOUD: '<path d="M6 18a3 3 0 0 1 0-6 4 4 0 0 1 7-3 4 4 0 0 1 6 3 3 3 0 0 1 0 6z"/>',
  DIVIDE: '<path d="M3 12h18"/><circle cx="7.5" cy="12" r="1.5" fill="currentColor"/><circle cx="12" cy="12" r="1.5" fill="currentColor"/><circle cx="16.5" cy="12" r="1.5" fill="currentColor"/>',
  HATCH: '<rect x="4" y="4" width="16" height="16"/><path d="M4 12l8-8M4 20L20 4M12 20l8-8"/>',
  FILLET: '<path d="M4 20V12a8 8 0 0 1 8-8h8"/><path d="M4 4h4M4 4v4" stroke-dasharray="2 2"/>',
  CHAMFER: '<path d="M4 20v-9l7-7h9"/><path d="M4 4h4M4 4v4" stroke-dasharray="2 2"/>',
  DIMLINEAR: '<path d="M4 8v12M20 8v12M4 12h16"/><path d="M3 13l2-2M19 13l2-2"/>',
  DIMANGULAR: '<path d="M4 20h16M4 20l10-14"/><path d="M12 20a8 8 0 0 0-3.3-6.5"/>',
  DIMRADIUS: '<circle cx="12" cy="12" r="8"/><path d="M12 12l6-5"/><path d="M18 7l-3 .5 1.5 2z" fill="currentColor"/>',
  DIMDIAMETER: '<circle cx="12" cy="12" r="8"/><path d="M6.3 17.7L17.7 6.3"/>',
  DIMARC: '<path d="M4 18a10 10 0 0 1 16 0"/><path d="M6 13a8 8 0 0 1 12 0" stroke-dasharray="2 2"/>',
  MEASURE: '<path d="M3 17l5-6 5 4 8-9"/><circle cx="3" cy="17" r="1.3"/><circle cx="8" cy="11" r="1.3"/><circle cx="13" cy="15" r="1.3"/><circle cx="21" cy="6" r="1.3"/>',
  MBATCH: '<path d="M4 6h10M4 12h14M4 18h8"/><path d="M18 16l2 2 2-2M20 10v8"/>',
  MANGLE: '<path d="M4 20h16M4 20L16 6"/><path d="M10 20a6 6 0 0 0-2-4.5"/>',
  MARC: '<path d="M4 18a9 9 0 0 1 16 0"/><path d="M4 18v2M20 18v2"/>',
  MSCALE: '<path d="M3 15h18M3 11v8M21 11v8"/><text x="8" y="9" font-size="7" fill="currentColor" stroke="none">1:n</text>',
  MUNITS: '<text x="3" y="14" font-size="9" fill="currentColor" stroke="none">0.00</text><path d="M3 18h18"/>',
  MRESULT: '<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 8h8M8 12h8M8 16h5"/>',
  LAYNEW: '<path d="M12 4l9 4-9 4-9-4z"/><path d="M3 12l9 4 9-4"/><path d="M19 15v6M16 18h6"/>',
  LAYER: '<path d="M12 4l9 4-9 4-9-4z"/><path d="M3 12l9 4 9-4M3 16l9 4 9-4"/>',
  LAYOFF: '<path d="M12 4l9 4-9 4-9-4z"/><path d="M3 12l9 4 9-4"/><path d="M4 21L20 3"/>',
  LAYISO: '<path d="M12 4l9 4-9 4-9-4z" fill="currentColor" fill-opacity=".35"/><path d="M3 13l9 4 9-4" stroke-dasharray="2 2"/>',
  LAYP: '<path d="M12 6l9 4-9 4-9-4z"/><path d="M8 4L5 2v4zM5 4h6"/>',
  LAYON: '<path d="M12 4l9 4-9 4-9-4z"/><path d="M3 12l9 4 9-4M3 16l9 4 9-4"/><circle cx="19" cy="5" r="2.5" fill="currentColor"/>',
  LAYMCUR: '<path d="M12 4l9 4-9 4-9-4z"/><path d="M8 17l3 3 6-6"/>',
  LAYLOCK: '<rect x="6" y="11" width="12" height="9" rx="1.5"/><path d="M8.5 11V8a3.5 3.5 0 0 1 7 0v3"/>',
  COLOR: '<circle cx="12" cy="12" r="9"/><circle cx="8" cy="9" r="1.6" fill="currentColor"/><circle cx="12" cy="7" r="1.6" fill="currentColor"/><circle cx="16" cy="9" r="1.6" fill="currentColor"/><circle cx="16" cy="14" r="1.6" fill="currentColor"/>',
  FIND: '<circle cx="10" cy="10" r="6"/><path d="M15 15l6 6"/><path d="M7.5 12l2.5-5 2.5 5M8.3 10.5h3.4"/>',
  STATS: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
  VIEWS: '<path d="M6 3h12v18l-6-4-6 4z"/>',
  TEXTSIZE: '<path d="M3 19l5-14 5 14M5 14h6"/><path d="M15 19l3-8 3 8M16 16h4"/>',
  PLCSV: '<path d="M3 18l5-9 5 5 4-8"/><circle cx="3" cy="18" r="1.5"/><circle cx="8" cy="9" r="1.5"/><circle cx="13" cy="14" r="1.5"/><path d="M16 21h6M19 16v5"/>',
  IMAGE: '<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="8.5" cy="10" r="1.8"/><path d="M21 16l-5-5-8 8"/>',
  IMGALPHA: '<rect x="3" y="5" width="18" height="14" rx="2" stroke-dasharray="3 2"/><path d="M3 19L21 5"/>',
  BOXSEL: '<rect x="3" y="5" width="14" height="11" stroke-dasharray="3 2"/><path d="M13 12l7 3-3 1.2L15.8 19z" fill="currentColor"/>',
  GROUP: '<rect x="3" y="3" width="18" height="18" rx="2" stroke-dasharray="3 2"/><rect x="6" y="7" width="6" height="5"/><circle cx="15.5" cy="15" r="3"/>',
  UNGROUP: '<rect x="3" y="4" width="8" height="7"/><circle cx="16.5" cy="16" r="3.5"/><path d="M14 4h7M17.5 4v0M4 15h5M4 19h5"/>',
  SELECTALL: '<rect x="4" y="4" width="16" height="16" stroke-dasharray="3 2"/><path d="M8 12l3 3 5-6"/>',
  CS: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/>',
  OSNAP: '<rect x="8" y="8" width="8" height="8"/><path d="M12 2v4M12 18v4M2 12h4M18 12h4"/>',
  STRETCH: '<path d="M3 12h11"/><path d="M11 8l4 4-4 4"/><rect x="15" y="4" width="6" height="16" stroke-dasharray="2 2"/>',
  MATCHPROP: '<path d="M4 20l7-7"/><path d="M11 13l3-8 5 5-8 3z"/>',
  UNDO: '<path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/>',
  REDO: '<path d="M15 14l5-5-5-5"/><path d="M20 9H10a6 6 0 0 0 0 12h3"/>',
  POINTS: '<path d="M4 6h16M4 12h16M4 18h16M9 3v18"/>',
  SETTINGS: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M5 19l2-2M17 7l2-2"/>'
});
const CAT_ICONS = {
  'วาด': '<path d="M4 20l4-1 11-11-3-3L5 16z"/><path d="M14 6l3 3"/><path d="M3 22h8"/>',
  'แก้ไข': '<rect x="3" y="5" width="14" height="16" rx="2"/><path d="M11 13l9-9 2 2-9 9h-2z"/>',
  'บอกขนาด': '<path d="M3 6v12M21 6v12M3 12h18"/><path d="M6 9l-3 3 3 3M18 9l3 3-3 3"/>',
  'วัด': '<rect x="2" y="8" width="20" height="8" rx="1"/><path d="M6 8v3M10 8v4M14 8v3M18 8v4"/>',
  'เลเยอร์': '<path d="M12 4l9 4-9 4-9-4z"/><path d="M3 12l9 4 9-4M3 16l9 4 9-4"/>',
  'สี': ICONS.COLOR,
  'งานสนาม': '<circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="2.5" fill="currentColor"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/>',
  'เครื่องมือ': '<rect x="3" y="8" width="18" height="12" rx="2"/><path d="M9 8V5h6v3M3 13h18"/>'
};
TOOLS.length = 0;
TOOLS.push(
  ['วาด', ['LINE', 'เส้น'], ['PLINE', 'โพลีไลน์'], ['CIRCLE', 'วงกลม'], ['ARC', 'อาร์ค'], ['RECTANG', 'สี่เหลี่ยม'], ['ELLIPSE', 'วงรี'], ['POINT', 'จุดพิกัด'], ['TEXT', 'ข้อความ'], ['LEADER', 'Leader'], ['SKETCH', 'วาดมือ'], ['REVCLOUD', 'เส้นเมฆ'], ['DIVIDE', 'แบ่งส่วน'], ['HATCH', 'Hatch']],
  ['แก้ไข', ['BOXSEL', 'ลากเลือก'], ['SELECTALL', 'เลือกทั้งหมด'], ['GROUP', 'รวมกลุ่ม'], ['UNGROUP', 'แยกกลุ่ม'], ['ERASE', 'ลบ'], ['MOVE', 'ย้าย'], ['COPY', 'คัดลอก'], ['ROTATE', 'หมุน'], ['SCALE', 'สเกล'], ['ALIGN', 'AL จัดแนว'], ['MIRROR', 'สะท้อน'], ['OFFSET', 'ออฟเซ็ต'], ['TRIM', 'พรุน/ตัด'], ['EXTEND', 'ขยาย'], ['STRETCH', 'S ยืดด้วยกรอบ'], ['FILLET', 'มุมโค้งมน'], ['CHAMFER', 'มุมเฉียง'], ['JOIN', 'รวมเส้น'], ['EXPLODE', 'ระเบิด'], ['MATCHPROP', 'คัดลอกคุณสมบัติ'], ['UNDO', 'ย้อนกลับ']],
  ['บอกขนาด', ['DIMALIGNED', 'มิติแนวเฉียง'], ['DIMLINEAR', 'มิติเชิงเส้น'], ['DIMANGULAR', 'มิติเชิงมุม'], ['DIMRADIUS', 'มิติรัศมี'], ['DIMDIAMETER', 'เส้นผ่านศก.'], ['DIMARC', 'ความยาวโค้ง'], ['LABEL', 'ป้ายพิกัด'], ['LEADER', 'Leader']],
  ['วัด', ['DIST', 'วัดความยาว'], ['MEASURE', 'วัดต่อเนื่อง'], ['MBATCH', 'Batch รวม'], ['AREA', 'พื้นที่'], ['ID', 'วัดพิกัด'], ['MANGLE', 'วัดมุม'], ['MARC', 'ความยาวโค้ง'], ['MSCALE', 'ตั้งอัตราส่วน'], ['MUNITS', 'หน่วย/ความแม่นยำ'], ['MRESULT', 'ดูผลลัพธ์'], ['LIST', 'ข้อมูลวัตถุ']],
  ['เลเยอร์', ['LAYNEW', 'เลเยอร์ใหม่'], ['LAYER', 'รายการเลเยอร์'], ['LAYOFF', 'ปิดเลเยอร์'], ['LAYISO', 'ปิดอื่นๆ'], ['LAYP', 'เลเยอร์ก่อนหน้า'], ['LAYON', 'เปิดทั้งหมด'], ['LAYMCUR', 'ตั้งปัจจุบัน'], ['LAYLOCK', 'ล็อกเลเยอร์']],
  ['สี', ['COLOR', 'สี']],
  ['งานสนาม', ['GPS', 'GPS ฉัน'], ['NAV', 'นำทางไปจุด'], ['GPSPT', 'เก็บจุด GPS'], ['LABEL', 'ป้ายพิกัด'], ['LABELPTS', 'ป้ายทุกจุด'], ['CHECK', 'ตรวจเยื้อง'], ['SETOUT', 'ตารางวางผัง'], ['STAOFF', 'ระยะตามแนว'], ['PTOFF', 'จุดจากแนว'], ['INTERS', 'จุดตัดมุม'], ['BD', 'มุม-ระยะ'], ['POINTS', 'ตารางจุด'], ['PLCSV', 'พิกัดโพลีไลน์ CSV']],
  ['เครื่องมือ', ['FIND', 'ค้นหาข้อความ'], ['TEXT', 'เพิ่มข้อความ'], ['TEXTSIZE', 'ตัวอักษร/ทศนิยม'], ['PLCSV', 'พิกัดโพลีไลน์ CSV'], ['STATS', 'สถิติ'], ['VIEWS', 'บุ๊กมาร์ก'], ['IMAGE', 'วางทับรูปภาพ'], ['IMGALPHA', 'ความจางรูป'], ['ZOOM', 'ซูมกรอบ'], ['SELECTALL', 'เลือกทั้งหมด'], ['OSNAP', 'สแนป'], ['CS', 'แปลงพิกัด'], ['SETTINGS', 'ตั้งค่า']]
);

let menuSync = () => { };
(function buildMenus() {
  const tb = $('#toolbar'), tabs = $('#tbtabs'); tb.innerHTML = ''; tabs.innerHTML = '';
  const narrow = () => matchMedia('(max-width:760px), (pointer:coarse) and (max-height:500px)').matches;
  let open = null;
  for (const [g, ...items] of TOOLS) {
    const h = document.createElement('div'); h.className = 'grp'; h.textContent = g; h.dataset.g = g; tb.appendChild(h);
    const t = document.createElement('button'); t.dataset.g = g; t.innerHTML = `<svg viewBox="0 0 24 24">${CAT_ICONS[g] || ''}</svg><span>${g}</span>`; tabs.appendChild(t);
    t.onclick = () => {
      if (items.length === 1) { setOpen(null); runByName(items[0][0]); return; }
      setOpen(open === g ? null : g);
    };
    for (const [cmd, label] of items) {
      if (items.length === 1 && g === 'สี') { /* แสดงบนคอมในกลุ่มเครื่องมือแทน */ }
      const b = document.createElement('button'); b.dataset.cmd = cmd; b.dataset.g = g; b.title = `${label} (${cmd})`;
      b.innerHTML = `<svg viewBox="0 0 24 24">${ICONS[cmd] || ''}</svg><span>${label}</span>`; tb.appendChild(b);
    }
  }
  function place() { const cb = $('#cmdbar').getBoundingClientRect(); tb.style.setProperty('--panb', Math.max(0, innerHeight - cb.top + 6) + 'px'); }
  function setOpen(g) {
    open = g; tabs.querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.g === g));
    tb.querySelectorAll('[data-g]').forEach(b => b.classList.toggle('hid', b.dataset.g !== g));
    tb.classList.toggle('closed', !g); if (g) { place(); tb.scrollTop = 0; }
  }
  setOpen(null);
  tb.addEventListener('click', ev => { if (ev.target.closest('[data-cmd]') && narrow()) setTimeout(() => setOpen(null), 0); });
  cv.addEventListener('pointerdown', () => { if (open && narrow()) setOpen(null); });
  window.addEventListener('resize', () => open && place());
  menuSync = () => { const b = tabs.querySelector('[data-g="สี"]'); if (b) b.style.color = S.curColor || ''; };
})();
