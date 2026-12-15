/* =====================================================================
   Service Worker SI-PERAK AI — hanya untuk ASET STATIS (HTML/CSS/JS/fon/ikon).
   Permintaan ke Google Apps Script (API data) TIDAK PERNAH di-cache di sini:
   data selalu diambil dari server; cache data ada di aplikasi (berversi & per pengguna).
   Naikkan VERSI setiap rilis agar pengguna menerima pembaruan.
   ===================================================================== */
const VERSI = 'siperak-2.0.0';
const ASET = [
  './', './index.html', './manifest.json',
  './css/style.css?v=2.0.0', './css/fonts.css?v=2.0.0',
  './css/fonts/inter-latin-400-normal.woff2', './css/fonts/inter-latin-500-normal.woff2', './css/fonts/inter-latin-600-normal.woff2', './css/fonts/inter-latin-700-normal.woff2',
  './css/fonts/source-serif-4-latin-600-normal.woff2', './css/fonts/source-serif-4-latin-700-normal.woff2', './css/fonts/jetbrains-mono-latin-500-normal.woff2',
  './js/config.js?v=2.0.0', './js/ikon.js?v=2.0.0', './js/ai-setup.js?v=2.0.0', './js/app.js?v=2.0.0',
  './icons/icon-192.png', './icons/icon-512.png', './icons/icon-maskable-512.png', './icons/apple-touch-icon.png'
];
const BUKAN_CACHE = /script\.google\.com|script\.googleusercontent\.com|googleapis\.com|accounts\.google\.com|gstatic\.com/;

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSI).then(c => c.addAll(ASET)));
  // tidak skipWaiting otomatis: aplikasi menampilkan tombol "Perbarui" agar pekerjaan yang belum tersimpan aman
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSI).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('message', e => { if (e.data === 'lewati') self.skipWaiting(); });

self.addEventListener('fetch', e => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || BUKAN_CACHE.test(url.hostname) || url.origin !== location.origin) return;   // API & pihak ketiga: langsung ke jaringan
  // config.js: jaringan dulu (URL backend bisa diganti tanpa menunggu rilis baru)
  if (url.pathname.endsWith('/js/config.js')) { e.respondWith(fetch(req).then(r => { const k = r.clone(); caches.open(VERSI).then(c => c.put(req, k)); return r; }).catch(() => caches.match(req))); return; }
  // navigasi: jaringan dulu, cadangan index.html dari cache (aplikasi tetap terbuka saat sinyal lemah)
  if (req.mode === 'navigate') { e.respondWith(fetch(req).catch(() => caches.match('./index.html'))); return; }
  // aset: cache dulu, segarkan di latar
  e.respondWith(caches.match(req).then(hit => {
    const jar = fetch(req).then(r => { if (r.ok) { const k = r.clone(); caches.open(VERSI).then(c => c.put(req, k)); } return r; }).catch(() => hit);
    return hit || jar;
  }));
});
