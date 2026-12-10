/* Jingjai CAD — หน้าต่าง, แผงด้านข้าง, เริ่มโปรแกรม */
'use strict';
const UI = (() => {
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  // ---------- หน้าต่าง modal ----------
  let modalRes = null;
  function modal(title, html, buttons = [{ label: 'ตกลง' }]) {
    if (modalRes) { const r = modalRes; modalRes = null; r(null); }
    $('#modalTitle').textContent = title; $('#modalBody').innerHTML = html; const bx = $('#modalBtns'); bx.innerHTML = '';
    const p = new Promise(res => { modalRes = res; });
    buttons.forEach((b, i) => {
      const el = document.createElement('button'); el.textContent = b.label; if (b.cls) el.className = b.cls;
      el.onclick = async () => { if (b.onClick) { const r = await b.onClick(); if (r === false) return; } closeModal(b.value !== undefined ? b.value : i); };
      bx.appendChild(el);
    });
    $('#modal').hidden = false; return p;
  }
  function closeModal(v = null) { $('#modal').hidden = true; $('#modalBody').innerHTML = ''; const r = modalRes; modalRes = null; if (r) r(v); }
  $('#modalClose').onclick = () => closeModal(null);
  $('#modal').addEventListener('pointerdown', e => { if (e.target.id === 'modal') closeModal(null); });
  const alert = (t, m) => modal(t, `<div style="white-space:pre-wrap">${esc(m)}</div>`, [{ label: 'ตกลง', cls: 'pri' }]);
  const confirm = async (t, m) => (await modal(t, `<div style="white-space:pre-wrap">${esc(m)}</div>`, [{ label: 'ยกเลิก', value: false }, { label: 'ตกลง', cls: 'pri', value: true }])) === true;
  const choose = (t, m, opts) => modal(t, `<div style="white-space:pre-wrap">${esc(m)}</div>`, [{ label: 'ยกเลิก', value: null }, ...opts.map(([v, l], i) => ({ label: l, value: v, cls: i === 0 ? 'pri' : '' }))]);
  async function prompt(t, def = '') {
    let val = null;
    const r = await modal(t, `<input id="upIn" style="width:100%" value="${esc(def)}">`, [{ label: 'ยกเลิก', value: false }, { label: 'ตกลง', cls: 'pri', value: true, onClick: () => { val = $('#upIn').value; } }]);
    return r === true ? val : null;
  }
  document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.id === 'upIn') { e.preventDefault(); $('#modalBtns button.pri').click(); } });

  // ---------- แผงด้านข้าง ----------
  let kind = null;
  function open(k) { if (kind === k) return close(); kind = k; $('#panel').hidden = false; render(); }
  function close() { kind = null; $('#panel').hidden = true; }
  $('#panelClose').onclick = close;
  function render() { if (!kind) return; const P = PANELS[kind]; $('#panelTitle').textContent = P.title; P.render($('#panelBody')); }
  function refresh() {
    updStatus();
    if (!kind) return; const a = document.activeElement;
    if ($('#panel').contains(a) && a.matches('input,textarea,select')) return; render();
  }
  function selChanged() { if (kind === 'props') render(); }
  function updStatus() {
    const s = $('#stLayer'), names = Object.keys(S.layers);
    if (s.dataset.k !== names.join('|') + S.cur) { s.innerHTML = names.map(n => `<option ${n === S.cur ? 'selected' : ''}>${esc(n)}</option>`).join(''); s.dataset.k = names.join('|') + S.cur; }
    $('#stScale').textContent = `1:${S.set.scale}`;
  }
  $('#stLayer').onchange = e => { S.cur = e.target.value; IO.scheduleSave(); refresh(); };
  $('#stScale').onclick = async () => { const v = await prompt('มาตราส่วนแบบ 1:  (มีผลกับขนาดจุด ตัวเลข และการพิมพ์)', S.set.scale); if (v && +v > 0) { S.set.scale = +v; S.ents.forEach(touch); changed(); } };

  const num = (v, d = 4) => (v === '' || v === undefined || v === null || !isFinite(v)) ? '' : (+v).toFixed(d);
  function edit(fn) { pushUndo(); fn(); changed(); }

  const PANELS = {
    layers: { title: 'เลเยอร์', render(b) {
      const cnt = {}; for (const e of S.ents) cnt[e.layer] = (cnt[e.layer] || 0) + 1;
      b.innerHTML = `<div class="row" style="margin-bottom:8px"><input id="lyNew" placeholder="ชื่อเลเยอร์ใหม่" style="flex:1"><button id="lyAdd" class="pri">เพิ่ม</button></div>
        <div class="muted" style="margin-bottom:6px">● = เลเยอร์ปัจจุบัน (วัตถุใหม่จะอยู่เลเยอร์นี้)</div>
        ${sel.size ? `<button id="lyMove" style="margin-bottom:8px">ย้ายวัตถุที่เลือก (${sel.size}) ไปเลเยอร์ปัจจุบัน</button>` : ''}
        ${Object.entries(S.layers).map(([n, L]) => `<div class="lay ${n === S.cur ? 'cur' : ''}" data-n="${esc(n)}">
          <input type="radio" name="lycur" ${n === S.cur ? 'checked' : ''} data-a="cur">
          <span style="overflow:hidden;text-overflow:ellipsis">${esc(n)} <span class="muted">(${cnt[n] || 0})</span></span>
          <input type="color" value="${L.color && L.color.length === 7 ? L.color : '#ffffff'}" data-a="col">
          <button data-a="on" title="เปิด/ปิด">${L.on ? '👁' : '—'}</button>
          <button data-a="lock" class="lk" title="ล็อก">${L.lock ? '🔒' : '🔓'}</button>
          <button data-a="ren" title="เปลี่ยนชื่อ">✎</button>
          <button data-a="del" title="ลบ">🗑</button></div>`).join('')}`;
      $('#lyAdd').onclick = () => { const n = $('#lyNew').value.trim(); if (!n) return; if (!S.layers[n]) edit(() => { S.layers[n] = { color: '#ffffff', on: true, lock: false }; }); S.cur = n; refresh(); render(); };
      if ($('#lyMove')) $('#lyMove').onclick = () => { edit(() => sel.forEach(e => { e.layer = S.cur; })); render(); };
      b.querySelectorAll('.lay').forEach(row => {
        const n = row.dataset.n, L = S.layers[n];
        row.querySelector('[data-a=cur]').onchange = () => { S.cur = n; changed(); render(); };
        row.querySelector('[data-a=col]').onchange = ev => edit(() => { L.color = ev.target.value; });
        row.querySelector('[data-a=on]').onclick = () => { edit(() => { L.on = !L.on; }); render(); };
        row.querySelector('[data-a=lock]').onclick = () => { edit(() => { L.lock = !L.lock; }); render(); };
        row.querySelector('[data-a=ren]').onclick = async () => {
          const v = (await prompt('เปลี่ยนชื่อเลเยอร์', n) || '').trim(); if (!v || v === n || S.layers[v]) return;
          edit(() => { const o = {}; for (const [k, x] of Object.entries(S.layers)) o[k === n ? v : k] = x; S.layers = o; S.ents.forEach(e => { if (e.layer === n) e.layer = v; }); if (S.cur === n) S.cur = v; }); render();
        };
        row.querySelector('[data-a=del]').onclick = async () => {
          if (n === S.cur) return toast('ลบเลเยอร์ปัจจุบันไม่ได้ — เลือกเลเยอร์อื่นเป็นปัจจุบันก่อน');
          const c = cnt[n] || 0; if (c && !await confirm('ลบเลเยอร์', `ลบเลเยอร์ "${n}" พร้อมวัตถุ ${c} ชิ้น?`)) return;
          edit(() => { delEnts(S.ents.filter(e => e.layer === n)); delete S.layers[n]; }); render();
        };
      });
    } },
    points: { title: 'ตารางจุดพิกัด', q: '', render(b) {
      const all = S.ents.filter(e => e.type === 'point'), q = this.q.toLowerCase();
      const list = q ? all.filter(e => String(e.pn).toLowerCase().includes(q) || String(e.d || '').toLowerCase().includes(q)) : all;
      const show = list.slice(0, 400);
      b.innerHTML = `<div class="row" style="margin-bottom:6px"><input id="ptQ" placeholder="ค้นหาเลขจุด / คำอธิบาย" value="${esc(this.q)}" style="flex:1"><button data-cmd="PASTEPTS" class="pri">+ พิมพ์/วางพิกัด</button></div>
        <div class="row" style="margin-bottom:6px"><input id="ptPath" placeholder="ลากเส้นผ่านเลขจุด เช่น 1,2,3,1 หรือ 1-10" style="flex:1"><button id="ptLine">ลากเส้น</button></div>
        <div class="muted">${all.length.toLocaleString()} จุด${list.length > show.length ? ` · แสดง ${show.length} แถวแรก (ใช้ช่องค้นหา)` : ''} · แก้ค่าในตารางได้เลย</div>
        <div class="tblwrap"><table class="t"><tr><th>เลขจุด</th><th>N</th><th>E</th><th>Z</th><th>คำอธิบาย</th><th></th></tr>
        ${show.map(e => `<tr data-id="${e.id}" class="${sel.has(e) ? 'sel' : ''}"><td><input data-f="pn" value="${esc(e.pn)}" style="width:60px"></td><td><input data-f="y" value="${num(e.y, 3)}" style="width:110px"></td><td><input data-f="x" value="${num(e.x, 3)}" style="width:100px"></td><td><input data-f="z" value="${num(e.z, 3)}" style="width:70px"></td><td><input data-f="d" value="${esc(e.d)}" style="width:100px"></td><td><button data-a="go" title="ไปที่จุด">⌖</button><button data-a="del" title="ลบ">✕</button></td></tr>`).join('')}
        </table></div>`;
      const me = this, byId = id => S.ents.find(e => e.id === +id);
      $('#ptQ').oninput = ev => { me.q = ev.target.value; const pos = ev.target.selectionStart; render(); const i = $('#ptQ'); i.focus(); i.setSelectionRange(pos, pos); };
      $('#ptLine').onclick = () => {
        const toks = $('#ptPath').value.split(/[,\s]+/).filter(Boolean), seq = [];
        for (const t of toks) { const m = t.match(/^(\d+)-(\d+)$/); if (m) { const a = +m[1], z = +m[2]; for (let k = a; a <= z ? k <= z : k >= z; k += a <= z ? 1 : -1) seq.push(String(k)); } else seq.push(t); }
        const map = new Map(all.map(e => [String(e.pn), e])), pts = [], miss = [];
        for (const s of seq) { const e = map.get(s); if (e) pts.push({ x: e.x, y: e.y }); else miss.push(s); }
        if (miss.length) return toast('ไม่พบเลขจุด: ' + miss.join(', '));
        if (pts.length < 2) return toast('ต้องมีอย่างน้อย 2 จุด');
        const closed = pts.length > 3 && Geo.dist(pts[0], pts[pts.length - 1]) < 1e-9; if (closed) pts.pop();
        edit(() => addEnt({ type: 'pline', pts, closed })); log(`ลากเส้นผ่าน ${seq.length} จุด${closed ? ' (ปิดรูป) ' + areaInfo(pts).replace('\n', '  ') : ''}`, 'r');
      };
      b.querySelectorAll('tr[data-id]').forEach(tr => {
        const e = byId(tr.dataset.id); if (!e) return;
        tr.querySelectorAll('input').forEach(inp => inp.onchange = () => {
          const f = inp.dataset.f, v = inp.value.trim();
          if ((f === 'x' || f === 'y') && !isFinite(+v)) { inp.value = num(e[f], 3); return toast('ต้องเป็นตัวเลข'); }
          edit(() => { e[f] = f === 'x' || f === 'y' ? +v : f === 'z' ? (v === '' ? '' : +v) : v; touch(e); });
        });
        tr.querySelector('[data-a=go]').onclick = () => { sel.clear(); sel.add(e); view.x = e.x; view.y = e.y; if (view.k < 2) view.k = 20; redraw(); render(); };
        tr.querySelector('[data-a=del]').onclick = () => { edit(() => delEnts([e])); render(); };
      });
    } },
    props: { title: 'คุณสมบัติ', render(b) {
      const L = [...sel];
      if (!L.length) {
        const ext = extents(), cnt = {}; S.ents.forEach(e => cnt[e.type] = (cnt[e.type] || 0) + 1);
        b.innerHTML = `<div class="frm"><label>ชื่องาน</label><input id="prName" value="${esc(S.name)}">
          <label>วัตถุทั้งหมด</label><span>${S.ents.length.toLocaleString()} <span class="muted">${Object.entries(cnt).map(([k, v]) => k + ' ' + v).join(', ')}</span></span>
          <label>ระบบพิกัด</label><span>${esc((Geo.CRS[S.set.crs] || {}).name)}</span>
          ${ext ? `<label>ขอบเขต E</label><span>${num(ext[0], 3)} – ${num(ext[2], 3)}</span><label>ขอบเขต N</label><span>${num(ext[1], 3)} – ${num(ext[3], 3)}</span>` : ''}
          </div><p class="muted">คลิกวัตถุบนแบบเพื่อดู/แก้ไขคุณสมบัติ (มือถือ: แตะค้างแล้วลากเพื่อเลือกแบบกรอบ)</p>`;
        $('#prName').onchange = ev => { S.name = ev.target.value; IO.scheduleSave(); };
        return;
      }
      const lays = [...new Set(L.map(e => e.layer))], cols = [...new Set(L.map(e => e.color || ''))];
      let h = `<div style="margin-bottom:8px">เลือก <b>${L.length}</b> วัตถุ <span class="muted">${[...new Set(L.map(e => e.type))].join(', ')}</span></div>
        <div class="frm"><label>เลเยอร์</label><select id="prLay">${lays.length > 1 ? '<option value="">(หลายเลเยอร์)</option>' : ''}${Object.keys(S.layers).map(n => `<option ${lays.length === 1 && lays[0] === n ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select>
        <label>สี</label><div class="row"><label><input type="checkbox" id="prBy" ${cols.length === 1 && !cols[0] ? 'checked' : ''}> ตามเลเยอร์</label><input type="color" id="prCol" value="${cols[0] && cols[0].length === 7 ? cols[0] : '#ffffff'}"></div></div>`;
      const F = [];
      if (L.length === 1) {
        const e = L[0], f = (label, key, d = 4, conv) => F.push({ label, key, d, conv });
        switch (e.type) {
          case 'line': f('E1', 'x1'); f('N1', 'y1'); f('E2', 'x2'); f('N2', 'y2'); break;
          case 'circle': f('E ศูนย์กลาง', 'x'); f('N ศูนย์กลาง', 'y'); f('รัศมี', 'r'); break;
          case 'arc': f('E ศูนย์กลาง', 'x'); f('N ศูนย์กลาง', 'y'); f('รัศมี', 'r'); f('มุมเริ่ม°', 'a1', 4, 'deg'); f('มุมจบ°', 'a2', 4, 'deg'); break;
          case 'point': f('เลขจุด', 'pn', 0, 'str'); f('E', 'x'); f('N', 'y'); f('Z', 'z', 3, 'z'); f('คำอธิบาย', 'd', 0, 'str'); break;
          case 'text': f('ข้อความ', 's', 0, 'str'); f('E', 'x'); f('N', 'y'); f('ความสูง', 'h'); f('มุม°', 'rot', 3, 'deg'); break;
          case 'dim': f('ข้อความแทนค่า', 'txt', 0, 'str'); f('ระยะห่าง', 'off'); break;
          case 'pline': break;
        }
        h += `<h4>ค่า</h4><div class="frm">${F.map((x, i) => {
          let v = e[x.key]; v = x.conv === 'str' ? esc(v ?? '') : x.conv === 'deg' ? num((v || 0) * Geo.R2D, x.d) : num(v, x.d);
          return `<label>${x.label}</label>${x.key === 's' ? `<textarea data-i="${i}" rows="2">${v}</textarea>` : `<input data-i="${i}" value="${v}">`}`;
        }).join('')}</div>`;
        const info = [];
        if (e.type === 'line') { const a = { x: e.x1, y: e.y1 }, c = { x: e.x2, y: e.y2 }; info.push(`ความยาว ${fmt(Geo.dist(a, c))} ม.`, `อะซิมุท ${Geo.toDMS(Geo.azimuth(a, c))}`); }
        if (e.type === 'pline') info.push(`${e.pts.length} จุด · ยาว ${fmt(Geo.polyLen(e.pts, e.closed))} ม.`, e.closed ? areaInfo(e.pts) : '');
        if (e.type === 'circle') info.push(`พื้นที่ ${(Math.PI * e.r * e.r).toFixed(3)} ตร.ม. · เส้นรอบวง ${fmt(2 * Math.PI * e.r)}`);
        if (e.type === 'arc') info.push(`ความยาวโค้ง ${fmt(e.r * Geo.normA(e.a2 - e.a1))}`);
        if (e.type === 'point') info.push(llText(e));
        if (e.type === 'dim') info.push(`ระยะจริง ${fmt(dimGeom(e).L)}`);
        h += `<p class="muted" style="white-space:pre-wrap">${esc(info.filter(Boolean).join('\n'))}</p>`;
        if (e.type === 'pline') {
          h += `<label><input type="checkbox" id="prClosed" ${e.closed ? 'checked' : ''}> ปิดรูป</label>`;
          if (e.pts.length <= 300) h += `<h4>จุดยอด</h4><div class="tblwrap"><table class="t"><tr><th>#</th><th>N</th><th>E</th><th>ระยะ</th><th>อะซิมุท</th></tr>${e.pts.map((p, i) => { const q = e.pts[(i + 1) % e.pts.length], last = i === e.pts.length - 1 && !e.closed; return `<tr><td>${i + 1}</td><td><input data-v="${i}" data-c="y" value="${num(p.y, 3)}" style="width:105px"></td><td><input data-v="${i}" data-c="x" value="${num(p.x, 3)}" style="width:95px"></td><td>${last ? '' : fmt(Geo.dist(p, q))}</td><td>${last ? '' : Geo.toDMS(Geo.azimuth(p, q))}</td></tr>`; }).join('')}</table></div>`;
        }
      }
      b.innerHTML = h;
      $('#prLay').onchange = ev => { if (ev.target.value) edit(() => L.forEach(e => e.layer = ev.target.value)); };
      $('#prBy').onchange = ev => edit(() => L.forEach(e => { if (ev.target.checked) delete e.color; else e.color = $('#prCol').value; }));
      $('#prCol').onchange = ev => { $('#prBy').checked = false; edit(() => L.forEach(e => e.color = ev.target.value)); };
      b.querySelectorAll('[data-i]').forEach(inp => inp.onchange = () => {
        const x = F[+inp.dataset.i], e = L[0], v = inp.value;
        if (x.conv !== 'str' && !(x.conv === 'z' && v.trim() === '') && !isFinite(+v)) return toast('ต้องเป็นตัวเลข');
        edit(() => { e[x.key] = x.conv === 'str' ? v : x.conv === 'deg' ? +v * Geo.D2R : x.conv === 'z' ? (v.trim() === '' ? '' : +v) : +v; touch(e); });
        render();
      });
      if ($('#prClosed')) $('#prClosed').onchange = ev => { edit(() => { L[0].closed = ev.target.checked; touch(L[0]); }); render(); };
      b.querySelectorAll('[data-v]').forEach(inp => inp.onchange = () => { if (!isFinite(+inp.value)) return toast('ต้องเป็นตัวเลข'); edit(() => { L[0].pts[+inp.dataset.v][inp.dataset.c] = +inp.value; touch(L[0]); }); render(); });
    } },
    settings: { title: 'ตั้งค่า', render(b) {
      const s = S.set, crs = Object.entries(Geo.CRS).map(([k, c]) => `<option value="${k}" ${k === s.crs ? 'selected' : ''}>${c.name}</option>`).join('');
      const ck = (k, label) => `<label><input type="checkbox" data-k="${k}" ${s[k] ? 'checked' : ''}> ${label}</label>`;
      const os = (k, label) => `<label><input type="checkbox" data-os="${k}" ${s.os[k] ? 'checked' : ''}> ${label}</label>`;
      b.innerHTML = `<h4>ระบบพิกัดของแบบ</h4><div class="frm">
          <label>ระบบพิกัด</label><select data-k="crs">${crs}</select>
          <label>Indian1975→WGS84</label><div class="row"><input data-i75="0" value="${s.i75[0]}" style="width:80px"><input data-i75="1" value="${s.i75[1]}" style="width:80px"><input data-i75="2" value="${s.i75[2]}" style="width:80px"></div>
          <div class="full muted">ค่าเลื่อน dX, dY, dZ (เมตร) ใช้แปลง Indian 1975 ↔ WGS84 ความถูกต้องราว 1–5 ม. ถ้ามีค่าพารามิเตอร์ของพื้นที่งานให้ใส่แทน</div></div>
        <h4>การป้อนค่า</h4><div class="frm">
          <label>พิมพ์พิกัดเป็น</label><select data-k="order"><option value="EN" ${s.order === 'EN' ? 'selected' : ''}>E,N (X,Y แบบ AutoCAD)</option><option value="NE" ${s.order === 'NE' ? 'selected' : ''}>N,E (แบบงานสำรวจ)</option></select>
          <label>มุมใน @ระยะ&lt;มุม</label><select data-k="polar"><option value="CAD" ${s.polar === 'CAD' ? 'selected' : ''}>แบบ CAD (ทวนเข็มจากทิศตะวันออก)</option><option value="AZ" ${s.polar === 'AZ' ? 'selected' : ''}>อะซิมุท (ตามเข็มจากทิศเหนือ)</option></select>
          <label>ทศนิยม</label><input type="number" data-k="dec" min="0" max="8" value="${s.dec}">
          <label>ทศนิยมบอกระยะ</label><input type="number" data-k="dimDec" min="0" max="6" value="${s.dimDec ?? 2}">
          <label>เลขจุดถัดไป</label><input data-k="nextPN" value="${esc(s.nextPN)}">
        </div>
        <h4>การแสดงผล</h4><div class="frm">
          <label>หน่วยของแบบ</label><select data-k="units"><option value="m" ${s.units !== 'mm' ? 'selected' : ''}>เมตร (งานสำรวจ)</option><option value="mm" ${s.units === 'mm' ? 'selected' : ''}>มิลลิเมตร (แบบโครงสร้าง)</option></select>
          <label>มาตราส่วนแบบ 1:</label><input type="number" data-k="scale" min="1" value="${s.scale}">
          <label>ขนาดสัญลักษณ์จุด (มม.)</label><input type="number" step="0.1" data-k="ptMM" value="${s.ptMM}">
          <label>ความสูงตัวเลข (มม.)</label><input type="number" step="0.1" data-k="txtMM" value="${s.txtMM}">
          <label>ตัวอักษร / ทศนิยม</label><button id="stTs">ตั้งขนาดตัวอักษรและทศนิยมทั้งหมด…</button>
          <label>ป้ายจุด</label><div class="row">${ck('showPN', 'เลขจุด')}${ck('showZ', 'ระดับ Z')}${ck('showD', 'คำอธิบาย')}</div>
          <label>พื้นหลัง</label><select data-k="bg"><option value="dark" ${s.bg !== 'light' ? 'selected' : ''}>ดำ (แบบ CAD)</option><option value="light" ${s.bg === 'light' ? 'selected' : ''}>ขาว</option></select>
        </div>
        <h4>มือถือ / งานสนาม</h4><div class="frm">
          <label>เคอร์เซอร์ลากแบบเมาส์</label><div class="row">${ck('tcur', 'เปิด (มือถือ)')}</div>
          <label>ค่ายอมรับตรวจเยื้อง (ม.)</label><input type="number" step="0.005" data-k="chkTol" value="${s.chkTol}">
          <label>เฉลี่ย GPS (วินาที)</label><input type="number" min="1" max="120" data-k="gpsAvg" value="${s.gpsAvg}">
          <label>ป้ายพิกัด</label><button id="stLbl">ตั้งขนาด/สี/รูปแบบ…</button></div>
        <h4 id="osnapH">สแนป (OSNAP)</h4><div class="row">${os('end', 'ปลายเส้น')}${os('mid', 'กึ่งกลาง')}${os('cen', 'ศูนย์กลาง')}${os('node', 'จุด')}${os('int', 'จุดตัด')}${os('per', 'ตั้งฉาก')}${os('quad', 'จตุภาค')}${os('nea', 'ใกล้สุด')}</div>
        <div class="frm" style="margin-top:6px"><label>ระยะดูดสแนป (พิกเซล)</label><input type="number" data-k="aperture" min="4" max="60" value="${s.aperture}"></div>
        <h4>ข้อมูล</h4><div class="row"><button id="stClear" class="danger">ล้างข้อมูลที่บันทึกในเครื่อง</button></div>
        <p class="muted">งานจะบันทึกอัตโนมัติในเครื่องนี้ (เปิดแอปใหม่งานยังอยู่) — ใช้ "บันทึก" เพื่อเก็บเป็นไฟล์ .jcad ไว้ส่งต่อ/สำรอง</p>`;
      b.querySelectorAll('[data-k]').forEach(el => el.onchange = () => {
        const k = el.dataset.k; let v = el.type === 'checkbox' ? el.checked : el.value;
        if (['dec', 'dimDec', 'scale', 'ptMM', 'txtMM', 'aperture', 'chkTol', 'gpsAvg'].includes(k)) { v = +v; if (!isFinite(v) || v < 0) return; }
        if (k === 'nextPN' && /^\d+$/.test(v)) v = +v;
        if (k === 'crs' && v !== s.crs && S.ents.length) toast('เปลี่ยนเฉพาะการตีความระบบพิกัด — ค่าพิกัดในแบบไม่ถูกแปลง\n(ถ้าต้องการแปลงค่าพิกัด ใช้เมนู "แปลงพิกัด")');
        s[k] = v; S.ents.forEach(touch); changed(); if (k === 'tcur' && typeof Mobile !== 'undefined') Mobile.sync();
      });
      $('#stLbl').onclick = () => Survey.lblDialog(true);
      $('#stTs').onclick = () => runCommand('TEXTSIZE');
      b.querySelectorAll('[data-os]').forEach(el => el.onchange = () => { s.os[el.dataset.os] = el.checked; IO.scheduleSave(); });
      b.querySelectorAll('[data-i75]').forEach(el => el.onchange = () => { const v = +el.value; if (!isFinite(v)) return; s.i75[+el.dataset.i75] = v; Geo.setI75(s.i75); IO.scheduleSave(); });
      $('#stClear').onclick = async () => { if (await confirm('ล้างข้อมูล', 'ลบงานที่บันทึกอัตโนมัติในเครื่องนี้และเริ่มใหม่? (ไฟล์ .jcad ที่บันทึกไว้ไม่ได้รับผลกระทบ)')) { resetDoc(); S.set = clone(DEF); undoStack = []; redoStack = []; zoomExt(); changed(); render(); } };
    } },
    cs: { title: 'แปลงระบบพิกัด', render(b) {
      const opt = sel => Object.entries(Geo.CRS).filter(([k]) => k !== 'LOCAL').map(([k, c]) => `<option value="${k}" ${k === sel ? 'selected' : ''}>${c.name}</option>`).join('');
      const cur = S.set.crs === 'LOCAL' ? 'UTM47_WGS84' : S.set.crs;
      b.innerHTML = `<h4>เครื่องคิดเลขแปลงพิกัด</h4><div class="frm">
          <label>จาก</label><select id="csFrom">${opt(cur)}<option value="LL">Lat/Lon WGS84 (องศา)</option></select>
          <label id="csL1">E</label><input id="csA" inputmode="decimal" placeholder="เช่น 650000.000">
          <label id="csL2">N</label><input id="csB" inputmode="decimal" placeholder="เช่น 1520000.000">
          <div class="full"><button id="csPick">เลือกจุดจากแบบ</button></div></div>
        <div id="csOut" class="muted" style="white-space:pre-wrap;font-family:var(--mono);margin-top:8px"></div>
        <h4>แปลงพิกัดทั้งแบบ</h4>
        <div class="frm"><label>จาก (ระบบปัจจุบัน)</label><select id="csT1">${opt(cur)}</select><label>เป็น</label><select id="csT2">${opt(cur.includes('I75') ? cur.replace('I75', 'WGS84') : cur.replace('WGS84', 'I75'))}</select>
          <label>ขอบเขต</label><select id="csSc"><option value="all">ทั้งหมด</option>${sel.size ? `<option value="sel">ที่เลือก (${sel.size})</option>` : ''}</select></div>
        <div class="row" style="margin-top:8px"><button id="csGo" class="pri">แปลงค่าพิกัด</button></div>
        <p class="muted">แปลงทุกจุดยอดของเส้น/จุด/ข้อความ แล้วตั้งระบบพิกัดของแบบเป็นระบบใหม่ (ย้อนกลับได้ด้วย ↶)</p>`;
      const calc = () => {
        const f = $('#csFrom').value, a = +$('#csA').value, c = +$('#csB').value;
        $('#csL1').textContent = f === 'LL' ? 'Lat' : 'E'; $('#csL2').textContent = f === 'LL' ? 'Lon' : 'N';
        if (!$('#csA').value || !$('#csB').value || !isFinite(a) || !isFinite(c)) { $('#csOut').textContent = ''; return; }
        const ll = f === 'LL' ? { lat: a, lon: c } : Geo.toWGS(f, a, c); if (!ll) return;
        const lines = [`Lat ${ll.lat.toFixed(8)}   Lon ${ll.lon.toFixed(8)}`, `    ${Geo.toDMS(ll.lat, 3)} N   ${Geo.toDMS(ll.lon, 3)} E`, ''];
        for (const k of Object.keys(Geo.CRS)) { if (k === 'LOCAL') continue; const q = Geo.fromWGS(k, ll.lat, ll.lon); lines.push(`${Geo.CRS[k].name}\n    E ${q.x.toFixed(3)}   N ${q.y.toFixed(3)}`); }
        $('#csOut').innerHTML = esc(lines.join('\n')) + `\n<a href="https://www.google.com/maps?q=${ll.lat.toFixed(8)},${ll.lon.toFixed(8)}" target="_blank" rel="noopener" style="color:var(--blue)">เปิดตำแหน่งใน Google Maps ↗</a>`;
      };
      ['#csFrom', '#csA', '#csB'].forEach(s => $(s).oninput = calc);
      $('#csPick').onclick = async () => {
        COMMANDS.__PICK = { norepeat: true, fn: async () => { const p = await getPoint('เลือกจุดที่จะแปลง'); if (p) { $('#csFrom').value = S.set.crs === 'LOCAL' ? cur : S.set.crs; $('#csA').value = p.x.toFixed(3); $('#csB').value = p.y.toFixed(3); calc(); } } };
        if (IS_TOUCH) close(); await runCommand('__PICK'); if (IS_TOUCH) { open('cs'); }
      };
      $('#csGo').onclick = async () => {
        const f = $('#csT1').value, t = $('#csT2').value; if (f === t) return toast('ระบบต้นทางและปลายทางเหมือนกัน');
        const L = $('#csSc').value === 'sel' ? [...sel] : S.ents;
        if (!await confirm('แปลงพิกัด', `แปลง ${L.length} วัตถุ จาก ${Geo.CRS[f].name} เป็น ${Geo.CRS[t].name}?`)) return;
        const cv = (x, y) => Geo.convert(f, t, x, y);
        edit(() => {
          for (const e of L) {
            const rotOf = (x, y) => { const a = cv(x, y), b = cv(x + 1, y); return Math.atan2(b.y - a.y, b.x - a.x); };
            switch (e.type) {
              case 'line': { const a = cv(e.x1, e.y1), c = cv(e.x2, e.y2); Object.assign(e, { x1: a.x, y1: a.y, x2: c.x, y2: c.y }); break; }
              case 'pline': e.pts = e.pts.map(p => cv(p.x, p.y)); break;
              case 'dim': { const a = cv(e.x1, e.y1), c = cv(e.x2, e.y2); Object.assign(e, { x1: a.x, y1: a.y, x2: c.x, y2: c.y }); break; }
              case 'arc': { const r = rotOf(e.x, e.y); e.a1 += r; e.a2 += r; } // fallthrough
              case 'circle': case 'point': { const q = cv(e.x, e.y); e.x = q.x; e.y = q.y; break; }
              case 'text': { const r = rotOf(e.x, e.y), q = cv(e.x, e.y); e.x = q.x; e.y = q.y; e.rot = (e.rot || 0) + r; break; }
            }
            touch(e);
          }
          S.set.crs = t;
        });
        zoomExt(); log(`แปลงพิกัด ${L.length} วัตถุ → ${Geo.CRS[t].name}`, 'r'); render();
      };
    } },
    help: { title: 'รายการคำสั่ง', render(b) {
      const rows = [
        ['L', 'LINE', 'เส้นตรง (U ย้อน, C ปิดรูป)'], ['PL', 'PLINE', 'โพลีไลน์ (ปิดรูปจะแสดงพื้นที่)'], ['C', 'CIRCLE', 'วงกลม (รัศมี / D เส้นผ่านศูนย์กลาง / 3P)'], ['A', 'ARC', 'ส่วนโค้ง 3 จุด'],
        ['REC', 'RECTANG', 'สี่เหลี่ยม'], ['PO', 'POINT', 'จุดพิกัด (เลขจุดอัตโนมัติ พิมพ์ E,N,Z ได้)'], ['T', 'TEXT', 'ข้อความ'], ['DIM', 'DIMALIGNED', 'บอกระยะ'],
        ['M', 'MOVE', 'ย้าย'], ['CO', 'COPY', 'คัดลอก'], ['RO', 'ROTATE', 'หมุน (R = อ้างอิง)'], ['SC', 'SCALE', 'ย่อ/ขยาย (R = อ้างอิงความยาว)'], ['AL', 'ALIGN', 'จัดแนว: จับคู่จุด 1–2 คู่ ย้าย+หมุน+ปรับสเกลได้'],
        ['MI', 'MIRROR', 'สะท้อน'], ['O', 'OFFSET', 'เส้นขนาน'], ['TR', 'TRIM', 'ตัดเส้น (คลิกส่วนที่จะตัดทิ้ง)'], ['EX', 'EXTEND', 'ยืดเส้นไปชน (ลากกรอบได้)'], ['S', 'STRETCH', 'ยืดด้วยกรอบ Crossing (ปลายในกรอบเลื่อนตาม)'], ['J', 'JOIN', 'รวมเส้นเป็นโพลีไลน์'], ['X', 'EXPLODE', 'ระเบิดโพลีไลน์'], ['E', 'ERASE', 'ลบ (หรือปุ่ม Delete)'], ['MA', 'MATCHPROP', 'คัดลอกเลเยอร์/สี'],
        ['DI', 'DIST', 'วัดระยะ + อะซิมุท + ΔE ΔN แล้ววางเส้นบอกระยะแบบ CAD (Enter = วางบนแนว)'], ['AA', 'AREA', 'วัดพื้นที่ ตร.ม. / ไร่-งาน-วา (O = เลือกวัตถุ)'], ['ID', 'ID', 'อ่านค่าพิกัด + Lat/Lon'], ['LI', 'LIST', 'ข้อมูลวัตถุ'],
        ['LB', 'LABEL', 'ป้ายพิกัด: จิ้มจุด → วางป้าย N/E/Z (S = ตั้งขนาด/สี)'], ['LBP', 'LABELPTS', 'ป้ายพิกัดหลายจุด/ทุกจุด'], ['LBS', 'LABELSET', 'ปรับขนาด/สีป้ายพิกัดที่มีอยู่ทั้งหมด'],
        ['CHK', 'CHECK', 'ตรวจเยื้องศูนย์เสาเข็ม/หมุด: จุดแบบ → จุดจริง, ΔN ΔE เยื้อง, ตาราง+CSV'], ['SO', 'SETOUT', 'ตารางวางผัง: ตั้งกล้อง+เล็งหลัง → มุมราบ/ระยะ ทุกจุด'],
        ['STA', 'STAOFF', 'อ่านระยะสะสม (กม.) + ออฟเซ็ตจากแนว'], ['PTO', 'PTOFF', 'สร้างจุดจากระยะสะสม + ออฟเซ็ต'],
        ['', 'GPS', 'แสดงตำแหน่งฉันจาก GPS (ต้องตั้งระบบพิกัด UTM)'], ['NV', 'NAV', 'นำทางไปจุด: ระยะ/ทิศ/ไปเหนือ-ใต้-ออก-ตก'], ['GP', 'GPSPT', 'เก็บจุดจาก GPS (เฉลี่ยหลายวินาที)'], ['OS', 'OSNAP', 'เลือกโหมดสแนป (หรือกดค้างปุ่ม SNAP / ปุ่ม ▾)'], ['', 'CURSOR', 'เปิด/ปิดเคอร์เซอร์ลากแบบเมาส์ (ปุ่ม 🖱)'],
        ['BD', 'BD', 'สร้างจุดจากอะซิมุท-ระยะ (ทราเวิร์ส)'], ['II', 'INTERS', 'จุดตัดจากอะซิมุท 2 แนว'],
        ['Z', 'ZOOM', 'ซูมกรอบ / E ทั้งหมด'], ['ZE', 'ZE', 'ซูมดูทั้งหมด'], ['U', 'UNDO', 'ย้อนกลับ (Ctrl+Z)'], ['REDO', 'REDO', 'ทำซ้ำ (Ctrl+Y)'],
        ['LA', 'LAYER', 'เลเยอร์'], ['PT', 'POINTS', 'ตารางจุดพิกัด / ลากเส้นผ่านเลขจุด'], ['PR', 'PROPERTIES', 'คุณสมบัติ'], ['CS', 'CS', 'แปลงพิกัด UTM/Indian1975/Lat-Lon'], ['ST', 'SETTINGS', 'ตั้งค่า'],
        ['OP', 'OPEN', 'เปิด DXF / CSV / TXT / Excel / .jcad'], ['', 'PASTEPTS', 'พิมพ์/วางพิกัดหลายจุด'], ['', 'SAVE', 'บันทึก .jcad (Ctrl+S)'], ['', 'EXPORT', 'ส่งออก DXF / CSV'], ['PDF', 'PLOT', 'พิมพ์ตามมาตราส่วน / บันทึก PDF']
      ];
      b.innerHTML = `<h4>การป้อนพิกัด</h4><table class="t"><tr><td><kbd>650000,1520000</kbd></td><td>พิกัดสัมบูรณ์ E,N (เปลี่ยนเป็น N,E ได้ในตั้งค่า)</td></tr>
        <tr><td><kbd>@10,5</kbd></td><td>ห่างจากจุดก่อนหน้า ΔE,ΔN</td></tr><tr><td><kbd>@25&lt;45</kbd></td><td>ระยะ 25 มุม 45° (มุมแบบ CAD หรืออะซิมุท ตามตั้งค่า)</td></tr>
        <tr><td><kbd>25</kbd></td><td>ระยะตรงไปตามทิศเคอร์เซอร์</td></tr><tr><td><kbd>45-30-15</kbd></td><td>มุม องศา-ลิปดา-ฟิลิปดา</td></tr>
        <tr><td><kbd>#12</kbd></td><td>ใช้พิกัดของจุดเลข 12 (ใช้ได้ทุกคำสั่งที่ถามจุด)</td></tr>
        <tr><td><kbd>END MID INT CEN PER NEA NOD QUA</kbd></td><td>สแนปครั้งเดียวแบบ CAD (พิมพ์ตอนคำสั่งถามจุด)</td></tr></table>
        <h4>เมาส์ / คีย์บอร์ด</h4><p class="muted">ล้อเมาส์ = ซูม · กดล้อค้างลาก = เลื่อนภาพ · คลิกขวา / Space / Enter = ตกลง · Esc = ยกเลิก · F3 สแนป · F8 ออร์โธ · ลากซ้าย→ขวา = เลือกในกรอบ, ขวา→ซ้าย = เลือกแบบตัดผ่าน · คลิกกริปสีฟ้า = ลากแก้จุด · พิมพ์คำสั่งได้ทันทีไม่ต้องคลิกช่อง</p>
        <h4>มือถือ / แท็บเล็ต</h4><p class="muted"><b>โหมดเคอร์เซอร์ 🖱 (เปิดอยู่ตั้งต้น):</b> ตอนคำสั่งถามจุด แตะครั้งแรก = เล็ง (เห็นสแนปก่อน) แตะซ้ำที่เดิม = ปักจุด · ลากนิ้วเดียวที่ใดก็ได้ = เลื่อนเคอร์เซอร์ (มีแว่นขยายให้เห็นตำแหน่งชัด และสแนปตามเคอร์เซอร์) · กดปุ่ม 📍 ปักจุด / ☑ เลือก = ยืนยันตรงเคอร์เซอร์ · แตะ = เลือก/ปักตรงนิ้ว · แตะค้างแล้วลาก = เลือกแบบกรอบ · สองนิ้ว = เลื่อน/ซูมแบบ<br><b>ลากเลือก ⬚:</b> ตอนคำสั่งถามให้เลือกวัตถุ (ย้าย/คัดลอก/ลบ ฯลฯ) ลากนิ้วเดียวคลุมวัตถุได้ทันที · ถ้าอยากลากเลือกตอนไม่มีคำสั่ง ให้กดปุ่ม ⬚ ที่มุมขวาล่าง · ลากซ้าย→ขวา = เลือกเฉพาะที่อยู่ในกรอบทั้งตัว, ขวา→ซ้าย = แค่โดนกรอบก็เลือก · สองนิ้ว = เลื่อน/ซูม<br><b>กลุ่ม:</b> เลือกหลายชิ้นแล้วกด ▣ รวมกลุ่ม (G) — แตะชิ้นใดก็เลือกทั้งกลุ่ม มีกรอบประสีส้ม · แยกกลุ่ม = UG<br><b>ปิดโหมดเคอร์เซอร์:</b> ลากนิ้วเดียว = เลื่อนภาพ · สองนิ้ว = ซูม · แตะ = เลือก/ปักจุด<br>เลือกวัตถุแล้วจะมีแถบ ลบ/ย้าย/คัดลอก/หมุน/ป้ายพิกัด ด้านบน · ปุ่ม ✓ = Enter · ✕ = Esc · ติดตั้งเป็นแอป: เมนูเบราว์เซอร์ → "เพิ่มลงในหน้าจอหลัก"</p>
        <h4>คำสั่ง</h4><table class="t help"><tr><th>ย่อ</th><th>คำสั่ง</th><th>ทำอะไร</th></tr>${rows.map(r => `<tr data-cmd="${r[1]}" style="cursor:pointer"><td>${r[0]}</td><td>${r[1]}</td><td style="white-space:normal;font-family:var(--font)">${r[2]}</td></tr>`).join('')}</table>`;
    } }
  };

  return { esc, modal, closeModal, alert, confirm, choose, prompt, open, close, refresh, selChanged, render };
})();

