/* Jingjai CAD — service worker: ใช้งานออฟไลน์ได้ */
const CACHE = 'jingjaicad-v5';
const FILES = ['./', 'index.html', 'css/app.css?v=5', 'js/geo.js?v=5', 'js/dxf.js?v=5', 'js/app.js?v=5', 'js/io.js?v=5', 'js/ui.js?v=5', 'js/mobile.js?v=5', 'js/survey.js?v=5', 'js/more.js?v=5',
  'manifest.webmanifest', 'icons/icon.svg', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-180.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
// ไฟล์ของแอป: ใช้เวอร์ชันใหม่จากเน็ตก่อน ถ้าออฟไลน์ใช้ที่เก็บไว้ / ไลบรารี Excel จาก CDN: เก็บไว้ใช้ออฟไลน์
self.addEventListener('fetch', e => {
  const req = e.request; if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin === location.origin || url.hostname === 'cdnjs.cloudflare.com') {
    e.respondWith(fetch(req, url.origin === location.origin ? { cache: 'no-cache' } : {}).then(res => { if (res.ok || res.type === 'opaque') { const cp = res.clone(); caches.open(CACHE).then(c => c.put(req, cp)); } return res; })
      .catch(() => caches.match(req, { ignoreSearch: true }).then(r => r || caches.match('index.html'))));
  }
});
