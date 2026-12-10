/* Jingjai CAD — service worker: ใช้งานออฟไลน์ได้ */
const CACHE = 'jingjaicad-v14';
const FILES = ['./', 'index.html', 'css/app.css?v=14', 'js/geo.js?v=14', 'js/dxf.js?v=14', 'js/app.js?v=14', 'js/io.js?v=14', 'js/ui.js?v=14', 'js/mobile.js?v=14', 'js/survey.js?v=14', 'js/more.js?v=14', 'js/home.js?v=14',
  'manifest.webmanifest', 'icons/icon-64.png', 'icons/cover.webp?v=14', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-180.png', 'icons/icon-maskable-512.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
// ไฟล์ของแอป: ใช้เวอร์ชันใหม่จากเน็ตก่อน ถ้าออฟไลน์ใช้ที่เก็บไว้ / ไลบรารี Excel จาก CDN: เก็บไว้ใช้ออฟไลน์
self.addEventListener('fetch', e => {
  const req = e.request; if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin === location.origin || url.hostname === 'cdnjs.cloudflare.com' || url.hostname.startsWith('fonts.g')) {
    e.respondWith(fetch(req, url.origin === location.origin ? { cache: 'no-cache' } : {}).then(res => { if (res.ok || res.type === 'opaque') { const cp = res.clone(); caches.open(CACHE).then(c => c.put(req, cp)); } return res; })
      .catch(() => caches.match(req, { ignoreSearch: true }).then(r => r || caches.match('index.html'))));
  }
});
