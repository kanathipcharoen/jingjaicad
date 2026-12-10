/* Jingjai CAD — แกนโปรแกรม: ข้อมูล, การวาด, สแนป, ระบบคำสั่ง */
'use strict';
const $ = (s, r = document) => r.querySelector(s);
const cv = $('#cv'), ctx = cv.getContext('2d');
const IS_TOUCH = matchMedia('(pointer:coarse)').matches;
const FONT = '"Leelawadee UI","Noto Sans Thai","Sarabun",Tahoma,sans-serif';
const clone = o => JSON.parse(JSON.stringify(o));

const DEF = {
  units: 'm', mfac: 1, filletR: 0, chamD1: 0.5, chamD2: 0.5, crs: 'UTM47_WGS84', order: 'EN', polar: 'CAD', dec: 3, scale: 500,
  ptMM: 1.2, txtMM: 2.0, dimMM: 2.0, textMM: 2.5, ptPx: 0, showPN: true, showZ: true, showD: false,
  bg: 'dark', aperture: IS_TOUCH ? 24 : 12, nextPN: 1, snap: true, ortho: false,
  os: { end: true, mid: true, cen: true, gcen: true, node: true, int: true, quad: false, per: true, nea: false },
  i75: Geo.getI75(), lastTH: 0,
  tcur: IS_TOUCH, gpsAvg: 5, chkTol: 0.05,
  lbl: { order: 'NE', z: true, pn: false, dec: 3, h: 0, color: '#ffff00', leader: true, prefix: true, arrow: true, zname: 'EL' }
};
const S = { ents: [], layers: {}, cur: '0', nid: 1, set: clone(DEF), name: 'งานใหม่' };
function resetDoc() { S.ents = []; S.layers = { '0': { color: '#ffffff', on: true, lock: false } }; S.cur = '0'; S.nid = 1; S.name = 'งานใหม่'; S.imgs = {}; S.views = []; S.meas = []; S.curColor = null; }
resetDoc();

const view = { x: 0, y: 0, k: 1 };
let W = 0, H = 0, DPR = 1;
const sel = new Set();
let undoStack = [], redoStack = [];
let cursorS = { x: 0, y: 0 }, hover = false, snapPt = null, lastPt = null, panMode = false;

const dimH = () => pm(S.set.dimMM || S.set.txtMM);
const pm = mm => mm * S.set.scale / 1000 * (S.set.units === 'mm' ? 1000 : 1);               // มม.บนกระดาษ → หน่วยงาน (ม.)
const fmt = v => (+v).toFixed(S.set.dec);
const sx = x => (x - view.x) * view.k + W / 2;
const sy = y => H / 2 - (y - view.y) * view.k;
const s2w = p => ({ x: (p.x - W / 2) / view.k + view.x, y: view.y - (p.y - H / 2) / view.k });
const isWhite = c => /^#(fff|ffffff)$/i.test(c);

// ======================= วัตถุ =======================
const EXT = {};   // ชนิดวัตถุเพิ่มเติม (hatch, image, dim2) ลงทะเบียนจาก more.js: { bb, prims, xform, draw, explode, svg, grips, snaps }
function newEnt(o) {
  o.id = S.nid++; if (!o.layer) o.layer = S.cur; if (o.color === undefined && S.curColor && Cmd.active) o.color = S.curColor;
  if (!S.layers[o.layer]) S.layers[o.layer] = { color: '#ffffff', on: true, lock: false };
  return o;
}
function addEnt(o) { S.ents.push(newEnt(o)); return o; }
function delEnts(list) { const set = new Set(list); S.ents = S.ents.filter(e => !set.has(e)); list.forEach(e => sel.delete(e)); }
function touch(e) { delete e._bb; }
function setBB(e, b) { Object.defineProperty(e, '_bb', { value: b, writable: true, configurable: true, enumerable: false }); return b; }
function entColor(e) { let c = e.color || (S.layers[e.layer] || {}).color || '#ffffff'; if (S.set.bg === 'light' && isWhite(c)) c = '#000000'; return c; }
const visible = e => { const L = S.layers[e.layer]; return !L || L.on; };
const editable = e => { const L = S.layers[e.layer]; return !L || (L.on && !L.lock); };
// ---- กลุ่มวัตถุ (GROUP): วัตถุที่มี grp เดียวกันถูกเลือก/ยกเลิกพร้อมกัน ----
const grpOf = e => e.grp ? S.ents.filter(o => o.grp === e.grp) : [e];
function selAddG(e) { for (const o of grpOf(e)) if (editable(o)) sel.add(o); }
function selDelG(e) { for (const o of grpOf(e)) sel.delete(o); }
function newGrp() { let m = 0; for (const e of S.ents) if (e.grp > m) m = e.grp; return m + 1; }
function regroup(list) { const map = new Map(); let n = newGrp(); for (const e of list) if (e.grp) { if (!map.has(e.grp)) map.set(e.grp, n++); e.grp = map.get(e.grp); } return list; }

const mctx = document.createElement('canvas').getContext('2d');
function textW(s, h) { mctx.font = `100px ${FONT}`; let w = 0; for (const ln of String(s).split('\n')) w = Math.max(w, mctx.measureText(ln).width); return w / 100 * h; }
function textBox(e) { // มุมทั้ง 4 ของข้อความ (โลก)
  const n = String(e.s).split('\n').length, w = textW(e.s, e.h), h = e.h, va = e.va || 0;
  const x0 = [0, -w / 2, -w][e.ha || 0];
  const top = [h, h, h / 2, 0][va], bot = top - h - (n - 1) * 1.4 * h - (va === 0 ? 0.2 * h : 0);
  const c = Math.cos(e.rot || 0), s = Math.sin(e.rot || 0);
  return [[x0, bot], [x0 + w, bot], [x0 + w, top], [x0, top]]
    .map(([u, v]) => ({ x: e.x + u * c - v * s, y: e.y + u * s + v * c }));
}
// ส่วนประกอบเส้นบอกระยะแบบ CAD: เส้นช่วยยื่นเลยเส้นบอกระยะ, ขีดเฉียง 45°, ตัวเลขอยู่เหนือเส้นกึ่งกลาง
function dimParts(e) {
  const g = dimGeom(e), h = e.h || dimH(), sg = e.off >= 0 ? 1 : -1, ext = h * 0.6 * sg, gap = h * 0.4 * sg, tk = h * 0.45, ov = h * 0.6;
  const A = (p, v, f) => ({ x: p.x + v.x * f, y: p.y + v.y * f }), L = (a, b) => ({ x1: a.x, y1: a.y, x2: b.x, y2: b.y }), lines = [];
  if (Math.abs(e.off) > Math.abs(gap)) { lines.push(L(A(g.p1, g.n, gap), A(g.d1, g.n, ext)), L(A(g.p2, g.n, gap), A(g.d2, g.n, ext))); }
  lines.push(L(A(g.d1, g.u, -ov), A(g.d2, g.u, ov)));
  const tv = { x: (g.u.x + g.n.x) * 0.7071, y: (g.u.y + g.n.y) * 0.7071 };
  lines.push(L(A(g.d1, tv, -tk), A(g.d1, tv, tk)), L(A(g.d2, tv, -tk), A(g.d2, tv, tk)));
  let a = Math.atan2(g.u.y, g.u.x), nn = g.n; if (a > Math.PI / 2 + 1e-9 || a <= -Math.PI / 2 + 1e-9) { a += Math.PI; nn = { x: -g.n.x, y: -g.n.y }; }
  const m = { x: (g.d1.x + g.d2.x) / 2 + nn.x * h * 0.35, y: (g.d1.y + g.d2.y) / 2 + nn.y * h * 0.35 };
  return { lines, text: { x: m.x, y: m.y, h, rot: a, va: 1, s: e.txt || Number(g.L * (S.set.mfac || 1)).toFixed(S.set.dimDec ?? 2) } };
}
function dimGeom(e) {
  const p1 = { x: e.x1, y: e.y1 }, p2 = { x: e.x2, y: e.y2 }, L = Geo.dist(p1, p2) || 1e-9;
  const u = { x: (p2.x - p1.x) / L, y: (p2.y - p1.y) / L }, n = { x: -u.y, y: u.x };
  return { p1, p2, u, n, L, d1: { x: p1.x + n.x * e.off, y: p1.y + n.y * e.off }, d2: { x: p2.x + n.x * e.off, y: p2.y + n.y * e.off } };
}
function bb(e) {
  if (e._bb) return e._bb;
  let b;
  const fromPts = P => { let a = [Infinity, Infinity, -Infinity, -Infinity]; for (const p of P) { if (p.x < a[0]) a[0] = p.x; if (p.y < a[1]) a[1] = p.y; if (p.x > a[2]) a[2] = p.x; if (p.y > a[3]) a[3] = p.y; } return a; };
  switch (e.type) {
    case 'line': b = [Math.min(e.x1, e.x2), Math.min(e.y1, e.y2), Math.max(e.x1, e.x2), Math.max(e.y1, e.y2)]; break;
    case 'pline': b = fromPts(e.pts); break;
    case 'circle': b = [e.x - e.r, e.y - e.r, e.x + e.r, e.y + e.r]; break;
    case 'arc': { const P = [arcPt(e, e.a1), arcPt(e, e.a2)]; for (let q = 0; q < 4; q++) if (Geo.angIn(q * Math.PI / 2, e.a1, e.a2)) P.push(arcPt(e, q * Math.PI / 2)); b = fromPts(P); break; }
    case 'point': b = [e.x, e.y, e.x, e.y]; break;
    case 'text': b = fromPts(textBox(e)); break;
    case 'dim': { const g = dimGeom(e); b = fromPts([g.p1, g.p2, g.d1, g.d2]); break; }
    default: b = EXT[e.type] ? EXT[e.type].bb(e, fromPts) : [0, 0, 0, 0];
  }
  return setBB(e, b);
}
const arcPt = (e, a) => ({ x: e.x + e.r * Math.cos(a), y: e.y + e.r * Math.sin(a) });

// แตกวัตถุเป็นองค์ประกอบเรขาคณิต: s = ส่วนเส้นตรง, c = วงกลม/ส่วนโค้ง
function prims(e) {
  const S_ = (a, b) => ({ t: 's', a, b });
  switch (e.type) {
    case 'line': return [S_({ x: e.x1, y: e.y1 }, { x: e.x2, y: e.y2 })];
    case 'pline': { const o = []; const P = e.pts; for (let i = 0; i < P.length - 1; i++) o.push(S_(P[i], P[i + 1])); if (e.closed && P.length > 2) o.push(S_(P[P.length - 1], P[0])); return o; }
    case 'circle': return [{ t: 'c', c: { x: e.x, y: e.y }, r: e.r }];
    case 'arc': return [{ t: 'c', c: { x: e.x, y: e.y }, r: e.r, a1: e.a1, a2: e.a2 }];
    case 'dim': { const g = dimGeom(e); return [S_(g.d1, g.d2), S_(g.p1, g.d1), S_(g.p2, g.d2)]; }
    default: return EXT[e.type] && EXT[e.type].prims ? EXT[e.type].prims(e, S_) : [];
  }
}
const onArc = (C, p) => C.a1 === undefined || Geo.angIn(Math.atan2(p.y - C.c.y, p.x - C.c.x), C.a1, C.a2);
function inter(P, Q) {
  if (P.t === 's' && Q.t === 's') { const r = Geo.segSeg(P.a, P.b, Q.a, Q.b); return r ? [r] : []; }
  if (P.t === 's') return Geo.segCircle(P.a, P.b, Q.c, Q.r).filter(p => onArc(Q, p));
  if (Q.t === 's') return inter(Q, P);
  return Geo.circleCircle(P.c, P.r, Q.c, Q.r).filter(p => onArc(P, p) && onArc(Q, p));
}
function nearPrim(P, p) {
  if (P.t === 's') return Geo.nearSeg(p, P.a, P.b);
  const a = Math.atan2(p.y - P.c.y, p.x - P.c.x);
  if (onArc(P, { x: P.c.x + Math.cos(a), y: P.c.y + Math.sin(a) })) { const q = { x: P.c.x + P.r * Math.cos(a), y: P.c.y + P.r * Math.sin(a) }; return { d: Geo.dist(p, q), q }; }
  const e1 = { x: P.c.x + P.r * Math.cos(P.a1), y: P.c.y + P.r * Math.sin(P.a1) }, e2 = { x: P.c.x + P.r * Math.cos(P.a2), y: P.c.y + P.r * Math.sin(P.a2) };
  return Geo.dist(p, e1) < Geo.dist(p, e2) ? { d: Geo.dist(p, e1), q: e1 } : { d: Geo.dist(p, e2), q: e2 };
}
function hitDist(e, p) {
  if (e.type === 'point') return Geo.dist(p, e);
  if (e.type === 'text') { const B = textBox(e); return pointInPoly(p, B) ? 0 : Math.min(...B.map((q, i) => Geo.nearSeg(p, q, B[(i + 1) % 4]).d)); }
  let d = Infinity; for (const P of prims(e)) d = Math.min(d, nearPrim(P, p).d); return d;
}
function pointInPoly(p, P) { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if (((P[i].y > p.y) !== (P[j].y > p.y)) && (p.x < (P[j].x - P[i].x) * (p.y - P[i].y) / (P[j].y - P[i].y) + P[i].x)) c = !c; return c; }
function hitTest(p, tol, filter = editable) {
  let best = null, bd = tol;
  for (const e of S.ents) {
    if (!filter(e)) continue; const b = bb(e);
    if (p.x < b[0] - tol || p.x > b[2] + tol || p.y < b[1] - tol || p.y > b[3] + tol) continue;
    const d = hitDist(e, p); if (d <= bd) { bd = d; best = e; }
  }
  return best;
}

// ======================= เมทริกซ์ =======================
const MX = {
  tr: (dx, dy) => [1, 0, 0, 1, dx, dy],
  rot: (a, c) => { const co = Math.cos(a), si = Math.sin(a); return [co, si, -si, co, c.x - co * c.x + si * c.y, c.y - si * c.x - co * c.y]; },
  sc: (f, c) => [f, 0, 0, f, c.x - f * c.x, c.y - f * c.y],
  mir: (p1, p2) => { const t = Geo.ang(p1, p2), c = Math.cos(2 * t), s = Math.sin(2 * t); return MX.mul(MX.tr(p1.x, p1.y), MX.mul([c, s, s, -c, 0, 0], MX.tr(-p1.x, -p1.y))); },
  mul: (A, B) => [A[0] * B[0] + A[2] * B[1], A[1] * B[0] + A[3] * B[1], A[0] * B[2] + A[2] * B[3], A[1] * B[2] + A[3] * B[3], A[0] * B[4] + A[2] * B[5] + A[4], A[1] * B[4] + A[3] * B[5] + A[5]],
  ap: (m, x, y) => ({ x: m[0] * x + m[2] * y + m[4], y: m[1] * x + m[3] * y + m[5] })
};
function xformEnt(e, m) {
  const P = (x, y) => MX.ap(m, x, y), det = m[0] * m[3] - m[1] * m[2], s = Math.sqrt(Math.abs(det));
  switch (e.type) {
    case 'line': { const a = P(e.x1, e.y1), b = P(e.x2, e.y2); e.x1 = a.x; e.y1 = a.y; e.x2 = b.x; e.y2 = b.y; break; }
    case 'pline': e.pts = e.pts.map(q => P(q.x, q.y)); break;
    case 'circle': { const c = P(e.x, e.y); e.x = c.x; e.y = c.y; e.r *= s; break; }
    case 'arc': {
      const c = P(e.x, e.y), a = P(...Object.values(arcPt(e, e.a1))), b = P(...Object.values(arcPt(e, e.a2)));
      let A1 = Math.atan2(a.y - c.y, a.x - c.x), A2 = Math.atan2(b.y - c.y, b.x - c.x); if (det < 0) [A1, A2] = [A2, A1];
      e.x = c.x; e.y = c.y; e.r *= s; e.a1 = A1; e.a2 = A2; break;
    }
    case 'point': { const c = P(e.x, e.y); e.x = c.x; e.y = c.y; break; }
    case 'text': {
      const c = P(e.x, e.y), d = P(e.x + Math.cos(e.rot || 0), e.y + Math.sin(e.rot || 0));
      let r = Math.atan2(d.y - c.y, d.x - c.x);
      if (det < 0 && Math.cos(r) < -1e-9) r += Math.PI;
      e.x = c.x; e.y = c.y; e.rot = Geo.normA(r); e.h *= s; break;
    }
    case 'dim': { const a = P(e.x1, e.y1), b = P(e.x2, e.y2); e.x1 = a.x; e.y1 = a.y; e.x2 = b.x; e.y2 = b.y; e.off *= s * (det < 0 ? -1 : 1); break; }
    default: if (EXT[e.type]) EXT[e.type].xform(e, P, s, det);
  }
  touch(e); return e;
}
const copyEnt = e => { const c = clone(e); delete c.id; return c; };