Object.assign(COMMANDS, {
  LAYER: { instant: true, fn: () => UI.open('layers') },
  POINTS: { instant: true, fn: () => UI.open('points') },
  PROPERTIES: { instant: true, fn: () => UI.open('props') },
  SETTINGS: { instant: true, fn: () => UI.open('settings') },
  OSNAP: { instant: true, fn: () => { UI.open('settings'); setTimeout(() => $('#osnapH') && $('#osnapH').scrollIntoView(), 50); } },
  CS: { instant: true, fn: () => UI.open('cs') },
  HELP: { instant: true, fn: () => UI.open('help') }
});

// ======================= เริ่มโปรแกรม =======================
(async function start() {
  resize();
  const ok = await IO.loadAutosave();
  if (!ok) { view.x = 0; view.y = 0; view.k = 10; UI.refresh(); }
  log('พร้อมใช้งาน — พิมพ์คำสั่ง เช่น L (เส้น), PO (จุด), DI (วัดระยะ), AL (จัดแนว) หรือกด "คำสั่ง ?" เพื่อดูทั้งหมด');
  if (!ok) log('เริ่มต้น: กด "เปิด/นำเข้า" เพื่อเปิด DXF / CSV / Excel หรือ "พิมพ์พิกัด" เพื่อป้อนค่าพิกัดเอง');
  if (typeof Home !== 'undefined' && !/[?&]nohome/.test(location.search)) Home.show();
  else if (!IS_TOUCH) cmdin.focus();
  redraw();
})();
