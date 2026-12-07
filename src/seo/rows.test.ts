import { test } from 'node:test'
import assert from 'node:assert/strict'
import { filmRows, seriesRows, streamingIds, serviceName } from './rows.ts'

test('filmRows expands compact search rows', () => {
  const [e] = filmRows({ posterPrefix: 'https://image.tmdb.org/t/p/w500', genres: ['Action', 'Drama'],
    rows: [[726588, 'RRR', 2022, '/p.jpg', 0b11, 7.8, 227631, 'te', 'IN', 'ta kn ml hi']] })
  assert.equal(e.id, 'MOV-00726588')
  assert.deepEqual(e.genres, ['Action', 'Drama'])
  assert.equal(e.posterPath, 'https://image.tmdb.org/t/p/w500/p.jpg')
  assert.deepEqual(e.versions, ['ta', 'kn', 'ml', 'hi'])
  assert.equal(e.popularity, 227631)
})

test('seriesRows expands TV rows', () => {
  const [s] = seriesRows({ posterPrefix: 'P', genres: ['Crime'],
    rows: [[1396, 'Breaking Bad', 2008, '/b.jpg', 1, 9.5, 2700000, 'en', 'US', 2013, 5, 0, '', 'hi']] })
  assert.equal(s.id, 'TV-1396')
  assert.equal(s.contentType, 'tv_series')
  assert.equal(s.endYear, 2013)
  assert.equal(s.mini, false)
  assert.deepEqual(s.versions, ['hi'])
})

test('ad-supported plans merge into their service; free services keep their name', () => {
  assert.equal(serviceName('Netflix Standard with Ads'), 'Netflix')
  assert.equal(serviceName('Amazon Prime Video with Ads'), 'Amazon Prime Video')
  assert.equal(serviceName('Amazon Prime Video Free with Ads'), 'Amazon Prime Video Free with Ads')
  const ids = streamingIds({ Netflix: [1, 2], 'Netflix Standard with Ads': [2, 3], Tiny: [9] }, false)
  assert.deepEqual(Object.keys(ids), ['Netflix', 'Tiny'])
  assert.deepEqual(ids.Netflix, ['MOV-00000001', 'MOV-00000002', 'MOV-00000003'])
  assert.deepEqual(streamingIds({ AMC: [1396] }, true).AMC, ['TV-1396'])
})
