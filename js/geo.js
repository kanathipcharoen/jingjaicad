/* Jingjai CAD — คณิตศาสตร์เรขาคณิต + ระบบพิกัด (UTM WGS84 / Indian 1975) */
'use strict';
const Geo = (() => {
  const D2R = Math.PI / 180, R2D = 180 / Math.PI;

  // ---------- เรขาคณิตพื้นฐาน ----------
  const dist = (a, b) => Math.hypot(b.x - a.x, b.y - a.y);
  const ang = (a, b) => Math.atan2(b.y - a.y, b.x - a.x); // เรเดียน ทวนเข็มจากแกน X
  const normA = a => { a %= 2 * Math.PI; return a < 0 ? a + 2 * Math.PI : a; };

  // มุมอะซิมุท (ตามเข็มจากทิศเหนือ) จาก a ไป b เป็นองศา
  const azimuth = (a, b) => { let z = Math.atan2(b.x - a.x, b.y - a.y) * R2D; return z < 0 ? z + 360 : z; };

  function toDMS(deg, secDec = 0) {
    let sign = deg < 0 ? '-' : ''; deg = Math.abs(deg);
    let d = Math.floor(deg), mf = (deg - d) * 60, m = Math.floor(mf), s = (mf - m) * 60;
    s = +s.toFixed(secDec);
    if (s >= 60) { s = 0; m++; } if (m >= 60) { m = 0; d++; }
    return `${sign}${d}°${String(m).padStart(2, '0')}'${(secDec ? s.toFixed(secDec) : String(Math.round(s))).padStart(secDec ? 3 + secDec : 2, '0')}"`;
  }

  // แปลงข้อความมุม → องศาทศนิยม : 45 | 45.5 | 45d30'15" | 45°30'15" | 45-30-15 | 45 30 15
  function parseAngle(s) {
    s = String(s).trim().replace(/[″"]/g, '"').replace(/[′’]/g, "'");
    if (!s) return NaN;
    let neg = s.startsWith('-'); if (neg) s = s.slice(1);
    let m = s.match(/^(\d+(?:\.\d+)?)\s*(?:d|°|-|\s)\s*(\d+(?:\.\d+)?)?\s*'?\s*(?:-|\s)?\s*(\d+(?:\.\d+)?)?\s*"?$/i);
    let v;
    if (/^\d+(\.\d+)?$/.test(s)) v = parseFloat(s);
    else if (m) v = parseFloat(m[1]) + (parseFloat(m[2] || 0) / 60) + (parseFloat(m[3] || 0) / 3600);
    else return NaN;
    return neg ? -v : v;
  }

  // พื้นที่แบบเชือกผูกรองเท้า (ค่าบวกเสมอ) + เส้นรอบรูป
  function polyArea(pts) {
    let a = 0; for (let i = 0, n = pts.length; i < n; i++) { const p = pts[i], q = pts[(i + 1) % n]; a += p.x * q.y - q.x * p.y; }
    return Math.abs(a / 2);
  }
  function polyLen(pts, closed) {
    let l = 0; for (let i = 0; i < pts.length - 1; i++) l += dist(pts[i], pts[i + 1]);
    if (closed && pts.length > 2) l += dist(pts[pts.length - 1], pts[0]); return l;
  }
  // ตร.ม. → ไร่-งาน-ตร.วา
  function raiNganWa(m2) {
    let wa = m2 / 4, rai = Math.floor(wa / 400); wa -= rai * 400; let ngan = Math.floor(wa / 100); wa -= ngan * 100;
    return `${rai}-${ngan}-${wa.toFixed(2)} ไร่`;
  }

  // ---------- จุดตัด ----------
  function segSeg(a, b, c, d, infinite = false) {
    const r = { x: b.x - a.x, y: b.y - a.y }, s = { x: d.x - c.x, y: d.y - c.y };
    const den = r.x * s.y - r.y * s.x; if (Math.abs(den) < 1e-12) return null;
    const t = ((c.x - a.x) * s.y - (c.y - a.y) * s.x) / den, u = ((c.x - a.x) * r.y - (c.y - a.y) * r.x) / den;
    if (!infinite && (t < -1e-9 || t > 1 + 1e-9 || u < -1e-9 || u > 1 + 1e-9)) return null;
    return { x: a.x + t * r.x, y: a.y + t * r.y, t, u };
  }
  function segCircle(a, b, c, r, infinite = false) {
    const dx = b.x - a.x, dy = b.y - a.y, fx = a.x - c.x, fy = a.y - c.y;
    const A = dx * dx + dy * dy, B = 2 * (fx * dx + fy * dy), C = fx * fx + fy * fy - r * r;
    let disc = B * B - 4 * A * C; if (disc < 0 || A === 0) return [];
    disc = Math.sqrt(disc); const out = [];
    for (const t of [(-B - disc) / (2 * A), (-B + disc) / (2 * A)])
      if (infinite || (t >= -1e-9 && t <= 1 + 1e-9)) out.push({ x: a.x + t * dx, y: a.y + t * dy, t });
    return out;
  }
  function circleCircle(c1, r1, c2, r2) {
    const d = dist(c1, c2); if (d > r1 + r2 || d < Math.abs(r1 - r2) || d === 0) return [];
    const a = (r1 * r1 - r2 * r2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, r1 * r1 - a * a));
    const xm = c1.x + a * (c2.x - c1.x) / d, ym = c1.y + a * (c2.y - c1.y) / d;
    return [{ x: xm + h * (c2.y - c1.y) / d, y: ym - h * (c2.x - c1.x) / d }, { x: xm - h * (c2.y - c1.y) / d, y: ym + h * (c2.x - c1.x) / d }];
  }
  // มุม a อยู่ในส่วนโค้ง a1→a2 (ทวนเข็ม) หรือไม่
  function angIn(a, a1, a2) { a = normA(a); a1 = normA(a1); a2 = normA(a2); return a1 <= a2 ? (a >= a1 - 1e-9 && a <= a2 + 1e-9) : (a >= a1 - 1e-9 || a <= a2 + 1e-9); }
  // วงกลมผ่าน 3 จุด
  function circle3(p1, p2, p3) {
    const ax = p1.x, ay = p1.y, bx = p2.x, by = p2.y, cx = p3.x, cy = p3.y;
    const d = 2 * (ax * (by - cy) + bx * (cy - ay) + cx * (ay - by)); if (Math.abs(d) < 1e-12) return null;
    const ux = ((ax * ax + ay * ay) * (by - cy) + (bx * bx + by * by) * (cy - ay) + (cx * cx + cy * cy) * (ay - by)) / d;
    const uy = ((ax * ax + ay * ay) * (cx - bx) + (bx * bx + by * by) * (ax - cx) + (cx * cx + cy * cy) * (bx - ax)) / d;
    return { x: ux, y: uy, r: Math.hypot(ax - ux, ay - uy) };
  }
  // ระยะจากจุดถึงส่วนของเส้นตรง + จุดที่ใกล้ที่สุด
  function nearSeg(p, a, b) {
    const dx = b.x - a.x, dy = b.y - a.y, L = dx * dx + dy * dy;
    let t = L ? ((p.x - a.x) * dx + (p.y - a.y) * dy) / L : 0; t = Math.max(0, Math.min(1, t));
    const q = { x: a.x + t * dx, y: a.y + t * dy }; return { d: dist(p, q), q, t };
  }

  // ---------- ระบบพิกัด ----------
  const ELL = {
    WGS84: { a: 6378137.0, f: 1 / 298.257223563 },
    EVEREST: { a: 6377276.345, f: 1 / 300.8017 } // Everest 1830 (Indian 1975)
  };
  const CRS = {
    UTM47_WGS84: { name: 'UTM WGS84 โซน 47N', ell: 'WGS84', zone: 47 },
    UTM48_WGS84: { name: 'UTM WGS84 โซน 48N', ell: 'WGS84', zone: 48 },
    UTM47_I75: { name: 'UTM Indian 1975 โซน 47N', ell: 'EVEREST', zone: 47, i75: true },
    UTM48_I75: { name: 'UTM Indian 1975 โซน 48N', ell: 'EVEREST', zone: 48, i75: true },
    LOCAL: { name: 'พิกัดสมมติ (Local)' }
  };
  // พารามิเตอร์เลื่อนพื้นหลักฐาน Indian 1975 → WGS84 (3 พารามิเตอร์, แก้ได้ในหน้าตั้งค่า)
  let I75 = [204.4798, 837.8940, 294.7765];

  const k0 = 0.9996, FE = 500000, FN = 0;

  function ll2tm(lat, lon, e, lon0) {
    const a = e.a, f = e.f, e2 = f * (2 - f), ep2 = e2 / (1 - e2), e4 = e2 * e2, e6 = e4 * e2;
    const phi = lat * D2R, lam = lon * D2R, lam0 = lon0 * D2R;
    const sin = Math.sin(phi), cos = Math.cos(phi), tan = Math.tan(phi);
    const N = a / Math.sqrt(1 - e2 * sin * sin), T = tan * tan, C = ep2 * cos * cos, A = (lam - lam0) * cos;
    const M = a * ((1 - e2 / 4 - 3 * e4 / 64 - 5 * e6 / 256) * phi - (3 * e2 / 8 + 3 * e4 / 32 + 45 * e6 / 1024) * Math.sin(2 * phi)
      + (15 * e4 / 256 + 45 * e6 / 1024) * Math.sin(4 * phi) - (35 * e6 / 3072) * Math.sin(6 * phi));
    const x = k0 * N * (A + (1 - T + C) * A ** 3 / 6 + (5 - 18 * T + T * T + 72 * C - 58 * ep2) * A ** 5 / 120) + FE;
    const y = k0 * (M + N * tan * (A * A / 2 + (5 - T + 9 * C + 4 * C * C) * A ** 4 / 24 + (61 - 58 * T + T * T + 600 * C - 330 * ep2) * A ** 6 / 720)) + FN;
    return { x, y };
  }
  function tm2ll(x, y, e, lon0) {
    const a = e.a, f = e.f, e2 = f * (2 - f), ep2 = e2 / (1 - e2), e4 = e2 * e2, e6 = e4 * e2;
    const M = (y - FN) / k0, mu = M / (a * (1 - e2 / 4 - 3 * e4 / 64 - 5 * e6 / 256));
    const e1 = (1 - Math.sqrt(1 - e2)) / (1 + Math.sqrt(1 - e2));
    const p1 = mu + (3 * e1 / 2 - 27 * e1 ** 3 / 32) * Math.sin(2 * mu) + (21 * e1 * e1 / 16 - 55 * e1 ** 4 / 32) * Math.sin(4 * mu)
      + (151 * e1 ** 3 / 96) * Math.sin(6 * mu) + (1097 * e1 ** 4 / 512) * Math.sin(8 * mu);
    const s = Math.sin(p1), c = Math.cos(p1), t = Math.tan(p1);
    const C1 = ep2 * c * c, T1 = t * t, N1 = a / Math.sqrt(1 - e2 * s * s), R1 = a * (1 - e2) / Math.pow(1 - e2 * s * s, 1.5);
    const D = (x - FE) / (N1 * k0);
    const lat = p1 - (N1 * t / R1) * (D * D / 2 - (5 + 3 * T1 + 10 * C1 - 4 * C1 * C1 - 9 * ep2) * D ** 4 / 24
      + (61 + 90 * T1 + 298 * C1 + 45 * T1 * T1 - 252 * ep2 - 3 * C1 * C1) * D ** 6 / 720);
    const lon = lon0 * D2R + (D - (1 + 2 * T1 + C1) * D ** 3 / 6 + (5 - 2 * C1 + 28 * T1 - 3 * C1 * C1 + 8 * ep2 + 24 * T1 * T1) * D ** 5 / 120) / c;
    return { lat: lat * R2D, lon: lon * R2D };
  }
  function ll2ecef(lat, lon, h, e) {
    const e2 = e.f * (2 - e.f), p = lat * D2R, l = lon * D2R, N = e.a / Math.sqrt(1 - e2 * Math.sin(p) ** 2);
    return [(N + h) * Math.cos(p) * Math.cos(l), (N + h) * Math.cos(p) * Math.sin(l), (N * (1 - e2) + h) * Math.sin(p)];
  }
  function ecef2ll(X, Y, Z, e) {
    const e2 = e.f * (2 - e.f), p = Math.hypot(X, Y), lon = Math.atan2(Y, X);
    let lat = Math.atan2(Z, p * (1 - e2)), h = 0;
    for (let i = 0; i < 8; i++) { const N = e.a / Math.sqrt(1 - e2 * Math.sin(lat) ** 2); h = p / Math.cos(lat) - N; lat = Math.atan2(Z, p * (1 - e2 * N / (N + h))); }
    return { lat: lat * R2D, lon: lon * R2D, h };
  }
  const zoneLon0 = z => z * 6 - 183;

  // พิกัดกริดของ crs → lat/lon WGS84
  function toWGS(crsKey, x, y) {
    const c = CRS[crsKey]; if (!c || !c.zone) return null;
    const ll = tm2ll(x, y, ELL[c.ell], zoneLon0(c.zone));
    if (!c.i75) return ll;
    const [X, Y, Z] = ll2ecef(ll.lat, ll.lon, 0, ELL.EVEREST);
    const r = ecef2ll(X + I75[0], Y + I75[1], Z + I75[2], ELL.WGS84); return { lat: r.lat, lon: r.lon };
  }
  // lat/lon WGS84 → พิกัดกริดของ crs
  function fromWGS(crsKey, lat, lon) {
    const c = CRS[crsKey]; if (!c || !c.zone) return null;
    if (c.i75) {
      const [X, Y, Z] = ll2ecef(lat, lon, 0, ELL.WGS84);
      const r = ecef2ll(X - I75[0], Y - I75[1], Z - I75[2], ELL.EVEREST); lat = r.lat; lon = r.lon;
    }
    return ll2tm(lat, lon, ELL[c.ell], zoneLon0(c.zone));
  }
  function convert(from, to, x, y) { const ll = toWGS(from, x, y); return ll ? fromWGS(to, ll.lat, ll.lon) : null; }

  return {
    D2R, R2D, dist, ang, normA, azimuth, toDMS, parseAngle, polyArea, polyLen, raiNganWa,
    segSeg, segCircle, circleCircle, angIn, circle3, nearSeg,
    CRS, toWGS, fromWGS, convert, getI75: () => I75.slice(), setI75: v => { I75 = v.slice(); }
  };
})();
