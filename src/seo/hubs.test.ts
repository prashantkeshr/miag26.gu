import { test } from 'node:test'
import assert from 'node:assert/strict'
import { buildHubs, hubEntries, hubIds, type StreamingIds } from './hubs.ts'
import { entry } from './fixtures.ts'
import { hubMarket } from './paths.ts'

const telugu = Array.from({ length: 30 }, (_, i) =>
  entry(`MOV-${String(i).padStart(8, '0')}`, { language: 'te', year: 2022, rating: 6 + (i % 10) / 5, popularity: 1000 + i * 500, genres: ['Action'] }))
const bengali = Array.from({ length: 5 }, (_, i) => entry(`MOV-${String(100 + i).padStart(8, '0')}`, { language: 'bn', year: 2022 }))
const dubbed = Array.from({ length: 25 }, (_, i) =>
  entry(`MOV-${String(200 + i).padStart(8, '0')}`, { language: 'en', year: 2010, versions: ['hi'] } as never))
const films = [...telugu, ...bengali, ...dubbed]
const streaming: StreamingIds = {
  IN: { movie: { 'Disney+ Hotstar': telugu.map((e) => e.id), Tiny: [telugu[0].id] }, tv: {} },
}
const hubs = buildHubs({ films, series: [], streaming, currentYear: 2026 })
const paths = new Set(hubs.map((h) => h.path))

test('hubs exist only with at least 20 titles', () => {
  assert.ok(paths.has('/language/telugu'))
  assert.ok(!paths.has('/language/bengali'))
  assert.ok(!paths.has('/streaming/tiny-india'))
})

test('provider names become stable URL-safe slugs', () => {
  assert.ok(paths.has('/streaming/disney-plus-hotstar-india'))
  for (const p of paths) assert.match(p, /^\/[a-z0-9\-/]+$/)
  assert.equal(paths.size, hubs.length, 'no duplicate paths')
})

test('dubbed, genre, year and decade hubs', () => {
  assert.ok(paths.has('/hindi-dubbed'))
  assert.ok(paths.has('/genre/action'))
  assert.ok(paths.has('/genre/action/telugu'))
  assert.ok(paths.has('/year/2022'))
  assert.ok(paths.has('/decade/2020s'))
  const hub = hubs.find((h) => h.path === '/language/telugu')!
  assert.equal(hub.h1, 'Best Telugu movies')
  assert.match(hub.intro, /30/)
  assert.ok(hub.related.every((r) => paths.has(r)))
  assert.ok(hub.related.length <= 8)
})

test('language by year and language by service hubs for Indian languages', () => {
  const year = hubs.find((h) => h.path === '/language/telugu/2022')!
  assert.equal(year.h1, 'Best Telugu movies of 2022')
  assert.equal(hubEntries(year, films).length, 30)
  const svc = hubs.find((h) => h.path === '/streaming/disney-plus-hotstar-india/telugu')!
  assert.equal(svc.h1, 'Best Telugu movies on Disney+ Hotstar India')
  assert.equal(hubEntries(svc, films, hubIds(svc, streaming)).length, 30)
  assert.ok(!paths.has('/language/telugu/2021'), 'no hub without 20 titles')
  const lastYear = buildHubs({ films, series: [], streaming, currentYear: 2023 }).find((h) => h.path === '/language/telugu')!
  assert.ok(lastYear.related.includes('/language/telugu/2022'), 'the language list links its recent years')
})

test('the market of a streaming hub path, with or without a language', () => {
  assert.equal(hubMarket('/streaming/netflix-india'), 'IN')
  assert.equal(hubMarket('/streaming/netflix-india/tamil'), 'IN')
  assert.equal(hubMarket('/tv/streaming/prime-video-uk'), 'GB')
  assert.equal(hubMarket('/language/telugu/2024'), undefined)
})

test('hubEntries ranks by weighted score, at most 100, the same on every call', () => {
  const hub = hubs.find((h) => h.path === '/language/telugu')!
  const a = hubEntries(hub, films)
  const b = hubEntries(hub, [...films].reverse())
  assert.ok(a.length <= 100)
  assert.equal(a.length, 30)
  assert.deepEqual(a.map((e) => e.id), b.map((e) => e.id))
  const hs = hubs.find((h) => h.path === '/streaming/disney-plus-hotstar-india')!
  assert.equal(hubEntries(hs, films, hubIds(hs, streaming)).length, 30)
})

test('every intro states the true number of matching titles', () => {
  for (const h of hubs) {
    const all = hubEntries({ ...h }, films, hubIds(h, streaming))
    const total = Number(h.intro.match(/out of ([\d,]+)/)![1].replace(/,/g, ''))
    assert.ok(total >= 20, h.path)
    assert.equal(Math.min(total, 100), all.length, h.path)
  }
})
