/* Jingjai CAD — หน้าแรก (ปกแอป): ทำงานต่อ / เปิดไฟล์ / เริ่มใหม่ / พิมพ์พิกัด / GPS — โทนสีตามโลโก้ JINGJAI SURVEY */
'use strict';
const Home = (() => {
  const VER = '11';
  const el = document.createElement('div'); el.id = 'home'; el.hidden = true; document.body.appendChild(el);
  const ic = d => `<svg viewBox="0 0 24 24">${d}</svg>`;
  const I = {
    resume: '<svg viewBox="0 0 24 24" class="fill"><path d="M8 5v14l11-7z"/></svg>',
    neu: ic('<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6M12 12v6M9 15h6"/>'),
    open: ic('<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v1H3z"/><path d="M3 10h18l-2 9H5z"/>'),
    keys: ic('<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M7 10h2M11 10h2M15 10h2M7 14h10"/>'),
    gps: ic('<circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="2.5" fill="currentColor"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/>'),
    help: ic('<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.3-1 .9-1 1.6V14"/><circle cx="12" cy="17.2" r=".6" fill="currentColor"/>'),
    gear: ic('<circle cx="12" cy="12" r="3"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1"/>'),
    share: ic('<path d="M12 3v12M8 7l4-4 4 4"/><path d="M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7"/>')
  };
  const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  const thDate = t => { try { return new Date(+t).toLocaleDateString('th-TH', { day: 'numeric', month: 'short', year: 'numeric' }); } catch { return ''; } };

  function render() {
    const n = S.ents.length, pts = S.ents.filter(e => e.type === 'point').length, lay = Object.keys(S.layers).length;
    const crs = (Geo.CRS[S.set.crs] || {}).name || S.set.crs, saved = localStorage.getItem('jc_saved');
    el.innerHTML = `
      <div class="hm-bg" aria-hidden="true"></div>
      <div class="hm-wrap">
        <header class="hm-top">
          <span class="hm-by">by <b>JINGJAI</b> <i>SURVEY</i></span>
          <div class="hm-tbtn"><button data-a="settings" title="ตั้งค่า">${I.gear}</button><button data-a="help" title="คู่มือคำสั่ง">${I.help}</button></div>
        </header>
        <section class="hm-hero">
          <img class="hm-cover" src="icons/cover.webp?v=${VER}" alt="Jingjai CAD">
          <div class="hm-htxt"><h1>Jingjai <span>CAD</span></h1><p>เขียนแบบ · งานสำรวจ · วางผังหน้างาน<br>ใช้ได้ทั้งคอมพิวเตอร์ แท็บเล็ต และมือถือ</p></div>
        </section>
        ${n ? `<button class="hm-resume" data-a="resume">
          <canvas class="hm-thumb" width="200" height="140"></canvas>
          <span class="hm-txt"><small>ทำงานต่อ</small><b>${UI.esc(S.name)}</b><em>${n.toLocaleString()} วัตถุ · ${pts.toLocaleString()} จุดพิกัด · ${lay} เลเยอร์</em><em>${UI.esc(crs)}${saved ? ' · บันทึก ' + thDate(saved) : ''}</em></span>
          <span class="hm-go"><i>${I.resume}</i><span>เปิดงาน</span></span></button>` : ''}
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
    if (n) drawThumb(el.querySelector('.hm-thumb'));
  }

  // ภาพย่อของแบบ (วาดจากวัตถุจริง บนกระดาษกริดแบบงานเขียนแบบ)
  function drawThumb(c) {
    const g = c.getContext('2d'), Wt = c.width, Ht = c.height;
    g.fillStyle = '#16251d'; g.fillRect(0, 0, Wt, Ht);
    g.strokeStyle = 'rgba(255,255,255,.06)'; g.lineWidth = 1;
    for (let x = 0; x < Wt; x += 14) { g.beginPath(); g.moveTo(x + .5, 0); g.lineTo(x + .5, Ht); g.stroke(); }
    for (let y = 0; y < Ht; y += 14) { g.beginPath(); g.moveTo(0, y + .5); g.lineTo(Wt, y + .5); g.stroke(); }
    const ents = S.ents.filter(visible).slice(0, 6000); if (!ents.length) return;
    let b = [Infinity, Infinity, -Infinity, -Infinity];
    for (const e of ents) { const q = bb(e); if (!isFinite(q[0])) continue; b = [Math.min(b[0], q[0]), Math.min(b[1], q[1]), Math.max(b[2], q[2]), Math.max(b[3], q[3])]; }
    const pad = 12, k = Math.min((Wt - pad * 2) / (b[2] - b[0] || 1), (Ht - pad * 2) / (b[3] - b[1] || 1));
    const X = x => Wt / 2 + (x - (b[0] + b[2]) / 2) * k, Y = y => Ht / 2 - (y - (b[1] + b[3]) / 2) * k;
    g.lineWidth = 1.2; g.lineCap = 'round';
    for (const e of ents) {
      if (e.type === 'point') { g.fillStyle = '#fe914c'; g.beginPath(); g.arc(X(e.x), Y(e.y), 2.2, 0, 7); g.fill(); continue; }
      g.strokeStyle = 'rgba(230,240,234,.9)';
      let P = []; try { P = prims(e); } catch { }
      for (const p of P) {
        g.beginPath();
        if (p.t === 's') { g.moveTo(X(p.a.x), Y(p.a.y)); g.lineTo(X(p.b.x), Y(p.b.y)); }
        else { const a1 = p.a1 === undefined ? 0 : p.a1, a2 = p.a2 === undefined ? Math.PI * 2 : p.a2; g.arc(X(p.c.x), Y(p.c.y), Math.max(.5, p.r * k), -a1, -a2, true); }
        g.stroke();
      }
    }
  }

  function show() { render(); el.hidden = false; document.body.classList.add('home-on'); el.scrollTop = 0; }
  function hide() { el.hidden = true; document.body.classList.remove('home-on'); resize(); redraw(); }
  el.addEventListener('click', ev => {
    const b = ev.target.closest('[data-a]'); if (!b) return;
    const a = b.dataset.a;
    if (a === 'open') { hide(); IO.openFile(); return; }   // เรียกตรงในการแตะ (iOS ต้องเปิดตัวเลือกไฟล์จากการแตะโดยตรง)
    hide();
    const cmd = { new: 'NEW', keys: 'PASTEPTS', gps: 'GPS', help: 'HELP', settings: 'SETTINGS' }[a];
    if (cmd) setTimeout(() => runByName(cmd), 30);
  });
  document.addEventListener('keydown', ev => { if (ev.key === 'Escape' && !el.hidden) { ev.stopImmediatePropagation(); hide(); } }, true);
  $('#brandBtn').onclick = show;
  COMMANDS.HOME = { th: 'หน้าแรก', instant: true, fn: show };
  return { show, hide };
})();
