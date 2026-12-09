import { test } from 'node:test'
import assert from 'node:assert/strict'
import { detectMarket, startingMarket } from './detectRegion.ts'

test('reads the country from the device time zone', () => {
  assert.equal(detectMarket('Asia/Kolkata', ['en-US']), 'IN')
  assert.equal(detectMarket('Asia/Calcutta', []), 'IN')
  assert.equal(detectMarket('Asia/Seoul', ['en']), 'KR')
  assert.equal(detectMarket('Asia/Tokyo', ['en']), 'JP')
  assert.equal(detectMarket('Europe/London', ['en']), 'GB')
  assert.equal(detectMarket('Australia/Sydney', ['en']), 'AU')
  assert.equal(detectMarket('Australia/Perth', ['en']), 'AU')
  assert.equal(detectMarket('America/Los_Angeles', ['en']), 'US')
  assert.equal(detectMarket('America/Indiana/Indianapolis', ['en']), 'US')
  assert.equal(detectMarket('Pacific/Honolulu', ['en']), 'US')
})

test('does not take every American time zone for the US', () => {
  assert.equal(detectMarket('America/Toronto', ['en-CA']), undefined)
  assert.equal(detectMarket('America/Sao_Paulo', ['pt-BR']), undefined)
})

test('falls back to the browser languages when the time zone says nothing', () => {
  assert.equal(detectMarket('Asia/Dubai', ['en-IN', 'en']), 'IN')
  assert.equal(detectMarket('Europe/Berlin', ['de-DE', 'ko-KR']), 'KR')
  assert.equal(detectMarket(undefined, ['ja']), 'JP')
  assert.equal(detectMarket('UTC', ['hi']), 'IN')
  assert.equal(detectMarket('UTC', ['ta-LK']), undefined)  // Tamil in Sri Lanka isn't India
  assert.equal(detectMarket('Asia/Dubai', ['en', 'ar-AE']), undefined)
})

test('a country the reader picked always wins over detection', () => {
  const device = { timeZone: 'Asia/Seoul', languages: ['ko-KR'] }
  assert.equal(startingMarket({ market: 'GB', marketPicked: true }, device), 'GB')
  assert.equal(startingMarket({ market: 'IN', marketPicked: true }, device), 'IN')
})

test('a first visit uses the device, then the global mode when nothing matches', () => {
  assert.equal(startingMarket(null, { timeZone: 'Asia/Seoul', languages: [] }), 'KR')
  assert.equal(startingMarket(null, { timeZone: 'Europe/Paris', languages: ['fr-FR'] }), 'GLOBAL')
  assert.equal(startingMarket({ market: 'GLOBAL', marketPicked: true }, { timeZone: 'Asia/Seoul', languages: [] }), 'GLOBAL')
  assert.equal(startingMarket({ market: 'IN' }, { timeZone: 'Europe/Paris', languages: ['fr'] }), 'GLOBAL')
})

test('a country saved before detection existed is kept unless it is the old default', () => {
  const device = { timeZone: 'America/Chicago', languages: ['en-US'] }
  assert.equal(startingMarket({ market: 'JP' }, device), 'JP')   // someone switched to Japan by hand
  assert.equal(startingMarket({ market: 'IN' }, device), 'US')   // India was only ever the default
})
