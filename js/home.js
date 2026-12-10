/* Jingjai CAD — หน้าแรก (ปกแอป) ธีมสว่าง: ทักทาย, งาน 4 หมวด, โครงการล่าสุด, เครื่องมือด่วน, แถบเมนูล่าง */
'use strict';
const Home = (() => {
  const VER = '9';
  const el = document.createElement('div'); el.id = 'home'; el.hidden = true; document.body.appendChild(el);
  const ic = d => `<svg viewBox="0 0 24 24">${d}</svg>`;
  const I = {
    help: ic('<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.3-1 .9-1 1.6V14"/><circle cx="12" cy="17.2" r=".7" fill="currentColor"/>'),
    chev: ic('<path d="M9 5l7 7-7 7"/>'),
    folder: '<svg viewBox="0 0 24 24" class="fill"><path d="M3 6a2 2 0 0 1 2-2h4.2l2 2H19a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>',
    cal: ic('<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4M7 14h2M11 14h2M15 14h2M7 17h2M11 17h2"/>'),
    pin: '<svg viewBox="0 0 24 24" class="fill"><path d="M12 22s-7-6.6-7-12a7 7 0 0 1 14 0c0 5.4-7 12-7 12zm0-9a3 3 0 1 0 0-6 3 3 0 0 0 0 6z" fill-rule="evenodd"/></svg>',
    play: '<svg viewBox="0 0 24 24" class="fill"><path d="M8 5v14l11-7z"/></svg>',
    wrench: '<svg viewBox="0 0 24 24" class="fill"><path d="M21.7 6.3l-3.4 3.4-2.6-.4-.4-2.6 3.4-3.4A6 6 0 0 0 11 11l-7.6 7.6a2 2 0 0 0 2.8 2.8L13.8 14a6 6 0 0 0 7.9-7.7z"/></svg>',
    target: ic('<circle cx="12" cy="12" r="7.5"/><circle cx="12" cy="12" r="2"/><path d="M12 1.5v4M12 18.5v4M1.5 12h4M18.5 12h4"/>'),
    calc: '<svg viewBox="0 0 24 24" class="fill"><path d="M6 2h12a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2zm1 3v4h10V5zm0 7v2h2v-2zm4 0v2h2v-2zm4 0v2h2v-2zm-8 4v2h2v-2zm4 0v2h2v-2zm4 0v2h2v-2z" fill-rule="evenodd"/></svg>',
    swap: ic('<path d="M4 8h15M15 4l4 4-4 4M20 16H5M9 12l-4 4 4 4"/>'),
    cloud: '<svg viewBox="0 0 24 24" class="fill"><path d="M18.5 10.2A6.5 6.5 0 0 0 6 8.6 5 5 0 0 0 6.5 19H18a4.5 4.5 0 0 0 .5-8.8zM13 13v4h-2v-4H8l4-4 4 4z" fill-rule="evenodd"/></svg>',
    home: '<svg viewBox="0 0 24 24" class="fill"><path d="M12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1v-9.5z"/></svg>',
    work: '<svg viewBox="0 0 24 24" class="fill"><path d="M3 6a2 2 0 0 1 2-2h4.2l2 2H19a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>',
    mapI: ic('<path d="M9 4L3 6v14l6-2 6 2 6-2V4l-6 2z"/><path d="M9 4v14M15 6v14"/>'),
    tools: ic('<path d="M14.7 6.3a4 4 0 0 0 5 5L21 13l-8 8-3-3 6.7-6.7"/><path d="M4 4l5 5M3 8l5-5 3 3-5 5z"/><path d="M13 13l7 7"/>'),
    gear: ic('<circle cx="12" cy="12" r="3"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1"/>'),
    item: ic('<path d="M9 5l7 7-7 7"/>')
  };
  // งานแต่ละหมวด → คำสั่งจริงของโปรแกรม
  const SHEETS = {
    rtk: { t: 'งาน RTK / GNSS', s: 'ใช้ GPS ของเครื่องเก็บจุดและนำทางหน้างาน', items: [['GPS', 'ตำแหน่งฉัน (GPS)', 'แสดงตำแหน่งบนแบบ'], ['GPSPT', 'เก็บจุดด้วย GPS', 'เฉลี่ยค่าหลายครั้งแล้วบันทึกเป็นจุด'], ['NAV', 'นำทางไปจุด', 'บอกทิศและระยะไปหาจุดเป้าหมาย'], ['POINTS', 'ตารางจุดพิกัด', 'ดู/แก้ค่า N E Z']] },
    ts: { t: 'งาน Total Station', s: 'คำนวณวางผัง ตรวจเยื้องศูนย์ และงานแนว', items: [['SETOUT', 'ตารางวางผัง', 'มุม-ระยะจากสถานีไปทุกจุด'], ['CHECK', 'ตรวจเยื้องศูนย์', 'เทียบจุดจริงกับแบบ'], ['STAOFF', 'ระยะตามแนว (Sta/Offset)', 'หา Sta. และระยะห่างจากแนว'], ['PTOFF', 'จุดจากแนว', 'สร้างจุดจาก Sta./Offset'], ['BD', 'มุม-ระยะ (Bearing/Distance)', 'ป้อนมุมและระยะต่อเนื่อง'], ['INTERS', 'จุดตัดมุม', 'จุดตัดจากมุม/ระยะ'], ['PASTEPTS', 'พิมพ์พิกัด', 'วางค่าจากกล้องหลายจุด']] },
    drone: { t: 'งานโดรน / ภาพถ่าย', s: 'วางภาพออร์โธทับแบบ และนำเข้าผลจากซอฟต์แวร์ประมวลผล', items: [['IMAGE', 'วางทับรูปภาพ / ออร์โธ', 'เลือกรูปแล้ววางตามตำแหน่ง'], ['IMGALPHA', 'ความจางของรูป', 'ปรับให้เห็นเส้นแบบชัดขึ้น'], ['OPEN', 'นำเข้า DXF คอนทัวร์ / ผัง', 'จาก Metashape / Civil 3D'], ['AREA', 'คำนวณพื้นที่', 'ตร.ม. / ไร่-งาน-วา']] }
  };
  const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  const greet = () => { const h = new Date().getHours(); return h < 11 ? 'อรุณสวัสดิ์ครับ' : h < 16 ? 'สวัสดีครับ' : h < 19 ? 'สวัสดีตอนเย็นครับ' : 'สวัสดีครับ'; };
  const thDate = t => { try { return new Date(+t).toLocaleDateString('th-TH', { day: 'numeric', month: 'short', year: 'numeric' }); } catch { return ''; } };

  function card(k, cls, title, sub, art) {
    return `<button class="hc ${cls}" data-a="${k}"><span class="hc-art">${art}</span><span class="hc-txt"><b>${title}</b><em>${sub}</em></span><span class="hc-go">${I.chev}</span></button>`;
  }
  function render() {
    const n = S.ents.length, pts = S.ents.filter(e => e.type === 'point').length;
    const crs = (Geo.CRS[S.set.crs] || {}).name || S.set.crs, saved = localStorage.getItem('jc_saved');
    el.innerHTML = `
      <div class="hm-scroll">
        <section class="hm-hero">
          ${ART.sky}
          <div class="hm-hero-in">
            <img class="hm-brand" src="icons/brand.png?v=${VER}" alt="JINGJAI SURVEY">
            <h1>${greet()} <span class="wave">👋</span></h1>
            <p>พร้อมออกสำรวจกันหรือยังครับ?</p>
          </div>
          ${ART.mascot}
          <button class="hm-bell" data-a="help" title="คู่มือการใช้งาน">${I.help}</button>
        </section>
        <div class="hm-body">
          <div class="hm-cards">
            ${card('rtk', 'g', 'งาน RTK', 'รังวัดด้วย GNSS', ART.rtk)}
            ${card('ts', 'o', 'งาน Total Station', 'สำรวจและวางผัง', ART.tsCard)}
            ${card('drone', 'b', 'งานโดรน', 'วางภาพออร์โธ / ทำแผนที่', ART.drone)}
            ${card('map', 'p', 'งานแผนที่', 'เปิดแบบ เขียนแบบ ดูข้อมูล', ART.map)}
          </div>
          <section class="hm-panel">
            <div class="hm-ph"><span class="hm-fi">${I.folder}</span><b>โครงการล่าสุด</b><button class="hm-more" data-a="open">เปิดไฟล์อื่น ${I.chev}</button></div>
            ${n ? `<div class="hm-proj">
              <canvas class="hm-thumb" width="240" height="160"></canvas>
              <div class="hm-pinfo"><b>${UI.esc(S.name)}</b>
                <span>${I.cal}${saved ? thDate(saved) : 'บันทึกในเครื่องนี้'}</span>
                <span>${I.pin}${UI.esc(crs)}</span>
                <span class="hm-cnt">${n.toLocaleString()} วัตถุ · ${pts.toLocaleString()} จุด</span></div>
              <button class="hm-openbtn" data-a="resume"><i>${I.play}</i>เปิดงาน</button>
            </div>` : `<div class="hm-empty"><p>ยังไม่มีงานในเครื่องนี้</p><div><button data-a="open" class="hm-btn pri">นำเข้า DXF / CSV / Excel</button><button data-a="new" class="hm-btn">เริ่มแบบใหม่</button></div></div>`}
          </section>
          <section class="hm-quick">
            <h3><span class="hm-wr">${I.wrench}</span>เครื่องมือด่วน</h3>
            <div class="hm-qg">
              <button data-a="crs" class="hq"><i class="c1">${I.target}</i>ตั้งค่าพิกัด</button>
              <button data-a="area" class="hq"><i class="c2">${I.calc}</i>คำนวณพื้นที่</button>
              <button data-a="cs" class="hq"><i class="c3">${I.swap}</i>แปลงพิกัด</button>
              <button data-a="open" class="hq"><i class="c4">${I.cloud}</i>นำเข้าข้อมูล</button>
            </div>
          </section>
          ${isIOS && !standalone() ? `<div class="hm-tip">📲 ติดตั้งเป็นแอป: แตะปุ่ม <b>แชร์</b> ใน Safari → <b>เพิ่มไปยังหน้าจอโฮม</b> ใช้เต็มจอและออฟไลน์ได้</div>` : ''}
          <p class="hm-ver">Jingjai CAD เวอร์ชัน ${VER} · JINGJAI SURVEY</p>
        </div>
        ${ART.hills}
      </div>
      <nav class="hm-nav">
        <button class="on" data-a="top">${I.home}<span>หน้าแรก</span></button>
        <button data-a="${n ? 'resume' : 'open'}">${I.work}<span>งานของฉัน</span></button>
        <button data-a="map">${I.mapI}<span>แผนที่</span></button>
        <button data-a="tools">${I.tools}<span>เครื่องมือ</span></button>
        <button data-a="settings">${I.gear}<span>ตั้งค่า</span></button>
      </nav>
      <div class="hm-sheet" hidden><div class="hm-sh-bg" data-a="close"></div><div class="hm-sh"></div></div>`;
    if (n) drawThumb(el.querySelector('.hm-thumb'));
  }

  // ภาพย่อของแบบ (วาดจากวัตถุจริง)
  function drawThumb(c) {
    const g = c.getContext('2d'), Wt = c.width, Ht = c.height;
    const bg = g.createLinearGradient(0, 0, Wt, Ht); bg.addColorStop(0, '#24452f'); bg.addColorStop(1, '#3b5e3a');
    g.fillStyle = bg; g.fillRect(0, 0, Wt, Ht);
    g.strokeStyle = 'rgba(255,255,255,.06)'; for (let x = 0; x < Wt; x += 16) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, Ht); g.stroke(); } for (let y = 0; y < Ht; y += 16) { g.beginPath(); g.moveTo(0, y); g.lineTo(Wt, y); g.stroke(); }
    const ents = S.ents.filter(visible).slice(0, 6000); if (!ents.length) return;
    let b = [Infinity, Infinity, -Infinity, -Infinity];
    for (const e of ents) { const q = bb(e); if (!isFinite(q[0])) continue; b = [Math.min(b[0], q[0]), Math.min(b[1], q[1]), Math.max(b[2], q[2]), Math.max(b[3], q[3])]; }
    const pad = 14, k = Math.min((Wt - pad * 2) / (b[2] - b[0] || 1), (Ht - pad * 2) / (b[3] - b[1] || 1));
    const X = x => Wt / 2 + (x - (b[0] + b[2]) / 2) * k, Y = y => Ht / 2 - (y - (b[1] + b[3]) / 2) * k;
    g.lineWidth = 1.3; g.strokeStyle = 'rgba(255,255,255,.92)'; g.lineCap = 'round';
    for (const e of ents) {
      if (e.type === 'point') { g.fillStyle = '#fff'; g.beginPath(); g.arc(X(e.x), Y(e.y), 2.4, 0, 7); g.fill(); continue; }
      let P = []; try { P = prims(e); } catch { }
      for (const p of P) {
        g.beginPath();
        if (p.t === 's') { g.moveTo(X(p.a.x), Y(p.a.y)); g.lineTo(X(p.b.x), Y(p.b.y)); }
        else { const a1 = p.a1 === undefined ? 0 : p.a1, a2 = p.a2 === undefined ? Math.PI * 2 : p.a2; g.arc(X(p.c.x), Y(p.c.y), Math.max(.5, p.r * k), -a1, -a2, true); }
        g.stroke();
      }
    }
  }

  function sheet(k) {
    const S0 = SHEETS[k], box = el.querySelector('.hm-sheet');
    let items = S0 ? S0.items : null, t = S0 ? S0.t : '', s = S0 ? S0.s : '';
    if (k === 'tools') { t = 'เครื่องมือทั้งหมด'; s = 'แตะเพื่อเข้าแบบแล้วเริ่มคำสั่ง'; items = TOOLS.map(([g, ...it]) => [null, g, it.map(x => x[1]).slice(0, 6).join(' · '), g]); }
    box.querySelector('.hm-sh').innerHTML = `<div class="hm-grab"></div><h3>${t}</h3><p>${s}</p>
      <div class="hm-list">${items.map(([cmd, a, b, grp]) => `<button ${cmd ? `data-cmd2="${cmd}"` : `data-grp="${grp}"`}><span><b>${a}</b><em>${b}</em></span>${I.item}</button>`).join('')}</div>`;
    box.hidden = false; requestAnimationFrame(() => box.classList.add('open'));
  }
  const closeSheet = () => { const b = el.querySelector('.hm-sheet'); if (b) { b.classList.remove('open'); setTimeout(() => b.hidden = true, 200); } };

  function show() { render(); el.hidden = false; document.body.classList.add('home-on'); el.querySelector('.hm-scroll').scrollTop = 0; }
  function hide() { el.hidden = true; document.body.classList.remove('home-on'); resize(); redraw(); }
  const go = cmd => { hide(); setTimeout(() => runByName(cmd), 30); };

  el.addEventListener('click', ev => {
    const c2 = ev.target.closest('[data-cmd2]');
    if (c2) { closeSheet(); if (c2.dataset.cmd2 === 'OPEN') { hide(); IO.openFile(); } else go(c2.dataset.cmd2); return; }
    const gp = ev.target.closest('[data-grp]');
    if (gp) { closeSheet(); hide(); const t = document.querySelector(`#tbtabs [data-g="${gp.dataset.grp}"]`); if (t && getComputedStyle($('#tbtabs')).display !== 'none') setTimeout(() => t.click(), 60); else { const h = document.querySelector(`#toolbar .grp[data-g="${gp.dataset.grp}"]`); h && h.scrollIntoView({ block: 'start' }); } return; }
    const b = ev.target.closest('[data-a]'); if (!b) return;
    const a = b.dataset.a;
    if (a === 'open') { hide(); IO.openFile(); return; }   // เรียกตรงในการแตะ (iOS ต้องเปิดตัวเลือกไฟล์จากการแตะโดยตรง)
    if (a === 'close') return closeSheet();
    if (a === 'top') { el.querySelector('.hm-scroll').scrollTo({ top: 0, behavior: 'smooth' }); return; }
    if (SHEETS[a] || a === 'tools') return sheet(a);
    if (a === 'resume') { hide(); return; }
    if (a === 'map') { hide(); if (S.ents.length) zoomExt(); return; }
    if (a === 'new') return go('NEW');
    if (a === 'crs' || a === 'settings') return go('SETTINGS');
    if (a === 'cs') return go('CS');
    if (a === 'area') return go('AREA');
    if (a === 'help') return go('HELP');
  });
  document.addEventListener('keydown', ev => { if (ev.key === 'Escape' && !el.hidden) { ev.stopImmediatePropagation(); const s = el.querySelector('.hm-sheet'); if (s && !s.hidden) closeSheet(); else hide(); } }, true);
  $('#brandBtn').onclick = show;
  COMMANDS.HOME = { th: 'หน้าแรก', instant: true, fn: show };
  return { show, hide };
})();
