import { test } from 'node:test'
import assert from 'node:assert/strict'
import { addToSpotlight, pickSpotlight } from './spotlight.ts'
import type { SearchIndexEntry } from '../types/index.ts'

const film = (id: string, year: number, votes: number, language = 'en', rating = 7): SearchIndexEntry =>
  ({ id, title: id, year, rating, popularity: votes, language, contentType: 'movie' } as SearchIndexEntry)

const telugu = (e: SearchIndexEntry) => e.language === 'te'
/** A fixed sequence, so a test can replay the same "random" draw */
const seq = (...xs: number[]) => { let i = 0; return () => xs[i++ % xs.length] }

const catalogue = [
  ...Array.from({ length: 30 }, (_, i) => film(`te${i}`, 2026 - (i % 3), 5000 + i * 100, 'te')),
  ...Array.from({ length: 30 }, (_, i) => film(`en${i}`, 2026, 900_000 - i, 'en')),
  film('old-te', 2010, 1_000_000, 'te'),
]

test('picks only the region\'s own titles when it has enough recent hits', () => {
  const picks = pickSpotlight(catalogue, { n: 6, isLocal: telugu })
  assert.equal(picks.length, 6)
  assert.ok(picks.every(telugu))
})

test('leaves out titles older than the last three years, however popular', () => {
  for (let s = 0; s < 20; s++) {
    const picks = pickSpotlight(catalogue, { n: 6, isLocal: telugu, random: seq(s / 20, 0.37, 0.91) })
    assert.ok(!picks.some((p) => p.id === 'old-te'))
  }
})

test('tops up with the most popular recent titles when the region has too few', () => {
  const few = [film('te-a', 2026, 3000, 'te'), film('te-b', 2025, 2500, 'te'), ...catalogue.filter((e) => e.language === 'en')]
  const picks = pickSpotlight(few, { n: 6, isLocal: telugu })
  assert.equal(picks.length, 6)
  assert.ok(picks.some((p) => p.id === 'te-a') && picks.some((p) => p.id === 'te-b'))
})

test('a different draw gives a different hero; the same draw gives the same one', () => {
  const a = pickSpotlight(catalogue, { n: 6, isLocal: telugu, random: seq(0.1, 0.8, 0.3) })
  const b = pickSpotlight(catalogue, { n: 6, isLocal: telugu, random: seq(0.9, 0.2, 0.6) })
  const a2 = pickSpotlight(catalogue, { n: 6, isLocal: telugu, random: seq(0.1, 0.8, 0.3) })
  assert.notDeepEqual(a.map((e) => e.id), b.map((e) => e.id))
  assert.deepEqual(a.map((e) => e.id), a2.map((e) => e.id))
})

test('never repeats a title and copes with an empty catalogue', () => {
  const picks = pickSpotlight(catalogue, { n: 10, isLocal: telugu })
  assert.equal(new Set(picks.map((p) => p.id)).size, picks.length)
  assert.deepEqual(pickSpotlight([], { n: 6, isLocal: telugu }), [])
})

test('skips poorly rated and barely voted titles', () => {
  const weak = [film('te-bad', 2026, 90_000, 'te', 4.1), film('te-tiny', 2026, 40, 'te', 9.1), ...catalogue]
  for (let s = 0; s < 20; s++) {
    const ids = pickSpotlight(weak, { n: 6, isLocal: telugu, random: seq(s / 20, 0.5) }).map((p) => p.id)
    assert.ok(!ids.includes('te-bad') && !ids.includes('te-tiny'))
  }
})

test('the hero takes films as they arrive: backdrop needed, no repeats, at most six', () => {
  const f = (id: string, backdrop = true) => ({ id, backdropPath: backdrop ? `/${id}.jpg` : null })
  let shown: { id: string; backdropPath: string | null }[] = []
  shown = addToSpotlight(shown, f('a'))
  shown = addToSpotlight(shown, f('b', false))
  shown = addToSpotlight(shown, f('a'))
  assert.deepEqual(shown.map((x) => x.id), ['a'])
  for (const id of ['c', 'd', 'e', 'g', 'h', 'i']) shown = addToSpotlight(shown, f(id))
  assert.deepEqual(shown.map((x) => x.id), ['a', 'c', 'd', 'e', 'g', 'h'])
})
