import { test } from 'node:test'
import assert from 'node:assert/strict'
import { filmMeta, seriesMeta, personMeta, hubMeta, pageMeta } from './meta.ts'
import { rrr, bare, breakingBad, person } from './fixtures.ts'
import type { Content } from '../types/index.ts'

test('film titles lead with the searched facts and fit 65 characters', () => {
  const { title } = filmMeta(rrr)
  assert.ok(title.length <= 65, title)
  assert.ok(title.startsWith('RRR (2022) – Cast'), title)
  assert.ok(title.endsWith(' | MOVI.GURU'))
})

test('a long film title falls back to the plain form', () => {
  const long = { ...rrr, title: 'A Very Long Film Title That Goes On And On For Ever And Ever More' } as Content
  assert.equal(filmMeta(long).title, `${long.title} (2022) | MOVI.GURU`)
})

test('film descriptions fit 155 characters and carry the key facts', () => {
  const { description } = filmMeta(rrr)
  assert.ok(description.length <= 155, description)
  assert.match(description, /Telugu/)
  assert.match(description, /Netflix/)
  assert.doesNotMatch(filmMeta(bare).description, /undefined|null|NaN/)
})

test('series, person, hub and page meta', () => {
  assert.ok(seriesMeta(breakingBad).title.startsWith('Breaking Bad (TV Series 2008–2013)'))
  assert.ok(seriesMeta(breakingBad).title.length <= 65)
  assert.ok(personMeta(person, []).title.startsWith('S.S. Rajamouli'))
  assert.equal(hubMeta({ h1: 'Best Telugu movies', intro: 'The 100 highest-rated Telugu films.' }).title, 'Best Telugu movies | MOVI.GURU')
  assert.equal(pageMeta('Privacy policy', 'How MOVI.GURU handles data.').title, 'Privacy policy | MOVI.GURU')
})

test('a film title promises only what the page has', () => {
  const plain = { ...rrr, cast: [], directors: [], availability: {}, revenue: 0, releaseLanguages: {} } as unknown as Content
  assert.equal(filmMeta(plain).title, 'RRR (2022) | MOVI.GURU')
  const castOnly = { ...plain, cast: rrr.cast } as Content
  assert.equal(filmMeta(castOnly).title, 'RRR (2022) – Cast | MOVI.GURU')
})
