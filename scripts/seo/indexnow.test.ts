import { test } from 'node:test'
import assert from 'node:assert/strict'
import { batches, sitemapUrls, indexNowKey, newUrls } from './indexnow.ts'

test('sitemapUrls reads every <loc> from a sitemap', () => {
  const xml = '<urlset><url><loc>https://movi.guru/</loc></url><url><loc>https://movi.guru/movie/MOV-00726588</loc></url></urlset>'
  assert.deepEqual(sitemapUrls(xml), ['https://movi.guru/', 'https://movi.guru/movie/MOV-00726588'])
})

test('batches splits URLs into IndexNow requests of at most 10,000', () => {
  const urls = Array.from({ length: 25_000 }, (_, i) => `https://movi.guru/movie/${i}`)
  const b = batches(urls, 'k'.repeat(32))
  assert.deepEqual(b.map((x) => x.urlList.length), [10_000, 10_000, 5_000])
  assert.deepEqual({ ...b[0], urlList: [] }, { host: 'movi.guru', key: 'k'.repeat(32), keyLocation: `https://movi.guru/${'k'.repeat(32)}.txt`, urlList: [] })
})

test('the key file in public/ holds its own name', () => {
  assert.match(indexNowKey(), /^[0-9a-f]{32}$/)
})

test('newUrls submits only URLs the live sitemaps did not have', () => {
  assert.deepEqual(newUrls(['https://movi.guru/a', 'https://movi.guru/b'], new Set(['https://movi.guru/a'])), ['https://movi.guru/b'])
})
