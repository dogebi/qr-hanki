// QR 한끼 웹 앱의 앱 셸과 OCR 리소스를 오프라인에서 제공하는 Service Worker
const CACHE = 'qr-hanki-shell-v1';
const base = new URL('.', self.registration.scope);
const SHELL = ['./', './index.html', './manifest.webmanifest', './icon.svg'].map((path) => new URL(path, base).toString());

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(SHELL)));
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key)))));
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;
  event.respondWith(caches.match(request).then((cached) => cached || fetch(request).then((response) => {
    if (response.ok && /\/(?:assets|tessdata|ocr)\//.test(url.pathname)) {
      const copy = response.clone();
      caches.open(CACHE).then((cache) => cache.put(request, copy));
    }
    return response;
  })));
});
