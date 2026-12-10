/* Jingjai CAD — มือถือ: เคอร์เซอร์ลาก, แว่นขยาย, แถบคำสั่งตอนเลือกวัตถุ, GPS, นำทางไปจุด */
'use strict';
const Mobile = (() => {
  const lp = $('#loupe'), lctx = lp.getContext('2d'), pick = $('#pickBtn'), selbar = $('#selbar'), navbox = $('#navbox');
  const narrow = () => IS_TOUCH || matchMedia('(max-width:760px)').matches;
  const LS = 130, ZM = 2.5;   // ขนาดแว่นขยาย (px) และกำลังขยาย

  // ---------- เคอร์เซอร์ + แว่นขยาย ----------
  const cursorOn = () => tcurOn();
  function afterDraw() {
    const show = cursorOn() && gest && (gest.mode === 'tc' || gest.mode === 'twin') && gest.moved;
    if (!show) { if (!lp.hidden) lp.hidden = true; return; }
    const d = DPR, size = Math.round(LS * d), src = LS / ZM * d;
    if (lp.width !== size) { lp.width = size; lp.height = size; }
    lctx.fillStyle = S.set.bg === 'light' ? '#fff' : '#0e1013'; lctx.fillRect(0, 0, size, size);
    // ตัดส่วนที่เกินขอบภาพเอง (กันภาพในแว่นเลื่อนเมื่อเคอร์เซอร์อยู่ชิดขอบ)
    let x0 = cursorS.x * d - src / 2, y0 = cursorS.y * d - src / 2, x1 = x0 + src, y1 = y0 + src;
    const cx0 = Math.max(0, x0), cy0 = Math.max(0, y0), cx1 = Math.min(cv.width, x1), cy1 = Math.min(cv.height, y1), f = size / src;
    if (cx1 > cx0 && cy1 > cy0) lctx.drawImage(cv, cx0, cy0, cx1 - cx0, cy1 - cy0, (cx0 - x0) * f, (cy0 - y0) * f, (cx1 - cx0) * f, (cy1 - cy0) * f);
    // เป้ากลางแว่น
    lctx.strokeStyle = 'rgba(255,80,80,.9)'; lctx.lineWidth = d; const m = size / 2; lctx.beginPath(); lctx.moveTo(m - 7 * d, m); lctx.lineTo(m + 7 * d, m); lctx.moveTo(m, m - 7 * d); lctx.lineTo(m, m + 7 * d); lctx.stroke();
    // วางแว่นขยายไว้มุมบนที่ไม่บังเคอร์เซอร์
    const left = cursorS.x > W / 2 || cursorS.y > LS + 40;
    lp.style.left = left ? '8px' : ''; lp.style.right = left ? '' : '56px';
    lp.hidden = false;
  }
  function setTcur(v) { S.set.tcur = v; if (v && (cursorS.x < 1 || cursorS.x > W || cursorS.y > H)) cursorS = { x: W / 2, y: H / 2 }; IO.scheduleSave(); sync(); redraw(); toast(v ? 'โหมดเคอร์เซอร์: ลากนิ้วเดียวเลื่อนเคอร์เซอร์ · สองนิ้วเลื่อน/ซูมแบบ · แตะ = เลือกตรงนิ้ว · ปุ่ม 📍 = ปักตรงเคอร์เซอร์' : 'โหมดสัมผัสปกติ: ลากนิ้วเดียวเลื่อนแบบ · แตะ = เลือก/ปักจุด', 4500); }
  $('#btnTcur').onclick = () => setTcur(!S.set.tcur);
  $('#btnBox').onclick = () => setBoxSel(!S.set.boxSel);
  pick.onclick = ev => { ev.preventDefault(); clickAtCursor(); sync(); };

  // ---------- แถบคำสั่งเมื่อเลือกวัตถุ ----------
  function buildSelbar() {
    const pts = [...sel].filter(e => e.type === 'point').length, gs = new Set([...sel].map(e => e.grp || 0));
    const canG = sel.size > 1 && (gs.size > 1 || gs.has(0)), hasG = [...gs].some(Boolean);
    selbar.innerHTML = `<span class="cnt">เลือก ${sel.size}</span>
      <button data-cmd="ERASE" class="danger">🗑 ลบ</button><button data-cmd="MOVE">ย้าย</button><button data-cmd="COPY">คัดลอก</button>
      ${canG ? '<button data-cmd="GROUP" class="grpb">▣ รวมกลุ่ม</button>' : ''}${hasG ? '<button data-cmd="UNGROUP">⊟ แยกกลุ่ม</button>' : ''}
      <button data-cmd="ROTATE">หมุน</button><button data-cmd="SCALE">สเกล</button><button data-cmd="ALIGN">AL</button>
      ${pts ? '<button data-cmd="LABELPTS">ป้ายพิกัด</button>' : ''}<button data-cmd="LIST">ข้อมูล</button><button data-cmd="PROPERTIES">คุณสมบัติ</button>
      <button id="sbClear">✕</button>`;
    $('#sbClear').onclick = () => { sel.clear(); redraw(); sync(); UI.selChanged(); };
  }
  let lastSelKey = '';
  function sync() {
    $('#btnTcur').classList.toggle('on', !!S.set.tcur); $('#btnBox').classList.toggle('on', !!S.set.boxSel || !!(Cmd.req && Cmd.req.kind === 'select')); $('#btnGps').classList.toggle('on', gps.on);
    const r = Cmd.req;
    if (cursorOn()) {
      pick.hidden = false;
      pick.textContent = !r ? '☑ เลือกตรงเคอร์เซอร์' : (r.kind === 'point' || r.kind === 'number') ? '📍 ปักจุด' : (r.kind === 'select' || r.kind === 'entity') ? '☑ เลือกตรงเคอร์เซอร์' : '📍 ปักจุด';
      pick.classList.toggle('pri', !!r && (r.kind === 'point' || r.kind === 'number'));
      if (r && r.kind === 'string') pick.hidden = true;
    } else pick.hidden = true;
    const showSel = narrow() && sel.size > 0 && !Cmd.active;
    const key = showSel ? sel.size + ':' + [...sel].some(e => e.type === 'point') + ':' + [...new Set([...sel].map(e => e.grp || 0))].join(',') : '';
    if (key !== lastSelKey) { lastSelKey = key; if (showSel) buildSelbar(); }
    selbar.hidden = !showSel;
    navRender();
  }

  // ---------- GPS ----------
  const gps = { on: false, watch: null, fix: null, p: null, center: false, subs: new Set() };
  function gpsStart(center = true) {
    if (gps.on) return true;
    if (!('geolocation' in navigator)) { toast('อุปกรณ์นี้ไม่รองรับ GPS'); return false; }
    if (!Geo.CRS[S.set.crs] || !Geo.CRS[S.set.crs].zone) { toast('ตั้งระบบพิกัดของแบบเป็น UTM ก่อน (ตั้งค่า → ระบบพิกัด) จึงจะใช้ GPS ได้'); return false; }
    gps.on = true; gps.center = center;
    gps.watch = navigator.geolocation.watchPosition(onPos, onErr, { enableHighAccuracy: true, maximumAge: 0, timeout: 30000 });
    log('เปิด GPS — รอสัญญาณ (ครั้งแรกอาจขออนุญาตใช้ตำแหน่ง)'); sync(); return true;
  }
  function gpsStop() { if (gps.watch !== null) navigator.geolocation.clearWatch(gps.watch); gps.on = false; gps.watch = null; gps.fix = null; gps.p = null; log('ปิด GPS'); sync(); redraw(); }
  function onPos(pos) {
    const c = pos.coords; gps.fix = { lat: c.latitude, lon: c.longitude, acc: c.accuracy, alt: c.altitude, t: pos.timestamp || Date.now() };
    gps.p = Geo.fromWGS(S.set.crs, c.latitude, c.longitude);
    if (gps.center && gps.p) { gps.center = false; view.x = gps.p.x; view.y = gps.p.y; if (view.k < 2) view.k = 4; }
    gps.subs.forEach(f => f(gps.fix, gps.p));
    navRender(); redraw();
  }
  function onErr(e) { const m = { 1: 'ไม่ได้รับอนุญาตให้ใช้ตำแหน่ง — เปิดสิทธิ์ Location ให้เบราว์เซอร์/แอป', 2: 'หาตำแหน่งไม่ได้ (ลองไปที่โล่ง)', 3: 'GPS หมดเวลารอ — กำลังลองใหม่' }[e.code] || e.message; log('GPS: ' + m, 'e'); toast('GPS: ' + m); if (e.code === 1) gpsStop(); }
  $('#btnGps').onclick = () => { if (gps.on) { if (gps.p) { view.x = gps.p.x; view.y = gps.p.y; redraw(); toast(`ตำแหน่งฉัน ±${gps.fix.acc.toFixed(1)} ม. (แตะ 📡 ค้างไว้ = ปิด GPS)`, 2500); } } else gpsStart(true); };
  let gpsLP = 0; $('#btnGps').addEventListener('pointerdown', () => { gpsLP = setTimeout(() => { if (gps.on) gpsStop(); }, 700); });
  ['pointerup', 'pointerleave', 'pointercancel'].forEach(ev => $('#btnGps').addEventListener(ev, () => clearTimeout(gpsLP)));

  // ---------- นำทางไปจุด ----------
  const nav = { target: null, label: '', heading: null, compass: false };
  function beforeCursor(c) {
    if (gps.p) {
      const x = sx(gps.p.x), y = sy(gps.p.y), r = Math.max(0, gps.fix.acc * view.k);
      if (nav.target) { c.strokeStyle = '#3aa0ff'; c.lineWidth = 2; c.setLineDash([8, 6]); c.beginPath(); c.moveTo(x, y); c.lineTo(sx(nav.target.x), sy(nav.target.y)); c.stroke(); c.setLineDash([]); }
      if (r > 3) { c.fillStyle = 'rgba(58,160,255,.15)'; c.strokeStyle = 'rgba(58,160,255,.6)'; c.lineWidth = 1; c.beginPath(); c.arc(x, y, Math.min(r, 4000), 0, Math.PI * 2); c.fill(); c.stroke(); }
      if (nav.heading !== null) { c.save(); c.translate(x, y); c.rotate(nav.heading * Geo.D2R); c.fillStyle = 'rgba(58,160,255,.5)'; c.beginPath(); c.moveTo(0, -26); c.lineTo(9, -8); c.lineTo(-9, -8); c.closePath(); c.fill(); c.restore(); }
      c.fillStyle = '#1e88ff'; c.strokeStyle = '#fff'; c.lineWidth = 3; c.beginPath(); c.arc(x, y, 8, 0, Math.PI * 2); c.fill(); c.stroke();
    }
    if (nav.target) { const x = sx(nav.target.x), y = sy(nav.target.y); c.strokeStyle = '#ff5a5a'; c.lineWidth = 2.5; c.beginPath(); c.arc(x, y, 14, 0, Math.PI * 2); c.moveTo(x - 20, y); c.lineTo(x + 20, y); c.moveTo(x, y - 20); c.lineTo(x, y + 20); c.stroke(); }
  }
  function dirText(dN, dE) {
    return `${dN >= 0 ? 'ไปทางเหนือ' : 'ไปทางใต้'} ${Math.abs(dN).toFixed(2)} ม. · ${dE >= 0 ? 'ตะวันออก' : 'ตะวันตก'} ${Math.abs(dE).toFixed(2)} ม.`;
  }
  function navRender() {
    if (!nav.target) { navbox.hidden = true; return; }
    navbox.hidden = false;
    let body;
    if (!gps.p) body = `<div class="nv-wait">รอสัญญาณ GPS...</div>`;
    else {
      const dE = nav.target.x - gps.p.x, dN = nav.target.y - gps.p.y, d = Math.hypot(dE, dN), az = Geo.azimuth(gps.p, nav.target);
      const rot = nav.heading !== null ? az - nav.heading : az;
      const close = d <= Math.max(1, gps.fix.acc);
      body = `<div class="nv-row"><div class="nv-arrow" style="transform:rotate(${(rot - 90).toFixed(1)}deg)">➤</div>
        <div><div class="nv-d ${close ? 'ok' : ''}">${d < 1000 ? d.toFixed(2) + ' ม.' : (d / 1000).toFixed(3) + ' กม.'}</div>
        <div class="nv-s">อะซิมุท ${Geo.toDMS(az)} ${nav.heading !== null ? '(ลูกศรเทียบทิศที่ถือเครื่อง)' : '(ลูกศรเทียบทิศเหนือ)'}</div></div></div>
        <div class="nv-s">${dirText(dN, dE)}</div>
        <div class="nv-s">ความแม่นยำ GPS ±${gps.fix.acc.toFixed(1)} ม. ${close ? '· <b style="color:#5be38a">ถึงบริเวณจุดแล้ว</b>' : ''}</div>`;
    }
    navbox.innerHTML = `<div class="nv-h"><b>นำทางไป ${UI.esc(nav.label)}</b><span><button id="nvCmp">${nav.compass ? 'เข็มทิศ ✓' : 'เข็มทิศ'}</button><button id="nvX">✕</button></span></div>${body}
      <div class="muted">GPS มือถือคลาดเคลื่อน 3–10 ม. ใช้หาตำแหน่งคร่าวๆ — วางผังจริงใช้กล้อง/RTK</div>`;
    $('#nvX').onclick = () => { nav.target = null; navRender(); redraw(); };
    $('#nvCmp').onclick = enableCompass;
  }
  async function enableCompass() {
    if (nav.compass) { nav.compass = false; nav.heading = null; navRender(); redraw(); return; }
    try { if (typeof DeviceOrientationEvent !== 'undefined' && DeviceOrientationEvent.requestPermission) { const r = await DeviceOrientationEvent.requestPermission(); if (r !== 'granted') return toast('ไม่ได้รับอนุญาตใช้เข็มทิศ'); } } catch (e) { return toast('เปิดเข็มทิศไม่ได้: ' + e.message); }
    const h = e => { let hd = null; if (typeof e.webkitCompassHeading === 'number') hd = e.webkitCompassHeading; else if (e.absolute && typeof e.alpha === 'number') hd = 360 - e.alpha; if (hd !== null && nav.compass) { nav.heading = hd; navRender(); redraw(); } };
    window.addEventListener('deviceorientationabsolute', h); window.addEventListener('deviceorientation', h);
    nav.compass = true; navRender(); toast('เปิดเข็มทิศ — ถือมือถือแนวราบ ห่างเหล็ก/รถ', 3000);
  }
  function navTo(p, label) { nav.target = { x: p.x, y: p.y }; nav.label = label || `E ${fmt(p.x)} N ${fmt(p.y)}`; gpsStart(false); navRender(); redraw(); }

  window.addEventListener('resize', () => { if (cursorS.x > W || cursorS.y > H) cursorS = { x: W / 2, y: H / 2 }; });
  setTimeout(() => { if (S.set.tcur && cursorS.x === 0 && cursorS.y === 0) cursorS = { x: W / 2, y: H / 2 }; sync(); redraw(); }, 300);

  return { cursorOn, afterDraw, beforeCursor, sync, setTcur, gps, gpsStart, gpsStop, nav, navTo, onPos, dirText };
})();

Object.assign(COMMANDS, {
  GPS: { th: 'GPS ตำแหน่งฉัน', instant: true, fn: () => { if (Mobile.gps.on) Mobile.gpsStop(); else Mobile.gpsStart(true); } },
  CURSOR: { th: 'โหมดเคอร์เซอร์', instant: true, fn: () => Mobile.setTcur(!S.set.tcur) }
});
