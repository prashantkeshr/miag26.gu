import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Budget } from './budget.ts'

test('Budget fits what is left and nothing more', () => {
  const b = new Budget(100, 90)
  assert.equal(b.fits(5), true)
  assert.equal(b.fits(10), true)
  assert.equal(b.fits(11), false)
})

test('Budget counts what was added, per group', () => {
  const b = new Budget(1_000_000, 0)
  b.add('films', 400_000)
  b.add('films', 100_000)
  b.add('hubs', 50_000)
  assert.equal(b.fits(450_001), false)
  assert.equal(b.fits(450_000), true)
  assert.match(b.report(), /films: 2 pages, 0\.5 MB/)
  assert.match(b.report(), /hubs: 1 page, 0\.05 MB/)
})