// ======================= ย้อนกลับ =======================
const snapDoc = () => JSON.stringify({ ents: S.ents, layers: S.layers, nid: S.nid, cur: S.cur });
function pushUndo() { undoStack.push(snapDoc()); if (undoStack.length > 50) undoStack.shift(); redoStack = []; }
function restore(js) { const d = JSON.parse(js); S.ents = d.ents; S.layers = d.layers; S.nid = d.nid; S.cur = d.cur in d.layers ? d.cur : '0'; sel.clear(); changed(); }
function undo() { cancelCmd(); if (!undoStack.length) return log('ไม่มีรายการให้ย้อนกลับ'); redoStack.push(snapDoc()); restore(undoStack.pop()); log('ย้อนกลับแล้ว'); }
function redo() { cancelCmd(); if (!redoStack.length) return log('ไม่มีรายการให้ทำซ้ำ'); undoStack.push(snapDoc()); restore(redoStack.pop()); log('ทำซ้ำแล้ว'); }
function mark() { if (Cmd.marked) return; Cmd.marked = true; pushUndo(); }
function changed() { redraw(); if (typeof IO !== 'undefined') IO.scheduleSave(); if (typeof UI !== 'undefined') UI.refresh(); }

// ======================= มุมมอง =======================
function resize() {
  const r = $('#viewport').getBoundingClientRect(); DPR = window.devicePixelRatio || 1;
  W = r.width; H = r.height; cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR); redraw();
}
function extents(list = S.ents.filter(visible)) {
  let b = [Infinity, Infinity, -Infinity, -Infinity];
  for (const e of list) { const q = bb(e); b = [Math.min(b[0], q[0]), Math.min(b[1], q[1]), Math.max(b[2], q[2]), Math.max(b[3], q[3])]; }
  return isFinite(b[0]) ? b : null;
}
function zoomBox(b, pad = 0.08) {
  if (!b) return; let w = b[2] - b[0], h = b[3] - b[1]; if (w < 1e-6 && h < 1e-6) { w = h = 20; }
  view.x = (b[0] + b[2]) / 2; view.y = (b[1] + b[3]) / 2;
  view.k = Math.min(W / (w || h) , H / (h || w)) * (1 - pad * 2); redraw();
}
function zoomExt() { const b = extents(); if (b) zoomBox(b); else { view.x = 0; view.y = 0; view.k = 10; redraw(); } }
function zoomAt(f, s) { const w = s2w(s); view.k = Math.max(1e-6, Math.min(1e7, view.k * f)); view.x = w.x - (s.x - W / 2) / view.k; view.y = w.y + (s.y - H / 2) / view.k; redraw(); }

// ======================= การวาด =======================
let rafP = false;
function redraw() { if (!rafP) { rafP = true; requestAnimationFrame(draw); } }
function drawTextW(x, y, str, h, rot, ha = 0, va = 0) {
  const hp = h * view.k; if (hp < 1.2) return false;
  ctx.save(); ctx.translate(sx(x), sy(y)); ctx.rotate(-(rot || 0));
  ctx.font = `${hp}px ${FONT}`; ctx.textAlign = ['left', 'center', 'right'][ha] || 'left';
  ctx.textBaseline = ['alphabetic', 'bottom', 'middle', 'top'][va] || 'alphabetic';
  String(str).split('\n').forEach((ln, i) => ctx.fillText(ln, 0, i * hp * 1.4));
  ctx.restore(); return true;
}
function drawEnt(e, color, hl) {
  ctx.strokeStyle = ctx.fillStyle = hl ? '#4da3ff' : color;
  ctx.lineWidth = hl ? 1.6 : 1; ctx.setLineDash(hl ? [6, 4] : []);
  switch (e.type) {
    case 'line': ctx.beginPath(); ctx.moveTo(sx(e.x1), sy(e.y1)); ctx.lineTo(sx(e.x2), sy(e.y2)); ctx.stroke(); break;
    case 'pline': {
      if (e.pts.length < 2) break; ctx.beginPath(); ctx.moveTo(sx(e.pts[0].x), sy(e.pts[0].y));
      for (let i = 1; i < e.pts.length; i++) ctx.lineTo(sx(e.pts[i].x), sy(e.pts[i].y));
      if (e.closed) ctx.closePath(); if (e.solid) ctx.fill(); else if (e.fill) { ctx.globalAlpha = 0.15; ctx.fill(); ctx.globalAlpha = 1; } ctx.stroke(); break;
    }
    case 'circle': ctx.beginPath(); ctx.arc(sx(e.x), sy(e.y), Math.max(0.5, e.r * view.k), 0, Math.PI * 2); ctx.stroke(); break;
    case 'arc': ctx.beginPath(); ctx.arc(sx(e.x), sy(e.y), Math.max(0.5, e.r * view.k), -e.a1, -e.a2, true); ctx.stroke(); break;
    case 'point': {
      const x = sx(e.x), y = sy(e.y), m = Math.max(3, Math.min(14, pm(S.set.ptMM) * view.k / 2));
      ctx.setLineDash([]); ctx.beginPath(); ctx.moveTo(x - m, y); ctx.lineTo(x + m, y); ctx.moveTo(x, y - m); ctx.lineTo(x, y + m);
      ctx.moveTo(x + m * 0.6, y); ctx.arc(x, y, m * 0.6, 0, Math.PI * 2); ctx.stroke();
      // ป้ายจุดมีขนาดตามมาตราส่วนแบบ แต่ไม่เกิน 16px เพื่อไม่ให้ตัวเลขใหญ่ล้นจอเวลาซูมเข้า
      const th0 = pm(S.set.txtMM) * view.k, th = Math.min(th0, S.set.ptPx > 0 ? S.set.ptPx : (IS_TOUCH ? 15 : 16));
      const hasPN = e.pn !== undefined && e.pn !== '', zOK = e.z !== undefined && e.z !== null && e.z !== '' && isFinite(e.z) && (hasPN || e.d || +e.z !== 0);
      if (th0 >= 6) {
        ctx.font = `${th}px ${FONT}`; ctx.textAlign = 'left';
        if (S.set.showPN && hasPN) { ctx.textBaseline = 'bottom'; ctx.fillText(e.pn, x + m * 0.8, y - m * 0.2); }
        let yy = y + m * 0.2; ctx.textBaseline = 'top';
        if (S.set.showZ && zOK) { ctx.globalAlpha = .8; ctx.fillText((+e.z).toFixed(S.set.dec), x + m * 0.8, yy); yy += th * 1.2; ctx.globalAlpha = 1; }
        if (S.set.showD && e.d) { ctx.globalAlpha = .7; ctx.fillText(e.d, x + m * 0.8, yy); ctx.globalAlpha = 1; }
      }
      break;
    }
    case 'text': if (!drawTextW(e.x, e.y, e.s, e.h, e.rot, e.ha, e.va) && hl) { const B = textBox(e); ctx.beginPath(); B.forEach((q, i) => i ? ctx.lineTo(sx(q.x), sy(q.y)) : ctx.moveTo(sx(q.x), sy(q.y))); ctx.closePath(); ctx.stroke(); } break;
    case 'dim': {
      const D = dimParts(e); ctx.beginPath(); for (const l of D.lines) { ctx.moveTo(sx(l.x1), sy(l.y1)); ctx.lineTo(sx(l.x2), sy(l.y2)); } ctx.stroke();
      drawTextW(D.text.x, D.text.y, D.text.s, D.text.h, D.text.rot, 1, D.text.va);
      break;
    }
    default: if (EXT[e.type]) EXT[e.type].draw(e, color, hl);
  }
}
let lastViewKey = '';
function draw() {
  { const vk = view.x + ',' + view.y + ',' + view.k + ',' + W + ',' + H; if (vk !== lastViewKey) { lastViewKey = vk; if (wantsPoint() && (hover || (typeof tcurOn === 'function' && tcurOn()))) snapPt = snapAt(cursorS); } }
  rafP = false;
  const dark = S.set.bg !== 'light';
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0); ctx.fillStyle = dark ? '#0e1013' : '#ffffff'; ctx.fillRect(0, 0, W, H);
  const tl = s2w({ x: 0, y: 0 }), br = s2w({ x: W, y: H }), vb = [tl.x, br.y, br.x, tl.y];
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  for (const e of S.ents) {
    if (!visible(e)) continue; const b = bb(e);
    if (b[2] < vb[0] || b[0] > vb[2] || b[3] < vb[1] || b[1] > vb[3]) continue;
    drawEnt(e, entColor(e), sel.has(e));
  }
  ctx.setLineDash([]);
  if (sel.size && sel.size <= 400 && !Cmd.req) { ctx.fillStyle = '#2f7fff'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 1; const g = IS_TOUCH ? 6 : 4; for (const e of sel) for (const q of grips(e)) { ctx.fillRect(sx(q.x) - g, sy(q.y) - g, g * 2, g * 2); } }
  if (sel.size) {   // กรอบประของกลุ่มที่ถูกเลือก
    const G = new Map(); for (const e of sel) if (e.grp) { const b = bb(e), o = G.get(e.grp); G.set(e.grp, o ? [Math.min(o[0], b[0]), Math.min(o[1], b[1]), Math.max(o[2], b[2]), Math.max(o[3], b[3])] : [...b]); }
    if (G.size) { ctx.strokeStyle = '#f5b544'; ctx.lineWidth = 1.2; ctx.setLineDash([7, 4]); for (const b of G.values()) ctx.strokeRect(sx(b[0]) - 8, sy(b[3]) - 8, sx(b[2]) - sx(b[0]) + 16, sy(b[1]) - sy(b[3]) + 16); ctx.setLineDash([]); }
  }
  const r = Cmd.req, cp = curPick();
  if (r && r.preview && cp) { try { for (const t of (r.preview(cp) || [])) drawEnt(t, '#7fd3ff', false); } catch (err) { /* ไม่ต้องทำอะไร */ } }
  if (r && r.base && cp && (r.kind === 'point' || r.kind === 'number') && r.rubber !== false) {
    ctx.strokeStyle = dark ? '#d0d0d0' : '#333'; ctx.setLineDash([4, 4]); ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(sx(r.base.x), sy(r.base.y)); ctx.lineTo(sx(cp.x), sy(cp.y)); ctx.stroke(); ctx.setLineDash([]);
  }
  if (gest && (gest.mode === 'window' || gest.mode === 'twin') && gest.s1) {
    const a = gest.w0 || gest.s0, b = gest.s1, mr = Cmd.req && Cmd.req.kind === 'entity' && Cmd.req.multi, cross = b.x < a.x;
    if (mr && Cmd.req.fenceLine) { ctx.strokeStyle = '#fe914c'; ctx.lineWidth = 2; ctx.setLineDash([8, 5]); ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); ctx.setLineDash([]); }
    else {
      // แบบ CAD: Window (ซ้าย→ขวา) น้ำเงิน เส้นทึบ = ต้องอยู่ในกรอบทั้งตัว · Crossing (ขวา→ซ้าย) เขียว เส้นประ = แค่ทับก็เลือก
      ctx.fillStyle = cross ? 'rgba(60,200,90,.14)' : 'rgba(60,120,255,.14)'; ctx.strokeStyle = cross ? '#4ccf6a' : '#4d8dff'; ctx.lineWidth = 1.5;
      ctx.setLineDash(cross ? [6, 4] : []); ctx.fillRect(a.x, a.y, b.x - a.x, b.y - a.y); ctx.strokeRect(a.x, a.y, b.x - a.x, b.y - a.y); ctx.setLineDash([]);
      if (Math.abs(b.x - a.x) > 30 || Math.abs(b.y - a.y) > 30) {   // ป้ายบอกโหมดข้างกรอบ
        const tx = cross ? 'Crossing · ทับก็เลือก' : 'Window · ในกรอบทั้งตัว'; ctx.font = `12px ${FONT}`; const w = ctx.measureText(tx).width + 12, x = Math.min(b.x + 10, W - w - 4), y = Math.max(b.y - 26, 4);
        ctx.fillStyle = cross ? 'rgba(30,110,50,.92)' : 'rgba(30,70,160,.92)'; ctx.fillRect(x, y, w, 20); ctx.fillStyle = '#fff'; ctx.fillText(tx, x + 6, y + 14);
      }
    }
  }
  if (snapPt) drawSnapMark(snapPt);
  if (typeof Mobile !== 'undefined') Mobile.beforeCursor(ctx);
  const tc = typeof Mobile !== 'undefined' && Mobile.cursorOn();
  if ((!IS_TOUCH && hover && !panMode) || tc) {
    const c = dark ? 'rgba(230,230,230,.85)' : 'rgba(20,20,20,.85)', x = Math.round(cursorS.x) + .5, y = Math.round(cursorS.y) + .5, L = tc ? 60 : 40, pb = tc ? 7 : 4;
    if (tc) { ctx.strokeStyle = dark ? 'rgba(0,0,0,.7)' : 'rgba(255,255,255,.8)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(x - L, y); ctx.lineTo(x + L, y); ctx.moveTo(x, y - L); ctx.lineTo(x, y + L); ctx.stroke(); }
    ctx.strokeStyle = c; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x - L, y); ctx.lineTo(x + L, y); ctx.moveTo(x, y - L); ctx.lineTo(x, y + L); ctx.stroke();
    if (!r || r.kind === 'select' || r.kind === 'entity') ctx.strokeRect(x - pb, y - pb, pb * 2, pb * 2);
  }
  // ลูกศรทิศเหนือ
  ctx.save(); ctx.translate(26, H - 30); ctx.fillStyle = dark ? '#c9d1d9' : '#333'; ctx.strokeStyle = ctx.fillStyle;
  ctx.beginPath(); ctx.moveTo(0, -16); ctx.lineTo(7, 8); ctx.lineTo(0, 3); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(0, -16); ctx.lineTo(-7, 8); ctx.lineTo(0, 3); ctx.closePath(); ctx.stroke();
  ctx.font = `bold 11px ${FONT}`; ctx.textAlign = 'center'; ctx.fillText('N', 0, -20); ctx.restore();
  // แถบมาตราส่วน
  const target = 100 / view.k, p10 = Math.pow(10, Math.floor(Math.log10(target))), nice = [1, 2, 5, 10].map(f => f * p10).find(v => v >= target * 0.6) || p10 * 10;
  const px = nice * view.k; ctx.save(); ctx.translate(52, H - 18); ctx.strokeStyle = ctx.fillStyle = dark ? '#c9d1d9' : '#333'; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.moveTo(0, -4); ctx.lineTo(0, 0); ctx.lineTo(px, 0); ctx.lineTo(px, -4); ctx.stroke();
  ctx.font = `11px ${FONT}`; ctx.textAlign = 'center'; ctx.fillText(`${+nice.toPrecision(3)} ม.`, px / 2, -5); ctx.restore();
  if (typeof Mobile !== 'undefined') Mobile.afterDraw(ctx);
}
function drawSnapMark(p) {
  const x = sx(p.x), y = sy(p.y), m = IS_TOUCH ? 9 : 7; ctx.strokeStyle = '#ffd400'; ctx.lineWidth = 2; ctx.setLineDash([]); ctx.beginPath();
  switch (p.kind) {
    case 'end': ctx.rect(x - m, y - m, m * 2, m * 2); break;
    case 'mid': ctx.moveTo(x, y - m); ctx.lineTo(x + m, y + m * .8); ctx.lineTo(x - m, y + m * .8); ctx.closePath(); break;
    case 'cen': ctx.arc(x, y, m, 0, Math.PI * 2); break;
    case 'node': ctx.arc(x, y, m, 0, Math.PI * 2); ctx.moveTo(x - m * .7, y - m * .7); ctx.lineTo(x + m * .7, y + m * .7); ctx.moveTo(x + m * .7, y - m * .7); ctx.lineTo(x - m * .7, y + m * .7); break;
    case 'int': ctx.moveTo(x - m, y - m); ctx.lineTo(x + m, y + m); ctx.moveTo(x + m, y - m); ctx.lineTo(x - m, y + m); break;
    case 'quad': ctx.moveTo(x, y - m); ctx.lineTo(x + m, y); ctx.lineTo(x, y + m); ctx.lineTo(x - m, y); ctx.closePath(); break;
    case 'per': ctx.moveTo(x - m, y + m); ctx.lineTo(x + m, y + m); ctx.moveTo(x - m, y + m); ctx.lineTo(x - m, y - m); ctx.moveTo(x - m, y); ctx.lineTo(x, y); ctx.lineTo(x, y + m); break;
    case 'nea': ctx.moveTo(x - m, y - m); ctx.lineTo(x + m, y - m); ctx.lineTo(x - m, y + m); ctx.lineTo(x + m, y + m); ctx.closePath(); break;
  }
  ctx.stroke();
  const names = OS_NAMES;
  ctx.font = `11px ${FONT}`; ctx.fillStyle = '#ffd400'; ctx.textAlign = 'left'; ctx.textBaseline = 'top'; ctx.fillText(names[p.kind] || '', x + m + 4, y + m + 2);
}

