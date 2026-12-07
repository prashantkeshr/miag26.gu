import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { writeSitemaps } from './sitemaps.ts'

test('writeSitemaps splits at 50,000 URLs and indexes every file', () => {
  const dir = mkdtempSync(join(tmpdir(), 'sitemaps-'))
  try {
    const films = Array.from({ length: 120_000 }, (_, i) => `/movie/MOV-${String(i).padStart(8, '0')}`)
    const files = writeSitemaps(dir, { pages: ['/', '/privacy'], films }, '2026-12-07')
    assert.deepEqual(files, ['sitemap-pages.xml', 'sitemap-films-1.xml', 'sitemap-films-2.xml', 'sitemap-films-3.xml'])
    const index = readFileSync(join(dir, 'sitemap.xml'), 'utf8')
    for (const f of files) assert.ok(index.includes(`<loc>https://movi.guru/${f}</loc>`), f)
    const part3 = readFileSync(join(dir, 'sitemap-films-3.xml'), 'utf8')
    assert.equal((part3.match(/<url>/g) ?? []).length, 20_000)
    assert.ok(readFileSync(join(dir, 'sitemap-pages.xml'), 'utf8').includes('<url><loc>https://movi.guru/privacy</loc><lastmod>2026-12-07</lastmod></url>'))
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('writeSitemaps skips empty groups', () => {
  const dir = mkdtempSync(join(tmpdir(), 'sitemaps-'))
  try {
    assert.deepEqual(writeSitemaps(dir, { pages: ['/'], people: [] }, '2026-12-07'), ['sitemap-pages.xml'])
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})
