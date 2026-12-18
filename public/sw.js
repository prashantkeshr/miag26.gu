// Keeps the site's data and code on the reader's device, so repeat visits and slow links are fast.
//  - Data files (data.movi.guru, or /data in development): from the device once fetched. The cache is
//    named after the data build (manifest.json generatedAt) and emptied when a new build is published.
//  - manifest.json: always from the network when possible; it is how a new data build is noticed.
//  - Hashed code and fonts (/assets/…): from the device; a new deploy uses new file names.
//  - Pages and everything else: straight from the network, never stale.
const DATA_HOSTS = ['data.movi.guru']
const ASSETS = 'movi-assets-v1'
const DATA_PREFIX = 'movi-data-'

/** How a request is handled: 'manifest', 'data', 'asset' or 'network' */
function route(url, origin) {
  const u = new URL(url)
  const isData = DATA_HOSTS.includes(u.host) || (u.origin === origin && u.pathname.startsWith('/data/'))
  if (isData) return u.pathname.endsWith('/manifest.json') ? 'manifest' : 'data'
  if (u.origin === origin && u.pathname.startsWith('/assets/')) return 'asset'
  return 'network'
}

/** The data cache in use: the newest one, or a fresh one before the first manifest arrives */
async function dataCacheName() {
  const names = (await caches.keys()).filter((n) => n.startsWith(DATA_PREFIX))
  return names.at(-1) ?? `${DATA_PREFIX}first`
}

async function fromCache(cacheName, request) {
  const cache = await caches.open(cacheName)
  const hit = await cache.match(request)
  if (hit) return hit
  const res = await fetch(request)
  if (res.ok) cache.put(request, res.clone())
  return res
}

/** Fetch the manifest; on a new data build, start a new data cache and drop the old ones */
async function manifest(request) {
  try {
    const res = await fetch(request, { cache: 'no-cache' })
    if (res.ok) {
      const { generatedAt } = await res.clone().json()
      const name = `${DATA_PREFIX}${generatedAt}`
      const old = (await caches.keys()).filter((n) => n.startsWith(DATA_PREFIX) && n !== name)
      const fresh = await caches.open(name)
      // Files fetched before the first manifest arrived are from this build too: keep them
      if (old.includes(`${DATA_PREFIX}first`)) {
        const first = await caches.open(`${DATA_PREFIX}first`)
        for (const req of await first.keys()) {
          const res = await first.match(req)
          if (res) await fresh.put(req, res)
        }
      }
      await Promise.all(old.map((n) => caches.delete(n)))
    }
    return res
  } catch (e) {
    // Offline: the data on the device is still usable
    const hit = await caches.match(request)
    if (hit) return hit
    throw e
  }
}

/** Where the manifest of a data file's site lives: data.movi.guru/manifest.json, or /data/manifest.json in development */
function manifestUrl(dataUrl) {
  const u = new URL(dataUrl)
  return DATA_HOSTS.includes(u.host) ? `${u.origin}/manifest.json` : `${u.origin}/data/manifest.json`
}

const CHECK_EVERY = 10 * 60 * 1000
let lastCheck = 0

/** At most every CHECK_EVERY, ask for the manifest in the background: a new data build replaces the data cache */
function checkVersion(dataUrl) {
  if (Date.now() - lastCheck < CHECK_EVERY) return Promise.resolve()
  lastCheck = Date.now()
  return manifest(new Request(manifestUrl(dataUrl))).catch(() => {})
}

if (typeof self !== 'undefined' && self.addEventListener) {
  self.addEventListener('install', () => self.skipWaiting())
  self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()))
  self.addEventListener('fetch', (e) => {
    if (e.request.method !== 'GET') return
    const kind = route(e.request.url, self.location.origin)
    if (kind === 'manifest') e.respondWith(manifest(e.request))
    else if (kind === 'data') {
      e.respondWith(dataCacheName().then((n) => fromCache(n, e.request)))
      e.waitUntil(checkVersion(e.request.url))
    }
    else if (kind === 'asset') e.respondWith(fromCache(ASSETS, e.request))
  })
}
