/* Service worker of Labelwerk. The two placeholders are filled in at build time (vite.config.ts). */
const VERSION = '__VERSION__'
const PRECACHE = '__PRECACHE__'
const SHELL_CACHE = `ptouch-shell-${VERSION}`
const RUNTIME_CACHE = 'ptouch-runtime'

// Never cached: live data from the server (Home Assistant, printer)
const LIVE = /\/(api\/|mcp$|print$|status$|devices$|health$|printer-settings$)/

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(SHELL_CACHE)
      .then(cache => cache.addAll(PRECACHE))
      .then(() => self.skipWaiting()),
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then(names => Promise.all(names
        .filter(name => name.startsWith('ptouch-shell-') && name !== SHELL_CACHE)
        .map(name => caches.delete(name))))
      .then(() => self.clients.claim()),
  )
})

self.addEventListener('fetch', (event) => {
  const { request } = event
  const url = new URL(request.url)
  if (request.method !== 'GET' || url.origin !== self.location.origin) return
  const path = url.href.slice(self.registration.scope.length - 1)
  if (LIVE.test(path)) return

  event.respondWith((async () => {
    // The app itself: always from the cache — a new version is fetched in the
    // background and used from the next start
    const cached = await caches.match(request, { ignoreSearch: request.mode === 'navigate' })
    if (cached) return cached
    if (request.mode === 'navigate') {
      const shell = await caches.match(new URL('index.html', self.registration.scope).href)
      if (shell) return shell
    }
    // Everything else (fonts, pictures): fetch once, then keep
    const response = await fetch(request)
    if (response.ok && response.type === 'basic') {
      const copy = response.clone()
      event.waitUntil(caches.open(RUNTIME_CACHE).then(cache => cache.put(request, copy)))
    }
    return response
  })())
})