// ======================= สแนป =======================
let snapOnce = null;   // สแนปครั้งเดียว (override แบบ CAD: พิมพ์ END/MID/INT... หรือกดจากเมนูสแนป)
const OS_NAMES = { node: 'จุด', end: 'ปลายเส้น', int: 'จุดตัด', cen: 'ศูนย์กลาง', gcen: 'กลางรูป', mid: 'กึ่งกลาง', per: 'ตั้งฉาก', quad: 'จตุภาค', nea: 'ใกล้สุด' };
const OS_CODES = { GCE: 'gcen', GCEN: 'gcen', END: 'end', ENDP: 'end', MID: 'mid', CEN: 'cen', NOD: 'node', NODE: 'node', INT: 'int', PER: 'per', QUA: 'quad', QUAD: 'quad', NEA: 'nea' };
function snapAt(s) {
  if (!S.set.snap && !snapOnce) return null;
  const p = s2w(s), tol = S.set.aperture * (snapOnce ? 1.6 : 1) / view.k, os = snapOnce ? { [snapOnce]: true } : S.set.os, base = Cmd.req && Cmd.req.base;
  const cands = [], near = [];
  const add = (q, kind) => { const d = Geo.dist(p, q); if (d <= tol) cands.push({ x: q.x, y: q.y, z: q.z, kind, d }); };
  for (const e of S.ents) {
    if (!visible(e)) continue; const b = bb(e);
    if (p.x < b[0] - tol || p.x > b[2] + tol || p.y < b[1] - tol || p.y > b[3] + tol) continue;
    if (e.type === 'circle' || e.type === 'arc') { if (Math.abs(Geo.dist(p, e) - e.r) > tol && Geo.dist(p, e) > tol) continue; }
    near.push(e);
    switch (e.type) {
      case 'line':
        if (os.end) { add({ x: e.x1, y: e.y1 }, 'end'); add({ x: e.x2, y: e.y2 }, 'end'); }
        if (os.mid) add({ x: (e.x1 + e.x2) / 2, y: (e.y1 + e.y2) / 2 }, 'mid'); break;
      case 'pline': {
        const P = e.pts; if (os.end) P.forEach(q => add(q, 'end'));
        if (os.gcen && P.length >= 3 && P.length <= 400 && (e.closed || Geo.dist(P[0], P[P.length - 1]) < 1e-9)) { const g = polyCentroid(P); if (g) add(g, 'gcen'); }
        if (os.mid) for (const pr of prims(e)) add({ x: (pr.a.x + pr.b.x) / 2, y: (pr.a.y + pr.b.y) / 2 }, 'mid'); break;
      }
      case 'circle': case 'arc':
        if (os.cen) { const dc = Geo.dist(p, e); if (dc <= tol || Math.abs(dc - e.r) <= tol) cands.push({ x: e.x, y: e.y, kind: 'cen', d: Math.min(dc, tol * 0.9) }); }
        if (os.quad) for (let q = 0; q < 4; q++) { const a = q * Math.PI / 2; if (e.type === 'circle' || Geo.angIn(a, e.a1, e.a2)) add(arcPt(e, a), 'quad'); }
        if (e.type === 'arc') { if (os.end) { add(arcPt(e, e.a1), 'end'); add(arcPt(e, e.a2), 'end'); } if (os.mid) add(arcPt(e, e.a1 + Geo.normA(e.a2 - e.a1) / 2), 'mid'); }
        break;
      case 'point': if (os.node) add(e, 'node'); break;
      case 'text': if (os.node) add({ x: e.x, y: e.y }, 'node'); break;
      case 'dim': if (os.end) { const g = dimGeom(e); [g.p1, g.p2, g.d1, g.d2].forEach(q => add(q, 'end')); } break;
      default: if (EXT[e.type] && EXT[e.type].snaps) EXT[e.type].snaps(e, os, add);
    }
  }
  if (os.int && near.length) {
    const P = []; for (const e of near) for (const pr of prims(e)) { if (pr.t === 'c' || nearPrim(pr, p).d <= tol) P.push(pr); if (P.length > 400) break; }
    for (let i = 0; i < P.length; i++) for (let j = i + 1; j < P.length; j++) for (const q of inter(P[i], P[j])) add(q, 'int');
  }
  if (os.per && base) for (const e of near) for (const pr of prims(e)) {
    if (pr.t !== 's') continue; const r = Geo.segSeg(base, { x: base.x + (pr.b.y - pr.a.y), y: base.y - (pr.b.x - pr.a.x) }, pr.a, pr.b, true);
    if (r && r.u >= -1e-9 && r.u <= 1 + 1e-9) add({ x: r.x, y: r.y }, 'per');
  }
  if (cands.length) {
    const pri = { node: -2, end: 0, int: 0, cen: 0, gcen: 0, quad: 1, mid: 1, per: 2 };
    cands.sort((a, b) => (a.d - b.d) + (pri[a.kind] - pri[b.kind]) * tol * 0.25); return cands[0];
  }
  if (os.nea) { let best = null; for (const e of near) for (const pr of prims(e)) { const r = nearPrim(pr, p); if (r.d <= tol && (!best || r.d < best.d)) best = { x: r.q.x, y: r.q.y, kind: 'nea', d: r.d }; } return best; }
  return null;
}
function polyCentroid(P) { let A = 0, cx = 0, cy = 0; const n = P.length, o = P[0]; for (let i = 0; i < n; i++) { const a = P[i], b = P[(i + 1) % n], c = (a.x - o.x) * (b.y - o.y) - (b.x - o.x) * (a.y - o.y); A += c; cx += (a.x - o.x + b.x - o.x) * c; cy += (a.y - o.y + b.y - o.y) * c; } if (Math.abs(A) < 1e-12) return null; return { x: o.x + cx / (3 * A), y: o.y + cy / (3 * A) }; }
function orthoP(base, p) { if (!S.set.ortho || !base) return p; return Math.abs(p.x - base.x) >= Math.abs(p.y - base.y) ? { x: p.x, y: base.y } : { x: base.x, y: p.y }; }
const wantsPoint = () => Cmd.req && (Cmd.req.kind === 'point' || Cmd.req.kind === 'number');
function curPick() { if (!Cmd.req) return null; if (snapPt) return snapPt; return orthoP(Cmd.req.base, s2w(cursorS)); }

// ======================= กริป =======================
function grips(e) {
  const G = (x, y, set) => ({ x, y, set });
  switch (e.type) {
    case 'line': return [G(e.x1, e.y1, p => { e.x1 = p.x; e.y1 = p.y; }), G(e.x2, e.y2, p => { e.x2 = p.x; e.y2 = p.y; }),
      G((e.x1 + e.x2) / 2, (e.y1 + e.y2) / 2, p => { const dx = p.x - (e.x1 + e.x2) / 2, dy = p.y - (e.y1 + e.y2) / 2; e.x1 += dx; e.x2 += dx; e.y1 += dy; e.y2 += dy; })];
    case 'pline': return e.pts.map((q, i) => G(q.x, q.y, p => { e.pts[i] = { x: p.x, y: p.y }; }));
    case 'circle': return [G(e.x, e.y, p => { e.x = p.x; e.y = p.y; }), G(e.x + e.r, e.y, p => { e.r = Geo.dist(p, e); })];
    case 'arc': return [G(e.x, e.y, p => { e.x = p.x; e.y = p.y; })];
    case 'point': case 'text': return [G(e.x, e.y, p => { e.x = p.x; e.y = p.y; })];
    default: if (EXT[e.type] && EXT[e.type].grips) return EXT[e.type].grips(e, G);
    case 'dim': { const g = dimGeom(e); return [G(e.x1, e.y1, p => { e.x1 = p.x; e.y1 = p.y; }), G(e.x2, e.y2, p => { e.x2 = p.x; e.y2 = p.y; }),
      G((g.d1.x + g.d2.x) / 2, (g.d1.y + g.d2.y) / 2, p => { e.off = (p.x - e.x1) * g.n.x + (p.y - e.y1) * g.n.y; })]; }
  }
  return [];
}
function gripAt(s) {
  const tol = (IS_TOUCH ? 16 : 8);
  for (const e of sel) { const G = grips(e); for (let i = 0; i < G.length; i++) if (Math.hypot(sx(G[i].x) - s.x, sy(G[i].y) - s.y) <= tol) return { e, i, g: G[i] }; }
  return null;
}

// ======================= ระบบคำสั่ง =======================
class Cancel extends Error { }
const Cmd = { active: null, req: null, run: 0, marked: false, pre: false, last: null };
const histEl = $('#history'), promptEl = $('#prompt'), cmdin = $('#cmdin'), kwEl = $('#kw');
const histBuf = [];
function log(msg, cls = '') {
  histBuf.push({ msg: String(msg), cls }); if (histBuf.length > 300) histBuf.shift();
  const d = document.createElement('div'); d.textContent = msg; if (cls) d.className = cls; histEl.appendChild(d);
  while (histEl.childNodes.length > 300) histEl.firstChild.remove(); histEl.scrollTop = histEl.scrollHeight;
}
let toastT = 0;
function toast(msg, ms = 6000) { const t = $('#toast'); t.textContent = msg; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => t.hidden = true, ms); }
$('#toast').onclick = () => $('#toast').hidden = true;
function setPrompt(p) { promptEl.textContent = p; promptEl.title = p; }
function setKeywords(list) {
  kwEl.innerHTML = '';
  for (const k of list || []) { const b = document.createElement('button'); const [code, label] = Array.isArray(k) ? k : [k, k]; b.textContent = label; b.onclick = () => submit(code); kwEl.appendChild(b); }
}
function request(r) {
  return new Promise((res, rej) => {
    r.resolve = v => { if (Cmd.req === r) { Cmd.req = null; setKeywords([]); } snapPt = null; setSnapOnce(null); res(v); mSync(); };
    r.reject = e => { if (Cmd.req === r) { Cmd.req = null; setKeywords([]); } snapPt = null; setSnapOnce(null); rej(e); mSync(); };
    Cmd.req = r; setPrompt(r.prompt + ':'); setKeywords(r.kw); if ((r.kind === 'point' || r.kind === 'number') && S.set.tcur && IS_TOUCH) snapPt = snapAt(cursorS); redraw(); mSync();
  });
}
// kw: [['U','ย้อน(U)'], ...]
const kwCodes = kw => (kw || []).map(k => Array.isArray(k) ? k[0] : k);
const getPoint = (prompt, o = {}) => request({ kind: 'point', prompt, base: o.base, preview: o.preview, kw: o.kw, rubber: o.rubber });
const getNum = (prompt, o = {}) => request({ kind: 'number', prompt, base: o.base, preview: o.preview, kw: o.kw, def: o.def, angle: o.angle, allowPt: o.allowPt, rubber: o.rubber });
const getStr = (prompt, o = {}) => request({ kind: 'string', prompt, def: o.def, kw: o.kw });
const getEnt = (prompt, o = {}) => request({ kind: 'entity', prompt, kw: o.kw, filter: o.filter, multi: o.multi, fenceLine: o.fenceLine });
// คำขอที่ลากกรอบได้: เลือกวัตถุ หรือ เลือกวัตถุทีละชิ้นที่อนุญาตลากผ่านหลายชิ้น (TRIM/EXTEND)
const multiReq = () => !!Cmd.req && (Cmd.req.kind === 'select' || (Cmd.req.kind === 'entity' && !!Cmd.req.multi));
// เลือกวัตถุแบบ CAD: แตะ / ลากกรอบ Window-Crossing + ตัวเลือก ทั้งหมด(ALL) · ชุดก่อนหน้า(P) · เอาออก(R)/เพิ่ม(A)
let prevSel = [], selRemove = false;
async function pickSet(prompt) {
  sel.clear(); selRemove = false; redraw();
  try {
    for (;;) {
      const k = await request({ kind: 'select', prompt: `${prompt}${selRemove ? ' — โหมดเอาออก' : ''} แล้วกด Enter`, kw: [['ALL', 'ทั้งหมด(ALL)'], ['P', 'ชุดก่อนหน้า(P)'], selRemove ? ['A', 'กลับมาเพิ่ม(A)'] : ['R', 'เอาออก(R)']] });
      if (k === 'ALL') S.ents.filter(editable).forEach(e => sel.add(e));
      else if (k === 'P') { const P = prevSel.filter(e => S.ents.includes(e) && editable(e)); P.forEach(e => sel.add(e)); if (!P.length) log('ไม่มีชุดที่เลือกครั้งก่อน', 'e'); }
      else if (k === 'R') selRemove = true;
      else if (k === 'A') selRemove = false;
      else break;
      log(`เลือกอยู่ ${sel.size} วัตถุ`); redraw(); uiSync();
    }
  } finally { selRemove = false; }
  if (sel.size) prevSel = [...sel];
  return [...sel].filter(editable);
}
async function getSel(prompt = 'เลือกวัตถุ') {
  if (Cmd.pre && sel.size) { Cmd.pre = false; prevSel = [...sel]; return [...sel].filter(editable); }
  Cmd.pre = false; return pickSet(prompt);
}
async function yesNo(prompt, def = 'N') {
  const r = await getStr(`${prompt} [ใช่(Y)/ไม่(N)] <${def}>`, { kw: [['Y', 'ใช่'], ['N', 'ไม่']] });
  return ((r || def).toUpperCase().startsWith('Y'));
}
function cancelCmd() { if (Cmd.req) Cmd.req.reject(new Cancel()); }
function findPN(pn) { pn = String(pn).trim().toLowerCase(); for (let i = S.ents.length - 1; i >= 0; i--) { const e = S.ents[i]; if (e.type === 'point' && String(e.pn).toLowerCase() === pn) return e; } return null; }

function parseCoord(txt, base) {
  let s = txt.trim().replace(/\s+/g, ''); if (!s) return null;
  if (s[0] === '#') { const e = findPN(s.slice(1)); if (!e) { log(`ไม่พบจุดเลข ${s.slice(1)}`, 'e'); return null; } return { x: e.x, y: e.y, ...(e.z !== '' && e.z !== undefined ? { z: +e.z } : {}), pn: e.pn }; }
  let rel = false; if (s[0] === '@') { rel = true; s = s.slice(1); if (!s) return base ? { ...base } : null; }
  const ref = rel ? (base || lastPt || { x: 0, y: 0 }) : { x: 0, y: 0 };
  if (s.includes('<')) {
    const [ds, as] = s.split('<'); const d = parseFloat(ds), a = Geo.parseAngle(as); if (!isFinite(d) || !isFinite(a)) return null;
    const r = S.set.polar === 'AZ' ? (90 - a) * Geo.D2R : a * Geo.D2R;
    return { x: ref.x + d * Math.cos(r), y: ref.y + d * Math.sin(r) };
  }
  const parts = s.split(/[,;]/); if (parts.length < 2 || parts.length > 3) return null;
  const v = parts.map(Number); if (v.some(n => !isFinite(n))) return null;
  let x = v[0], y = v[1]; if (S.set.order === 'NE') [x, y] = [y, x];
  const p = { x: ref.x + x, y: ref.y + y }; if (v.length === 3) p.z = v[2]; return p;
}
function submit(txt) {
  txt = String(txt ?? '').trim();
  const r = Cmd.req;
  if (!r) {
    if (!txt) { if (Cmd.last) runCommand(Cmd.last); return; }
    if (txt.startsWith("'")) txt = txt.slice(1);
    return runByName(txt);
  }
  if (txt && !txt.startsWith('@')) log(`${promptEl.textContent} ${txt}`);
  if (r.kind === 'string') return r.resolve(txt || r.def || '');
  const up = txt.toUpperCase();
  const kw = kwCodes(r.kw).find(k => k === up);
  if (kw) return r.resolve(kw);
  if ((r.kind === 'point' || (r.kind === 'number' && r.allowPt)) && OS_CODES[up]) { setSnapOnce(OS_CODES[up]); return; }
  if (!txt) return r.resolve(r.kind === 'number' && r.def !== undefined ? r.def : null);
  if (r.kind === 'point' || (r.kind === 'number' && r.allowPt)) {
    const p = parseCoord(txt, r.base);
    if (p) { log(`${promptEl.textContent} ${txt}`); return r.resolve(p); }
    if (r.kind === 'point' && r.base && /^-?\d*\.?\d+$/.test(txt)) {   // ป้อนระยะตรงตามทิศเคอร์เซอร์
      const c = curPick() || s2w(cursorS), a = Geo.ang(r.base, c), d = parseFloat(txt);
      return r.resolve({ x: r.base.x + d * Math.cos(a), y: r.base.y + d * Math.sin(a) });
    }
  }
  if (r.kind === 'number') { const v = r.angle ? Geo.parseAngle(txt) : parseFloat(txt); if (isFinite(v)) return r.resolve(v); }
  if (/^[A-Za-z?]+$/.test(txt) && COMMANDS[resolveAlias(txt)] && (r.kind === 'select' || r.kind === 'point')) { cancelCmd(); setTimeout(() => runByName(txt), 0); return; }
  log('ค่าที่ป้อนไม่ถูกต้อง', 'e');
}
function resolveAlias(t) { t = t.toUpperCase(); return ALIAS[t] || t; }
function runByName(t) { const n = resolveAlias(t); if (COMMANDS[n]) runCommand(n); else log(`ไม่รู้จักคำสั่ง "${t}" — พิมพ์ HELP เพื่อดูรายการคำสั่ง`, 'e'); }
async function runCommand(name) {
  const def = COMMANDS[name]; if (!def) return;
  if (def.instant) { try { await def.fn(); } catch (e) { if (!(e instanceof Cancel)) { console.error(e); log('ผิดพลาด: ' + e.message, 'e'); } } return; }
  // กดปุ่มคำสั่งเดิมซ้ำระหว่างกำลังเลือกวัตถุ = กด Enter (ยืนยันการเลือก)
  if (Cmd.active === name && Cmd.req && Cmd.req.kind === 'select') { submit(''); return; }
  if (Cmd.req) { const keep = [...sel]; cancelCmd(); await new Promise(r => setTimeout(r, 0)); if (def.sel) keep.forEach(e => S.ents.includes(e) && sel.add(e)); }
  const id = ++Cmd.run; Cmd.active = name; Cmd.marked = false; Cmd.pre = sel.size > 0 && def.sel; if (!def.sel && !def.keepSel) { sel.clear(); }
  if (!def.norepeat) Cmd.last = name;
  log(`คำสั่ง: ${name}${def.th ? '  (' + def.th + ')' : ''}`);
  document.querySelectorAll('#toolbar button').forEach(b => b.classList.toggle('active', b.dataset.cmd === name));
  uiSync();
  let ok = false;
  try { await def.fn(); ok = true; }
  catch (e) { if (e instanceof Cancel) log('*ยกเลิก*'); else { console.error(e); log('ผิดพลาด: ' + e.message, 'e'); } }
  finally {
    if (Cmd.run === id) {
      Cmd.active = null; Cmd.req = null; setPrompt('คำสั่ง:'); setKeywords([]); snapPt = null;
      if (def.sel && ok) sel.clear();
      document.querySelectorAll('#toolbar button.active').forEach(b => b.classList.remove('active'));
      if (Cmd.marked) changed(); else redraw();
      uiSync();
    }
  }
}
let mSyncT = 0; function mSync() { if (!mSyncT) mSyncT = setTimeout(() => { mSyncT = 0; if (typeof Mobile !== 'undefined') Mobile.sync(); }, 0); }
function uiSync() { if (typeof Mobile !== 'undefined') Mobile.sync(); if (typeof UI !== 'undefined') UI.selChanged(); }

