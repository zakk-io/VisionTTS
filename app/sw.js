// VisionTTS – Service Worker
const CACHE = 'visiontts-v1.5.2';

// App shell: everything the UI needs to load offline
const PRECACHE = [
  '/',
  '/index.html',
  '/manifest.json',
  '/app.js',
  '/style.css',
  'icons/icon-192.png',
  'icons/icon-512.png',
  // CDN assets (Vue + Tailwind) — cached on first install so the app
  // works offline even on the CDN builds
  'https://unpkg.com/vue@3/dist/vue.global.prod.js',
  'https://cdn.tailwindcss.com',
  'https://fonts.googleapis.com/css2?family=Lexend:wght@400;700;900&display=swap',
];

self.addEventListener('install', e => {
  e.waitUntil(
    caches.open(CACHE)
      .then(c => c.addAll(PRECACHE))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys =>
        Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  const url = e.request.url;

  // API / TTS / Translation calls — always go to the network, never cache
  if (
    url.includes('/api/') ||
    url.includes('/tts')  ||
    url.includes('ngrok') ||
    url.includes('loca.lt') ||
    url.includes('instatunnel')
  ) {
    return; // fall through to network
  }

  // App shell & CDN assets — cache-first
  e.respondWith(
    caches.match(e.request)
      .then(cached => cached || fetch(e.request).then(response => {
        // Opportunistically cache new requests (e.g. font files)
        if (response.ok) {
          const clone = response.clone();
          caches.open(CACHE).then(c => c.put(e.request, clone));
        }
        return response;
      }))
  );
});