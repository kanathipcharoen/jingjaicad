/* Jingjai CAD — อ่าน/เขียนไฟล์ DXF */
'use strict';
const DXF = (() => {
  // ---------- สี ACI ----------
  const ACI = (() => {
    const t = [[0, 0, 0], [255, 0, 0], [255, 255, 0], [0, 255, 0], [0, 255, 255], [0, 0, 255], [255, 0, 255], [255, 255, 255], [128, 128, 128], [192, 192, 192]];
    const hsv = (h, s, v) => { const f = (n, k = (n + h / 60) % 6) => v - v * s * Math.max(Math.min(k, 4 - k, 1), 0); return [f(5), f(3), f(1)].map(x => Math.round(x * 255)); };
    const V = [1, 1, 0.65, 0.65, 0.5, 0.5, 0.3, 0.3, 0.15, 0.15];
    for (let i = 10; i < 250; i++) { const h = Math.floor((i - 10) / 10) * 15, k = (i - 10) % 10; t[i] = hsv(h, k % 2 ? 0.5 : 1, V[k]); }
    const G = [51, 91, 132, 173, 214, 255]; for (let i = 250; i < 256; i++) t[i] = [G[i - 250], G[i - 250], G[i - 250]];
    return t;
  })();
  const hex = c => '#' + c.map(v => v.toString(16).padStart(2, '0')).join('');
  const aciHex = i => hex(ACI[Math.max(1, Math.min(255, i | 0))] || [255, 255, 255]);
  function hexAci(h) {
    h = (h || '#ffffff').replace('#', ''); if (h.length === 3) h = h.split('').map(c => c + c).join('');
    const r = parseInt(h.slice(0, 2), 16), g = parseInt(h.slice(2, 4), 16), b = parseInt(h.slice(4, 6), 16);
    if (r > 245 && g > 245 && b > 245) return 7;
    let best = 7, bd = Infinity; for (let i = 1; i < 256; i++) { const c = ACI[i], d = (c[0] - r) ** 2 + (c[1] - g) ** 2 + (c[2] - b) ** 2; if (d < bd) { bd = d; best = i; } } return best;
  }

  // ---------- เมทริกซ์ ----------
  const mul = (A, B) => [A[0] * B[0] + A[2] * B[1], A[1] * B[0] + A[3] * B[1], A[0] * B[2] + A[2] * B[3], A[1] * B[2] + A[3] * B[3], A[0] * B[4] + A[2] * B[5] + A[4], A[1] * B[4] + A[3] * B[5] + A[5]];
  const ap = (m, x, y) => ({ x: m[0] * x + m[2] * y + m[4], y: m[1] * x + m[3] * y + m[5] });
  const I = [1, 0, 0, 1, 0, 0];
  const T = (x, y) => [1, 0, 0, 1, x, y], R = a => [Math.cos(a), Math.sin(a), -Math.sin(a), Math.cos(a), 0, 0], Sc = (a, b) => [a, 0, 0, b, 0, 0];
  const det = m => m[0] * m[3] - m[1] * m[2];

  // ---------- ถอดรหัสข้อความ ----------
  function decode(buf) {
    const head = new TextDecoder('latin1').decode(buf.slice(0, Math.min(buf.byteLength, 300000)));
    const ver = (head.match(/\$ACADVER\s*\r?\n\s*1\s*\r?\n\s*(AC\d+)/) || [])[1] || '';
    const cp = ((head.match(/\$DWGCODEPAGE\s*\r?\n\s*3\s*\r?\n\s*(\S+)/) || [])[1] || '').toUpperCase();
    if (ver >= 'AC1021') return new TextDecoder('utf-8').decode(buf);
    try { return new TextDecoder('utf-8', { fatal: true }).decode(buf); } catch { }
    const m = cp.match(/(\d{3,4})/); const enc = m ? 'windows-' + m[1] : 'windows-874';
    try { return new TextDecoder(enc).decode(buf); } catch { return new TextDecoder('windows-874').decode(buf); }
  }
  const unesc = s => String(s).replace(/\\U\+([0-9A-Fa-f]{4})/g, (_, h) => String.fromCharCode(parseInt(h, 16)))
    .replace(/%%[dD]/g, '°').replace(/%%[cC]/g, 'Ø').replace(/%%[pP]/g, '±').replace(/%%[uUoO]/g, '').replace(/%%%/g, '%');
  function mtextPlain(s) {
    return unesc(s).replace(/\\P/g, '\n').replace(/\\[AaCcFfHhQqTtWw][^;\\]*;/g, '').replace(/\\S([^;]*)[\^#/]([^;]*);/g, '$1/$2')
      .replace(/\\[LlOoKk]/g, '').replace(/\\~/g, ' ').replace(/[{}]/g, '').replace(/\\\\/g, '\\');
  }

  // ---------- อ่าน ----------
  function parse(text) {
    const L = text.split(/\r\n|\r|\n/), P = [];
    for (let i = 0; i + 1 < L.length; i += 2) { const c = parseInt(L[i], 10); if (isNaN(c)) { i--; continue; } P.push([c, L[i + 1]]); }
    const layers = {}, blocks = {}, raw = [], stats = {}, skipped = {};
    let i = 0;
    function readList(stop) {
      const out = []; let poly = null;
      while (i < P.length) {
        const [c, v] = P[i]; if (c !== 0) { i++; continue; }
        const t = v.trim(); if (t === stop || t === 'EOF') return out;
        const e = { type: t, g: [] }; i++;
        while (i < P.length && P[i][0] !== 0) { e.g.push(P[i]); i++; }
        if (t === 'VERTEX' && poly) { poly.verts.push(e); continue; }
        if (t === 'SEQEND') { poly = null; continue; }
        if (t === 'POLYLINE') { e.verts = []; poly = e; }
        out.push(e);
      }
      return out;
    }
    while (i < P.length) {
      const [c, v] = P[i];
      if (c === 0 && v.trim() === 'SECTION' && P[i + 1]) {
        const name = P[i + 1][1].trim(); i += 2;
        const list = readList('ENDSEC');
        if (name === 'TABLES') for (const e of list) if (e.type === 'LAYER') {
          const n = get(e, 2); if (n === undefined) continue; const col = +get(e, 62, 7), fl = +get(e, 70, 0);
          layers[unesc(n).trim()] = { color: col === 7 || col === -7 ? '#ffffff' : aciHex(Math.abs(col) || 7), on: col >= 0 && !(fl & 1), lock: !!(fl & 4) };
        }
        if (name === 'BLOCKS') { let cur = null; for (const e of list) { if (e.type === 'BLOCK') { cur = { name: (get(e, 2) || '').trim(), bx: +get(e, 10, 0), by: +get(e, 20, 0), ents: [] }; blocks[cur.name] = cur; } else if (e.type === 'ENDBLK') cur = null; else if (cur) cur.ents.push(e); } }
        if (name === 'ENTITIES') raw.push(...list);
      } else i++;
    }
    const ents = [];
    for (const e of raw) conv(e, I, { layer: null, color: undefined, depth: 0 }, ents);
    function conv(e, M, cx, out) {
      const N = (c, d = 0) => { const v = get(e, c); return v === undefined ? d : parseFloat(v); };
      if (N(67) === 1) return; // paper space
      let layer = unesc(get(e, 8) || '0').trim(); if (layer === '0' && cx.layer) layer = cx.layer;
      const ci = N(62, 256); let color = ci === 256 ? undefined : ci === 0 ? cx.color : (ci === 7 ? '#ffffff' : aciHex(Math.abs(ci)));
      if (ci === 256 && cx.layer && (get(e, 8) || '0').trim() === '0') color = cx.color;
      const base = { layer }; if (color) base.color = color;
      if (N(230, 1) < 0 && !['LINE', 'POINT', 'POLYLINE', 'DIMENSION', 'SPLINE', 'ELLIPSE', 'LEADER', 'MTEXT'].includes(e.type)) M = mul(M, [-1, 0, 0, 1, 0, 0]);
      const P = (x, y) => ap(M, x, y), s = Math.sqrt(Math.abs(det(M)));
      stats[e.type] = (stats[e.type] || 0) + 1;
      switch (e.type) {
        case 'LINE': { const a = P(N(10), N(20)), b = P(N(11), N(21)); out.push({ type: 'line', ...base, x1: a.x, y1: a.y, x2: b.x, y2: b.y }); break; }
        case 'LWPOLYLINE': {
          const V = []; let cur = null;
          for (const [c, v] of e.g) { if (c === 10) { cur = { x: +v, y: 0, b: 0 }; V.push(cur); } else if (c === 20 && cur) cur.y = +v; else if (c === 42 && cur) cur.b = +v; }
          pushPoly(V, (N(70) & 1) === 1, P, base, out); break;
        }
        case 'POLYLINE': {
          const fl = N(70); if (fl & (16 | 64)) { skipped[e.type] = (skipped[e.type] || 0) + 1; break; }
          const V = []; for (const v of e.verts || []) { const g = (c, d = 0) => { const x = get(v, c); return x === undefined ? d : parseFloat(x); }; if (g(70) & 16) continue; V.push({ x: g(10), y: g(20), b: g(42) }); }
          pushPoly(V, (fl & 1) === 1, P, base, out); break;
        }
        case 'CIRCLE': { const c = P(N(10), N(20)); out.push({ type: 'circle', ...base, x: c.x, y: c.y, r: N(40) * s }); break; }
        case 'ARC': {
          const cx0 = N(10), cy0 = N(20), r = N(40), a1 = N(50) * Math.PI / 180, a2 = N(51) * Math.PI / 180;
          const c = P(cx0, cy0), p1 = P(cx0 + r * Math.cos(a1), cy0 + r * Math.sin(a1)), p2 = P(cx0 + r * Math.cos(a2), cy0 + r * Math.sin(a2));
          let A1 = Math.atan2(p1.y - c.y, p1.x - c.x), A2 = Math.atan2(p2.y - c.y, p2.x - c.x); if (det(M) < 0) [A1, A2] = [A2, A1];
          out.push({ type: 'arc', ...base, x: c.x, y: c.y, r: r * s, a1: A1, a2: A2 }); break;
        }
        case 'POINT': { const c = P(N(10), N(20)); const z = N(30); out.push({ type: 'point', ...base, x: c.x, y: c.y, z: z ? z : '', pn: '', d: '' }); break; }
        case 'TEXT': case 'ATTRIB': {
          if (e.type === 'ATTRIB' && (N(70) & 1)) break;
          const str = unesc(get(e, 1) || ''); if (!str.trim()) break;
          let ha = N(72), va = e.type === 'ATTRIB' ? N(74) : N(73);
          const useAlign = ha || va; const ip = useAlign ? P(N(11, N(10)), N(21, N(20))) : P(N(10), N(20));
          if (ha === 4) { ha = 1; va = 2; } else if (ha === 3 || ha === 5) ha = 1; if (ha > 2) ha = 0;
          const rot = N(50) * Math.PI / 180, d = P(Math.cos(rot) + 0, Math.sin(rot) + 0), o = P(0, 0);
          let r = Math.atan2(d.y - o.y, d.x - o.x); if (det(M) < 0 && Math.cos(r) < -1e-9) r += Math.PI;
          out.push({ type: 'text', ...base, x: ip.x, y: ip.y, h: N(40, 1) * s, rot: r, s: str, ha, va }); break;
        }
        case 'MTEXT': {
          let str = ''; for (const [c, v] of e.g) if (c === 3) str += v; str += get(e, 1) || ''; str = mtextPlain(str).trim(); if (!str) break;
          const ip = P(N(10), N(20)); let rot = N(50) * Math.PI / 180; if (get(e, 11) !== undefined) rot = Math.atan2(N(21), N(11));
          const d = P(Math.cos(rot), Math.sin(rot)), o = P(0, 0); const at = N(71, 1);
          out.push({ type: 'text', ...base, x: ip.x, y: ip.y, h: N(40, 1) * s, rot: Math.atan2(d.y - o.y, d.x - o.x), s: str, ha: (at - 1) % 3, va: [3, 2, 1][Math.floor((at - 1) / 3)] || 3 }); break;
        }
        case 'INSERT': case 'DIMENSION': {
          const b = blocks[(get(e, 2) || '').trim()]; if (!b || cx.depth > 8) break;
          let Mb;
          if (e.type === 'DIMENSION') Mb = mul(M, T(-b.bx, -b.by));
          else {
            const rows = Math.max(1, N(71, 1)), cols = Math.max(1, N(70, 1)), rs = N(45), cs = N(44);
            if (rows * cols > 1 && rows * cols <= 400) {
              for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
                const Mx = mul(M, mul(T(N(10), N(20)), mul(R(N(50) * Math.PI / 180), mul(T(c * cs, r * rs), mul(Sc(N(41, 1), N(42, 1)), T(-b.bx, -b.by))))));
                for (const x of b.ents) conv(x, Mx, { layer, color, depth: cx.depth + 1 }, out);
              }
              break;
            }
            Mb = mul(M, mul(T(N(10), N(20)), mul(R(N(50) * Math.PI / 180), mul(Sc(N(41, 1), N(42, 1)), T(-b.bx, -b.by)))));
          }
          for (const x of b.ents) conv(x, Mb, { layer, color, depth: cx.depth + 1 }, out);
          break;
        }
        case 'ELLIPSE': {
          const c = { x: N(10), y: N(20) }, mx = N(11), my = N(21), ratio = N(40, 1); let t1 = N(41, 0), t2 = N(42, Math.PI * 2); if (t2 <= t1) t2 += Math.PI * 2;
          const a = Math.hypot(mx, my), rot = Math.atan2(my, mx), n = Math.max(8, Math.ceil((t2 - t1) / (Math.PI / 48))), pts = [];
          for (let k = 0; k <= n; k++) { const t = t1 + (t2 - t1) * k / n, x = a * Math.cos(t), y = a * ratio * Math.sin(t); pts.push(P(c.x + x * Math.cos(rot) - y * Math.sin(rot), c.y + x * Math.sin(rot) + y * Math.cos(rot))); }
          const closed = Math.abs(t2 - t1 - Math.PI * 2) < 1e-6; if (closed) pts.pop(); out.push({ type: 'pline', ...base, pts, closed }); break;
        }
        case 'SPLINE': {
          const fit = [], ctl = []; let cur = null, cur2 = null;
          for (const [c, v] of e.g) { if (c === 11) { cur = { x: +v, y: 0 }; fit.push(cur); } else if (c === 21 && cur) cur.y = +v; else if (c === 10) { cur2 = { x: +v, y: 0 }; ctl.push(cur2); } else if (c === 20 && cur2) cur2.y = +v; }
          const src = fit.length >= 2 ? fit : bspline(ctl, N(71, 3), e.g.filter(([c]) => c === 40).map(([, v]) => +v));
          if (src.length >= 2) out.push({ type: 'pline', ...base, pts: src.map(q => P(q.x, q.y)), closed: (N(70) & 1) === 1 }); break;
        }
        case 'LEADER': { const pts = []; let cur = null; for (const [c, v] of e.g) { if (c === 10) { cur = { x: +v, y: 0 }; pts.push(cur); } else if (c === 20 && cur) cur.y = +v; } if (pts.length > 1) out.push({ type: 'pline', ...base, pts: pts.map(q => P(q.x, q.y)), closed: false }); break; }
        case 'SOLID': case 'TRACE': case '3DFACE': {
          const q = [P(N(10), N(20)), P(N(11), N(21)), P(N(13, N(12)), N(23, N(22))), P(N(12), N(22))];
          out.push({ type: 'pline', ...base, pts: q, closed: true }); break;
        }
        default: skipped[e.type] = (skipped[e.type] || 0) + 1; stats[e.type]--;
      }
    }
    const iu = +((text.slice(0, 200000).match(/\$INSUNITS\s*\r?\n\s*70\s*\r?\n\s*(\d+)/) || [])[1] || 0);
    return { layers, ents, stats, skipped, units: { 4: 'mm', 5: 'cm', 6: 'm' }[iu] || '' };
  }
  function get(e, c, d) { for (const [k, v] of e.g) if (k === c) return v; return d; }
  function pushPoly(V, closed, P, base, out) {
    if (V.length < 2) return; const pts = [];
    const n = V.length, cnt = closed ? n : n - 1;
    pts.push(P(V[0].x, V[0].y));
    for (let i = 0; i < cnt; i++) {
      const a = V[i], b = V[(i + 1) % n];
      if (Math.abs(a.b) > 1e-9) for (const q of bulge(a, b, a.b)) pts.push(P(q.x, q.y));
      if (!(closed && i === cnt - 1)) pts.push(P(b.x, b.y));
    }
    out.push({ type: 'pline', ...base, pts, closed });
  }
  function bulge(p1, p2, b) {
    const c = Math.hypot(p2.x - p1.x, p2.y - p1.y); if (c < 1e-12) return [];
    const th = 4 * Math.atan(b), r = c / (2 * Math.sin(th / 2)), h = r * Math.cos(th / 2);
    const ux = (p2.x - p1.x) / c, uy = (p2.y - p1.y) / c, cx = (p1.x + p2.x) / 2 - uy * h, cy = (p1.y + p2.y) / 2 + ux * h;
    const a1 = Math.atan2(p1.y - cy, p1.x - cx), n = Math.max(2, Math.ceil(Math.abs(th) / (Math.PI / 36))), R = Math.abs(r), o = [];
    for (let k = 1; k < n; k++) { const a = a1 + th * k / n; o.push({ x: cx + R * Math.cos(a), y: cy + R * Math.sin(a) }); }
    return o;
  }
  function bspline(ctl, deg, knots) {
    const n = ctl.length; if (n < 2) return ctl; deg = Math.min(deg, n - 1);
    if (knots.length !== n + deg + 1) { knots = []; for (let i = 0; i < n + deg + 1; i++) knots.push(i <= deg ? 0 : i >= n ? n - deg : i - deg); }
    const out = [], lo = knots[deg], hi = knots[n], steps = Math.max(16, n * 8);
    for (let s = 0; s <= steps; s++) {
      const t = lo + (hi - lo) * s / steps - (s === steps ? 1e-9 : 0);
      let k = deg; while (k < n - 1 && t >= knots[k + 1]) k++;
      const d = []; for (let j = 0; j <= deg; j++) d.push({ ...ctl[k - deg + j] });
      for (let r = 1; r <= deg; r++) for (let j = deg; j >= r; j--) {
        const i = k - deg + j, a = (t - knots[i]) / ((knots[i + deg - r + 1] - knots[i]) || 1);
        d[j] = { x: (1 - a) * d[j - 1].x + a * d[j].x, y: (1 - a) * d[j - 1].y + a * d[j].y };
      }
      out.push(d[deg]);
    }
    return out;
  }

  // ---------- เขียน (DXF R12 — เปิดได้ทุกเวอร์ชันของ AutoCAD / Civil 3D) ----------
  function write(doc, opt = {}) {
    const o = [], w = (c, v) => { o.push(String(c).padStart(3, ' ')); o.push(typeof v === 'number' ? num(v) : String(v)); };
    const num = v => { if (!isFinite(v)) return '0'; const r = Math.round(v * 1e6) / 1e6; return Number.isInteger(r) ? r.toFixed(1) : String(r); };
    const layers = { ...doc.layers }; const extra = opt.labels ? ['PNT-NO', 'PNT-ELEV', 'PNT-DESC'] : [];
    for (const n of extra) if (!layers[n]) layers[n] = { color: n === 'PNT-NO' ? '#ffff00' : n === 'PNT-ELEV' ? '#00ffff' : '#ffffff', on: true };
    w(0, 'SECTION'); w(2, 'HEADER'); w(9, '$ACADVER'); w(1, 'AC1009'); w(9, '$DWGCODEPAGE'); w(3, 'ANSI_874');
    w(9, '$PDMODE'); w(70, 35); w(9, '$PDSIZE'); w(40, opt.pdsize || 0.5); w(0, 'ENDSEC');
    w(0, 'SECTION'); w(2, 'TABLES');
    w(0, 'TABLE'); w(2, 'LTYPE'); w(70, 1); w(0, 'LTYPE'); w(2, 'CONTINUOUS'); w(70, 0); w(3, 'Solid line'); w(72, 65); w(73, 0); w(40, 0.0); w(0, 'ENDTAB');
    w(0, 'TABLE'); w(2, 'LAYER'); w(70, Object.keys(layers).length);
    for (const [n, L] of Object.entries(layers)) { const a = hexAci(L.color); w(0, 'LAYER'); w(2, n); w(70, L.lock ? 4 : 0); w(62, L.on === false ? -a : a); w(6, 'CONTINUOUS'); }
    w(0, 'ENDTAB');
    w(0, 'TABLE'); w(2, 'STYLE'); w(70, 1); w(0, 'STYLE'); w(2, 'STANDARD'); w(70, 0); w(40, 0.0); w(41, 1.0); w(50, 0.0); w(71, 0); w(42, 2.5); w(3, 'tahoma.ttf'); w(4, ''); w(0, 'ENDTAB');
    w(0, 'ENDSEC');
    w(0, 'SECTION'); w(2, 'ENTITIES');
    const head = (t, e, lay) => { w(0, t); w(8, lay || e.layer || '0'); if (e.color) w(62, hexAci(e.color)); };
    const text = (e, lay) => {
      const lines = String(e.s).split('\n'), c = Math.cos(e.rot || 0), s = Math.sin(e.rot || 0);
      lines.forEach((ln, k) => {
        if (!ln.length) return; const dx = s * k * 1.4 * e.h, dy = -c * k * 1.4 * e.h, x = e.x + dx, y = e.y + dy;
        head('TEXT', e, lay); w(10, x); w(20, y); w(30, 0.0); w(40, e.h); w(1, ln); if (e.rot) w(50, e.rot * 180 / Math.PI); w(7, 'STANDARD');
        if (e.ha || e.va) { if (e.ha) w(72, e.ha); w(11, x); w(21, y); w(31, 0.0); if (e.va) w(73, e.va); }
      });
    };
    for (const e of doc.ents) {
      switch (e.type) {
        case 'line': head('LINE', e); w(10, e.x1); w(20, e.y1); w(30, 0.0); w(11, e.x2); w(21, e.y2); w(31, 0.0); break;
        case 'pline': if (e.solid && e.pts.length === 3) { const [a, b, c] = e.pts; head('SOLID', e); w(10, a.x); w(20, a.y); w(30, 0.0); w(11, b.x); w(21, b.y); w(31, 0.0); w(12, c.x); w(22, c.y); w(32, 0.0); w(13, c.x); w(23, c.y); w(33, 0.0); break; }
          head('POLYLINE', e); w(66, 1); w(10, 0.0); w(20, 0.0); w(30, 0.0); w(70, e.closed ? 1 : 0);
          for (const p of e.pts) { w(0, 'VERTEX'); w(8, e.layer); w(10, p.x); w(20, p.y); w(30, 0.0); } w(0, 'SEQEND'); w(8, e.layer); break;
        case 'circle': head('CIRCLE', e); w(10, e.x); w(20, e.y); w(30, 0.0); w(40, e.r); break;
        case 'arc': head('ARC', e); w(10, e.x); w(20, e.y); w(30, 0.0); w(40, e.r); w(50, Geo.normA(e.a1) * 180 / Math.PI); w(51, Geo.normA(e.a2) * 180 / Math.PI); break;
        case 'point': {
          const z = (e.z === '' || e.z === undefined || !isFinite(+e.z)) ? 0 : +e.z;
          head('POINT', e); w(10, e.x); w(20, e.y); w(30, opt.z3d ? z : 0.0);
          if (opt.labels) {
            const h = opt.th || 1, m = h * 0.6;
            if (e.pn !== '' && e.pn !== undefined) text({ x: e.x + m, y: e.y + m, h, s: String(e.pn), rot: 0 }, 'PNT-NO');
            if (e.z !== '' && e.z !== undefined && isFinite(+e.z)) text({ x: e.x + m, y: e.y - m, h, s: (+e.z).toFixed(opt.dec ?? 3), rot: 0, va: 3 }, 'PNT-ELEV');
            if (e.d) text({ x: e.x + m, y: e.y - m - h * 1.5, h, s: e.d, rot: 0, va: 3 }, 'PNT-DESC');
          }
          break;
        }
        case 'text': text(e); break;
        default: for (const x of (opt.explode ? (opt.explode(e) || []) : [])) {
          if (x.type === 'line') { head('LINE', x); w(10, x.x1); w(20, x.y1); w(30, 0.0); w(11, x.x2); w(21, x.y2); w(31, 0.0); }
          else if (x.type === 'text') text(x);
          else if (x.type === 'circle') { head('CIRCLE', x); w(10, x.x); w(20, x.y); w(30, 0.0); w(40, x.r); }
          else if (x.type === 'arc') { head('ARC', x); w(10, x.x); w(20, x.y); w(30, 0.0); w(40, x.r); w(50, Geo.normA(x.a1) * 180 / Math.PI); w(51, Geo.normA(x.a2) * 180 / Math.PI); }
          else if (x.type === 'pline' && x.solid && x.pts.length === 3) { const [a, b, c] = x.pts; head('SOLID', x); w(10, a.x); w(20, a.y); w(30, 0.0); w(11, b.x); w(21, b.y); w(31, 0.0); w(12, c.x); w(22, c.y); w(32, 0.0); w(13, c.x); w(23, c.y); w(33, 0.0); }
        } break;
      }
    }
    w(0, 'ENDSEC'); w(0, 'EOF');
    return o.join('\r\n').replace(/[^\x00-\x7f]/g, ch => '\\U+' + ch.charCodeAt(0).toString(16).toUpperCase().padStart(4, '0')) + '\r\n';
  }

  return { decode, parse, write, aciHex, hexAci };
})();
