// Service worker minimal: cache app shell, JANGAN cache Supabase / API.
const CACHE = 'glidertree-v3';
const SHELL = ['./', './index.html', './css/style-1.css', './js/app-2.js', './js/app-3.js', './js/app-4.js', './js/app-5.js', './js/app-6.js', './js/app-7.js', './js/app-8.js', './js/app-9.js', './js/verify.js', './manifest.json', './hero.jpg', './icons/icon-192.png', './icons/icon-512.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin) return; // Supabase, CDN, Google Fonts: langsung ke jaringan
  e.respondWith(
    fetch(req).then(res => { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); return res; })
      .catch(() => caches.match(req).then(r => r || caches.match('./index.html')))
  );
});
