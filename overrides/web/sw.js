const CACHE = 'canto-iphone-v7-expression-assistant';
const FILES = [
  './', './index.html', './app.js', './theme.css', './pwa.js', './personal-store.js', './notebook.js', './assistant-core.js', './assistant-ui.js', './phrases.json', './manifest.webmanifest',
  './assets/icon-180.png', './assets/icon-192.png', './assets/icon-512.png',
  './assets/asuka-banner-v3.png', './assets/eva-badges-2026.png',
  ...Array.from({length:127}, (_,i)=>`./audio/${i}.m4a`)
];
self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(FILES.map(url => new Request(url, {cache:'reload'})))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) {
      if (key.startsWith('canto-iphone-') && key !== CACHE) await caches.delete(key);
    }
    await self.clients.claim();
  })());
});
// Safari requests audio as byte ranges, including while offline.
async function withRange(request, response) {
  const range = request.headers.get('range');
  if (!range) return response;
  const match = /^bytes=(\d*)-(\d*)$/.exec(range);
  if (!match || (!match[1] && !match[2])) return response;
  const buffer = await response.arrayBuffer();
  const size = buffer.byteLength;
  let start = match[1] ? Number(match[1]) : Math.max(0, size - Number(match[2]));
  let end = match[1] && match[2] ? Number(match[2]) : size - 1;
  end = Math.min(end, size - 1);
  if (start >= size || start > end) {
    return new Response(null, {status:416, headers:{'Content-Range':`bytes */${size}`}});
  }
  const headers = new Headers(response.headers);
  headers.delete('Content-Encoding');
  headers.set('Content-Type', response.headers.get('Content-Type') || 'audio/mp4');
  headers.set('Content-Range', `bytes ${start}-${end}/${size}`);
  headers.set('Content-Length', String(end - start + 1));
  headers.set('Accept-Ranges', 'bytes');
  return new Response(buffer.slice(start,end+1), {status:206, headers});
}
self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  const scope = new URL(self.registration.scope);
  if (url.origin !== scope.origin || !url.pathname.startsWith(scope.pathname)) return;
  // Do not intercept hosting infrastructure or external resources.
  const relative = './' + url.pathname.slice(scope.pathname.length);
  if (!FILES.includes(relative) && event.request.mode !== 'navigate') return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const cached = await cache.match(event.request.url, {ignoreSearch:true});
    if (cached) return withRange(event.request,cached);
    try { return await fetch(event.request); }
    catch (error) {
      if (event.request.mode === 'navigate') return await cache.match('./') || Response.error();
      return Response.error();
    }
  })());
});
self.addEventListener('message', event => {
  if (event.data?.type !== 'OFFLINE_STATUS') return;
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    const complete = (await Promise.all(FILES.map(file => cache.match(file)))).every(Boolean);
    event.ports[0]?.postMessage({ready:complete,phrases:127});
  })());
});
