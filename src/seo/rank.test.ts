import { test } from 'node:test'
import assert from 'node:assert/strict'
import { weightedScore, meanRating, relatedFrom } from './rank.ts'
import type { SearchIndexEntry } from '../types/index.ts'

test('weightedScore pulls a title with no votes to the mean', () => {
  assert.equal(weightedScore(8, 0, 6.5), 6.5)
})

test('weightedScore keeps a heavily voted title at its own rating', () => {
  assert.equal(Number(weightedScore(9, 1e9, 6.5).toFixed(3)), 9)
})

test('meanRating averages ratings, counting missing ones as 0', () => {
  assert.equal(meanRating([{ rating: 8 }, { rating: 6 }, {}]), 14 / 3)
  assert.equal(meanRating([]), 0)
})

const entry = (id: string, genres: string[], year: number, rating = 7, popularity = 1000): SearchIndexEntry =>
  ({ id, title: id, year, genres, rating, popularity, posterPath: `/p/${id}.jpg` }) as unknown as SearchIndexEntry

test('relatedFrom skips the film itself and films with no shared genre', () => {
  const pool = [entry('A', ['Action'], 2020), entry('B', ['Action', 'Drama'], 2019), entry('C', ['Romance'], 2020)]
  const out = relatedFrom(pool, { id: 'A', genres: ['Action'], year: 2020 })
  assert.deepEqual(out.map((e) => e.id), ['B'])
})