// ======================= เครื่องมือช่วยคำสั่ง =======================
const ptOf = (x, y) => ({ x, y });
const moved = (list, m) => list.map(e => xformEnt(copyEnt(e), m));
function nextPN() { const n = S.set.nextPN; S.set.nextPN = (typeof n === 'number') ? n + 1 : n; return n; }
function bumpPN() { let mx = 0; for (const e of S.ents) if (e.type === 'point' && /^\d+$/.test(String(e.pn))) mx = Math.max(mx, +e.pn); if (mx >= S.set.nextPN) S.set.nextPN = mx + 1; }
function areaInfo(pts) {
  const A = Geo.polyArea(pts), P = Geo.polyLen(pts, true);
  return `พื้นที่ = ${A.toFixed(S.set.dec)} ตร.ม.  (${Geo.raiNganWa(A)})\nเส้นรอบรูป = ${P.toFixed(S.set.dec)} ม.`;
}
function llText(p) { const ll = Geo.toWGS(S.set.crs, p.x, p.y); return ll ? `Lat ${ll.lat.toFixed(7)}  Lon ${ll.lon.toFixed(7)}` : ''; }
function plinePts(e) { // จุดของวัตถุ (สำหรับพื้นที่)
  if (e.type === 'pline') return e.pts;
  if (e.type === 'circle') return Array.from({ length: 360 }, (_, i) => arcPt(e, i * Math.PI / 180));
  return null;
}
function offsetPts(pts, closed, d) {
  pts = pts.filter((p, i) => i === 0 || Geo.dist(p, pts[i - 1]) > 1e-9); if (closed && pts.length > 2 && Geo.dist(pts[0], pts[pts.length - 1]) < 1e-9) pts.pop();
  const n = pts.length, cnt = closed ? n : n - 1, segs = [];
  for (let i = 0; i < cnt; i++) { const a = pts[i], b = pts[(i + 1) % n], L = Geo.dist(a, b), nx = -(b.y - a.y) / L * d, ny = (b.x - a.x) / L * d; segs.push({ a: { x: a.x + nx, y: a.y + ny }, b: { x: b.x + nx, y: b.y + ny } }); }
  const out = [];
  for (let i = 0; i < n; i++) {
    if (!closed && i === 0) { out.push(segs[0].a); continue; }
    if (!closed && i === n - 1) { out.push(segs[cnt - 1].b); continue; }
    const s1 = segs[(i - 1 + cnt) % cnt], s2 = segs[i % cnt], x = Geo.segSeg(s1.a, s1.b, s2.a, s2.b, true);
    out.push(x ? { x: x.x, y: x.y } : s2.a);
  }
  return out;
}
function offsetEnt(e, d, side) {
  const c = copyEnt(e);
  if (e.type === 'line') {
    const a = ptOf(e.x1, e.y1), b = ptOf(e.x2, e.y2), L = Geo.dist(a, b), sg = ((b.x - a.x) * (side.y - a.y) - (b.y - a.y) * (side.x - a.x)) > 0 ? 1 : -1;
    const nx = -(b.y - a.y) / L * d * sg, ny = (b.x - a.x) / L * d * sg; c.x1 += nx; c.x2 += nx; c.y1 += ny; c.y2 += ny; return c;
  }
  if (e.type === 'circle' || e.type === 'arc') { const r = e.r + (Geo.dist(side, e) > e.r ? d : -d); if (r <= 0) return null; c.r = r; return c; }
  if (e.type === 'pline') {
    let best = null; for (const pr of prims(e)) { const r = Geo.nearSeg(side, pr.a, pr.b); if (!best || r.d < best.d) best = { ...r, pr }; }
    const { a, b } = best.pr, sg = ((b.x - a.x) * (side.y - a.y) - (b.y - a.y) * (side.x - a.x)) > 0 ? 1 : -1;
    c.pts = offsetPts(e.pts, e.closed, d * sg); return c;
  }
  return null;
}
// พารามิเตอร์จุดตัดของส่วนเส้นตรง a-b กับขอบตัด
function segParams(a, b, cutters) {
  const ts = [];
  for (const C of cutters) {
    if (C.t === 's') { const r = Geo.segSeg(a, b, C.a, C.b); if (r) ts.push(r.t); }
    else for (const q of Geo.segCircle(a, b, C.c, C.r)) if (onArc(C, q)) ts.push(q.t);
  }
  return ts;
}
let trimEdges = null;   // ขอบตัดที่ผู้ใช้เลือกเอง (null = ทุกวัตถุ แบบ Quick mode ของ CAD)
function cuttersFor(e) {
  const b = bb(e), out = [];
  for (const o of S.ents) { if (o === e || !visible(o) || (trimEdges && !trimEdges.has(o))) continue; const q = bb(o); if (q[2] < b[0] || q[0] > b[2] || q[3] < b[1] || q[1] > b[3]) continue; out.push(...prims(o)); }
  return out;
}
// ลากผ่านหลายเส้น (TRIM/EXTEND): คืนจุดที่ใช้แทนการแตะ
//  เส้น Fence = จุดที่เส้นลากตัดกับวัตถุ · กรอบ = กลางช่วงของวัตถุที่อยู่ในกรอบ (แบบ Crossing ของ CAD)
function multiPicks(m, filter) {
  const out = [], R = [Math.min(m.a.x, m.b.x), Math.min(m.a.y, m.b.y), Math.max(m.a.x, m.b.x), Math.max(m.a.y, m.b.y)];
  const inR = q => q.x >= R[0] - 1e-9 && q.x <= R[2] + 1e-9 && q.y >= R[1] - 1e-9 && q.y <= R[3] + 1e-9;
  const edges = [[{ x: R[0], y: R[1] }, { x: R[2], y: R[1] }], [{ x: R[2], y: R[1] }, { x: R[2], y: R[3] }], [{ x: R[2], y: R[3] }, { x: R[0], y: R[3] }], [{ x: R[0], y: R[3] }, { x: R[0], y: R[1] }]];
  for (const e of S.ents) {
    if (!filter(e)) continue; const q = bb(e); if (q[2] < R[0] || q[0] > R[2] || q[3] < R[1] || q[1] > R[3]) continue;
    if (!m.line && m.win && !(q[0] >= R[0] && q[2] <= R[2] && q[1] >= R[1] && q[3] <= R[3])) continue;   // Window: เฉพาะที่อยู่ในกรอบทั้งตัว
    for (const P of prims(e)) {
      if (m.line) {
        if (P.t === 's') { const r = Geo.segSeg(P.a, P.b, m.a, m.b); if (r) out.push({ e, p: { x: r.x, y: r.y } }); }
        else for (const x of Geo.segCircle(m.a, m.b, P.c, P.r)) if (onArc(P, x)) out.push({ e, p: { x: x.x, y: x.y } });
      } else if (P.t === 's') {
        const ts = [0, 1]; for (const [c, d] of edges) { const r = Geo.segSeg(P.a, P.b, c, d); if (r) ts.push(r.t); } ts.sort((a, b) => a - b);
        for (let i = 0; i < ts.length - 1; i++) { if (ts[i + 1] - ts[i] < 1e-9) continue; const t = (ts[i] + ts[i + 1]) / 2, p = { x: P.a.x + (P.b.x - P.a.x) * t, y: P.a.y + (P.b.y - P.a.y) * t }; if (inR(p)) out.push({ e, p }); }
      } else {
        const a1 = P.a1 === undefined ? 0 : P.a1, span = P.a1 === undefined ? Math.PI * 2 : Geo.normA(P.a2 - P.a1), N = 90; let run = null;
        for (let i = 0; i <= N; i++) { const a = a1 + span * i / N, p = { x: P.c.x + P.r * Math.cos(a), y: P.c.y + P.r * Math.sin(a) }; if (inR(p)) (run = run || []).push(p); else if (run) { out.push({ e, p: run[run.length >> 1] }); run = null; } }
        if (run) out.push({ e, p: run[run.length >> 1] });
      }
    }
  }
  return out;
}
// ทำ fn(วัตถุ, จุด) กับทุกจุดจากการลาก — นับเป็น Undo ครั้งเดียว
function applyMulti(m, filter, fn, onePerEnt) {
  const picks = multiPicks(m, filter), tol = 3 / view.k, done = new Set(); let n = 0; Cmd.marked = false;
  for (const { e, p } of picks) {
    const t = S.ents.includes(e) ? e : hitTest(p, tol, filter); if (!t || (onePerEnt && done.has(t))) continue;
    if (fn(t, p) !== false) { n++; done.add(t); }
  }
  return n;
}
// ผลจาก getEnt({multi}) → รายการวัตถุ (แตะ = 1 ชิ้น, ลากกรอบ = ตามกติกา Window/Crossing)
const entsOf = (h, filter) => h.multi ? [...new Set(multiPicks(h, filter).map(x => x.e))] : [h.e];
const trimmable = e => editable(e) && ['line', 'pline', 'circle', 'arc'].includes(e.type);
function trimEnt(e, pick) {
  const cut = cuttersFor(e), eps = 1e-7, base = { layer: e.layer, color: e.color };
  const loHi = (ts, tp) => { let lo = null, hi = null; for (const t of ts) { if (t < tp - eps && (lo === null || t > lo)) lo = t; if (t > tp + eps && (hi === null || t < hi)) hi = t; } return [lo, hi]; };
  if (e.type === 'line') {
    const a = ptOf(e.x1, e.y1), b = ptOf(e.x2, e.y2), ts = segParams(a, b, cut).filter(t => t > eps && t < 1 - eps), tp = Geo.nearSeg(pick, a, b).t;
    const [lo, hi] = loHi(ts, tp), P = t => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
    mark(); delEnts([e]);
    if (lo !== null) { const q = P(lo); addEnt({ type: 'line', ...base, x1: a.x, y1: a.y, x2: q.x, y2: q.y }); }
    if (hi !== null) { const q = P(hi); addEnt({ type: 'line', ...base, x1: q.x, y1: q.y, x2: b.x, y2: b.y }); }
    return true;
  }
  if (e.type === 'pline') {
    const pr = prims(e), cnt = pr.length, n = e.pts.length; let ts = [];
    pr.forEach((s, i) => segParams(s.a, s.b, cut).forEach(t => ts.push(i + Math.max(0, Math.min(1, t)))));
    let sp = 0, bd = Infinity; pr.forEach((s, i) => { const r = Geo.nearSeg(pick, s.a, s.b); if (r.d < bd) { bd = r.d; sp = i + r.t; } });
    const at = s => { const i = Math.min(cnt - 1, Math.floor(s)), t = s - i; return { x: pr[i].a.x + (pr[i].b.x - pr[i].a.x) * t, y: pr[i].a.y + (pr[i].b.y - pr[i].a.y) * t }; };
    const sub = (s1, s2) => { const o = [at(s1)]; for (let k = Math.floor(s1) + 1; k <= Math.ceil(s2) - 1; k++) o.push(e.pts[k % n]); o.push(at(s2 > cnt ? s2 - cnt : s2)); return o; };
    if (!e.closed) {
      ts = ts.filter(t => t > eps && t < cnt - eps); const [lo, hi] = loHi(ts, sp);
      mark(); delEnts([e]);
      if (lo !== null) addEnt({ type: 'pline', ...base, pts: sub(0, lo), closed: false });
      if (hi !== null) addEnt({ type: 'pline', ...base, pts: sub(hi, cnt), closed: false });
      return true;
    }
    ts = [...new Set(ts.map(t => +t.toFixed(9) % cnt))].sort((a, b) => a - b);
    if (ts.length < 2) { log('เส้นปิดต้องมีจุดตัดอย่างน้อย 2 จุด', 'e'); return false; }
    let [lo, hi] = loHi(ts, sp); if (lo === null) lo = ts[ts.length - 1]; if (hi === null) hi = ts[0];
    const s2 = lo <= hi ? lo + cnt : lo;
    mark(); delEnts([e]);
    const at2 = s => at(s >= cnt ? s - cnt : s);
    const o = [at2(hi)]; for (let k = Math.floor(hi) + 1; k <= Math.ceil(s2) - 1; k++) o.push(e.pts[k % n]); o.push(at2(s2));
    addEnt({ type: 'pline', ...base, pts: o, closed: false }); return true;
  }
  if (e.type === 'circle' || e.type === 'arc') {
    const me = { t: 'c', c: ptOf(e.x, e.y), r: e.r, a1: e.a1, a2: e.a2 }; let A = [];
    for (const C of cut) for (const q of (C.t === 's' ? Geo.segCircle(C.a, C.b, me.c, me.r) : Geo.circleCircle(C.c, C.r, me.c, me.r).filter(q => onArc(C, q)))) A.push(Math.atan2(q.y - e.y, q.x - e.x));
    const pa = Math.atan2(pick.y - e.y, pick.x - e.x);
    if (e.type === 'circle') {
      A = A.map(Geo.normA).sort((a, b) => a - b); if (A.length < 2) { log('วงกลมต้องมีจุดตัดอย่างน้อย 2 จุด', 'e'); return false; }
      const p = Geo.normA(pa); let lo = null, hi = null; for (const a of A) { if (a < p) lo = a; if (a > p && hi === null) hi = a; }
      if (lo === null) lo = A[A.length - 1]; if (hi === null) hi = A[0];
      mark(); delEnts([e]); addEnt({ type: 'arc', ...base, x: e.x, y: e.y, r: e.r, a1: hi, a2: lo }); return true;
    }
    const span = Geo.normA(e.a2 - e.a1), rel = a => Geo.normA(a - e.a1);
    const ts = A.filter(a => onArc(me, arcPt(e, a))).map(rel).filter(t => t > eps && t < span - eps);
    const [lo, hi] = loHi(ts, rel(pa));
    mark(); delEnts([e]);
    if (lo !== null) addEnt({ type: 'arc', ...base, x: e.x, y: e.y, r: e.r, a1: e.a1, a2: e.a1 + lo });
    if (hi !== null) addEnt({ type: 'arc', ...base, x: e.x, y: e.y, r: e.r, a1: e.a1 + hi, a2: e.a2 });
    return true;
  }
  log('ตัดได้เฉพาะ เส้น/โพลีไลน์/วงกลม/ส่วนโค้ง', 'e'); return false;
}
function extendEnt(e, pick) {
  const cut = S.ents.filter(o => o !== e && visible(o)).flatMap(prims);
  const ray = (A, B) => {
    let best = null;
    for (const C of cut) {
      if (C.t === 's') { const r = Geo.segSeg(A, B, C.a, C.b, true); if (r && r.u >= -1e-9 && r.u <= 1 + 1e-9 && r.t > 1 + 1e-9 && (best === null || r.t < best)) best = r.t; }
      else for (const q of Geo.segCircle(A, B, C.c, C.r, true)) if (q.t > 1 + 1e-9 && onArc(C, q) && (best === null || q.t < best)) best = q.t;
    }
    return best === null ? null : { x: A.x + (B.x - A.x) * best, y: A.y + (B.y - A.y) * best };
  };
  if (e.type === 'line') {
    const a = ptOf(e.x1, e.y1), b = ptOf(e.x2, e.y2), endB = Geo.dist(pick, b) < Geo.dist(pick, a);
    const q = endB ? ray(a, b) : ray(b, a); if (!q) return false;
    mark(); if (endB) { e.x2 = q.x; e.y2 = q.y; } else { e.x1 = q.x; e.y1 = q.y; } touch(e); return true;
  }
  if (e.type === 'pline' && !e.closed && e.pts.length > 1) {
    const P = e.pts, n = P.length, endB = Geo.dist(pick, P[n - 1]) < Geo.dist(pick, P[0]);
    const q = endB ? ray(P[n - 2], P[n - 1]) : ray(P[1], P[0]); if (!q) return false;
    mark(); if (endB) P[n - 1] = q; else P[0] = q; touch(e); return true;
  }
  log('ยืดได้เฉพาะ เส้น และ โพลีไลน์เปิด', 'e'); return false;
}
function explodeEnt(e) {
  const base = { layer: e.layer, color: e.color };
  if (e.type === 'pline') return prims(e).map(s => ({ type: 'line', ...base, x1: s.a.x, y1: s.a.y, x2: s.b.x, y2: s.b.y }));
  if (e.type === 'dim') {
    const D = dimParts(e), o = D.lines.map(l => ({ type: 'line', ...base, ...l }));
    o.push({ type: 'text', ...base, x: D.text.x, y: D.text.y, h: D.text.h, rot: D.text.rot, ha: 1, va: 1, s: D.text.s });
    return o;
  }
  if (EXT[e.type] && EXT[e.type].explode) return EXT[e.type].explode(e).map(x => ({ ...base, ...x }));
  return null;
}

