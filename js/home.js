/* Jingjai CAD — หน้าแรก (ปกแอป): ทำงานต่อ / เริ่มใหม่ / เปิดไฟล์ / พิมพ์พิกัด */
'use strict';
const Home = (() => {
  const VER = '8';
  const el = document.createElement('div'); el.id = 'home'; el.hidden = true; document.body.appendChild(el);
  const ic = d => `<svg viewBox="0 0 24 24">${d}</svg>`;
  const I = {
    resume: ic('<path d="M7 4v16l13-8z"/>'),
    neu: ic('<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6M12 12v6M9 15h6"/>'),
    open: ic('<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v1H3z"/><path d="M3 10h18l-2 9H5z"/>'),
    keys: ic('<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M7 10h2M11 10h2M15 10h2M7 14h10"/>'),
    gps: ic('<circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="2.5" fill="currentColor"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/>'),
    help: ic('<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.3-1 .9-1 1.6V14"/><circle cx="12" cy="17.2" r=".6" fill="currentColor"/>'),
    share: ic('<path d="M12 3v12M8 7l4-4 4 4"/><path d="M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7"/>')
  };
  const LOGO = `<svg viewBox="0 0 64 64" class="hm-logo" aria-hidden="true">
    <defs><linearGradient id="hmg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#1f8f4e"/><stop offset="1" stop-color="#0b4a2a"/></linearGradient></defs>
    <rect width="64" height="64" rx="15" fill="url(#hmg)"/>
    <path d="M12 50L26 22l16 14 10-22" fill="none" stroke="#a7f3c4" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/>
    <g fill="#0b4a2a" stroke="#fff" stroke-width="2.2"><circle cx="12" cy="50" r="3.4"/><circle cx="26" cy="22" r="3.4"/><circle cx="42" cy="36" r="3.4"/><circle cx="52" cy="14" r="3.4"/></g></svg>`;
  const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone;

  function render() {
    const n = S.ents.length, pts = S.ents.filter(e => e.type === 'point').length, lay = Object.keys(S.layers).length;
    const crs = (Geo.CRS[S.set.crs] || {}).name || S.set.crs;
    el.innerHTML = `
      <div class="hm-bg" aria-hidden="true"></div>
      <div class="hm-wrap">
        <header class="hm-hero">
          ${LOGO}
          <div><h1>Jingjai <span>CAD</span></h1><p>เขียนแบบ · งานสำรวจ · วางผังหน้างาน<br class="m">ใช้ได้ทั้งคอมพิวเตอร์ แท็บเล็ต และมือถือ</p></div>
        </header>
        ${n ? `<button class="hm-resume" data-a="resume">
          <span class="hm-ic big">${I.resume}</span>
          <span class="hm-txt"><small>ทำงานต่อ</small><b>${UI.esc(S.name)}</b><em>${n.toLocaleString()} วัตถุ · ${pts.toLocaleString()} จุดพิกัด · ${lay} เลเยอร์ · ${UI.esc(crs)}</em></span>
          <span class="hm-go">เปิด →</span></button>` : ''}
        <div class="hm-grid">
          <button data-a="open" class="hm-card pri"><span class="hm-ic">${I.open}</span><b>เปิดไฟล์ / นำเข้า</b><em>DXF · CSV · TXT · Excel · .jcad</em></button>
          <button data-a="new" class="hm-card"><span class="hm-ic">${I.neu}</span><b>เริ่มงานใหม่</b><em>แบบเปล่า ตั้งระบบพิกัดได้</em></button>
          <button data-a="keys" class="hm-card"><span class="hm-ic">${I.keys}</span><b>พิมพ์พิกัด</b><em>วางค่า N,E,Z หลายจุด</em></button>
          <button data-a="gps" class="hm-card"><span class="hm-ic">${I.gps}</span><b>GPS หน้างาน</b><em>ตำแหน่งฉัน · นำทางไปจุด</em></button>
        </div>
        ${isIOS && !standalone() ? `<div class="hm-tip"><span class="hm-ic sm">${I.share}</span><span>ติดตั้งเป็นแอปบน iPad/iPhone: แตะปุ่ม <b>แชร์</b> ใน Safari → <b>เพิ่มไปยังหน้าจอโฮม</b> แล้วเปิดใช้งานแบบเต็มจอได้แม้ไม่มีเน็ต</span></div>` : ''}
        <ul class="hm-feat">
          <li>สแนปแบบ CAD</li><li>UTM WGS84 / Indian 1975</li><li>ตรวจเยื้องศูนย์ · วางผัง</li><li>ส่งออก DXF · PDF ตามสเกล</li><li>ทำงานออฟไลน์</li>
        </ul>
        <footer class="hm-foot"><span>JINGJAI SURVEY</span><button data-a="help" class="hm-link">${I.help}คู่มือคำสั่ง</button><span>เวอร์ชัน ${VER}</span></footer>
      </div>`;
  }
  function show() { render(); el.hidden = false; document.body.classList.add('home-on'); }
  function hide() { el.hidden = true; document.body.classList.remove('home-on'); resize(); redraw(); }
  el.addEventListener('click', ev => {
    const b = ev.target.closest('[data-a]'); if (!b) return;
    const a = b.dataset.a;
    if (a === 'open') { hide(); IO.openFile(); return; }   // เรียกตรงในคลิก (iOS ต้องเปิดตัวเลือกไฟล์จากการแตะโดยตรง)
    hide();
    if (a === 'new') runByName('NEW');
    else if (a === 'keys') runByName('PASTEPTS');
    else if (a === 'gps') runByName('GPS');
    else if (a === 'help') runByName('HELP');
  });
  document.addEventListener('keydown', ev => { if (ev.key === 'Escape' && !el.hidden) { ev.stopImmediatePropagation(); hide(); } }, true);
  $('#brandBtn').onclick = show;
  COMMANDS.HOME = { th: 'หน้าแรก', instant: true, fn: show };
  return { show, hide };
})();
