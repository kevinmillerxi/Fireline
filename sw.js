const cacheName = 'fireline-shell-v13';
const shell = [
  './','./index.html','./style.css?v=13','./app.mjs?v=13','./field-guide.mjs','./geometry.mjs','./sample.mjs','./icons.mjs',
  './crew.mjs','./crew-config.mjs','./data.mjs','./data.mjs?v=13','./offline.mjs','./manifest.webmanifest','./icon-192.png','./icon-512.png',
  './vendor/leaflet.js','./vendor/leaflet.css','./vendor/polygon-clipping.js','./vendor/fflate.js'
];
const shellURLs = new Set(shell.map(path => new URL(path,self.registration.scope).href));

self.addEventListener('install',event => {
  event.waitUntil(caches.open(cacheName).then(cache => cache.addAll(shell.map(path => new Request(new URL(path,self.registration.scope),{cache:'reload'})))).then(() => self.skipWaiting()));
});
self.addEventListener('activate',event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key.startsWith('fireline-shell-') && key !== cacheName)
    .map(key => caches.delete(key)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch',event => {
  const request = event.request;
  if (request.method !== 'GET') return;
  if (request.mode === 'navigate' && request.url.startsWith(self.registration.scope)) {
    event.respondWith(fetch(request,{cache:'reload'}).catch(() => caches.open(cacheName).then(cache => cache.match('./index.html'))));
  } else if (shellURLs.has(request.url)) {
    event.respondWith(caches.open(cacheName).then(cache => cache.match(request)).then(response => response ?? fetch(request)));
  }
});
