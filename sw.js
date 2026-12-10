// DKDOCS — service worker: permite usar la app sin internet.
// Si cambias archivos, sube la versión para que los navegadores descarguen lo nuevo.
const CACHE = 'dkdocs-v2';
const CORE = [
  './',
  './index.html',
  './css/app.css',
  './manifest.webmanifest',
  './icons/logo.svg',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './js/app.js',
  './js/core.js',
  './js/icons.js',
  './js/tools/convertir-a-pdf.js',
  './js/tools/convertir-desde-pdf.js',
  './js/tools/editar.js',
  './js/tools/inteligente.js',
  './js/tools/optimizar.js',
  './js/tools/organizar.js',
  './js/tools/seguridad.js',
  './js/tools/utilidades.js',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(CORE)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

// Archivos de la app: primero red (para recibir actualizaciones) y si no hay conexión, la copia guardada.
// Librerías pesadas (libs/): primero la copia guardada.
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  const isLib = url.pathname.includes('/libs/');
  const save = (res) => { if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); } return res; };
  if (isLib) {
    e.respondWith(caches.match(e.request).then((hit) => hit || fetch(e.request).then(save)));
  } else {
    e.respondWith(fetch(e.request).then(save).catch(() => caches.match(e.request).then((hit) => hit || caches.match('./index.html'))));
  }
});