// ======================= คำสั่ง =======================
const KW_UC = [['U', 'ย้อน(U)'], ['C', 'ปิด(C)']];
const COMMANDS = {
  LINE: { th: 'เส้นตรง', fn: async () => {
    let p0 = await getPoint('จุดเริ่มต้น (คลิก หรือพิมพ์ E,N)'); if (!p0) return; lastPt = p0;
    const start = p0, made = [], pts = [p0];
    for (;;) {
      const p = await getPoint('จุดถัดไป (หรือ @ระยะ<มุม, Enter จบ)', { base: p0, kw: made.length >= 2 ? KW_UC : [KW_UC[0]] });
      if (!p) break;
      if (p === 'U') { if (made.length) { delEnts([made.pop()]); pts.pop(); p0 = pts[pts.length - 1]; redraw(); } continue; }
      const q = p === 'C' ? start : p; mark();
      made.push(addEnt({ type: 'line', x1: p0.x, y1: p0.y, x2: q.x, y2: q.y })); redraw();
      if (p === 'C') break; pts.push(q); p0 = lastPt = q;
    }
  } },
  PLINE: { th: 'โพลีไลน์', fn: async () => {
    const p0 = await getPoint('จุดเริ่มต้น'); if (!p0) return; const pts = [p0]; let closed = false;
    for (;;) {
      const last = pts[pts.length - 1];
      const p = await getPoint(`จุดถัดไป (จุดที่ ${pts.length + 1}, Enter จบ)`, { base: last, kw: pts.length >= 3 ? KW_UC : [KW_UC[0]], preview: c => [{ type: 'pline', pts: [...pts, c], closed: false }] });
      if (!p) break; if (p === 'U') { if (pts.length > 1) pts.pop(); continue; } if (p === 'C') { closed = true; break; }
      pts.push(p); lastPt = p;
    }
    if (pts.length > 1) { mark(); addEnt({ type: 'pline', pts, closed }); if (closed) log(areaInfo(pts).replace('\n', '  '), 'r'); }
  } },
  CIRCLE: { th: 'วงกลม', fn: async () => {
    let c = await getPoint('จุดศูนย์กลาง หรือ [3 จุด(3P)]', { kw: [['3P', '3 จุด']] }); if (!c) return;
    if (c === '3P') {
      const a = await getPoint('จุดที่ 1'); if (!a) return; const b = await getPoint('จุดที่ 2', { base: a }); if (!b) return;
      const d = await getPoint('จุดที่ 3', { base: b, preview: q => { const k = Geo.circle3(a, b, q); return k ? [{ type: 'circle', x: k.x, y: k.y, r: k.r }] : []; } });
      const k = d && Geo.circle3(a, b, d); if (k) { mark(); addEnt({ type: 'circle', x: k.x, y: k.y, r: k.r }); } return;
    }
    let r = await getNum('รัศมี หรือ [เส้นผ่านศูนย์กลาง(D)]', { base: c, allowPt: true, kw: [['D', 'เส้นผ่านศก.(D)']], preview: q => [{ type: 'circle', x: c.x, y: c.y, r: Geo.dist(c, q) }] });
    if (r === 'D') { r = await getNum('เส้นผ่านศูนย์กลาง', { base: c, allowPt: true, preview: q => [{ type: 'circle', x: c.x, y: c.y, r: Geo.dist(c, q) / 2 }] }); if (r && typeof r === 'object') r = Geo.dist(c, r) * 2; r = r / 2; }
    if (r && typeof r === 'object') r = Geo.dist(c, r);
    if (r > 0) { mark(); addEnt({ type: 'circle', x: c.x, y: c.y, r }); log(`รัศมี ${fmt(r)}  พื้นที่ ${(Math.PI * r * r).toFixed(S.set.dec)} ตร.ม.`, 'r'); }
  } },
  ARC: { th: 'ส่วนโค้ง 3 จุด', fn: async () => {
    const a = await getPoint('จุดเริ่มโค้ง'); if (!a) return; const b = await getPoint('จุดที่สองบนโค้ง', { base: a }); if (!b) return;
    const mk = c => { const k = Geo.circle3(a, b, c); if (!k) return null; let a1 = Math.atan2(a.y - k.y, a.x - k.x), a2 = Math.atan2(c.y - k.y, c.x - k.x), am = Math.atan2(b.y - k.y, b.x - k.x); if (!Geo.angIn(am, a1, a2)) [a1, a2] = [a2, a1]; return { type: 'arc', x: k.x, y: k.y, r: k.r, a1, a2 }; };
    const c = await getPoint('จุดปลายโค้ง', { base: b, preview: q => { const k = mk(q); return k ? [k] : []; } }); if (!c) return;
    const k = mk(c); if (k) { mark(); addEnt(k); }
  } },
  RECTANG: { th: 'สี่เหลี่ยม', fn: async () => {
    const a = await getPoint('มุมแรก'); if (!a) return;
    const rect = b => [a, { x: b.x, y: a.y }, b, { x: a.x, y: b.y }];
    const b = await getPoint('มุมตรงข้าม (หรือ @กว้าง,ยาว)', { base: a, rubber: false, preview: q => [{ type: 'pline', pts: rect(q), closed: true }] }); if (!b) return;
    mark(); addEnt({ type: 'pline', pts: rect(b), closed: true });
  } },
  POINT: { th: 'จุดพิกัด', fn: async () => {
    for (;;) {
      const p = await getPoint(`ตำแหน่งจุดที่ ${S.set.nextPN} (คลิก หรือพิมพ์ ${S.set.order === 'NE' ? 'N,E' : 'E,N'} หรือ ${S.set.order === 'NE' ? 'N,E' : 'E,N'},Z ; Enter จบ)`);
      if (!p) break; mark(); addEnt({ type: 'point', x: p.x, y: p.y, z: p.z ?? '', pn: String(nextPN()), d: '' }); lastPt = p; redraw();
    }
  } },
  TEXT: { th: 'ข้อความ', fn: async () => {
    const p = await getPoint('จุดเริ่มข้อความ'); if (!p) return;
    const dh = S.set.lastTH || pm(S.set.textMM || 2.5);
    let h = await getNum(`ความสูงตัวอักษร <${fmt(dh)}>`, { base: p, def: dh, allowPt: true }); if (typeof h === 'object') h = Geo.dist(p, h);
    let r = await getNum('มุมหมุน (องศา) <0>', { base: p, def: 0, angle: true, allowPt: true }); if (typeof r === 'object') r = Geo.ang(p, r) * Geo.R2D;
    const s = await getStr('พิมพ์ข้อความ'); if (!s) return;
    S.set.lastTH = h; mark(); addEnt({ type: 'text', x: p.x, y: p.y, h, rot: r * Geo.D2R, s, ha: 0, va: 0 });
  } },
  DIMALIGNED: { th: 'บอกระยะ', fn: async () => {
    for (;;) {
      const a = await getPoint('จุดที่ 1 ของระยะ (Enter จบ)'); if (!a) return; const b = await getPoint('จุดที่ 2', { base: a }); if (!b) return;
      const mk = q => { const L = Geo.dist(a, b) || 1, n = { x: -(b.y - a.y) / L, y: (b.x - a.x) / L }; return { type: 'dim', x1: a.x, y1: a.y, x2: b.x, y2: b.y, off: (q.x - a.x) * n.x + (q.y - a.y) * n.y }; };
      const c = await getPoint('ตำแหน่งเส้นบอกระยะ', { base: b, rubber: false, preview: q => [mk(q)] }); if (!c) return;
      if (!S.layers.DIM) S.layers.DIM = { color: '#00ff00', on: true, lock: false };
      mark(); addEnt({ ...mk(c), layer: 'DIM' }); redraw();
    }
  } },
  MOVE: { th: 'ย้าย', sel: true, fn: async () => {
    const L = await getSel('เลือกวัตถุที่จะย้าย'); if (!L.length) return;
    const b = await getPoint('จุดฐาน (หรือพิมพ์ระยะเลื่อน dE,dN)'); if (!b) return;
    const t = await getPoint('จุดปลายทาง (Enter = ใช้จุดฐานเป็นระยะเลื่อน)', { base: b, preview: q => moved(L, MX.tr(q.x - b.x, q.y - b.y)) });
    const m = t ? MX.tr(t.x - b.x, t.y - b.y) : MX.tr(b.x, b.y); mark(); L.forEach(e => xformEnt(e, m)); log(`ย้าย ${L.length} วัตถุ`);
  } },
  COPY: { th: 'คัดลอก', sel: true, fn: async () => {
    const L = await getSel('เลือกวัตถุที่จะคัดลอก'); if (!L.length) return;
    const b = await getPoint('จุดฐาน'); if (!b) return;
    for (;;) {
      const t = await getPoint('จุดปลายทาง (Enter จบ)', { base: b, preview: q => moved(L, MX.tr(q.x - b.x, q.y - b.y)) }); if (!t) break;
      mark(); regroup(moved(L, MX.tr(t.x - b.x, t.y - b.y))).forEach(addEnt); redraw();
    }
  } },
  ROTATE: { th: 'หมุน', sel: true, fn: async () => {
    const L = await getSel('เลือกวัตถุที่จะหมุน'); if (!L.length) return;
    const c = await getPoint('จุดหมุน'); if (!c) return;
    let a = await getNum('มุมหมุน (องศา ทวนเข็ม) หรือ [อ้างอิง(R)]', { base: c, angle: true, allowPt: true, kw: [['R', 'อ้างอิง(R)']], preview: q => moved(L, MX.rot(Geo.ang(c, q), c)) });
    let rad;
    if (a === 'R') {
      const r1 = await getPoint('มุมอ้างอิง: จุดแรก'); if (!r1) return; const r2 = await getPoint('มุมอ้างอิง: จุดที่สอง', { base: r1 }); if (!r2) return;
      const ref = Geo.ang(r1, r2); let n = await getNum('มุมใหม่ (องศา) หรือคลิกจุด', { base: c, angle: true, allowPt: true, preview: q => moved(L, MX.rot(Geo.ang(c, q) - ref, c)) });
      if (n === null) return; rad = (typeof n === 'object' ? Geo.ang(c, n) : n * Geo.D2R) - ref;
    } else if (a === null) return; else rad = typeof a === 'object' ? Geo.ang(c, a) : a * Geo.D2R;
    mark(); L.forEach(e => xformEnt(e, MX.rot(rad, c))); log(`หมุน ${(rad * Geo.R2D).toFixed(4)}°`);
  } },
  SCALE: { th: 'ย่อ/ขยาย', sel: true, fn: async () => {
    const L = await getSel('เลือกวัตถุที่จะย่อ/ขยาย'); if (!L.length) return;
    const c = await getPoint('จุดฐาน'); if (!c) return;
    let f = await getNum('ตัวคูณสเกล หรือ [อ้างอิง(R)]', { base: c, allowPt: true, kw: [['R', 'อ้างอิง(R)']], preview: q => moved(L, MX.sc(Math.max(1e-9, Geo.dist(c, q)), c)) });
    if (f === 'R') {
      let r = await getNum('ความยาวอ้างอิง (พิมพ์ค่า หรือคลิก 2 จุด)', { allowPt: true }); if (r === null) return;
      if (typeof r === 'object') { const r2 = await getPoint('จุดที่สองของความยาวอ้างอิง', { base: r }); if (!r2) return; r = Geo.dist(r, r2); }
      let n = await getNum(`ความยาวใหม่ (อ้างอิง ${fmt(r)})`, { base: c, allowPt: true, preview: q => moved(L, MX.sc(Geo.dist(c, q) / r, c)) }); if (n === null) return;
      if (typeof n === 'object') n = Geo.dist(c, n); f = n / r;
    } else if (f === null) return; else if (typeof f === 'object') f = Geo.dist(c, f);
    if (!(f > 0)) return log('ตัวคูณต้องมากกว่า 0', 'e');
    mark(); L.forEach(e => xformEnt(e, MX.sc(f, c))); log(`สเกล × ${f.toFixed(6)}`, 'r');
  } },
  MIRROR: { th: 'สะท้อน', sel: true, fn: async () => {
    const L = await getSel('เลือกวัตถุที่จะสะท้อน'); if (!L.length) return;
    const a = await getPoint('จุดแรกของแนวสะท้อน'); if (!a) return;
    const b = await getPoint('จุดที่สองของแนวสะท้อน', { base: a, preview: q => Geo.dist(a, q) > 0 ? moved(L, MX.mir(a, q)) : [] }); if (!b) return;
    const del = await yesNo('ลบวัตถุต้นฉบับ?', 'N'); mark();
    if (del) L.forEach(e => xformEnt(e, MX.mir(a, b))); else regroup(moved(L, MX.mir(a, b))).forEach(addEnt);
  } },
  ALIGN: { th: 'จัดแนว (AL)', sel: true, fn: async () => {
    const L = await getSel('เลือกวัตถุที่จะจัดแนว'); if (!L.length) return;
    const s1 = await getPoint('จุดต้นทางที่ 1'); if (!s1) return;
    const d1 = await getPoint('จุดปลายทางที่ 1', { base: s1 }); if (!d1) return;
    const s2 = await getPoint('จุดต้นทางที่ 2 (Enter = ย้ายอย่างเดียว)');
    if (!s2) { mark(); L.forEach(e => xformEnt(e, MX.tr(d1.x - s1.x, d1.y - s1.y))); return; }
    const d2 = await getPoint('จุดปลายทางที่ 2', { base: s2 }); if (!d2) return;
    const sc = await yesNo('ปรับสเกลวัตถุตามจุดอ้างอิง?', 'N');
    const rot = Geo.ang(d1, d2) - Geo.ang(s1, s2), f = sc ? Geo.dist(d1, d2) / Geo.dist(s1, s2) : 1;
    const m = MX.mul(MX.tr(d1.x, d1.y), MX.mul(MX.rot(rot, { x: 0, y: 0 }), MX.mul(MX.sc(f, { x: 0, y: 0 }), MX.tr(-s1.x, -s1.y))));
    mark(); L.forEach(e => xformEnt(e, m));
    log(`จัดแนว: หมุน ${(rot * Geo.R2D).toFixed(5)}°  สเกล ${f.toFixed(6)}`, 'r');
  } },
  OFFSET: { th: 'ระยะขนาน', fn: async () => {
    let d = await getNum(`ระยะ offset <${fmt(S.set.lastOff || 1)}>`, { def: S.set.lastOff || 1, allowPt: true }); if (d === null) return;
    if (typeof d === 'object') { const q = await getPoint('จุดที่สอง', { base: d }); if (!q) return; d = Geo.dist(d, q); }
    S.set.lastOff = d;
    const offOK = e => editable(e) && ['line', 'pline', 'circle', 'arc'].includes(e.type);
    log(`OFFSET ระยะ ${fmt(d)}: แตะทีละเส้น หรือลากกรอบเลือกหลายเส้น — ซ้าย→ขวา (น้ำเงิน) = เส้นที่อยู่ในกรอบทั้งตัว, ขวา→ซ้าย (เขียว) = เส้นที่ทับกรอบ แล้วแตะด้านที่ต้องการ`);
    for (;;) {
      const h = await getEnt(`เลือกวัตถุที่จะ offset ${fmt(d)} — แตะ หรือลากกรอบหลายเส้น (Enter จบ)`, { multi: true, filter: offOK }); if (!h) break;
      const L = h.multi ? [...new Set(multiPicks(h, offOK).map(x => x.e))] : [h.e];
      if (!L.length) { log('ไม่มีเส้นที่ offset ได้ในกรอบ', 'e'); continue; }
      sel.clear(); L.forEach(e => sel.add(e)); redraw();
      const side = await getPoint(`แตะด้านที่ต้องการ (${L.length} วัตถุ)`, { preview: q => L.map(e => offsetEnt(e, d, q)).filter(Boolean) }); sel.clear(); if (!side) break;
      const O = L.map(e => offsetEnt(e, d, side)).filter(Boolean);
      if (O.length) { mark(); O.forEach(addEnt); if (L.length > 1) log(`offset ${O.length} วัตถุ`, 'r'); } else log('offset วัตถุนี้ไม่ได้', 'e');
      Cmd.marked = false; redraw();
    }
  } },
  TRIM: { th: 'ตัด', fn: () => trimExtend(true) },
  EXTEND: { th: 'ยืด', fn: () => trimExtend(false) },
  STRETCH: { th: 'ยืดด้วยกรอบ', fn: () => stretchCmd() },
  ERASE: { th: 'ลบ', sel: true, fn: async () => { const L = await getSel('เลือกวัตถุที่จะลบ'); if (!L.length) return; mark(); delEnts(L); log(`ลบ ${L.length} วัตถุ`); } },
  EXPLODE: { th: 'ระเบิด', sel: true, fn: async () => {
    const L = await getSel('เลือกโพลีไลน์/เส้นบอกระยะ'); let n = 0;
    for (const e of L) { const o = explodeEnt(e); if (o) { mark(); delEnts([e]); o.forEach(addEnt); n++; } }
    log(`ระเบิด ${n} วัตถุ`);
  } },
  JOIN: { th: 'รวมเส้น', sel: true, fn: async () => {
    const L = (await getSel('เลือกเส้น/โพลีไลน์ที่ต่อกัน')).filter(e => e.type === 'line' || (e.type === 'pline' && !e.closed)); if (L.length < 2) return;
    const tol = 1e-4; let chains = L.map(e => e.type === 'line' ? [ptOf(e.x1, e.y1), ptOf(e.x2, e.y2)] : e.pts.slice());
    let changedAny = true;
    while (changedAny) {
      changedAny = false;
      outer: for (let i = 0; i < chains.length; i++) for (let j = i + 1; j < chains.length; j++) {
        const a = chains[i], b = chains[j], A0 = a[0], A1 = a[a.length - 1], B0 = b[0], B1 = b[b.length - 1]; let m = null;
        if (Geo.dist(A1, B0) < tol) m = a.concat(b.slice(1)); else if (Geo.dist(A1, B1) < tol) m = a.concat(b.slice(0, -1).reverse());
        else if (Geo.dist(A0, B1) < tol) m = b.concat(a.slice(1)); else if (Geo.dist(A0, B0) < tol) m = b.slice().reverse().concat(a.slice(1));
        if (m) { chains[i] = m; chains.splice(j, 1); changedAny = true; break outer; }
      }
    }
    mark(); const lay = L[0].layer; delEnts(L);
    chains.forEach(c => { const closed = c.length > 3 && Geo.dist(c[0], c[c.length - 1]) < tol; if (closed) c.pop(); addEnt({ type: 'pline', layer: lay, pts: c, closed }); });
    log(`รวมเป็น ${chains.length} โพลีไลน์`);
  } },
  MATCHPROP: { th: 'คัดลอกคุณสมบัติ', fn: async () => {
    const h = await getEnt('เลือกวัตถุต้นแบบ'); if (!h) return;
    const src = h.e;
    const L = (await pickSet('เลือกวัตถุปลายทาง (แตะหรือลากคลุมได้หลายชิ้น)')).filter(e => e !== src); sel.clear();
    if (L.length) { mark(); for (const t of L) { t.layer = src.layer; t.color = src.color; if (src.h && t.type === 'text') t.h = src.h; touch(t); } log(`คัดลอกคุณสมบัติไป ${L.length} วัตถุ`, 'r'); }
  } },
  DIST: { th: 'วัดระยะ', fn: async () => {
    const a = await getPoint('จุดที่ 1'); if (!a) return; const b = await getPoint('จุดที่ 2', { base: a }); if (!b) return;
    const mf = S.set.mfac || 1, d = Geo.dist(a, b) * mf, dE = (b.x - a.x) * mf, dN = (b.y - a.y) * mf, az = Geo.azimuth(a, b);
    let msg = `ระยะ = ${d.toFixed(S.set.dec)} ${S.set.units === 'mm' ? 'มม.' : 'ม.'}\nΔE = ${dE.toFixed(S.set.dec)}  ΔN = ${dN.toFixed(S.set.dec)}\nอะซิมุท = ${Geo.toDMS(az)}  (${az.toFixed(6)}°)`;
    if (a.z !== undefined && b.z !== undefined && a.z !== '' && b.z !== '') { const dz = b.z - a.z; msg += `\nΔZ = ${dz.toFixed(S.set.dec)}  ระยะลาด = ${Math.hypot(d, dz).toFixed(S.set.dec)}  ความชัน = ${(d ? dz / d * 100 : 0).toFixed(2)}%`; }
    log(msg, 'r'); toast(msg); lastPt = b; if (typeof addMeas === 'function') addMeas('ระยะ', d, `ΔE ${dE.toFixed(S.set.dec)} ΔN ${dN.toFixed(S.set.dec)} อะซิมุท ${Geo.toDMS(az)}`);
    const Lr = Geo.dist(a, b) || 1, n = { x: -(b.y - a.y) / Lr, y: (b.x - a.x) / Lr }, mk = q => ({ type: 'dim', x1: a.x, y1: a.y, x2: b.x, y2: b.y, off: (q.x - a.x) * n.x + (q.y - a.y) * n.y, layer: 'DIM' });
    const c = await getPoint('ตำแหน่งเส้นบอกระยะ (Enter = วางบนแนววัด · Esc = ไม่วาง)', { base: b, rubber: false, preview: q => [mk(q)] });
    if (!S.layers.DIM) S.layers.DIM = { color: '#00ff00', on: true, lock: false };
    mark(); addEnt(c ? mk(c) : { ...mk(a), off: 0 }); redraw();
  } },
  AREA: { th: 'วัดพื้นที่', fn: async () => {
    const p0 = await getPoint('จุดแรก หรือ [เลือกวัตถุ(O)]', { kw: [['O', 'เลือกวัตถุ(O)']] }); if (!p0) return;
    let pts;
    if (p0 === 'O') { const h = await getEnt('เลือกโพลีไลน์ปิด หรือวงกลม'); if (!h) return; pts = plinePts(h.e); if (!pts) return log('ต้องเป็นโพลีไลน์หรือวงกลม', 'e'); }
    else {
      pts = [p0];
      for (;;) { const p = await getPoint(`จุดถัดไป (${pts.length} จุด, Enter คำนวณ)`, { base: pts[pts.length - 1], preview: q => [{ type: 'pline', pts: [...pts, q], closed: true, fill: true }] }); if (!p) break; pts.push(p); }
    }
    if (pts.length < 3) return; const msg = areaInfo(pts); log(msg, 'r'); toast(msg); if (typeof addMeas === 'function') { const mf = S.set.mfac || 1; addMeas('พื้นที่', Geo.polyArea(pts) * mf * mf, Geo.raiNganWa(Geo.polyArea(pts) * mf * mf)); }
  } },
  ID: { th: 'อ่านค่าพิกัด', fn: async () => {
    const p = await getPoint('เลือกจุด'); if (!p) return; lastPt = p;
    let msg = `E = ${p.x.toFixed(S.set.dec)}   N = ${p.y.toFixed(S.set.dec)}${p.z !== undefined && p.z !== '' ? '   Z = ' + (+p.z).toFixed(S.set.dec) : ''}`; const ll = llText(p); if (ll) msg += '\n' + ll;
    log(msg, 'r'); toast(msg);
  } },
  LIST: { th: 'ข้อมูลวัตถุ', sel: true, fn: async () => {
    const L = await getSel('เลือกวัตถุ'); const out = [];
    for (const e of L.slice(0, 30)) {
      let s = `[${e.type}] เลเยอร์ ${e.layer}`;
      if (e.type === 'line') { const a = ptOf(e.x1, e.y1), b = ptOf(e.x2, e.y2); s += `  ยาว ${fmt(Geo.dist(a, b))}  อะซิมุท ${Geo.toDMS(Geo.azimuth(a, b))}`; }
      if (e.type === 'pline') s += `  ${e.pts.length} จุด  ยาว ${fmt(Geo.polyLen(e.pts, e.closed))}${e.closed ? '  ' + areaInfo(e.pts).replace('\n', '  ') : ''}`;
      if (e.type === 'circle') s += `  R ${fmt(e.r)}  พื้นที่ ${(Math.PI * e.r * e.r).toFixed(S.set.dec)}`;
      if (e.type === 'arc') s += `  R ${fmt(e.r)}  ยาวโค้ง ${fmt(e.r * Geo.normA(e.a2 - e.a1))}`;
      if (e.type === 'point') s += `  ${e.pn}  E ${fmt(e.x)} N ${fmt(e.y)} Z ${e.z} ${e.d || ''}`;
      if (e.type === 'text') s += `  "${e.s}" สูง ${fmt(e.h)}`;
      out.push(s);
    }
    out.forEach(s => log(s, 'r')); if (out.length) toast(out.join('\n'));
  } },
  BD: { th: 'สร้างจุดจากมุม-ระยะ (ทราเวิร์ส)', fn: async () => {
    let p = await getPoint('จุดตั้งต้น'); if (!p) return;
    for (;;) {
      const az = await getNum('มุมอะซิมุท จากทิศเหนือ (เช่น 45-30-15) Enter จบ', { base: p, angle: true, allowPt: true }); if (az === null) break;
      const azd = typeof az === 'object' ? Geo.azimuth(p, az) : az;
      const d = await getNum('ระยะราบ (ม.)', { base: p, preview: q => { const r = (90 - azd) * Geo.D2R, L = Geo.dist(p, q); return [{ type: 'line', x1: p.x, y1: p.y, x2: p.x + L * Math.cos(r), y2: p.y + L * Math.sin(r) }]; } });
      if (d === null) break;
      const r = (90 - azd) * Geo.D2R, q = { x: p.x + d * Math.cos(r), y: p.y + d * Math.sin(r) };
      mark(); addEnt({ type: 'line', x1: p.x, y1: p.y, x2: q.x, y2: q.y }); const pn = String(nextPN()); addEnt({ type: 'point', x: q.x, y: q.y, z: '', pn, d: '' });
      log(`จุด ${pn}: E ${fmt(q.x)}  N ${fmt(q.y)}`, 'r'); p = lastPt = q; redraw();
    }
  } },
  INTERS: { th: 'จุดตัดจากมุม 2 แนว', fn: async () => {
    const a = await getPoint('จุดตั้งที่ 1'); if (!a) return; const za = await getNum('อะซิมุทจากจุดที่ 1', { angle: true }); if (za === null) return;
    const b = await getPoint('จุดตั้งที่ 2'); if (!b) return; const zb = await getNum('อะซิมุทจากจุดที่ 2', { angle: true }); if (zb === null) return;
    const dir = z => ({ x: Math.sin(z * Geo.D2R), y: Math.cos(z * Geo.D2R) });
    const da = dir(za), db = dir(zb), r = Geo.segSeg(a, { x: a.x + da.x, y: a.y + da.y }, b, { x: b.x + db.x, y: b.y + db.y }, true);
    if (!r) return log('สองแนวขนานกัน', 'e');
    mark(); const pn = String(nextPN()); addEnt({ type: 'point', x: r.x, y: r.y, z: '', pn, d: 'จุดตัด' });
    const msg = `จุดตัด ${pn}: E ${fmt(r.x)}  N ${fmt(r.y)}`; log(msg, 'r'); toast(msg);
  } },
  ZOOM: { th: 'ซูม', norepeat: true, fn: async () => {
    const a = await getPoint('มุมแรกของกรอบซูม หรือ [ทั้งหมด(E)]', { kw: [['E', 'ทั้งหมด(E)']] }); if (!a) return; if (a === 'E') return zoomExt();
    const b = await getPoint('มุมตรงข้าม', { base: a, rubber: false, preview: q => [{ type: 'pline', pts: [a, { x: q.x, y: a.y }, q, { x: a.x, y: q.y }], closed: true }] }); if (!b) return;
    zoomBox([Math.min(a.x, b.x), Math.min(a.y, b.y), Math.max(a.x, b.x), Math.max(a.y, b.y)], 0);
  } },
  ZE: { th: 'ซูมทั้งหมด', instant: true, fn: () => zoomExt() },
  ZIN: { instant: true, fn: () => zoomAt(1.6, { x: W / 2, y: H / 2 }) },
  ZOUT: { instant: true, fn: () => zoomAt(1 / 1.6, { x: W / 2, y: H / 2 }) },
  PAN: { th: 'เลื่อนภาพ', instant: true, fn: () => togglePan() },
  UNDO: { instant: true, fn: () => undo() },
  REDO: { instant: true, fn: () => redo() },
  REGEN: { instant: true, fn: () => { S.ents.forEach(touch); redraw(); } },
  SNAP: { instant: true, fn: () => toggleSnap() },
  ORTHO: { instant: true, fn: () => toggleOrtho() },
  SELECTALL: { th: 'เลือกทั้งหมด', instant: true, fn: () => { S.ents.filter(editable).forEach(e => sel.add(e)); redraw(); log(`เลือก ${sel.size} วัตถุ`); } },
  GROUP: { th: 'รวมกลุ่ม', sel: true, fn: async () => {
    const L = await getSel('เลือกวัตถุที่จะรวมเป็นกลุ่ม (ลากคลุมได้)'); if (L.length < 2) { if (L.length) log('ต้องเลือกอย่างน้อย 2 วัตถุ', 'e'); return; }
    mark(); const g = newGrp(); L.forEach(e => { e.grp = g; }); L.forEach(e => sel.add(e));
    log(`รวมเป็นกลุ่มที่ ${g}: ${L.length} วัตถุ — แตะชิ้นใดก็เลือกทั้งกลุ่ม (แยกกลุ่ม = UNGROUP)`, 'r');
  } },
  UNGROUP: { th: 'แยกกลุ่ม', sel: true, fn: async () => {
    const L = await getSel('เลือกกลุ่มที่จะแยก'); const G = L.filter(e => e.grp); if (!G.length) { if (L.length) log('วัตถุที่เลือกไม่ได้อยู่ในกลุ่ม', 'e'); return; }
    const n = new Set(G.map(e => e.grp)).size; mark(); G.forEach(e => { delete e.grp; }); log(`แยก ${n} กลุ่ม (${G.length} วัตถุ)`, 'r');
  } },
  BOXSEL: { th: 'ลากเลือก', instant: true, fn: () => setBoxSel(!S.set.boxSel) }
};
// TRIM / EXTEND แบบ CAD: แตะทีละเส้น หรือลากกรอบ/เส้น Fence ผ่านหลายเส้น, เลือกขอบตัด/ขอบชนเองได้ (T)
async function trimExtend(isTrim) {
  const W1 = isTrim ? 'ตัด' : 'ยืด';
  let fence = false; trimEdges = null; sel.clear();
  log(`${isTrim ? 'TRIM' : 'EXTEND'}: ขอบ${isTrim ? 'ตัด' : 'ชน'} = ทุกวัตถุ · แตะ${isTrim ? 'ส่วนที่จะตัดทิ้ง' : 'ใกล้ปลายที่จะยืด'} หรือลากกรอบ: ขวา→ซ้าย (เขียว Crossing) = เส้นที่ทับกรอบ, ซ้าย→ขวา (น้ำเงิน Window) = เฉพาะเส้นที่อยู่ในกรอบทั้งตัว · F = สลับเป็นลากเส้นแนว (Fence) · T = เลือกขอบ${isTrim ? 'ตัด' : 'ชน'}เอง`);
  try {
    for (;;) {
      const h = await getEnt(`${isTrim ? 'แตะส่วนที่จะตัดทิ้ง' : 'แตะใกล้ปลายที่จะยืด'} หรือลาก${fence ? 'เส้นแนว (Fence)' : 'กรอบ'}ผ่านหลายเส้น${trimEdges ? ` [ขอบ ${trimEdges.size} ชิ้น]` : ''} (Enter จบ)`,
        { multi: true, fenceLine: fence, filter: trimmable, kw: [['U', 'ย้อน(U)'], ['F', fence ? 'ลากกรอบ(F)' : 'ลากเส้นแนว(F)'], ['T', `เลือกขอบ${isTrim ? 'ตัด' : 'ชน'}(T)`]] });
      if (!h) break;
      if (h === 'U') { if (undoStack.length) restore(undoStack.pop()); continue; }
      if (h === 'F') { fence = !fence; continue; }
      if (h === 'T') {
        await pickSet(`เลือกขอบ${isTrim ? 'ตัด' : 'ชน'} (ลากคลุมได้) — ไม่เลือก = ทุกวัตถุ`);
        trimEdges = sel.size ? new Set(sel) : null; log(trimEdges ? `ใช้ขอบ ${trimEdges.size} ชิ้น` : 'ใช้ทุกวัตถุเป็นขอบ'); redraw(); continue;
      }
      if (h.multi) {
        const n = isTrim ? applyMulti(h, trimmable, (e, p) => trimEnt(e, p)) : applyMulti(h, e => trimmable(e) && (e.type === 'line' || e.type === 'pline'), (e, p) => extendEnt(e, p), true);
        log(n ? `${W1} ${n} ตำแหน่ง` : `ไม่มีเส้นที่${W1}ได้ในแนวที่ลาก`, n ? 'r' : 'e');
      } else { Cmd.marked = false; if (isTrim) trimEnt(h.e, h.p); else if (!extendEnt(h.e, h.p)) log('ไม่พบวัตถุที่จะยืดไปชน', 'e'); }
      if (trimEdges) for (const e of [...trimEdges]) if (!S.ents.includes(e)) trimEdges.delete(e);
      if (trimEdges) trimEdges.forEach(e => sel.add(e));
      changed();
    }
  } finally { trimEdges = null; sel.clear(); redraw(); }
}
// STRETCH แบบ CAD: ลากกรอบคลุม "ปลาย/มุม" ที่จะยืด → จุดยอดในกรอบเลื่อนตาม วัตถุที่อยู่ในกรอบทั้งตัวเลื่อนทั้งชิ้น
async function stretchCmd() {
  let box = null;
  for (;;) {
    const h = await getEnt('ลากกรอบคลุมปลายเส้น/มุมที่จะยืด (ขวา→ซ้าย แบบ Crossing) แล้วตามด้วยจุดฐาน', { multi: true, filter: editable });
    if (!h) return; if (h.multi && !h.line) { box = h; break; }
    log('STRETCH ต้องลากกรอบคลุมจุดปลายที่จะยืด (แตะทีละเส้นไม่ได้ — ถ้าจะย้ายทั้งเส้นใช้ MOVE)', 'e');
  }
  const R = [Math.min(box.a.x, box.b.x), Math.min(box.a.y, box.b.y), Math.max(box.a.x, box.b.x), Math.max(box.a.y, box.b.y)];
  const inR = q => q.x >= R[0] && q.x <= R[2] && q.y >= R[1] && q.y <= R[3], plan = [];
  for (const e of S.ents) {
    if (!editable(e)) continue; const q = bb(e); if (q[2] < R[0] || q[0] > R[2] || q[3] < R[1] || q[1] > R[3]) continue;
    if (q[0] >= R[0] && q[2] <= R[2] && q[1] >= R[1] && q[3] <= R[3]) { plan.push({ e, all: true }); continue; }
    if (e.type === 'line' || e.type === 'dim') { const v = [inR({ x: e.x1, y: e.y1 }), inR({ x: e.x2, y: e.y2 })]; if (v[0] || v[1]) plan.push({ e, v }); }
    else if (e.type === 'pline') { const v = e.pts.map(inR); if (v.some(Boolean)) plan.push({ e, v }); }
    else if (['circle', 'arc', 'point', 'text'].includes(e.type) && inR(e)) plan.push({ e, all: true });   // วงกลม/ข้อความ: ย้ายเมื่อจุดศูนย์กลาง/จุดวางอยู่ในกรอบ (แบบ CAD)
  }
  if (!plan.length) return log('ไม่มีปลายเส้นหรือวัตถุในกรอบ', 'e');
  const apply = (e, pl, dx, dy) => {
    if (pl.all) xformEnt(e, MX.tr(dx, dy));
    else if (e.type === 'pline') e.pts = e.pts.map((q, i) => pl.v[i] ? { ...q, x: q.x + dx, y: q.y + dy } : q);
    else { if (pl.v[0]) { e.x1 += dx; e.y1 += dy; } if (pl.v[1]) { e.x2 += dx; e.y2 += dy; } }
    touch(e);
  };
  sel.clear(); plan.forEach(p => sel.add(p.e)); redraw();
  log(`STRETCH: ${plan.filter(p => !p.all).length} เส้นยืด · ${plan.filter(p => p.all).length} วัตถุเลื่อนทั้งชิ้น`);
  try {
    const b = await getPoint('จุดฐาน (หรือพิมพ์ระยะเลื่อน dE,dN)'); if (!b) return;
    const t = await getPoint('จุดปลายทาง (Enter = ใช้จุดฐานเป็นระยะเลื่อน)', { base: b, preview: q => plan.map(pl => { const c = clone(pl.e); apply(c, pl, q.x - b.x, q.y - b.y); return c; }) });
    const dx = t ? t.x - b.x : b.x, dy = t ? t.y - b.y : b.y;
    mark(); plan.forEach(pl => apply(pl.e, pl, dx, dy)); log(`ยืด ${plan.length} วัตถุ`, 'r');
  } finally { sel.clear(); redraw(); }
}
function setBoxSel(v) {
  S.set.boxSel = !!v; if (typeof IO !== 'undefined') IO.scheduleSave(); mSync(); redraw();
  toast(v ? 'โหมดลากเลือก ⬚ เปิด: ลากนิ้วคลุมวัตถุ · ซ้าย→ขวา = เลือกที่อยู่ในกรอบทั้งตัว · ขวา→ซ้าย = แตะโดนก็เลือก · ใช้สองนิ้วเลื่อน/ซูมแบบ' : 'ปิดโหมดลากเลือก: ลากนิ้วเดียวกลับมาเลื่อนแบบ', 4000);
}
const ALIAS = {
  L: 'LINE', PL: 'PLINE', C: 'CIRCLE', A: 'ARC', REC: 'RECTANG', PO: 'POINT', T: 'TEXT', DT: 'TEXT', MT: 'TEXT', DIM: 'DIMALIGNED', DAL: 'DIMALIGNED',
  M: 'MOVE', CO: 'COPY', CP: 'COPY', RO: 'ROTATE', SC: 'SCALE', MI: 'MIRROR', AL: 'ALIGN', O: 'OFFSET', TR: 'TRIM', EX: 'EXTEND',
  E: 'ERASE', DEL: 'ERASE', X: 'EXPLODE', J: 'JOIN', MA: 'MATCHPROP', DI: 'DIST', INV: 'DIST', AA: 'AREA', LI: 'LIST', TRAV: 'BD', II: 'INTERS',
  Z: 'ZOOM', P: 'PAN', U: 'UNDO', F3: 'SNAP', F8: 'ORTHO', OS: 'OSNAP', LA: 'LAYER', PT: 'POINTS', PR: 'PROPERTIES', ST: 'SETTINGS', '?': 'HELP',
  OP: 'OPEN', IMPORT: 'OPEN', DXFOUT: 'EXPORT', PRINT: 'PLOT', PDF: 'PLOT', CTRLA: 'SELECTALL', G: 'GROUP', UG: 'UNGROUP', BOX: 'BOXSEL', S: 'STRETCH'
};

