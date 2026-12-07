import { test } from 'node:test'
import assert from 'node:assert/strict'
import { esc, clip, languageName, countryName, genreLabel, formatMoney, formatVotes, isoDuration, slugify } from './text.ts'

test('esc escapes the HTML-breaking characters', () => {
  assert.equal(esc('<a href="x">&</a>'), '&lt;a href=&quot;x&quot;&gt;&amp;&lt;/a&gt;')
})

test('clip cuts long text on a word and marks the cut', () => {
  const out = clip('a '.repeat(100), 20)
  assert.ok(out.length <= 20)
  assert.ok(out.endsWith('…'))
  assert.equal(clip('short', 20), 'short')
})

test('languageName covers Indian languages and Cantonese', () => {
  assert.equal(languageName('te'), 'Telugu')
  assert.equal(languageName('yue'), 'Cantonese')
})

test('countryName and genreLabel', () => {
  assert.equal(countryName('IN'), 'India')
  assert.equal(countryName('US'), 'USA')
  assert.equal(genreLabel('Sci-Fi'), 'Science fiction')
})

test('formatMoney and formatVotes', () => {
  assert.equal(formatMoney(69_000_000), '$69 million')
  assert.equal(formatVotes(228_000), '228K')
  assert.equal(formatVotes(1_200_000), '1.2M')
})

test('isoDuration gives ISO 8601 durations', () => {
  assert.equal(isoDuration(187), 'PT3H7M')
  assert.equal(isoDuration(60), 'PT1H')
  assert.equal(isoDuration(undefined), undefined)
})

test('slugify makes stable URL-safe slugs from provider names', () => {
  assert.equal(slugify('Disney+ Hotstar'), 'disney-plus-hotstar')
  assert.equal(slugify('ZEE5'), 'zee5')
  assert.equal(slugify('Apple TV+'), 'apple-tv-plus')
  assert.equal(slugify('  Amazon Prime Video  '), 'amazon-prime-video')
})
