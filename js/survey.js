/* Jingjai CAD — ฟังก์ชันงานสำรวจหน้างาน: ป้ายพิกัด, ตรวจเยื้องศูนย์, วางผัง, ระยะ/ออฟเซ็ต, GPS */
'use strict';
const Survey = (() => {
  const LBL_LAYER = 'ป้ายพิกัด', CHK_LAYER = 'ตรวจเยื้องศูนย์';
  const esc = s => UI.esc(s);
  const ensureLayer = (n, c) => { if (!S.layers[n]) S.layers[n] = { color: c, on: true, lock: false }; };

  // ---------- ป้ายพิกัด ----------
  const L = () => S.set.lbl;
  const lblH = () => L().h > 0 ? +L().h : pm(2.0);
  function ptInfo(p) {   // หาจุดพิกัดที่ตำแหน่งนี้ (เพื่อเอาเลขจุด/Z)
    let best = null, bd = 1e-6 + 2 / view.k;
    for (const e of S.ents) if (e.type === 'point') { const d = Math.hypot(e.x - p.x, e.y - p.y); if (d < bd) { bd = d; best = e; } }
    return best;
  }
  function lblVals(p, e) {
    const z = (p.z !== undefined && p.z !== '' && p.z !== null) ? p.z : (e && e.z !== '' && e.z !== undefined ? e.z : '');
    return { z, pn: e && e.pn !== '' && e.pn !== undefined ? String(e.pn) : '' };
  }
  function lblText(p, e, v) {
    const o = L(), d = +o.dec; v = v || lblVals(p, e);
    const pre = k => o.prefix ? k + ': ' : '';
    const N = pre('N') + p.y.toFixed(d), E = pre('E') + p.x.toFixed(d), out = [];
    if (o.pn && v.pn) out.push(pre('P') + v.pn);
    if (o.order === 'EN') out.push(E, N); else out.push(N, E);
    if (o.z && v.z !== '' && isFinite(v.z)) out.push(pre(o.zname || 'EL') + (+v.z).toFixed(d));
    return out.join('\n');
  }
  let gid = 0;
  // ป้ายแบบ CAD: ลูกศรชี้จุด → เส้นชี้ → เส้นบ่า → ข้อความใต้ปลายเส้นบ่า
  function mkLabel(p, c, s, h, v) {
    const o = L(), right = c.x >= p.x - 1e-9, dir = right ? 1 : -1, col = o.color, out = [], g = 'L' + Date.now().toString(36) + (gid++);
    const base = { layer: LBL_LAYER, color: col, grp: g };
    const t = { type: 'text', ...base, x: c.x, y: c.y, h, rot: 0, s, ha: right ? 0 : 2, va: 3, lb: 'tx', lz: v ? v.z : '', lpn: v ? v.pn : '' };
    const len = Math.hypot(c.x - p.x, c.y - p.y);
    if (o.leader && len > h * 0.6) {
      const sh = h * 2.5;
      out.push({ type: 'line', ...base, lb: 'ld', x1: p.x, y1: p.y, x2: c.x, y2: c.y });
      out.push({ type: 'line', ...base, lb: 'sh', x1: c.x, y1: c.y, x2: c.x + dir * sh, y2: c.y });
      t.x = c.x + dir * sh; t.y = c.y - h * 0.35;
      if (o.arrow) {
        const ux = (p.x - c.x) / len, uy = (p.y - c.y) / len, al = Math.min(h * 0.9, len * 0.4), aw = al * 0.33;
        const bx = p.x - ux * al, by = p.y - uy * al;
        out.push({ type: 'pline', ...base, lb: 'ar', closed: true, solid: true, pts: [{ x: p.x, y: p.y }, { x: bx - uy * aw, y: by + ux * aw }, { x: bx + uy * aw, y: by - ux * aw }] });
      }
    }
    out.push(t); return out;
  }
  const defPos = (p, h) => ({ x: p.x + h * 1.5, y: p.y - h * 1.5 });

  async function lblDialog(applyBtn = true) {
    const o = L(), auto = pm(2.0);
    const sw = ['#ffff00', '#ff3b30', '#00e676', '#00b0ff', '#ff9100', '#ff40ff', '#ffffff', '#000000'];
    const html = `<div class="frm">
      <label>ลำดับ</label><select id="lbOrd"><option value="NE" ${o.order !== 'EN' ? 'selected' : ''}>N แล้ว E</option><option value="EN" ${o.order === 'EN' ? 'selected' : ''}>E แล้ว N</option></select>
      <label>แสดง</label><div class="row"><label><input type="checkbox" id="lbPn" ${o.pn ? 'checked' : ''}> เลขจุด</label><label><input type="checkbox" id="lbZ" ${o.z ? 'checked' : ''}> ระดับ Z</label><label><input type="checkbox" id="lbPre" ${o.prefix ? 'checked' : ''}> คำนำหน้า N: E:</label><label><input type="checkbox" id="lbLd" ${o.leader ? 'checked' : ''}> เส้นชี้</label><label><input type="checkbox" id="lbAr" ${o.arrow ? 'checked' : ''}> หัวลูกศร</label></div>
      <label>ชื่อค่าระดับ</label><select id="lbZn">${['EL', 'Z', 'H', 'RL'].map(k => `<option ${k === (o.zname || 'EL') ? 'selected' : ''}>${k}</option>`).join('')}</select>
      <label>ทศนิยม</label><input type="number" id="lbDec" min="0" max="6" value="${o.dec}">
      <label>ความสูงตัวอักษร (ม.)</label><input type="number" id="lbH" step="0.05" min="0" value="${o.h > 0 ? o.h : ''}" placeholder="อัตโนมัติ ${auto.toFixed(2)} (2 มม. ที่ 1:${S.set.scale})">
      <label>สี</label><div class="row"><input type="color" id="lbCol" value="${o.color}">${sw.map(c => `<button class="sw" data-c="${c}" style="background:${c}" aria-label="${c}"></button>`).join('')}</div>
      </div><div class="muted" id="lbPrev" style="white-space:pre;font-family:monospace;margin-top:8px"></div>`;
    const read = () => ({ order: $('#lbOrd').value, pn: $('#lbPn').checked, z: $('#lbZ').checked, prefix: $('#lbPre').checked, leader: $('#lbLd').checked, arrow: $('#lbAr').checked, zname: $('#lbZn').value, dec: Math.max(0, Math.min(6, +$('#lbDec').value || 0)), h: Math.max(0, +$('#lbH').value || 0), color: $('#lbCol').value });
    const btns = [{ label: 'ยกเลิก', value: null }];
    if (applyBtn) btns.push({ label: 'ใช้กับป้ายที่มีอยู่ทั้งหมด', value: 'all', onClick: () => { S.set.lbl = read(); } });
    btns.push({ label: 'ตกลง', cls: 'pri', value: 'ok', onClick: () => { S.set.lbl = read(); } });
    const pr = UI.modal('ตั้งค่าป้ายพิกัด', html, btns);
    const upd = () => { const sv = S.set.lbl; S.set.lbl = read(); $('#lbPrev').textContent = 'ตัวอย่าง:\n' + lblText({ x: 501.463, y: 1005.430, z: 8.814 }, { pn: 'P1', z: 8.814 }); $('#lbPrev').style.color = S.set.lbl.color; S.set.lbl = sv; };
    $('#modalBody').querySelectorAll('input,select').forEach(el => el.oninput = el.onchange = upd);
    $('#modalBody').querySelectorAll('.sw').forEach(b => b.onclick = () => { $('#lbCol').value = b.dataset.c; upd(); });
    upd();
    const r = await pr;
    if (r === 'all') restyleAll();
    if (r) IO.scheduleSave();
    return r;
  }
  function restyleAll() {
    const h = lblH(), col = L().color; let n = 0; mark();
    const groups = {};
    for (const e of S.ents) if (e.layer === LBL_LAYER) { if (e.grp) (groups[e.grp] = groups[e.grp] || []).push(e); else if (e.type === 'text') { e.h = h; e.color = col; touch(e); n++; } else { e.color = col; touch(e); } }
    for (const [g, list] of Object.entries(groups)) {
      const t = list.find(e => e.lb === 'tx'), ld = list.find(e => e.lb === 'ld'); if (!t) continue;
      if (list.filter(e => e.lb === 'tx').length > 1) { list.forEach(e => { e.color = col; if (e.type === 'text') e.h = h; touch(e); }); n++; continue; }
      let p, c;
      if (ld) { p = { x: ld.x1, y: ld.y1 }; c = { x: ld.x2, y: ld.y2 }; }
      else { p = c = { x: t.x, y: t.y }; }
      const v = { z: t.lz ?? '', pn: t.lpn ?? '' };
      const nw = ld ? mkLabel(p, c, lblText(p, null, v), h, v) : [{ ...t, h, color: col }];
      const set = new Set(list); S.ents = S.ents.filter(e => !set.has(e)); list.forEach(e => sel.delete(e));
      nw.forEach(addEnt); n++;
    }
    changed(); log(`ปรับป้ายพิกัด ${n} ป้าย (สูง ${fmt(h)} ม. สี ${col})`, 'r');
  }

  // ---------- ตัวช่วย ----------
  function parsePNList(s) {   // "1-10,15,A3" → ['1',...]
    const out = [];
    for (const part of String(s).split(/[,\s]+/).filter(Boolean)) {
      const m = part.match(/^(\d+)-(\d+)$/);
      if (m) { const a = +m[1], b = +m[2]; for (let i = Math.min(a, b); i <= Math.max(a, b) && out.length < 5000; i++) out.push(String(i)); }
      else out.push(part);
    }
    return out;
  }
  function csvDownload(name, head, rows) {
    const q = v => /[",\n]/.test(String(v)) ? '"' + String(v).replace(/"/g, '""') + '"' : v;
    IO.download(name, '﻿' + [head, ...rows].map(r => r.map(q).join(',')).join('\r\n'), 'text/csv');
  }
  function table(head, rows, cls = []) {
    return `<div class="tblwrap"><table class="tbl"><thead><tr>${head.map(h => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${rows.map((r, i) => `<tr class="${cls[i] || ''}">${r.map(c => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
  }
  const hz = a => Geo.toDMS(((a % 360) + 360) % 360);
  // จุดบนแนว (เส้น/โพลีไลน์) ตามระยะสะสม + ออฟเซ็ต (ขวา +)
  function alignPts(e) {
    if (e.type === 'line') return [{ x: e.x1, y: e.y1 }, { x: e.x2, y: e.y2 }];
    if (e.type === 'pline') return e.closed ? [...e.pts, e.pts[0]] : e.pts;
    return null;
  }
  function staOff(P, p) {
    let best = null, acc = 0;
    for (let i = 0; i < P.length - 1; i++) {
      const a = P[i], b = P[i + 1], L = Geo.dist(a, b); if (L < 1e-12) continue;
      const ux = (b.x - a.x) / L, uy = (b.y - a.y) / L; let t = (p.x - a.x) * ux + (p.y - a.y) * uy;
      const tc = Math.max(0, Math.min(L, t)), q = { x: a.x + ux * tc, y: a.y + uy * tc }, d = Geo.dist(p, q);
      const off = (p.x - a.x) * uy - (p.y - a.y) * ux;  // ขวาของทิศทางแนว = บวก
      const ext = (i === 0 && t < 0) || (i === P.length - 2 && t > L);
      const r = { sta: acc + (ext ? t : tc), off: ext ? off : Math.sign(off || 1) * d, q: ext ? { x: a.x + ux * t, y: a.y + uy * t } : q, dd: ext ? Math.abs(off) : d, ext };
      if (!best || r.dd < best.dd - 1e-9) best = r;
      acc += L;
    }
    return best;
  }
  function ptAt(P, sta, off) {
    let acc = 0;
    for (let i = 0; i < P.length - 1; i++) {
      const a = P[i], b = P[i + 1], L = Geo.dist(a, b); if (L < 1e-12) continue;
      if (sta <= acc + L + 1e-9 || i === P.length - 2) {
        const t = sta - acc, ux = (b.x - a.x) / L, uy = (b.y - a.y) / L;
        return { x: a.x + ux * t + uy * off, y: a.y + uy * t - ux * off };
      }
      acc += L;
    }
    return null;
  }
  const fmtSta = s => { const neg = s < 0; s = Math.abs(s); const km = Math.floor(s / 1000), m = s - km * 1000; return (neg ? '-' : '') + km + '+' + m.toFixed(3).padStart(7, '0'); };
  const parseSta = t => { t = String(t).trim(); const m = t.match(/^(-?)(\d+)\+(\d*\.?\d*)$/); if (m) return (m[1] ? -1 : 1) * (+m[2] * 1000 + +(m[3] || 0)); const v = parseFloat(t); return isFinite(v) ? v : NaN; };
  async function pickAlign(prompt) {
    const h = await getEnt(prompt, { filter: e => (e.type === 'line' || e.type === 'pline') && visible(e) }); if (!h) return null;
    const P = alignPts(h.e); sel.clear(); sel.add(h.e); redraw(); return { e: h.e, P, len: Geo.polyLen(P, false) };
  }

  return { LBL_LAYER, CHK_LAYER, ensureLayer, lblH, ptInfo, lblVals, lblText, mkLabel, defPos, lblDialog, restyleAll, parsePNList, csvDownload, table, hz, alignPts, staOff, ptAt, fmtSta, parseSta, pickAlign };
})();

Object.assign(COMMANDS, {
  LABEL: { th: 'ป้ายพิกัด (จิ้มจุด → แสดงค่าพิกัด)', fn: async () => {
    const SV = Survey;
    for (;;) {
      const p = await getPoint('จิ้มจุดที่ต้องการแสดงพิกัด หรือพิมพ์ #เลขจุด (Enter จบ)', { kw: [['S', '⚙ ตั้งค่าป้าย(S)']] });
      if (p === 'S') { await SV.lblDialog(); continue; }
      if (!p) break;
      const e = SV.ptInfo(p), v = SV.lblVals(p, e), s = SV.lblText(p, e, v), h = SV.lblH();
      log(s.replace(/\n/g, '   '), 'r');
      const q = await getPoint('ตำแหน่งวางป้าย (Enter = วางข้างจุด)', { base: p, rubber: false, kw: [['S', '⚙ ตั้งค่า(S)']], preview: c => SV.mkLabel(p, c, s, h, v) });
      if (q === 'S') { await SV.lblDialog(); continue; }
      SV.ensureLayer(SV.LBL_LAYER, S.set.lbl.color);
      mark(); SV.mkLabel(p, q || SV.defPos(p, h), SV.lblText(p, e, v), h, v).forEach(addEnt); Cmd.marked = false; changed();
    }
  } },
  LABELPTS: { th: 'ป้ายพิกัดหลายจุด', sel: true, fn: async () => {
    const SV = Survey;
    let pts = Cmd.pre && sel.size ? [...sel].filter(e => e.type === 'point') : null;
    if (!pts || !pts.length) {
      const r = await getStr('ป้ายพิกัดให้ [จุดที่เลือก(S)/ทุกจุด(A)/ตามเลขจุด(P)] <S>', { kw: [['S', 'เลือกเอง(S)'], ['A', 'ทุกจุด(A)'], ['P', 'เลขจุด(P)']] });
      const k = (r || 'S').toUpperCase();
      if (k.startsWith('A')) pts = S.ents.filter(e => e.type === 'point' && visible(e));
      else if (k.startsWith('P')) { const t = await getStr('เลขจุด เช่น 1-10,15'); pts = SV.parsePNList(t).map(findPN).filter(Boolean); }
      else { Cmd.pre = false; pts = (await getSel('เลือกจุดพิกัด')).filter(e => e.type === 'point'); }
    }
    if (!pts.length) return log('ไม่มีจุดพิกัดที่เลือก', 'e');
    if (pts.length > 300 && !(await UI.confirm('ป้ายพิกัด', `สร้างป้าย ${pts.length} จุด?`))) return;
    const st = await SV.lblDialog(false); if (!st) return;
    SV.ensureLayer(SV.LBL_LAYER, S.set.lbl.color); const h = SV.lblH(); mark();
    for (const e of pts) { const v = SV.lblVals(e, e); SV.mkLabel(e, SV.defPos(e, h), SV.lblText(e, e, v), h, v).forEach(addEnt); }
    changed(); log(`สร้างป้ายพิกัด ${pts.length} จุด (เลเยอร์ ${SV.LBL_LAYER})`, 'r');
  } },
  LABELSET: { th: 'ตั้งค่า/ปรับป้ายพิกัด', instant: true, fn: () => Survey.lblDialog(true) },

  CHECK: { th: 'ตรวจเยื้องศูนย์ (แบบ vs จริง)', fn: async () => {
    const SV = Survey;
    let tol = await getNum(`ค่ายอมรับ (ม.) <${S.set.chkTol}>`, { def: S.set.chkTol }); if (tol === null) return; S.set.chkTol = tol = Math.abs(+tol);
    const rows = [], cls = []; SV.ensureLayer(SV.CHK_LAYER, '#ff5a5a');
    for (;;) {
      const a = await getPoint(`[${rows.length + 1}] จุดตามแบบ (จิ้ม/#เลขจุด/พิมพ์พิกัด) Enter = สรุปผล`); if (!a) break;
      const ea = SV.ptInfo(a);
      const b = await getPoint('จุดที่ทำจริง (จิ้ม/#เลขจุด/พิมพ์พิกัด)', { base: a }); if (!b) break;
      const dE = b.x - a.x, dN = b.y - a.y, d = Math.hypot(dE, dN), over = d > tol + 1e-12, col = over ? '#ff3b30' : '#00e676';
      const name = ea && ea.pn !== '' ? String(ea.pn) : String(rows.length + 1);
      mark(); const h = Survey.lblH() * 0.8;
      addEnt({ type: 'line', x1: a.x, y1: a.y, x2: b.x, y2: b.y, layer: SV.CHK_LAYER, color: col });
      addEnt({ type: 'circle', x: a.x, y: a.y, r: Math.max(tol, 1e-3), layer: SV.CHK_LAYER, color: '#888888' });
      addEnt({ type: 'text', x: a.x + h, y: a.y - h * 0.5, h, rot: 0, s: `${name}  ${(d * 1000).toFixed(0)} มม.\nΔN ${dN >= 0 ? '+' : ''}${(dN * 1000).toFixed(0)}  ΔE ${dE >= 0 ? '+' : ''}${(dE * 1000).toFixed(0)}`, ha: 0, va: 3, layer: SV.CHK_LAYER, color: col });
      Cmd.marked = false; changed();
      rows.push([name, a.y.toFixed(S.set.dec), a.x.toFixed(S.set.dec), b.y.toFixed(S.set.dec), b.x.toFixed(S.set.dec), dN.toFixed(S.set.dec), dE.toFixed(S.set.dec), d.toFixed(S.set.dec), Geo.toDMS(Geo.azimuth(a, b)), over ? 'เกิน' : 'ผ่าน']); cls.push(over ? 'bad' : 'ok');
      const msg = `${name}: เยื้อง ${(d * 1000).toFixed(0)} มม. (ΔN ${(dN * 1000).toFixed(0)}, ΔE ${(dE * 1000).toFixed(0)}) — ${over ? 'เกินค่ายอมรับ' : 'ผ่าน'}`;
      log(msg, over ? 'e' : 'r'); toast(msg, 3500);
    }
    if (!rows.length) return;
    const nb = cls.filter(c => c === 'bad').length, mx = Math.max(...rows.map(r => +r[7]));
    const head = ['จุด', 'N แบบ', 'E แบบ', 'N จริง', 'E จริง', 'ΔN', 'ΔE', 'เยื้อง', 'ทิศ', 'ผล'];
    const r = await UI.modal('ผลตรวจเยื้องศูนย์', `<p>ตรวจ ${rows.length} จุด · ผ่าน ${rows.length - nb} · <b style="color:#ff6b6b">เกิน ${nb}</b> · ค่ายอมรับ ${(tol * 1000).toFixed(0)} มม. · มากสุด ${(mx * 1000).toFixed(0)} มม.</p>${SV.table(head, rows, cls)}`,
      [{ label: 'ปิด', value: 0 }, { label: 'ดาวน์โหลด CSV', cls: 'pri', value: 1 }]);
    if (r === 1) SV.csvDownload('ตรวจเยื้องศูนย์.csv', head, rows);
  } },

  SETOUT: { th: 'ตารางวางผัง (ตั้งกล้อง → มุม/ระยะ)', fn: async () => {
    const SV = Survey;
    const st = await getPoint('จุดตั้งกล้อง (จิ้ม หรือ #เลขจุด)'); if (!st) return;
    const bs = await getPoint('จุดเล็งหลัง BS (จิ้ม หรือ #เลขจุด)', { base: st }); if (!bs) return;
    const azBS = Geo.azimuth(st, bs);
    log(`ตั้งที่ E ${fmt(st.x)} N ${fmt(st.y)} · BS อะซิมุท ${Geo.toDMS(azBS)} ระยะ ${fmt(Geo.dist(st, bs))}`, 'r');
    const how = await getStr('จุดที่จะวางผัง [เลือกบนแบบ(S)/ทุกจุด(A)/เลขจุด(P)/จิ้มทีละจุด(K)] <S>', { kw: [['S', 'เลือก(S)'], ['A', 'ทุกจุด(A)'], ['P', 'เลขจุด(P)'], ['K', 'จิ้มทีละจุด(K)']] });
    const k = (how || 'S').toUpperCase(); let T = [];
    if (k.startsWith('A')) T = S.ents.filter(e => e.type === 'point' && visible(e));
    else if (k.startsWith('P')) { const t = await getStr('เลขจุด เช่น 1-10,15'); T = SV.parsePNList(t).map(findPN).filter(Boolean); }
    else if (k.startsWith('K')) { for (;;) { const p = await getPoint(`จุดที่ ${T.length + 1} (Enter จบ)`, { base: st }); if (!p) break; const e = SV.ptInfo(p); T.push({ x: p.x, y: p.y, z: p.z ?? (e ? e.z : ''), pn: e ? e.pn : 'T' + (T.length + 1) }); } }
    else T = (await getSel('เลือกจุดพิกัดที่จะวางผัง')).filter(e => e.type === 'point');
    if (!T.length) return log('ไม่มีจุดที่จะวางผัง', 'e');
    const rows = T.map(e => {
      const az = Geo.azimuth(st, e), d = Geo.dist(st, e), ha = ((az - azBS) % 360 + 360) % 360;
      return [String(e.pn ?? ''), e.y.toFixed(S.set.dec), e.x.toFixed(S.set.dec), Geo.toDMS(az), Geo.toDMS(ha), d.toFixed(S.set.dec)];
    });
    const head = ['จุด', 'N', 'E', 'อะซิมุท', 'มุมราบจาก BS (ตามเข็ม)', 'ระยะราบ'];
    const r = await UI.modal('ตารางวางผัง', `<p>ตั้งกล้อง E ${fmt(st.x)} N ${fmt(st.y)} · เล็งหลัง อะซิมุท ${Geo.toDMS(azBS)} (ตั้งมุมราบ 0°00'00" ที่ BS)</p>${SV.table(head, rows)}`,
      [{ label: 'ปิด', value: 0 }, { label: 'ดาวน์โหลด CSV', cls: 'pri', value: 1 }]);
    if (r === 1) SV.csvDownload('ตารางวางผัง.csv', head, rows);
  } },

  STAOFF: { th: 'ระยะสะสม/ออฟเซ็ตจากแนว', fn: async () => {
    const SV = Survey; const A = await SV.pickAlign('เลือกแนวอ้างอิง (เส้น/โพลีไลน์) — ทิศจากจุดเริ่มเส้น'); if (!A) return;
    log(`แนวยาว ${fmt(A.len)} ม. (ออฟเซ็ต ขวา = +, ซ้าย = −)`, 'r');
    for (;;) {
      const p = await getPoint('จิ้มจุด / #เลขจุด (Enter จบ)', { kw: [['R', 'กลับทิศแนว(R)']] });
      if (p === 'R') { A.P = [...A.P].reverse(); log('กลับทิศแนวแล้ว'); continue; }
      if (!p) break;
      const r = SV.staOff(A.P, p); if (!r) break;
      const msg = `กม. ${SV.fmtSta(r.sta)}   ออฟเซ็ต ${r.off >= 0 ? 'ขวา' : 'ซ้าย'} ${Math.abs(r.off).toFixed(3)} ม.${r.ext ? '  (นอกช่วงแนว)' : ''}`;
      log(msg, 'r'); toast(msg, 4000);
    }
  } },
  PTOFF: { th: 'สร้างจุดจากระยะสะสม/ออฟเซ็ต', fn: async () => {
    const SV = Survey; const A = await SV.pickAlign('เลือกแนวอ้างอิง (เส้น/โพลีไลน์)'); if (!A) return;
    for (;;) {
      const t = await getStr(`ระยะสะสม เช่น 0+025 หรือ 25 (แนวยาว ${SV.fmtSta(A.len)}) Enter จบ`); if (!t) break;
      const sta = SV.parseSta(t); if (!isFinite(sta)) { log('ระยะไม่ถูกต้อง', 'e'); continue; }
      const off = await getNum('ออฟเซ็ต (ขวา +, ซ้าย −) <0>', { def: 0 }); if (off === null) break;
      const q = SV.ptAt(A.P, sta, +off); if (!q) break;
      mark(); const pn = String(nextPN()); addEnt({ type: 'point', x: q.x, y: q.y, z: '', pn, d: `${SV.fmtSta(sta)} ${(+off).toFixed(2)}` }); Cmd.marked = false; changed();
      log(`จุด ${pn}: E ${fmt(q.x)}  N ${fmt(q.y)}  (กม. ${SV.fmtSta(sta)} ออฟเซ็ต ${(+off).toFixed(3)})`, 'r');
    }
  } },

  NAV: { th: 'นำทางไปจุด (GPS)', fn: async () => {
    const p = await getPoint('จุดที่จะไป (จิ้ม หรือ #เลขจุด)'); if (!p) return;
    const e = Survey.ptInfo(p); Mobile.navTo(p, e && e.pn !== '' ? 'จุด ' + e.pn : '');
  } },
  GPSPT: { th: 'เก็บจุดจาก GPS (เฉลี่ย)', fn: async () => {
    if (!Mobile.gpsStart(false) && !Mobile.gps.on) return;
    const n = Math.max(1, +S.set.gpsAvg || 5), acc = [];
    const f = (fx, p) => { if (p) acc.push({ ...p, a: fx.acc }); };
    if (Mobile.gps.p) acc.push({ ...Mobile.gps.p, a: Mobile.gps.fix.acc });
    Mobile.gps.subs.add(f);
    let timer;
    try {
      const pr = getStr(`กำลังเฉลี่ย GPS ${n} วินาที... (Enter = หยุดใช้ค่าที่มี)`);
      let left = n; timer = setInterval(() => { left--; setPrompt(`เฉลี่ย GPS เหลือ ${left} วินาที · ได้ ${acc.length} ค่า${acc.length ? ' ±' + acc[acc.length - 1].a.toFixed(1) + ' ม.' : ''}:`); if (left <= 0 && Cmd.req && Cmd.req.kind === 'string') Cmd.req.resolve(''); }, 1000);
      await pr;
    } finally { clearInterval(timer); Mobile.gps.subs.delete(f); }
    if (!acc.length) return log('ยังไม่ได้สัญญาณ GPS', 'e');
    const x = acc.reduce((s, p) => s + p.x, 0) / acc.length, y = acc.reduce((s, p) => s + p.y, 0) / acc.length, a = Math.min(...acc.map(p => p.a));
    const d = await getStr(`คำอธิบายจุด (±${a.toFixed(1)} ม., ${acc.length} ค่า)`);
    mark(); const pn = String(nextPN()); addEnt({ type: 'point', x, y, z: '', pn, d: (d || 'GPS') + ` ±${a.toFixed(1)}` }); changed();
    log(`จุด ${pn} จาก GPS: E ${fmt(x)}  N ${fmt(y)}  (±${a.toFixed(1)} ม., เฉลี่ย ${acc.length} ค่า)`, 'r');
  } }
});
Object.assign(ALIAS, { LB: 'LABEL', LBL: 'LABEL', LBP: 'LABELPTS', LBS: 'LABELSET', CHK: 'CHECK', SO: 'SETOUT', SOF: 'STAOFF', STA: 'STAOFF', PTO: 'PTOFF', NV: 'NAV', GP: 'GPSPT' });
COMMANDS.OSNAP = { instant: true, fn: () => osMenu(true) };