// ======================= เมาส์ / สัมผัส =======================
const ptrs = new Map(); let gest = null, lpTimer = 0;
const evPos = ev => { const r = cv.getBoundingClientRect(); return { x: ev.clientX - r.left, y: ev.clientY - r.top }; };
function updCursor(s) {
  cursorS = s; snapPt = wantsPoint() ? snapAt(s) : null;
  const p = snapPt || (Cmd.req ? orthoP(Cmd.req.base, s2w(s)) : s2w(s));
  $('#coord').textContent = `E ${fmt(p.x)}  N ${fmt(p.y)}`;
  if (!IS_TOUCH) $('#latlon').textContent = llText(p);
}
function click(s, shift) {
  updCursor(s);
  const r = Cmd.req, tol = S.set.aperture / view.k, p = s2w(s);
  if (r) {
    if (r.kind === 'point' || r.kind === 'number') { const q = snapPt ? { x: snapPt.x, y: snapPt.y, ...(snapPt.z !== undefined ? { z: snapPt.z } : {}) } : orthoP(r.base, p); lastPt = q; return r.resolve(q); }
    if (r.kind === 'select') { const e = hitTest(p, tol); if (e) { if (shift || selRemove || sel.has(e)) selDelG(e); else selAddG(e); setPrompt(`${r.prompt}: (เลือกแล้ว ${sel.size})`); redraw(); uiSync(); } else log('ไม่พบวัตถุตรงนั้น — เลื่อนเคอร์เซอร์ให้ทับเส้น'); return; }
    if (r.kind === 'entity') { const e = hitTest(p, tol, r.filter || editable); if (e) return r.resolve({ e, p }); log('ไม่พบวัตถุตรงนั้น'); return; }
    return;
  }
  const g = gripAt(s);
  if (g) return gripEdit(g);
  const e = hitTest(p, tol);
  if (e) { if (shift && sel.has(e)) selDelG(e); else selAddG(e); }
  else if (!shift) sel.clear();
  redraw(); uiSync();
}
function gripEdit(g) {
  COMMANDS.__GRIP = { th: 'แก้ไขด้วยกริป', norepeat: true, sel: false, fn: async () => {
    const p = await getPoint('ตำแหน่งใหม่ของกริป (Esc ยกเลิก)', { base: g.g, preview: q => { const t = clone(g.e); grips(t)[g.i].set(q); return [t]; } });
    if (!p) return; mark(); grips(g.e)[g.i].set(p); touch(g.e);
  } };
  COMMANDS.__GRIP.keepSel = true;
  const keep = [...sel]; runCommand('__GRIP').then(() => { keep.forEach(e => S.ents.includes(e) && sel.add(e)); redraw(); uiSync(); });
}
const tcurOn = () => !!S.set.tcur;   // โหมดเคอร์เซอร์ลากแบบเมาส์ (มือถือ)
// ลากนิ้วเดียวเป็นกรอบเลือก: เมื่อเปิดโหมด ⬚ (ไม่มีคำสั่งค้าง) หรือเมื่อคำสั่งกำลังถามให้เลือกวัตถุ (ย้าย/คัดลอก/ลบ ฯลฯ)
const boxNow = () => !panMode && (Cmd.req ? multiReq() : !!S.set.boxSel);
function clampS(p) { return { x: Math.max(2, Math.min(W - 2, p.x)), y: Math.max(2, Math.min(H - 2, p.y)) }; }
function clickAtCursor() { click(cursorS, false); }
function windowSelect(s0, s1, remove) {
  const rq = Cmd.req; if (rq && rq.kind === 'entity' && rq.multi) return rq.resolve({ multi: true, a: s2w(s0), b: s2w(s1), line: !!rq.fenceLine, win: s1.x >= s0.x });
  const a = s2w(s0), b = s2w(s1), R = [Math.min(a.x, b.x), Math.min(a.y, b.y), Math.max(a.x, b.x), Math.max(a.y, b.y)], cross = s1.x < s0.x;
  const inR = q => q.x >= R[0] && q.x <= R[2] && q.y >= R[1] && q.y <= R[3];
  const edges = [[{ x: R[0], y: R[1] }, { x: R[2], y: R[1] }], [{ x: R[2], y: R[1] }, { x: R[2], y: R[3] }], [{ x: R[2], y: R[3] }, { x: R[0], y: R[3] }], [{ x: R[0], y: R[3] }, { x: R[0], y: R[1] }]];
  const hits = [];
  for (const e of S.ents) {
    if (!editable(e)) continue; const q = bb(e);
    let hit = q[0] >= R[0] && q[2] <= R[2] && q[1] >= R[1] && q[3] <= R[3];
    if (!hit && cross && !(q[2] < R[0] || q[0] > R[2] || q[3] < R[1] || q[1] > R[3])) {
      if (e.type === 'point' || e.type === 'text') hit = true;
      else for (const P of prims(e)) {
        if (P.t === 's') { if (inR(P.a) || inR(P.b) || edges.some(([c, d]) => Geo.segSeg(P.a, P.b, c, d))) { hit = true; break; } }
        else if (edges.some(([c, d]) => Geo.segCircle(c, d, P.c, P.r).some(x => onArc(P, x))) || (P.a1 === undefined ? false : inR({ x: P.c.x + P.r * Math.cos(P.a1), y: P.c.y + P.r * Math.sin(P.a1) }))) { hit = true; break; }
      }
    }
    if (hit) hits.push(e);
  }
  const gs = new Set(hits.filter(e => e.grp).map(e => e.grp));
  const all = gs.size ? hits.concat(S.ents.filter(o => o.grp && gs.has(o.grp) && editable(o))) : hits;
  if (selRemove && Cmd.req && Cmd.req.kind === 'select') remove = true;
  for (const e of all) { if (remove) sel.delete(e); else sel.add(e); }
  if (IS_TOUCH && hits.length) toast(`${remove ? 'ยกเลิก' : 'เลือก'} ${hits.length} วัตถุ · รวมเลือกอยู่ ${sel.size}`, 1400);
  if (Cmd.req && Cmd.req.kind === 'select') setPrompt(`${Cmd.req.prompt}: (เลือกแล้ว ${sel.size})`);
  redraw(); uiSync();
}
cv.addEventListener('pointerdown', ev => {
  ev.preventDefault(); try { cv.setPointerCapture(ev.pointerId); } catch { }
  if (document.activeElement === cmdin && IS_TOUCH) cmdin.blur();
  const s = evPos(ev); ptrs.set(ev.pointerId, s); clearTimeout(lpTimer);
  if (ptrs.size === 2) { const [a, b] = [...ptrs.values()], c = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; gest = { mode: 'pinch', d0: Math.hypot(a.x - b.x, a.y - b.y) || 1, k0: view.k, w0: s2w(c) }; return; }
  if (ptrs.size > 2) return;
  if (ev.pointerType === 'mouse') {
    if (ev.button === 1 || (ev.button === 0 && panMode)) gest = { mode: 'pan', s0: s, v0: { ...view } };
    else if (ev.button === 2) { gest = null; submit(Cmd.req ? '' : ''); }
    else gest = { mode: 'tap', s0: s, shift: ev.shiftKey };
  } else if (boxNow()) {
    // โหมดลากเลือก: ลากนิ้วเดียว = กรอบเลือก (ซ้าย→ขวา คลุมทั้งตัว, ขวา→ซ้าย ตัดผ่าน) · สองนิ้ว = เลื่อน/ซูม
    gest = { mode: 'tap', s0: s, touch: true, box: true, v0: { ...view } };
  } else if (tcurOn() && !panMode) {
    // โหมดเคอร์เซอร์: ลากนิ้วเดียว = เลื่อนเคอร์เซอร์ (ไม่บังตำแหน่ง), แตะเฉยๆ = คลิกตรงนิ้ว
    gest = { mode: 'tc', s0: s, c0: { ...cursorS }, t0: Date.now(), moved: false, touch: true };
    lpTimer = setTimeout(() => { if (gest && gest.mode === 'tc' && !gest.moved && (!Cmd.req || multiReq())) { gest.mode = 'twin'; gest.w0 = { ...cursorS }; gest.s1 = { ...cursorS }; navigator.vibrate && navigator.vibrate(25); redraw(); } }, 500);
  } else {
    gest = { mode: 'tap', s0: s, touch: true, v0: { ...view } };
    if (!panMode) lpTimer = setTimeout(() => { if (gest && gest.mode === 'tap' && (!Cmd.req || multiReq())) { gest.mode = 'window'; gest.s1 = gest.s0; navigator.vibrate && navigator.vibrate(25); redraw(); } }, 450);
    else gest.mode = 'pan';
  }
});
cv.addEventListener('pointermove', ev => {
  const s = evPos(ev); if (ptrs.has(ev.pointerId)) ptrs.set(ev.pointerId, s);
  if (ev.pointerType === 'mouse') hover = true;
  if (gest && (gest.mode === 'tc' || gest.mode === 'twin')) {
    const c = clampS({ x: gest.c0.x + s.x - gest.s0.x, y: gest.c0.y + s.y - gest.s0.y });
    if (Math.hypot(s.x - gest.s0.x, s.y - gest.s0.y) > 6) { gest.moved = true; if (gest.mode === 'tc') clearTimeout(lpTimer); }
    updCursor(c); if (gest.mode === 'twin') gest.s1 = { ...cursorS };
    return redraw();
  }
  if (ev.pointerType !== 'mouse' && tcurOn() && (!gest || gest.mode !== 'tap')) { if (!gest) return; }
  else if (!gest || gest.mode !== 'pinch') updCursor(s);
  if (!gest) return redraw();
  if (gest.mode === 'pinch' && ptrs.size >= 2) {
    const [a, b] = [...ptrs.values()], c = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    view.k = gest.k0 * Math.hypot(a.x - b.x, a.y - b.y) / gest.d0; view.x = gest.w0.x - (c.x - W / 2) / view.k; view.y = gest.w0.y + (c.y - H / 2) / view.k;
  } else if (gest.mode === 'pan') {
    view.x = gest.v0.x - (s.x - gest.s0.x) / view.k; view.y = gest.v0.y + (s.y - gest.s0.y) / view.k;
  } else if (gest.mode === 'tap') {
    if (Math.hypot(s.x - gest.s0.x, s.y - gest.s0.y) > (gest.touch ? 10 : 5)) {
      clearTimeout(lpTimer);
      if (gest.touch && gest.box) { gest = { mode: 'window', s0: gest.s0, s1: s }; navigator.vibrate && navigator.vibrate(15); }
      else if (gest.touch) { gest = { mode: 'pan', s0: gest.s0, v0: gest.v0 }; view.x = gest.v0.x - (s.x - gest.s0.x) / view.k; view.y = gest.v0.y + (s.y - gest.s0.y) / view.k; }
      else if (!Cmd.req || multiReq()) gest = { mode: 'window', s0: gest.s0, s1: s, shift: gest.shift };
      else gest.mode = 'none';
    }
  } else if (gest.mode === 'window') gest.s1 = s;
  redraw();
});
function endPtr(ev, cancel) {
  const s = evPos(ev); ptrs.delete(ev.pointerId); clearTimeout(lpTimer);
  if (!gest) return;
  if (gest.mode === 'pinch') { if (!ptrs.size) gest = null; else gest = { mode: 'none' }; redraw(); return; }
  if (!cancel) {
    if (gest.mode === 'tc' && !gest.moved && Date.now() - gest.t0 < 500) {
      if (wantsPoint() && Math.hypot(gest.s0.x - cursorS.x, gest.s0.y - cursorS.y) > 34) { updCursor({ ...gest.s0 }); toast(snapPt ? `เล็งที่ ${OS_NAMES[snapPt.kind] || ''} — แตะซ้ำที่เดิม หรือกด 📍 เพื่อปักจุด` : 'แตะซ้ำที่เดิม หรือกด 📍 เพื่อปักจุด (ลากนิ้วเพื่อขยับเคอร์เซอร์)', 2200); }
      else if (wantsPoint()) clickAtCursor();
      else { cursorS = { ...gest.s0 }; click(gest.s0, false); }
    }
    else if (gest.mode === 'twin' && Math.hypot(gest.s1.x - gest.w0.x, gest.s1.y - gest.w0.y) > 4) windowSelect(gest.w0, gest.s1, false);
    else if (gest.mode === 'tap') click(gest.touch ? gest.s0 : s, gest.shift);
    else if (gest.mode === 'window' && gest.s1 && Math.hypot(gest.s1.x - gest.s0.x, gest.s1.y - gest.s0.y) > 4) windowSelect(gest.s0, gest.s1, gest.shift);
  }
  if (!ptrs.size) gest = null; redraw();
}
cv.addEventListener('pointerup', ev => endPtr(ev, false));
cv.addEventListener('pointercancel', ev => endPtr(ev, true));
cv.addEventListener('pointerleave', ev => { if (ev.pointerType === 'mouse') { hover = false; redraw(); } });
cv.addEventListener('contextmenu', ev => ev.preventDefault());
cv.addEventListener('wheel', ev => { ev.preventDefault(); const f = Math.pow(1.0018, -ev.deltaY * (ev.deltaMode === 1 ? 30 : 1)); zoomAt(Math.max(0.2, Math.min(5, f)), evPos(ev)); updCursor(evPos(ev)); }, { passive: false });
cv.addEventListener('dblclick', ev => { if (ev.button === 1) zoomExt(); });
cv.addEventListener('auxclick', ev => { if (ev.button === 1 && ev.detail === 2) zoomExt(); });

