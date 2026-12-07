import { test } from 'node:test'
import assert from 'node:assert/strict'
import { llmsTxt, securityTxt, robotsAllowsEveryone } from './crawl.ts'
import { LEGAL_PAGES } from '../../src/seo/legal.ts'
import type { Hub } from '../../src/seo/hubs.ts'

const hub = (path: string, h1: string): Hub => ({ path, h1, intro: '', filter: { kind: 'movie' }, related: [] })
const hubs = [hub('/language/telugu', 'Best Telugu movies'), hub('/hindi-dubbed', 'Best Hindi dubbed movies'), hub('/streaming/netflix-india', 'Best movies on Netflix India'), hub('/genre/action', 'Best action movies')]
const txt = llmsTxt({ dataDate: '7 December 2026', hubs, counts: { films: 50000, series: 9785 }, pages: { films: '9,000', series: '4,000', people: '3,000', hubs: '843' } })

test('llms.txt opens with the site name and a summary', () => {
  assert.match(txt, /^# MOVI\.GURU\n\n> /)
  assert.ok(txt.includes('7 December 2026'))
})

test('llms.txt lists key pages, URL patterns, data and policies as absolute links', () => {
  for (const h of ['## Key pages', '## URL patterns', '## Data', '## Policies']) assert.ok(txt.includes(h), h)
  for (const u of ['https://movi.guru/language/telugu', 'https://movi.guru/hindi-dubbed', 'https://movi.guru/streaming/netflix-india', 'https://movi.guru/top', 'https://movi.guru/data/manifest.json', 'https://movi.guru/developers'])
    assert.ok(txt.includes(`(${u})`), u)
  for (const p of LEGAL_PAGES) assert.ok(txt.includes(`(https://movi.guru${p.path})`), p.path)
})

test('security.txt has the required fields', () => {
  const s = securityTxt('2027-12-07T00:00:00Z')
  assert.match(s, /^Contact: mailto:contact@dhurta\.org$/m)
  assert.match(s, /^Expires: 2027-12-07T00:00:00Z$/m)
  assert.match(s, /^Canonical: https:\/\/movi\.guru\/\.well-known\/security\.txt$/m)
  assert.match(s, /^Policy: https:\/\/movi\.guru\/corrections$/m)
  assert.match(s, /^Preferred-Languages: en$/m)
})

test('public/robots.txt allows every crawler, AI assistants included, and names the sitemap', () => {
  assert.equal(robotsAllowsEveryone(), true)
})
