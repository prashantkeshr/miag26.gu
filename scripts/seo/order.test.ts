import { test } from 'node:test'
import assert from 'node:assert/strict'
import { listedFirst } from './order.ts'
import { entry } from '../../src/seo/fixtures.ts'

test('listedFirst puts titles ranked high in a list ahead of more-voted unlisted ones', () => {
  const a = entry('MOV-1', { popularity: 900 }), b = entry('MOV-2', { popularity: 50 }), c = entry('MOV-3', { popularity: 500 }), d = entry('MOV-4', { popularity: 10 })
  const best = new Map([['MOV-2', 3], ['MOV-4', 40], ['MOV-3', 80]])
  assert.deepEqual(listedFirst([a, b, c, d], best, 30).map((e) => e.id), ['MOV-2', 'MOV-1', 'MOV-3', 'MOV-4'])
})