// ======================= คีย์บอร์ด =======================
const cmdHist = []; let cmdHistI = 0;
document.addEventListener('keydown', ev => {
  const t = ev.target, inField = t.matches && t.matches('input,textarea,select') && t !== cmdin;
  if (ev.key === 'Escape') { if (!$('#modal').hidden) { UI.closeModal(); return; } cancelCmd(); sel.clear(); gest = null; cmdin.value = ''; redraw(); if (typeof UI !== 'undefined') UI.selChanged(); return; }
  if (inField) return;
  if (ev.key === 'F3') { ev.preventDefault(); return toggleSnap(); }
  if (ev.key === 'F8') { ev.preventDefault(); return toggleOrtho(); }
  if ((ev.ctrlKey || ev.metaKey) && !ev.altKey) {
    const k = ev.key.toLowerCase();
    if (k === 'z') { ev.preventDefault(); return undo(); }
    if (k === 'y') { ev.preventDefault(); return redo(); }
    if (k === 's') { ev.preventDefault(); return runByName('SAVE'); }
    if (k === 'o') { ev.preventDefault(); return runByName('OPEN'); }
    if (k === 'p') { ev.preventDefault(); return runByName('PLOT'); }
    if (k === 'a' && t !== cmdin) { ev.preventDefault(); return runByName('SELECTALL'); }
    return;
  }
  if (t === cmdin) {
    if (ev.key === 'Enter' || (ev.key === ' ' && !(Cmd.req && Cmd.req.kind === 'string'))) {
      ev.preventDefault(); const v = cmdin.value; if (v.trim() && !Cmd.req) { cmdHist.push(v.trim()); cmdHistI = cmdHist.length; } cmdin.value = ''; submit(v);
    } else if (ev.key === 'ArrowUp' && !Cmd.req && cmdHist.length) { ev.preventDefault(); cmdHistI = Math.max(0, cmdHistI - 1); cmdin.value = cmdHist[cmdHistI]; }
    else if (ev.key === 'ArrowDown' && !Cmd.req) { ev.preventDefault(); cmdHistI = Math.min(cmdHist.length, cmdHistI + 1); cmdin.value = cmdHist[cmdHistI] || ''; }
    return;
  }
  if (ev.key === 'Delete' && sel.size && !Cmd.req) { ev.preventDefault(); return runCommand('ERASE'); }
  if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); return submit(''); }
  if (ev.key.length === 1 && !ev.altKey && !t.matches('button')) cmdin.focus();
  else if (ev.key.length === 1 && !ev.altKey) cmdin.focus();
});
$('#btnEnter').onclick = () => { const v = cmdin.value; cmdin.value = ''; if (v.trim() && !Cmd.req) cmdHist.push(v.trim()); submit(v); };
$('#btnEsc').onclick = () => { cmdin.value = ''; if (Cmd.req) cancelCmd(); else { sel.clear(); redraw(); } };
histEl.onclick = () => histEl.classList.toggle('big');

