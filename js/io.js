/* Jingjai CAD — เปิด/นำเข้า/ส่งออก/พิมพ์/บันทึกอัตโนมัติ */
'use strict';
const IO = (() => {
  // ---------- บันทึกอัตโนมัติ (IndexedDB) ----------
  const DBN = 'jingjaicad', ST = 'doc';
  const idb = () => new Promise((res, rej) => { const r = indexedDB.open(DBN, 1); r.onupgradeneeded = () => r.result.createObjectStore(ST); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
  async function put(k, v) { const db = await idb(); return new Promise((res, rej) => { const tx = db.transaction(ST, 'readwrite'); tx.objectStore(ST).put(v, k); tx.oncomplete = res; tx.onerror = () => rej(tx.error); }); }
  async function getK(k) { const db = await idb(); return new Promise((res, rej) => { const q = db.transaction(ST).objectStore(ST).get(k); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); }); }
  let saveT = 0;
  function scheduleSave() { clearTimeout(saveT); saveT = setTimeout(() => { put('current', docJSON()).catch(e => console.warn(e)); try { localStorage.setItem('jc_saved', Date.now()); } catch { } }, 700); }
  const docJSON = () => JSON.stringify({ app: 'JingjaiCAD', v: 1, name: S.name, ents: S.ents, layers: S.layers, cur: S.cur, nid: S.nid, set: S.set, view: { ...view }, imgs: S.imgs, views: S.views, meas: S.meas });
  function loadDoc(o, keepView) {
    S.ents = Array.isArray(o.ents) ? o.ents : []; S.layers = o.layers && Object.keys(o.layers).length ? o.layers : { '0': { color: '#ffffff', on: true, lock: false } };
    S.cur = o.cur in S.layers ? o.cur : Object.keys(S.layers)[0]; S.nid = o.nid || (S.ents.length + 1); S.name = o.name || 'งานใหม่';
    if (o.set) { S.set = { ...clone(DEF), ...o.set, os: { ...DEF.os, ...(o.set.os || {}) }, lbl: { ...DEF.lbl, ...(o.set.lbl || {}) } }; }
    S.imgs = o.imgs || {}; S.views = o.views || []; S.meas = o.meas || [];
    Geo.setI75(S.set.i75 || DEF.i75); sel.clear(); undoStack = []; redoStack = [];
    $('#stSnap').classList.toggle('on', S.set.snap); $('#stOrtho').classList.toggle('on', S.set.ortho);
    if (o.view && keepView) Object.assign(view, o.view); else zoomExt();
    changed();
  }
  async function loadAutosave() {
    try { const t = await getK('current'); if (t) { loadDoc(JSON.parse(t), true); log(`เปิดงานล่าสุด "${S.name}" (${S.ents.length} วัตถุ)`); return true; } } catch (e) { console.warn(e); }
    return false;
  }

  // ---------- ดาวน์โหลด / แชร์ไฟล์ ----------
  async function download(name, data, mime) {
    const blob = data instanceof Blob ? data : new Blob([data], { type: mime });
    if (IS_TOUCH && navigator.canShare) {
      try { const f = new File([blob], name, { type: mime }); if (navigator.canShare({ files: [f] })) { await navigator.share({ files: [f], title: name }); return; } } catch (e) { if (e.name === 'AbortError') return; }
    }
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 3000);
  }
  const safeName = s => String(s || 'งาน').replace(/\.[^.]+$/, '').replace(/[\\/:*?"<>|]+/g, '_').slice(0, 80);

  // ---------- เปิดไฟล์ ----------
  // iPad/iPhone: Safari แปลง accept=".dxf" เป็นชนิดไฟล์ของระบบ แต่ iOS ไม่รู้จัก .dxf/.jcad → ไฟล์เป็นสีเทาเลือกไม่ได้
  // จึงไม่ใส่ accept บน iOS (เลือกได้ทุกไฟล์) แล้วตรวจชนิดเองจากนามสกุล/เนื้อหาใน handleFile
  const IS_IOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  function openFile() {
    const f = $('#fileIn'); if (IS_IOS) f.removeAttribute('accept');
    f.value = ''; f.onchange = () => { if (f.files[0]) handleFile(f.files[0]); }; f.click();
  }
  const readBuf = file => file.arrayBuffer ? file.arrayBuffer() : new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = () => rej(r.error); r.readAsArrayBuffer(file); });
  function sniff(buf) {   // เดาชนิดไฟล์จากเนื้อหา (กรณีไม่มีนามสกุล หรือ iOS เปลี่ยนชื่อ)
    const u = new Uint8Array(buf, 0, Math.min(buf.byteLength, 400)), head = String.fromCharCode(...u);
    if (/^\s*0\s*\r?\n\s*(SECTION|\$?HEADER)/i.test(head) || /\r?\n\s*SECTION\s*\r?\n\s*2\s*\r?\n\s*(HEADER|ENTITIES|TABLES|BLOCKS)/i.test(head)) return 'dxf';
    if (head.startsWith('AC10')) return 'dwg';
    if (u[0] === 0x50 && u[1] === 0x4b) return 'xlsx';
    if (u[0] === 0xd0 && u[1] === 0xcf) return 'xls';
    if (/^\s*\{/.test(head) && head.includes('JingjaiCAD')) return 'jcad';
    return 'txt';
  }
  function decodeText(buf) { try { return new TextDecoder('utf-8', { fatal: true }).decode(buf).replace(/^﻿/, ''); } catch { return new TextDecoder('windows-874').decode(buf); } }
  async function handleFile(file) {
    const KNOWN = ['dxf', 'csv', 'txt', 'xyz', 'pnt', 'xlsx', 'xls', 'jcad', 'json', 'dwg'];
    let ext = (file.name.includes('.') ? file.name.split('.').pop() : '').toLowerCase().trim();
    try {
      log(`กำลังอ่าน ${file.name} (${(file.size / 1024).toFixed(0)} KB)...`);
      const buf = await readBuf(file);
      if (!KNOWN.includes(ext) || ext === 'txt') { const g = sniff(buf); if (!KNOWN.includes(ext) || g === 'dxf') ext = g; }
      if (ext === 'dxf') return importDXF(buf, file.name);
      if (['csv', 'txt', 'xyz', 'pnt'].includes(ext)) return pointsDialog(decodeText(buf), file.name);
      if (ext === 'xlsx' || ext === 'xls') {
        log('กำลังโหลดตัวอ่าน Excel...'); await loadScript('https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js');
        const wb = XLSX.read(buf, { type: 'array' });
        const sheets = wb.SheetNames.map(n => [n, XLSX.utils.sheet_to_csv(wb.Sheets[n], { FS: '\t', blankrows: false })]);
        return pointsDialog(sheets[0][1], file.name, sheets);
      }
      if (ext === 'jcad' || ext === 'json') {
        const o = JSON.parse(decodeText(buf)); if (!Array.isArray(o.ents)) throw new Error('ไม่ใช่ไฟล์งาน Jingjai CAD');
        if (S.ents.length && !await UI.confirm('เปิดไฟล์งาน', `เปิด "${file.name}" แทนงานปัจจุบัน? (งานปัจจุบันจะถูกแทนที่ ถ้ายังไม่บันทึกให้กด "บันทึก" ก่อน)`)) return;
        loadDoc(o, false); log(`เปิด ${file.name}: ${S.ents.length} วัตถุ`); return;
      }
      if (ext === 'dwg') return UI.alert('ไฟล์ DWG', 'ยังเปิด DWG โดยตรงไม่ได้ — ให้ Save As เป็น DXF จาก AutoCAD ก่อน แล้วเปิด DXF แทน');
      UI.alert('ไม่รองรับไฟล์', 'รองรับ .dxf .csv .txt .xlsx .jcad');
    } catch (e) { console.error(e); log('เปิดไฟล์ไม่สำเร็จ: ' + e.message, 'e'); UI.alert('เปิดไฟล์ไม่สำเร็จ', e.message); }
  }
  function loadScript(src) { return new Promise((res, rej) => { if ([...document.scripts].some(s => s.src === src)) return res(); const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = () => rej(new Error('โหลดไม่สำเร็จ (ต้องต่ออินเทอร์เน็ตครั้งแรก)')); document.head.appendChild(s); }); }

  async function importDXF(buf, name) {
    const r = DXF.parse(DXF.decode(buf));
    if (!r.ents.length) return UI.alert('DXF', 'ไม่พบวัตถุที่อ่านได้ในไฟล์นี้');
    let asNew = true;
    if (S.ents.length) {
      const c = await UI.choose('นำเข้า DXF', `${name}\nพบ ${r.ents.length.toLocaleString()} วัตถุ`, [['new', 'เปิดเป็นงานใหม่'], ['add', 'เพิ่มเข้างานปัจจุบัน']]);
      if (!c) return; asNew = c === 'new';
    }
    cancelCmd(); pushUndo();
    if (asNew) { resetDoc(); S.name = safeName(name); }
    for (const [n, L] of Object.entries(r.layers)) if (!S.layers[n]) S.layers[n] = L;
    for (const e of r.ents) addEnt(e);
    if (asNew && r.layers['0']) S.cur = '0';
    if (asNew && r.units === 'mm') { S.set.units = 'mm'; S.set.dimDec = 0; S.set.scale = 100; log('แบบนี้ใช้หน่วย มม. — ตั้งหน่วยแบบเป็น มม. มาตราส่วน 1:100 ให้แล้ว (เปลี่ยนได้ในตั้งค่า)'); } else if (asNew && r.units === 'm') S.set.units = 'm';
    const st = Object.entries(r.stats).filter(([, v]) => v > 0).map(([k, v]) => `${k} ${v}`).join(', ');
    const sk = Object.entries(r.skipped).map(([k, v]) => `${k} ${v}`).join(', ');
    log(`นำเข้า DXF ${name}: ${r.ents.length} วัตถุ (${st})`, 'r'); if (sk) log(`ข้ามที่ยังไม่รองรับ: ${sk}`);
    zoomExt(); changed();
  }

  // ---------- นำเข้าพิกัดจุด ----------
  const FORMATS = ['PNEZD', 'PENZD', 'PNEZ', 'PENZ', 'PNE', 'PEN', 'NEZD', 'ENZD', 'NEZ', 'ENZ', 'NE', 'EN'];
  function splitRows(text, delim) {
    const lines = text.split(/\r?\n/).map(l => l.trim()).filter(l => l && !l.startsWith('#') && !l.startsWith('//'));
    const d = delim === 'auto' ? (lines.slice(0, 20).some(l => l.includes('\t')) ? '\t' : lines.slice(0, 20).some(l => l.includes(',')) ? ',' : lines.slice(0, 20).some(l => l.includes(';')) ? ';' : ' ') : delim;
    return lines.map(l => (d === ' ' ? l.split(/\s+/) : splitQuoted(l, d)).map(s => s.trim()));
  }
  function splitQuoted(l, d) { const o = []; let cur = '', q = false; for (const ch of l) { if (ch === '"') q = !q; else if (ch === d && !q) { o.push(cur); cur = ''; } else cur += ch; } o.push(cur); return o; }
  const isNum = s => s !== undefined && s !== '' && isFinite(+String(s).replace(/,/g, ''));
  const toNum = s => +String(s).replace(/,/g, '');
  function guessFormat(rows) {
    // 1) มีหัวตาราง → ใช้ชื่อคอลัมน์
    const hdr = rows.find(r => r.filter(isNum).length === 0 && r.length >= 2);
    if (hdr && rows.indexOf(hdr) < 3) {
      const map = h => { h = h.toLowerCase().replace(/[^a-z฀-๿]/g, '');
        if (/^(n|north|northing|y|เหนือ)/.test(h)) return 'N'; if (/^(e|east|easting|x|ตะวันออก)/.test(h)) return 'E';
        if (/^(z|h|elev|elevation|height|rl|level|ระดับ)/.test(h)) return 'Z'; if (/^(p|pt|pn|no|name|point|id|station|เลข|จุด|ชื่อ)/.test(h)) return 'P';
        if (/^(d|desc|description|code|remark|note|คำอธิบาย|หมายเหตุ)/.test(h)) return 'D'; return '_'; };
      const f = hdr.map(map); while (f.length && f[f.length - 1] === '_') f.pop();
      if (f.includes('N') && f.includes('E') && new Set(f.filter(c => c !== '_')).size === f.filter(c => c !== '_').length) return f.join('');
    }
    // 2) เดาจากค่าตัวเลข
    const r = rows.find(r => r.filter(isNum).length >= 2); if (!r) return 'PNEZD';
    const intLike = s => /^-?\d+$/.test(String(s).trim()), decLike = s => /\.\d/.test(String(s));
    let i = 0, f = '';
    if (!isNum(r[0]) || (r.length >= 3 && isNum(r[1]) && isNum(r[2]) && ((intLike(r[0]) && decLike(r[1]) && decLike(r[2])) || (Math.abs(toNum(r[0])) < 1e5 && (Math.abs(toNum(r[1])) > 1e4 || Math.abs(toNum(r[2])) > 1e4))))) { f = 'P'; i = 1; }
    const a = toNum(r[i]), b = toNum(r[i + 1]); f += a > b ? 'NE' : 'EN';
    if (isNum(r[i + 2])) f += 'Z'; if (r.length > i + (f.includes('Z') ? 3 : 2)) f += 'D';
    if (f === 'PNED' || f === 'PEND') f = f.slice(0, 3); return FORMATS.includes(f) ? f : 'PNEZD';
  }
  function parsePoints(rows, fmt) {
    const out = []; let bad = 0; const L = fmt.split('');
    for (const r of rows) {
      const o = {}; L.forEach((c, k) => { o[c] = r[k]; });
      if (L.includes('D') && r.length > L.length) o.D = r.slice(L.indexOf('D')).join(' ');
      if (!isNum(o.N) || !isNum(o.E)) { bad++; continue; }
      out.push({ pn: o.P ?? '', x: toNum(o.E), y: toNum(o.N), z: isNum(o.Z) ? toNum(o.Z) : '', d: o.D || '' });
    }
    return { pts: out, bad };
  }
  function pointsDialog(text, name, sheets) {
    const big = text.length > 300000;
    const crsOpt = Object.entries(Geo.CRS).map(([k, c]) => `<option value="${k}" ${k === S.set.crs ? 'selected' : ''}>${c.name}</option>`).join('');
    const html = `
      <div class="frm">
        ${sheets && sheets.length > 1 ? `<label>ชีต</label><select id="ipSheet">${sheets.map(([n], i) => `<option value="${i}">${UI.esc(n)}</option>`).join('')}</select>` : ''}
        <label>รูปแบบคอลัมน์</label><select id="ipFmt">${FORMATS.map(f => `<option>${f}</option>`).join('')}</select>
        <label>ตัวคั่น</label><select id="ipDel"><option value="auto">อัตโนมัติ</option><option value=",">จุลภาค ,</option><option value="\t">แท็บ</option><option value=" ">ช่องว่าง</option><option value=";">อัฒภาค ;</option></select>
        <label>เลเยอร์</label><input id="ipLayer" value="POINT">
        <label>ระบบพิกัดของข้อมูล</label><select id="ipCrs">${crsOpt}</select>
        <label></label><div class="row"><label><input type="checkbox" id="ipLine"> ลากเส้นต่อจุดตามลำดับ</label><label><input type="checkbox" id="ipClose"> ปิดรูป</label></div>
        <div class="full muted">P = เลขจุด, N = เหนือ (Northing), E = ตะวันออก (Easting), Z = ระดับ, D = คำอธิบาย</div>
        ${big ? '' : `<div class="full"><textarea id="ipText" class="code" placeholder="พิมพ์หรือวางค่าพิกัด บรรทัดละ 1 จุด เช่น\n1,1520000.000,650000.000,12.500,BM1\n2,1520010.000,650005.000,12.300,หมุด">${UI.esc(text)}</textarea></div>`}
        <div class="full"><b id="ipInfo"></b><div class="tblwrap" style="max-height:30vh"><table class="t" id="ipPrev"></table></div></div>
      </div>`;
    let curText = text;
    UI.modal(`นำเข้าพิกัด — ${name}`, html, [
      { label: 'ยกเลิก' },
      { label: 'นำเข้า', cls: 'pri', onClick: () => {
        const { pts } = parsePoints(splitRows(curText, $('#ipDel').value), $('#ipFmt').value);
        if (!pts.length) { toast('ไม่พบแถวที่มีค่า N และ E เป็นตัวเลข'); return false; }
        cancelCmd(); pushUndo(); const wasEmpty = !S.ents.length;
        const lay = ($('#ipLayer').value || 'POINT').trim(); if (!S.layers[lay]) S.layers[lay] = { color: '#ffff00', on: true, lock: false };
        const from = $('#ipCrs').value;
        if (from !== S.set.crs) { if (from === 'LOCAL' || S.set.crs === 'LOCAL') log('ระบบพิกัดสมมติแปลงไม่ได้ — นำเข้าตามค่าเดิม', 'e'); else pts.forEach(p => { const q = Geo.convert(from, S.set.crs, p.x, p.y); if (q) { p.x = q.x; p.y = q.y; } }); }
        for (const p of pts) addEnt({ type: 'point', layer: lay, x: p.x, y: p.y, z: p.z, pn: String(p.pn), d: p.d });
        if ($('#ipLine').checked && pts.length > 1) addEnt({ type: 'pline', layer: lay, pts: pts.map(p => ({ x: p.x, y: p.y })), closed: $('#ipClose').checked });
        bumpPN(); if (wasEmpty && !/พิมพ์/.test(name)) S.name = safeName(name);
        log(`นำเข้า ${pts.length} จุด จาก ${name}`, 'r'); zoomExt(); changed();
      } }
    ]);
    const refresh = () => {
      const rows = splitRows(curText, $('#ipDel').value), { pts, bad } = parsePoints(rows, $('#ipFmt').value);
      $('#ipInfo').textContent = `พบ ${pts.length.toLocaleString()} จุด${bad ? ` (ข้าม ${bad} แถวที่ไม่ใช่ตัวเลข เช่น หัวตาราง)` : ''}`;
      $('#ipPrev').innerHTML = '<tr><th>เลขจุด</th><th>N</th><th>E</th><th>Z</th><th>คำอธิบาย</th></tr>' +
        pts.slice(0, 12).map(p => `<tr><td>${UI.esc(p.pn)}</td><td>${p.y.toFixed(3)}</td><td>${p.x.toFixed(3)}</td><td>${p.z === '' ? '' : (+p.z).toFixed(3)}</td><td>${UI.esc(p.d)}</td></tr>`).join('');
    };
    const setFmt = f => { const s = $('#ipFmt'); if (![...s.options].some(o => o.value === f)) s.insertAdjacentHTML('afterbegin', `<option value="${f}">${f} (จากหัวตาราง)</option>`); s.value = f; };
    setFmt(guessFormat(splitRows(text, 'auto')));
    $('#ipDel').onchange = refresh; $('#ipFmt').onchange = () => { if ($('#ipText')) $('#ipText').dataset.g = '1'; refresh(); };
    if ($('#ipText')) $('#ipText').oninput = () => { curText = $('#ipText').value; if (!$('#ipText').dataset.g && curText.length > 10) { setFmt(guessFormat(splitRows(curText, 'auto'))); } refresh(); };
    if ($('#ipSheet')) $('#ipSheet').onchange = () => { curText = sheets[+$('#ipSheet').value][1]; if ($('#ipText')) $('#ipText').value = curText; setFmt(guessFormat(splitRows(curText, 'auto'))); refresh(); };
    if (!text && $('#ipText')) { $('#ipFmt').value = 'PNEZD'; setTimeout(() => $('#ipText').focus(), 50); }
    refresh();
  }

  // ---------- ส่งออก ----------
  function exportDialog() {
    const nsel = [...sel].length;
    UI.modal('ส่งออกไฟล์', `
      <div class="frm">
        <label>ชื่อไฟล์</label><input id="exName" value="${UI.esc(safeName(S.name))}">
        <label>ขอบเขต</label><select id="exScope"><option value="all">ทั้งหมด</option>${nsel ? `<option value="sel">เฉพาะที่เลือก (${nsel})</option>` : ''}</select>
      </div>
      <h4>DXF (เปิดใน AutoCAD / Civil 3D)</h4>
      <div class="row"><label><input type="checkbox" id="exLab" checked> เขียนเลขจุด/ระดับ/คำอธิบายเป็นข้อความ</label><label><input type="checkbox" id="exZ"> จุดเป็น 3D (ใส่ค่า Z)</label></div>
      <div class="row" style="margin-top:8px"><button class="pri" id="exDxf">ดาวน์โหลด DXF</button></div>
      <h4>ตารางพิกัดจุด (CSV เปิดใน Excel ได้)</h4>
      <div class="row"><select id="exFmt"><option>PNEZD</option><option>PENZD</option><option>PNEZ</option><option>PENZ</option></select><button id="exCsv">ดาวน์โหลด CSV</button></div>
      <h4>ไฟล์งาน Jingjai CAD</h4>
      <div class="row"><button id="exJ">บันทึก .jcad</button><span class="muted">เก็บทุกอย่างรวมถึงการตั้งค่า เพื่อเปิดแก้ไขต่อในเครื่องอื่น</span></div>`, [{ label: 'ปิด' }]);
    const list = () => $('#exScope').value === 'sel' ? [...sel] : S.ents;
    $('#exDxf').onclick = () => {
      const doc = { layers: S.layers, ents: list() };
      const txt = DXF.write(doc, { labels: $('#exLab').checked, z3d: $('#exZ').checked, th: pm(S.set.txtMM), dec: S.set.dec, pdsize: pm(S.set.ptMM), explode: explodeEnt });
      download(($('#exName').value || 'drawing') + '.dxf', txt, 'application/dxf'); log(`ส่งออก DXF ${doc.ents.length} วัตถุ`, 'r');
    };
    $('#exCsv').onclick = () => {
      const f = $('#exFmt').value, pts = list().filter(e => e.type === 'point');
      if (!pts.length) return toast('ไม่มีจุดพิกัดให้ส่งออก');
      const val = { P: e => e.pn, N: e => e.y.toFixed(3), E: e => e.x.toFixed(3), Z: e => e.z === '' ? '' : (+e.z).toFixed(3), D: e => '"' + String(e.d || '').replace(/"/g, '""') + '"' };
      const txt = '﻿' + f.split('').join(',') + '\r\n' + pts.map(e => f.split('').map(c => val[c](e)).join(',')).join('\r\n');
      download(($('#exName').value || 'points') + '.csv', txt, 'text/csv'); log(`ส่งออก CSV ${pts.length} จุด`, 'r');
    };
    $('#exJ').onclick = () => saveProject($('#exName').value);
  }
  function saveProject(name) { S.name = safeName(name || S.name); download(S.name + '.jcad', docJSON(), 'application/json'); scheduleSave(); log(`บันทึก ${S.name}.jcad`, 'r'); }
  async function newDoc() {
    if (S.ents.length && !await UI.confirm('เริ่มงานใหม่', 'ล้างงานปัจจุบันและเริ่มงานใหม่? (ย้อนกลับได้ด้วย ↶)')) return;
    cancelCmd(); pushUndo(); const und = undoStack; resetDoc(); S.set.nextPN = 1; sel.clear(); undoStack = und; zoomExt(); changed(); log('เริ่มงานใหม่');
  }

  // ---------- พิมพ์ / PDF ----------
  const PAPER = { A4: [297, 210], A3: [420, 297], A2: [594, 420], A1: [841, 594], A0: [1189, 841] };
  const NICE = [50, 100, 200, 250, 500, 750, 1000, 1250, 1500, 2000, 2500, 3000, 4000, 5000, 7500, 10000, 15000, 20000, 25000, 50000, 100000];
  function plotDialog() {
    UI.modal('พิมพ์ / บันทึก PDF', `
      <div class="frm">
        <label>กระดาษ</label><div class="row"><select id="plP">${Object.keys(PAPER).map(k => `<option ${k === 'A3' ? 'selected' : ''}>${k}</option>`).join('')}</select>
          <select id="plO"><option value="L">แนวนอน</option><option value="P">แนวตั้ง</option></select></div>
        <label>ขอบเขต</label><select id="plA"><option value="fit">งานทั้งหมด (คำนวณมาตราส่วนให้)</option><option value="view">ตามหน้าจอตอนนี้ (กึ่งกลางจอ)</option>${sel.size ? '<option value="sel">วัตถุที่เลือก</option>' : ''}</select>
        <label>มาตราส่วน 1:</label><input id="plS" type="number" min="1" value="${S.set.scale}">
        <label>ชื่องาน</label><input id="plT" value="${UI.esc(S.name)}">
        <label>สีเส้น</label><select id="plC"><option value="bw">ขาวดำ</option><option value="color">สีตามเลเยอร์</option></select>
        <label>ความหนาเส้น (มม.)</label><input id="plW" type="number" step="0.05" value="0.18">
        <label></label><div class="row"><label><input type="checkbox" id="plF" checked> กรอบ + ตารางชื่องาน</label><label><input type="checkbox" id="plG" checked> กริดพิกัด</label></div>
        <div class="full muted" id="plInfo"></div>
      </div>`, [
      { label: 'ยกเลิก' },
      { label: 'ดาวน์โหลด SVG', onClick: () => { const o = opts(); download(safeName(o.title) + '.svg', buildSVG(o), 'image/svg+xml'); return false; } },
      { label: 'พิมพ์ / บันทึก PDF', cls: 'pri', onClick: () => { doPrint(opts()); } }
    ]);
    const opts = () => {
      const [a, b] = PAPER[$('#plP').value], L = $('#plO').value === 'L';
      return { pw: L ? a : b, ph: L ? b : a, area: $('#plA').value, scale: +$('#plS').value || S.set.scale, title: $('#plT').value, bw: $('#plC').value === 'bw', lw: +$('#plW').value || 0.18, frame: $('#plF').checked, grid: $('#plG').checked, paper: $('#plP').value };
    };
    const upd = () => {
      const o = opts(), ext = o.area === 'sel' ? extents([...sel]) : extents();
      if ((o.area === 'fit' || o.area === 'sel') && ext) {
        const dw = o.pw - 20, dh = o.ph - 20 - (o.frame ? 18 : 0), need = Math.max((ext[2] - ext[0]) * 1000 / dw, (ext[3] - ext[1]) * 1000 / dh);
        $('#plS').value = NICE.find(n => n >= need * 1.02) || Math.ceil(need);
      }
      const n = +$('#plS').value; $('#plInfo').textContent = `พื้นที่พิมพ์ประมาณ ${((o.pw - 20) * n / 1000).toFixed(1)} × ${((o.ph - 20 - (o.frame ? 18 : 0)) * n / 1000).toFixed(1)} ม. ในสนาม`;
    };
    ['#plP', '#plO', '#plA', '#plF'].forEach(s => $(s).onchange = upd); $('#plS').oninput = () => { const n = +$('#plS').value, o = opts(); $('#plInfo').textContent = `พื้นที่พิมพ์ประมาณ ${((o.pw - 20) * n / 1000).toFixed(1)} × ${((o.ph - 20 - (o.frame ? 18 : 0)) * n / 1000).toFixed(1)} ม. ในสนาม`; };
    upd();
  }
  function buildSVG(o) {
    const N = o.scale, f = 1000 / N / (S.set.units === 'mm' ? 1000 : 1), M = 10, tb = o.frame ? 18 : 0;
    const dx0 = M, dy0 = M, dw = o.pw - 2 * M, dh = o.ph - 2 * M - tb;
    let c; if (o.area === 'view') c = { x: view.x, y: view.y }; else { const e = o.area === 'sel' ? extents([...sel]) : extents(); c = e ? { x: (e[0] + e[2]) / 2, y: (e[1] + e[3]) / 2 } : { x: view.x, y: view.y }; }
    const X = x => +(dx0 + dw / 2 + (x - c.x) * f).toFixed(3), Y = y => +(dy0 + dh / 2 - (y - c.y) * f).toFixed(3);
    const W0 = c.x - dw / 2 / f, W1 = c.x + dw / 2 / f, H0 = c.y - dh / 2 / f, H1 = c.y + dh / 2 / f;
    const col = e => { if (o.bw) return '#000'; let k = entColor(e); if (isWhite(k) || k.toLowerCase() === '#ffff00') k = k.toLowerCase() === '#ffff00' ? '#b59a00' : '#000'; return k; };
    const esc = UI.esc, lw = o.lw, out = [];
    const txt = (x, y, s, h, rot, ha, va, color) => {
      const anc = ['start', 'middle', 'end'][ha || 0], bl = ['auto', 'text-after-edge', 'central', 'hanging'][va || 0];
      String(s).split('\n').forEach((ln, i) => {
        const xx = x + Math.sin(rot || 0) * i * h * 1.4, yy = y - Math.cos(rot || 0) * i * h * 1.4;
        out.push(`<text x="${X(xx)}" y="${Y(yy)}" font-size="${(h * f).toFixed(3)}" fill="${color}" text-anchor="${anc}" dominant-baseline="${bl}"${rot ? ` transform="rotate(${(-rot * 180 / Math.PI).toFixed(3)} ${X(xx)} ${Y(yy)})"` : ''}>${esc(ln)}</text>`);
      });
    };
    const drawE = e => {
      const k = col(e);
      switch (e.type) {
        case 'line': out.push(`<line x1="${X(e.x1)}" y1="${Y(e.y1)}" x2="${X(e.x2)}" y2="${Y(e.y2)}" stroke="${k}"/>`); break;
        case 'pline': out.push(`<${e.closed ? 'polygon' : 'polyline'} points="${e.pts.map(p => X(p.x) + ',' + Y(p.y)).join(' ')}" stroke="${k}" fill="${e.solid ? k : 'none'}"/>`); break;
        case 'circle': out.push(`<circle cx="${X(e.x)}" cy="${Y(e.y)}" r="${(e.r * f).toFixed(3)}" stroke="${k}" fill="none"/>`); break;
        case 'arc': { const a = arcPt(e, e.a1), b = arcPt(e, e.a2), span = Geo.normA(e.a2 - e.a1); out.push(`<path d="M${X(a.x)} ${Y(a.y)} A${(e.r * f).toFixed(3)} ${(e.r * f).toFixed(3)} 0 ${span > Math.PI ? 1 : 0} 0 ${X(b.x)} ${Y(b.y)}" stroke="${k}" fill="none"/>`); break; }
        case 'point': {
          const m = S.set.ptMM / 2, x = X(e.x), y = Y(e.y), th = S.set.txtMM;
          out.push(`<path d="M${x - m} ${y}h${2 * m}M${x} ${y - m}v${2 * m}" stroke="${k}"/><circle cx="${x}" cy="${y}" r="${(m * 0.6).toFixed(3)}" stroke="${k}" fill="none"/>`);
          if (S.set.showPN && e.pn !== '') out.push(`<text x="${x + m * 0.8}" y="${y - m * 0.2}" font-size="${th}" fill="${k}">${esc(e.pn)}</text>`);
          let yy = y + m * 0.2 + th * 0.85;
          if (S.set.showZ && e.z !== '' && isFinite(e.z)) { out.push(`<text x="${x + m * 0.8}" y="${yy}" font-size="${th}" fill="${k}">${(+e.z).toFixed(S.set.dec)}</text>`); yy += th * 1.2; }
          if (S.set.showD && e.d) out.push(`<text x="${x + m * 0.8}" y="${yy}" font-size="${th}" fill="${k}">${esc(e.d)}</text>`);
          break;
        }
        case 'text': txt(e.x, e.y, e.s, e.h, e.rot, e.ha, e.va, k); break;
        default: if (EXT[e.type] && EXT[e.type].svg) { const r = EXT[e.type].svg(e, X, Y, f, k); if (r) out.push(r); } else for (const x of (explodeEnt(e) || [])) drawE({ ...x, color: e.color, layer: e.layer }); break;
      }
    };
    for (const e of S.ents) { if (!visible(e)) continue; const b = bb(e); if (b[2] < W0 || b[0] > W1 || b[3] < H0 || b[1] > H1) continue; drawE(e); }
    const g = [];
    if (o.grid) {
      const step = [1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000, 2000, 5000, 10000].find(s => s * f >= 40) || 10000, cs = 2;
      for (let gx = Math.ceil(W0 / step) * step; gx <= W1; gx += step) {
        for (let gy = Math.ceil(H0 / step) * step; gy <= H1; gy += step) g.push(`<path d="M${X(gx) - cs} ${Y(gy)}h${2 * cs}M${X(gx)} ${Y(gy) - cs}v${2 * cs}" stroke="#888" stroke-width="0.13"/>`);
        g.push(`<text x="${X(gx)}" y="${dy0 + 2.2}" font-size="1.8" fill="#555" text-anchor="middle">E ${gx.toFixed(0)}</text>`);
      }
      for (let gy = Math.ceil(H0 / step) * step; gy <= H1; gy += step) g.push(`<text x="${dx0 + 1}" y="${Y(gy) - 0.6}" font-size="1.8" fill="#555">N ${gy.toFixed(0)}</text>`);
    }
    let frame = '';
    if (o.frame) {
      const ty = o.ph - M - tb, crs = (Geo.CRS[S.set.crs] || {}).name || '', d = new Date();
      const ds = `${d.getDate()}/${d.getMonth() + 1}/${d.getFullYear() + 543}`;
      const sbLen = [1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000, 2000, 5000].find(s => s * f >= 30) || 10, sbw = sbLen * f;
      frame = `<rect x="${M}" y="${M}" width="${o.pw - 2 * M}" height="${o.ph - 2 * M}" fill="none" stroke="#000" stroke-width="0.5"/>
      <line x1="${M}" y1="${ty}" x2="${o.pw - M}" y2="${ty}" stroke="#000" stroke-width="0.35"/>
      <text x="${M + 4}" y="${ty + 7.5}" font-size="5" font-weight="bold">${esc(o.title)}</text>
      <text x="${M + 4}" y="${ty + 14}" font-size="2.6" fill="#333">ระบบพิกัด ${esc(crs)} · พิมพ์วันที่ ${ds} · Jingjai CAD</text>
      <g transform="translate(${o.pw - M - 70} ${ty + 4})"><text x="0" y="3" font-size="3" font-weight="bold">มาตราส่วน 1:${N} (กระดาษ ${o.paper})</text>
        <rect x="0" y="6" width="${(sbw / 2).toFixed(2)}" height="1.6" fill="#000"/><rect x="${(sbw / 2).toFixed(2)}" y="6" width="${(sbw / 2).toFixed(2)}" height="1.6" fill="#fff" stroke="#000" stroke-width="0.2"/>
        <text x="0" y="11.5" font-size="2.2">0</text><text x="${sbw.toFixed(2)}" y="11.5" font-size="2.2" text-anchor="middle">${sbLen} ม.</text></g>
      <g transform="translate(${o.pw - M - 10} ${ty + 9})"><path d="M0 -6 L3 5 L0 3 L-3 5 Z" fill="#000"/><text x="0" y="-7" font-size="3" text-anchor="middle" font-weight="bold">N</text></g>`;
    }
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${o.pw}mm" height="${o.ph}mm" viewBox="0 0 ${o.pw} ${o.ph}" font-family="Tahoma, 'Leelawadee UI', 'Noto Sans Thai', sans-serif">
<rect width="100%" height="100%" fill="#fff"/>
<defs><clipPath id="clipD"><rect x="${dx0}" y="${dy0}" width="${dw}" height="${dh}"/></clipPath></defs>
<g clip-path="url(#clipD)">${g.join('')}<g stroke-width="${lw}" stroke-linecap="round" stroke-linejoin="round">${out.join('\n')}</g></g>
${frame}</svg>`;
  }
  function doPrint(o) {
    const svg = buildSVG(o); $('#printArea').innerHTML = svg;
    let st = $('#pageStyle'); if (!st) { st = document.createElement('style'); st.id = 'pageStyle'; document.head.appendChild(st); }
    st.textContent = `@page{size:${o.pw}mm ${o.ph}mm;margin:0}`;
    log(`พิมพ์ ${o.paper} 1:${o.scale} — เลือก "บันทึกเป็น PDF" ในหน้าต่างพิมพ์ได้`, 'r');
    setTimeout(() => window.print(), 150);
  }

  // ลากไฟล์มาวางบนจอ
  const vp = $('#viewport');
  vp.addEventListener('dragover', e => { e.preventDefault(); });
  vp.addEventListener('drop', e => { e.preventDefault(); const f = e.dataTransfer.files && e.dataTransfer.files[0]; if (f) handleFile(f); });

  return { scheduleSave, loadAutosave, loadDoc, openFile, handleFile, pointsDialog, exportDialog, saveProject, newDoc, plotDialog, buildSVG, download, docJSON };
})();

Object.assign(COMMANDS, {
  OPEN: { instant: true, fn: () => IO.openFile() },
  PASTEPTS: { instant: true, fn: () => IO.pointsDialog('', 'พิมพ์/วางพิกัด') },
  SAVE: { instant: true, fn: () => IO.saveProject() },
  EXPORT: { instant: true, fn: () => IO.exportDialog() },
  PLOT: { instant: true, fn: () => IO.plotDialog() },
  NEW: { instant: true, fn: () => IO.newDoc() }
});
