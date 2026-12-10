/* Jingjai CAD — ภาพประกอบ SVG ของหน้าแรก (วาดเอง ไม่ใช้ไฟล์รูป ใช้งานออฟไลน์ได้) */
'use strict';
const ART = (() => {
  // ---------- กล้อง Total Station บนขาตั้ง ----------
  const ts = (x = 0, y = 0, s = 1) => `<g transform="translate(${x} ${y}) scale(${s})">
    <path d="M55 122L18 238M55 122L92 238" stroke="#e8a900" stroke-width="7" stroke-linecap="round"/>
    <path d="M55 122L57 238" stroke="#c98f00" stroke-width="6" stroke-linecap="round"/>
    <path d="M30 170h50" stroke="#c98f00" stroke-width="3" stroke-linecap="round" opacity=".6"/>
    <rect x="33" y="114" width="44" height="10" rx="3" fill="#33373d"/>
    <rect x="42" y="47" width="26" height="9" rx="3" fill="#33373d"/>
    <rect x="47" y="54" width="4" height="8" fill="#33373d"/><rect x="59" y="54" width="4" height="8" fill="#33373d"/>
    <rect x="31" y="60" width="48" height="56" rx="7" fill="#ffcd1f" stroke="#d9a400" stroke-width="2"/>
    <rect x="31" y="60" width="10" height="56" rx="5" fill="#ffe170" opacity=".7"/>
    <circle cx="55" cy="82" r="15" fill="#2b2f36"/><circle cx="55" cy="82" r="10" fill="#4b5866"/>
    <circle cx="55" cy="82" r="5.5" fill="#1b1f24"/><circle cx="52" cy="79" r="2.6" fill="#bfe6ff"/>
    <rect x="40" y="100" width="30" height="11" rx="2" fill="#a7f0d2" stroke="#2b2f36" stroke-width="1.6"/>
    <path d="M44 105h9M44 108h14" stroke="#1f7a55" stroke-width="1.4"/>
    <circle cx="80" cy="86" r="4" fill="#33373d"/><circle cx="30" cy="86" r="4" fill="#33373d"/>
  </g>`;

  // ---------- ตัวการ์ตูนช่างสำรวจ ----------
  const mascot = `<svg viewBox="0 0 220 250" class="hm-mascot" aria-hidden="true">
    ${ts(-6, 8, 1)}
    <g stroke="#ff8a1f" stroke-width="4" stroke-linecap="round"><path d="M100 52l-7-10"/><path d="M112 44l-2-13"/><path d="M89 64l-12-5"/></g>
    <!-- ลำตัว -->
    <path d="M100 250v-62c0-24 18-40 44-40s44 16 44 40v62z" fill="#4a5361"/>
    <path d="M104 250v-60c0-18 10-32 26-37l8 27v70z" fill="#ff8a1f"/>
    <path d="M184 250v-60c0-18-10-32-26-37l-8 27v70z" fill="#ff8a1f"/>
    <path d="M104 204h34M150 204h34" stroke="#eef1f4" stroke-width="8"/>
    <path d="M104 204h34M150 204h34" stroke="#c9d0d8" stroke-width="2" stroke-dasharray="4 4"/>
    <path d="M129 160l9 22M159 160l-9 22" stroke="#e0700f" stroke-width="2"/>
    <rect x="157" y="214" width="14" height="10" rx="2" fill="#fff" opacity=".85"/>
    <!-- แขนชี้ไปที่กล้อง -->
    <path d="M110 180Q92 176 84 160" stroke="#4a5361" stroke-width="17" stroke-linecap="round" fill="none"/>
    <circle cx="82" cy="156" r="9" fill="#f6c9a0"/>
    <!-- แขนยกนิ้วโป้ง -->
    <path d="M180 182Q200 168 200 138" stroke="#4a5361" stroke-width="18" stroke-linecap="round" fill="none"/>
    <rect x="188" y="116" width="24" height="22" rx="8" fill="#f6c9a0"/>
    <rect x="194" y="96" width="10" height="24" rx="5" fill="#f6c9a0"/>
    <path d="M190 124h18M190 130h18" stroke="#e3a97f" stroke-width="1.6" stroke-linecap="round"/>
    <!-- คอ หัว -->
    <rect x="133" y="136" width="22" height="20" rx="6" fill="#efbb8f"/>
    <circle cx="111" cy="112" r="8" fill="#f6c9a0"/><circle cx="177" cy="112" r="8" fill="#f6c9a0"/>
    <ellipse cx="144" cy="110" rx="34" ry="36" fill="#f9d3ad"/>
    <path d="M112 102q8-22 32-22t32 22l-3 8q-8-14-18-8-8-10-16-2-8-8-16 2-8-6-11 6z" fill="#5a3826"/>
    <!-- หมวกนิรภัย -->
    <path d="M106 98q0-44 38-46 38 2 38 46z" fill="#fbfcfd" stroke="#d6dce2" stroke-width="2"/>
    <path d="M144 53v44" stroke="#e8ecf0" stroke-width="7" stroke-linecap="round"/>
    <path d="M120 64q-6 12-7 28" stroke="#fff" stroke-width="4" stroke-linecap="round" opacity=".9"/>
    <ellipse cx="144" cy="99" rx="46" ry="7" fill="#fff" stroke="#d6dce2" stroke-width="2"/>
    <!-- หน้า -->
    <path d="M122 110q6-4 12 0M152 109q6-4 12 0" stroke="#5a3826" stroke-width="2.6" stroke-linecap="round" fill="none"/>
    <ellipse cx="129" cy="120" rx="4.6" ry="6" fill="#2b1a10"/><circle cx="130.6" cy="117.6" r="1.7" fill="#fff"/>
    <path d="M152 121q6-6 12 0" stroke="#2b1a10" stroke-width="3" stroke-linecap="round" fill="none"/>
    <ellipse cx="120" cy="132" rx="6" ry="3.5" fill="#ff8f8f" opacity=".45"/><ellipse cx="168" cy="132" rx="6" ry="3.5" fill="#ff8f8f" opacity=".45"/>
    <path d="M134 131q10 14 20 0z" fill="#b8392f"/><path d="M138 136q6 5 12 0" fill="#ff7b72"/>
  </svg>`;

  // ---------- ฉากท้องฟ้า เมือง ทุ่งหญ้า ----------
  const sky = `<svg viewBox="0 0 400 300" preserveAspectRatio="xMidYMax slice" class="hm-sky" aria-hidden="true">
    <defs>
      <linearGradient id="hsk" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#bfe4ff"/><stop offset=".62" stop-color="#e6f5ff"/><stop offset="1" stop-color="#f4fbf2"/></linearGradient>
      <linearGradient id="hh1" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#9ad97a"/><stop offset="1" stop-color="#6fc25b"/></linearGradient>
      <linearGradient id="hh2" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#b9e79a"/><stop offset="1" stop-color="#8fd273"/></linearGradient>
    </defs>
    <rect width="400" height="300" fill="url(#hsk)"/>
    <g fill="#fff" opacity=".95"><ellipse cx="70" cy="60" rx="34" ry="12"/><ellipse cx="92" cy="52" rx="22" ry="14"/><ellipse cx="300" cy="40" rx="40" ry="11"/><ellipse cx="322" cy="32" rx="22" ry="13"/><ellipse cx="370" cy="110" rx="30" ry="9"/></g>
    <g fill="#a9c9e3" opacity=".75">
      <rect x="150" y="170" width="16" height="60"/><rect x="168" y="150" width="14" height="80"/><rect x="184" y="182" width="18" height="48"/>
      <rect x="246" y="160" width="14" height="70"/><rect x="262" y="140" width="18" height="90"/><rect x="282" y="176" width="14" height="54"/>
      <rect x="320" y="150" width="20" height="80"/><rect x="342" y="128" width="16" height="102"/><rect x="360" y="168" width="20" height="62"/>
    </g>
    <g fill="#c5dcee" opacity=".7"><rect x="204" y="190" width="14" height="40"/><rect x="300" y="186" width="16" height="44"/><rect x="128" y="196" width="18" height="34"/></g>
    <path d="M0 236q70-34 150-12t140-6 110-4v86H0z" fill="url(#hh2)"/>
    <g fill="#6cbf5a"><circle cx="24" cy="226" r="14"/><circle cx="40" cy="222" r="11"/><circle cx="62" cy="230" r="10"/><circle cx="96" cy="228" r="8"/><circle cx="382" cy="222" r="12"/></g>
    <g fill="#4f9f45"><rect x="22" y="232" width="3" height="12"/><rect x="39" y="228" width="3" height="14"/><rect x="381" y="228" width="3" height="12"/></g>
    <path d="M0 262q90-28 200-6t200-10v54H0z" fill="url(#hh1)"/>
  </svg>`;

  // ---------- ภาพบนการ์ด ----------
  const rtk = `<svg viewBox="0 0 130 120" aria-hidden="true">
    <defs><linearGradient id="hpole" x1="0" x2="1"><stop offset="0" stop-color="#7d8792"/><stop offset=".5" stop-color="#e3e8ec"/><stop offset="1" stop-color="#8a949e"/></linearGradient></defs>
    <rect x="45" y="52" width="10" height="68" rx="3" fill="url(#hpole)"/>
    <rect x="42" y="76" width="16" height="9" rx="2" fill="#3d4650"/>
    <path d="M14 44q36-30 72 0v6q-36 9-72 0z" fill="#f4f6f8" stroke="#cfd6dc" stroke-width="1.5"/>
    <path d="M14 44q36 9 72 0v6q-36 9-72 0z" fill="#1d6b4a"/>
    <rect x="44" y="46" width="12" height="3" rx="1.5" fill="#9ff0c9"/>
    <g fill="none" stroke="#1f9d5c" stroke-width="5" stroke-linecap="round"><path d="M96 22q8 10 0 20"/><path d="M106 14q14 18 0 36"/><path d="M116 6q20 26 0 52"/></g>
  </svg>`;
  const tsCard = `<svg viewBox="0 0 110 250" aria-hidden="true">${ts(0, 0, 1)}</svg>`;
  const drone = `<svg viewBox="0 0 170 110" aria-hidden="true">
    <g fill="#e9eef3" stroke="#c4ccd4" stroke-width="1.2"><ellipse cx="28" cy="26" rx="26" ry="4.5"/><ellipse cx="142" cy="26" rx="26" ry="4.5"/></g>
    <g stroke="#5b6672" stroke-width="5" stroke-linecap="round"><path d="M28 30v8M142 30v8"/><path d="M34 40l40 8M136 40l-40 8"/></g>
    <path d="M58 44q27-16 54 0l-4 18q-23 8-46 0z" fill="#fbfcfd" stroke="#c4ccd4" stroke-width="1.6"/>
    <path d="M70 46q15-6 30 0" stroke="#d6dde3" stroke-width="3" fill="none"/>
    <path d="M64 60l-10 30M106 60l10 30" stroke="#eef2f5" stroke-width="5" stroke-linecap="round"/>
    <path d="M64 60l-10 30M106 60l10 30" stroke="#c4ccd4" stroke-width="1.2" stroke-linecap="round" fill="none"/>
    <rect x="73" y="64" width="24" height="18" rx="5" fill="#2b2f36"/><circle cx="85" cy="73" r="6" fill="#4b5866"/><circle cx="83.5" cy="71.5" r="2" fill="#bfe6ff"/>
    <circle cx="40" cy="38" r="2.4" fill="#2f80ed"/><circle cx="130" cy="38" r="2.4" fill="#2f80ed"/>
  </svg>`;
  const map = `<svg viewBox="0 0 170 120" aria-hidden="true">
    <path d="M8 46l48-14 54 14 52-14v72l-52 14-54-14-48 14z" fill="#e8eef2"/>
    <path d="M8 46l48-14v72L8 118z" fill="#7fcf72"/><path d="M56 32l54 14v72l-54-14z" fill="#a6e08f"/><path d="M110 46l52-14v72l-52 14z" fill="#6fc3e8"/>
    <path d="M14 70q20-6 36 6M60 60q24 14 46 4M60 88q22-8 46 8M116 70q18-10 40-4" stroke="#fff" stroke-width="4" fill="none" stroke-linecap="round"/>
    <path d="M126 92q10-8 22-2" stroke="#e9f7ff" stroke-width="4" fill="none" stroke-linecap="round"/>
    <path d="M56 32v72M110 46v72" stroke="#5aa94e" stroke-width="1" opacity=".5"/>
    <path d="M84 62q-15-16-15-28a15 15 0 0 1 30 0q0 12-15 28z" fill="#e8413a"/><circle cx="84" cy="34" r="6" fill="#fff"/>
    <ellipse cx="84" cy="64" rx="7" ry="2.5" fill="#000" opacity=".15"/>
  </svg>`;
  const hills = `<svg viewBox="0 0 400 120" preserveAspectRatio="none" class="hm-hills" aria-hidden="true">
    <path d="M0 70q60-40 130-14t120-6 150-20v90H0z" fill="#dff3e2"/>
    <path d="M0 92q80-30 170-6t230-14v48H0z" fill="#c8ead0"/>
  </svg>`;
  return { mascot, sky, rtk, tsCard, drone, map, hills };
})();