function toggleSnap() { S.set.snap = !S.set.snap; $('#stSnap').classList.toggle('on', S.set.snap); log(`สแนป ${S.set.snap ? 'เปิด' : 'ปิด'}`); IO.scheduleSave(); }
function toggleOrtho() { S.set.ortho = !S.set.ortho; $('#stOrtho').classList.toggle('on', S.set.ortho); log(`ออร์โธ ${S.set.ortho ? 'เปิด' : 'ปิด'}`); IO.scheduleSave(); }
function togglePan() { panMode = !panMode; $('#stPan').classList.toggle('on', panMode); $('#viewport').classList.toggle('panmode', panMode); }
$('#stSnap').onclick = toggleSnap; $('#stOrtho').onclick = toggleOrtho; $('#stPan').onclick = togglePan;

// ---------- เมนูสแนป (เลือกโหมดเปิด/ปิดแบบ CAD) ----------
function setSnapOnce(k) {
  snapOnce = k || null;
  if (k) log(`สแนปครั้งเดียว: ${OS_NAMES[k]} — แตะ/คลิกใกล้วัตถุ`);
  const pop = $('#osPop'); if (pop && !pop.hidden) osRender();
  $('#stSnap').textContent = snapOnce ? 'SNAP:' + OS_NAMES[snapOnce] : 'SNAP';
  redraw();
}
function osRender() {
  const pop = $('#osPop'), os = S.set.os, wp = !!(Cmd.req && (Cmd.req.kind === 'point' || Cmd.req.kind === 'number'));
  pop.innerHTML = `<div class="os-h"><b>สแนป (OSNAP)</b><button id="osClose">✕</button></div>
    <label class="os-master"><input type="checkbox" id="osMaster" ${S.set.snap ? 'checked' : ''}> เปิดสแนป <span class="muted">(F3)</span></label>
    <div class="os-grid">${Object.keys(OS_NAMES).map(k => `<button data-k="${k}" class="tog ${os[k] ? 'on' : ''}">${os[k] ? '☑' : '☐'} ${OS_NAMES[k]}</button>`).join('')}</div>
    <div class="os-row"><button id="osAll">เลือกทั้งหมด</button><button id="osNone">ล้างทั้งหมด</button><button id="osDef">ค่าเริ่มต้น</button></div>
    <div class="os-h2">สแนปครั้งเดียว ${wp ? '' : '<span class="muted">(ใช้ระหว่างคำสั่งที่ถามจุด)</span>'}</div>
    <div class="os-grid">${Object.keys(OS_NAMES).map(k => `<button data-once="${k}" class="${snapOnce === k ? 'pri' : ''}" ${wp ? '' : 'disabled'}>${OS_NAMES[k]}</button>`).join('')}</div>
    <div class="muted">พิมพ์ในช่องคำสั่งได้ด้วย: END MID CEN NOD INT PER QUA NEA</div>`;
  $('#osClose').onclick = () => pop.hidden = true;
  $('#osMaster').onchange = ev => { S.set.snap = ev.target.checked; $('#stSnap').classList.toggle('on', S.set.snap); IO.scheduleSave(); };
  pop.querySelectorAll('[data-k]').forEach(b => b.onclick = () => { const k = b.dataset.k; os[k] = !os[k]; if (os[k] && !S.set.snap) { S.set.snap = true; $('#stSnap').classList.add('on'); } IO.scheduleSave(); osRender(); });
  const setAll = v => { Object.keys(OS_NAMES).forEach(k => os[k] = typeof v === 'function' ? v(k) : v); IO.scheduleSave(); osRender(); };
  $('#osAll').onclick = () => setAll(true); $('#osNone').onclick = () => setAll(false); $('#osDef').onclick = () => setAll(k => DEF.os[k]);
  pop.querySelectorAll('[data-once]').forEach(b => b.onclick = () => { setSnapOnce(snapOnce === b.dataset.once ? null : b.dataset.once); pop.hidden = true; });
}
function osMenu(show) { const pop = $('#osPop'); pop.hidden = show === undefined ? !pop.hidden : !show; if (!pop.hidden) osRender(); }
$('#stOsMenu').onclick = () => osMenu();
$('#stSnap').oncontextmenu = ev => { ev.preventDefault(); osMenu(true); };
{ let t = 0; $('#stSnap').addEventListener('pointerdown', () => { t = setTimeout(() => { t = -1; osMenu(true); }, 550); });
  ['pointerup', 'pointerleave', 'pointercancel'].forEach(e => $('#stSnap').addEventListener(e, () => clearTimeout(t)));
  $('#stSnap').onclick = () => { if (t === -1) { t = 0; return; } toggleSnap(); }; }

// ======================= แถบเครื่องมือ =======================
const ICONS = {
  LINE: '<path d="M4 20L20 4"/><circle cx="4" cy="20" r="1.5"/><circle cx="20" cy="4" r="1.5"/>',
  PLINE: '<path d="M3 19l5-11 6 7 7-11"/>',
  CIRCLE: '<circle cx="12" cy="12" r="8"/><path d="M12 12h8"/>',
  ARC: '<path d="M4 18a10 10 0 0 1 16 0"/>',
  RECTANG: '<rect x="4" y="6" width="16" height="12"/>',
  POINT: '<circle cx="12" cy="12" r="3"/><path d="M12 4v16M4 12h16"/>',
  TEXT: '<path d="M5 6h14M12 6v13M9 19h6"/>',
  DIMALIGNED: '<path d="M4 8v10M20 8v10M4 13h16M6 11l-2 2 2 2M18 11l2 2-2 2"/>',
  MOVE: '<path d="M12 3v18M3 12h18M12 3l-3 3M12 3l3 3M12 21l-3-3M12 21l3-3M3 12l3-3M3 12l3 3M21 12l-3-3M21 12l-3 3"/>',
  COPY: '<rect x="8" y="8" width="12" height="12"/><path d="M4 16V4h12"/>',
  ROTATE: '<path d="M20 12a8 8 0 1 1-3-6.2"/><path d="M17 2v4h4"/>',
  SCALE: '<rect x="3" y="11" width="10" height="10"/><path d="M13 11l8-8M15 3h6v6"/>',
  ALIGN: '<path d="M4 20l6-6M10 14h-4M10 14v4"/><path d="M14 4l6 6M20 10v-5h-5" /><circle cx="4" cy="20" r="1.3"/><circle cx="14" cy="4" r="1.3"/>',
  MIRROR: '<path d="M12 3v18" stroke-dasharray="2 2"/><path d="M9 6L4 18h5zM15 6l5 12h-5z"/>',
  OFFSET: '<path d="M4 18c4-10 12-10 16 0"/><path d="M4 12c4-8 12-8 16 0" stroke-dasharray="3 2"/>',
  TRIM: '<path d="M4 4l16 16M14 4v6"/><circle cx="7" cy="17" r="2.5"/><circle cx="17" cy="17" r="2.5"/><path d="M8.8 15.2L15.5 8"/>',
  EXTEND: '<path d="M20 3v18M3 12h11"/><path d="M14 12h6" stroke-dasharray="2 2"/><path d="M11 9l3 3-3 3"/>',
  ERASE: '<path d="M4 16l8-10 8 8-6 6H8z"/><path d="M10 20h10"/>',
  EXPLODE: '<path d="M12 3v5M12 16v5M3 12h5M16 12h5M6 6l3 3M15 15l3 3M18 6l-3 3M6 18l3-3"/>',
  JOIN: '<path d="M3 17l6-6M15 13l6-6"/><path d="M9 11l6 2" stroke-dasharray="2 2"/>',
  DIST: '<path d="M3 15h18M3 11v8M21 11v8"/><path d="M6 15v-2M9 15v-3M12 15v-2M15 15v-3M18 15v-2"/>',
  AREA: '<path d="M4 18L7 5l12 3-2 11z" fill="currentColor" fill-opacity=".2"/>',
  ID: '<circle cx="12" cy="10" r="3"/><path d="M12 21s-7-6-7-11a7 7 0 0 1 14 0c0 5-7 11-7 11z"/>',
  BD: '<path d="M5 19L12 9l7 4"/><circle cx="5" cy="19" r="1.5"/><circle cx="12" cy="9" r="1.5"/><circle cx="19" cy="13" r="1.5"/><path d="M12 3v3"/>',
  ZOOM: '<circle cx="10" cy="10" r="6"/><path d="M15 15l6 6"/><rect x="7" y="7" width="6" height="6" stroke-dasharray="2 1.5"/>',
  LIST: '<path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01"/>'
};
Object.assign(ICONS, {
  GPS: '<circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="2.5" fill="currentColor"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/>',
  NAV: '<circle cx="12" cy="12" r="9"/><path d="M12 5l4 11-4-2.5L8 16z" fill="currentColor" fill-opacity=".35"/>',
  GPSPT: '<path d="M12 21s-6-5.5-6-10a6 6 0 0 1 12 0c0 4.5-6 10-6 10z"/><path d="M12 8v5M9.5 10.5h5"/>',
  LABEL: '<path d="M3 12V5h7l10 10-7 7L3 12z"/><circle cx="7.5" cy="8.5" r="1.4"/>',
  LABELPTS: '<path d="M3 11V4h7l10 10-7 7L3 11z"/><path d="M8 9h5M8 12h3"/>',
  CHECK: '<circle cx="10" cy="10" r="6"/><path d="M10 4v12M4 10h12"/><circle cx="16" cy="15" r="2.2" fill="currentColor"/>',
  SETOUT: '<path d="M12 3v6M12 9l-6 12M12 9l6 12M12 9v12"/><circle cx="12" cy="4" r="1.5"/>',
  STAOFF: '<path d="M3 18L21 6"/><path d="M14 10.7l3 4.5"/><circle cx="17.5" cy="16" r="1.6" fill="currentColor"/><path d="M3 18l3-2"/>',
  PTOFF: '<path d="M3 18L21 6"/><path d="M10 13.3l-3-4.5"/><path d="M5 7l2 2M7 7l-2 2"/>',
  INTERS: '<path d="M3 20L17 4M21 20L7 4"/><circle cx="12" cy="9.7" r="2"/>'
});
const TOOLS = [
  ['งานสนาม', ['GPS', 'GPS ฉัน'], ['NAV', 'นำทางไปจุด'], ['GPSPT', 'เก็บจุด GPS'], ['LABEL', 'ป้ายพิกัด'], ['LABELPTS', 'ป้ายทุกจุด'], ['CHECK', 'ตรวจเยื้อง'], ['SETOUT', 'ตารางวางผัง'], ['STAOFF', 'ระยะตามแนว'], ['PTOFF', 'จุดจากแนว'], ['INTERS', 'จุดตัดมุม']],
  ['วัด', ['DIST', 'วัดระยะ'], ['AREA', 'พื้นที่'], ['ID', 'พิกัด'], ['BD', 'มุม-ระยะ'], ['LIST', 'ข้อมูล'], ['ZOOM', 'ซูมกรอบ']],
  ['วาด', ['LINE', 'เส้น'], ['PLINE', 'โพลีไลน์'], ['CIRCLE', 'วงกลม'], ['ARC', 'โค้ง'], ['RECTANG', 'สี่เหลี่ยม'], ['POINT', 'จุด'], ['TEXT', 'ข้อความ'], ['DIMALIGNED', 'บอกระยะ']],
  ['แก้ไข', ['ERASE', 'ลบ'], ['MOVE', 'ย้าย'], ['COPY', 'คัดลอก'], ['ROTATE', 'หมุน'], ['SCALE', 'สเกล'], ['ALIGN', 'AL จัดแนว'], ['MIRROR', 'สะท้อน'], ['OFFSET', 'offset'], ['TRIM', 'ตัด'], ['EXTEND', 'ยืด'], ['JOIN', 'รวมเส้น'], ['EXPLODE', 'ระเบิด']]
];
function buildToolbarOld() {
  const tb = $('#toolbar'), tabs = $('#tbtabs');
  let cur = 'งานสนาม'; try { cur = localStorage.getItem('jcad.tab') || cur; } catch { }
  for (const [g, ...items] of TOOLS) {
    const h = document.createElement('div'); h.className = 'grp'; h.textContent = g; tb.appendChild(h);
    const t = document.createElement('button'); t.textContent = g; t.dataset.g = g; tabs.appendChild(t);
    t.onclick = () => { cur = g; try { localStorage.setItem('jcad.tab', g); } catch { } apply(); };
    for (const [cmd, label] of items) {
      const b = document.createElement('button'); b.dataset.cmd = cmd; b.dataset.g = g; b.title = `${label} (${cmd})`;
      b.innerHTML = `<svg viewBox="0 0 24 24">${ICONS[cmd] || ''}</svg><span>${label}</span>`; tb.appendChild(b);
    }
  }
  function apply() { tb.dataset.g = cur; tabs.querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.g === cur)); tb.querySelectorAll('button').forEach(b => b.classList.toggle('hid', b.dataset.g !== cur)); tb.scrollLeft = 0; }
  if (!TOOLS.some(t => t[0] === cur)) cur = TOOLS[0][0];
  apply();
}
document.addEventListener('click', ev => {
  const b = ev.target.closest('[data-cmd]'); if (!b) return;
  ev.preventDefault(); runByName(b.dataset.cmd);
});

window.addEventListener('resize', resize);
if (window.ResizeObserver) new ResizeObserver(resize).observe($('#viewport'));
