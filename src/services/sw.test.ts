// The service worker (public/sw.js) is a plain script; its routing rule is checked here by running it without `self`
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'

const ctx: { URL: typeof URL; route?: (url: string, origin: string) => string; manifestUrl?: (url: string) => string } = { URL }
runInNewContext(readFileSync(new URL('../../public/sw.js', import.meta.url), 'utf8'), ctx)
const route = (url: string) => ctx.route!(url, 'https://movi.guru')

test('data files are kept on the device, the manifest is checked each time', () => {
  assert.equal(route('https://data.movi.guru/content/003056.json'), 'data')
  assert.equal(route('https://data.movi.guru/search/core.json'), 'data')
  assert.equal(route('https://data.movi.guru/manifest.json'), 'manifest')
  assert.equal(ctx.route!('http://localhost:5173/data/search/core.json', 'http://localhost:5173'), 'data')
})

test('hashed code is kept, pages and other sites always come from the network', () => {
  assert.equal(route('https://movi.guru/assets/index-abc123.js'), 'asset')
  assert.equal(route('https://movi.guru/movie/MOV-00726588'), 'network')
  assert.equal(route('https://movi.guru/'), 'network')
  assert.equal(route('https://image.tmdb.org/t/p/w500/x.jpg'), 'network')
  assert.equal(route('https://movi.guru/sitemap.xml'), 'network')
})

test('a data file leads to the manifest of its own site', () => {
  assert.equal(ctx.manifestUrl!('https://data.movi.guru/content/003056.json'), 'https://data.movi.guru/manifest.json')
  assert.equal(ctx.manifestUrl!('http://localhost:5173/data/search/core.json'), 'http://localhost:5173/data/manifest.json')
})
