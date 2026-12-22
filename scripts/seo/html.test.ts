import { test } from 'node:test'
import assert from 'node:assert/strict'
import { apiBody, renderPage, filmBody, seriesBody, personBody, hubBody, legalBody, type BodyContext } from './html.ts'
import { API_EXAMPLES, API_GROUPS, API_RULES, API_URL } from '../../src/seo/api.ts'
import { bare, rrr, breakingBad, person, entry } from '../../src/seo/fixtures.ts'
import { filmSections } from '../../src/seo/facts.ts'
import { LEGAL_PAGES } from '../../src/seo/legal.ts'
import type { Hub } from '../../src/seo/hubs.ts'

const SHELL = `<!doctype html>
<html lang="en"><head>
<title>MOVI.GURU</title>
<meta name="description" content="old" />
<meta property="og:title" content="MOVI.GURU" />
<meta property="og:description" content="old" />
<meta property="og:image" content="https://image.tmdb.org/t/p/w1280/x.jpg" />
</head><body><div id="root"></div><script type="module" src="/assets/index.js"></script></body></html>`

const ctx: BodyContext = { hubPaths: new Set(['/language/telugu', '/genre/action']), related: [entry('MOV-00000002', { title: 'Baahubali 2' })] }
const evil = 'A <b>"Q"</b> & </script>'

const ldOf = (html: string) => {
  const m = html.match(/<script type="application\/ld\+json" id="movi-ld-json">([\s\S]*?)<\/script>/)
  assert.ok(m, 'JSON-LD script present')
  return m[1]
}
const count = (html: string, re: RegExp) => (html.match(re) ?? []).length
const page = (over: Partial<Parameters<typeof renderPage>[1]> = {}) => renderPage(SHELL, {
  path: '/movie/MOV-1', title: evil, description: evil, jsonLd: [{ '@type': 'Movie', name: evil }], body: '<main><h1>x</h1></main>', handoff: 'page', ...over,
})

test('renderPage writes exactly one escaped <title>', () => {
  const html = page()
  assert.equal(count(html, /<title>/g), 1)
  assert.ok(html.includes('<title>A &lt;b&gt;&quot;Q&quot;&lt;/b&gt; &amp; &lt;/script&gt;</title>'))
})

test('renderPage keeps a </script> in the data from closing the JSON-LD script', () => {
  const raw = ldOf(page())
  assert.doesNotMatch(raw, /<\/script/i)
  assert.deepEqual(JSON.parse(raw), [{ '@type': 'Movie', name: evil }])
})

test('renderPage marks the root for the handoff and keeps the app script', () => {
  const html = page({ handoff: 'app' })
  assert.ok(html.includes('<div id="root" data-static="app"><main><h1>x</h1></main></div>'))
  assert.ok(html.includes('<script type="module" src="/assets/index.js"></script>'))
  // static styles ship in the app's CSS bundle (cached once), not inlined into every page
  assert.equal(count(html, /<style/g), 0)
})

test('renderPage sets canonical, og:url and indexable robots for movi.guru', () => {
  const html = page({ path: '/language/telugu' })
  assert.ok(html.includes('<link rel="canonical" href="https://movi.guru/language/telugu" />'))
  assert.ok(html.includes('<meta property="og:url" content="https://movi.guru/language/telugu" />'))
  assert.ok(html.includes('<meta name="robots" content="index, follow, max-image-preview:large" />'))
  assert.equal(count(html, /name="description"/g), 1)
})

test('the home page canonical matches the sitemap address, with the slash', () => {
  const html = page({ path: '/' })
  assert.ok(html.includes('<link rel="canonical" href="https://movi.guru/" />'))
  assert.ok(html.includes('<meta property="og:url" content="https://movi.guru/" />'))
})

test('filmBody of a bare film has one h1 and no empty values', () => {
  const html = filmBody(bare, { hubPaths: new Set(), related: [] })
  assert.equal(count(html, /<h1[\s>]/g), 1)
  assert.doesNotMatch(html, /undefined|null|NaN/)
})

test('filmBody answers the same questions as the app, in the same order', () => {
  const html = filmBody(rrr, ctx)
  const h2 = [...html.matchAll(/<h2[^>]*>([^<]*)<\/h2>/g)].map((m) => m[1])
  const asked = filmSections(rrr, 'IN').map((s) => s.heading)
  // the app page's order: cast, where to watch, languages, money, release, similar
  const appOrder = ['cast', 'watch', 'languages', 'money', 'release', 'similar'].map((id) => filmSections(rrr, 'IN').find((s) => s.id === id)!.heading)
  assert.deepEqual(h2.filter((h) => asked.includes(h)), appOrder)
  assert.ok(html.includes('Yes. RRR was released in India in Telugu (original), Hindi, Tamil, Kannada and Malayalam.'))
  assert.ok(html.includes('href="/language/telugu"'))
  assert.ok(html.includes('href="/movie/MOV-00000002"'))
})

test('static pages link the policies in the footer', () => {
  const html = filmBody(rrr, ctx)
  for (const p of LEGAL_PAGES) assert.ok(html.includes(`href="${p.path}"`), p.path)
})

test('seriesBody and personBody have one h1 and no empty values', () => {
  for (const html of [seriesBody(breakingBad, ctx), personBody(person, { knownFor: [entry('MOV-00000002', { title: 'Baahubali 2', year: 2017 })], credits: [] })]) {
    assert.equal(count(html, /<h1[\s>]/g), 1)
    assert.doesNotMatch(html, /undefined|NaN/)
  }
})

test('hubBody ranks its entries and links the related lists', () => {
  const hub: Hub = { path: '/language/telugu', h1: 'Best Telugu movies', intro: 'The 2 highest-rated Telugu films.', filter: { kind: 'movie', language: 'te' }, related: [] }
  const html = hubBody(hub, [entry('MOV-00000002', { title: 'Baahubali 2', year: 2017, rating: 8.2 }), entry('TV-1396', { title: 'Breaking Bad' })], [{ ...hub, path: '/genre/action/telugu', h1: 'Best Telugu action movies' }])
  assert.equal(count(html, /<h1[\s>]/g), 1)
  assert.match(html, /<ol[^>]*>[\s\S]*Baahubali 2[\s\S]*Breaking Bad[\s\S]*<\/ol>/)
  assert.ok(html.includes('href="/tv/1396"'))
  assert.ok(html.includes('href="/genre/action/telugu"'))
})

test('legalBody renders every section heading', () => {
  const p = LEGAL_PAGES[0]
  const html = legalBody(p)
  for (const s of p.sections) assert.ok(html.includes(s.heading.replace(/&/g, '&amp;')), s.heading)
})

test('renderPage keeps $ patterns in titles and JSON-LD literally', () => {
  const title = "Who the #$&% Is Jackson Pollock? $' $` $$"
  const html = page({ title, description: title, jsonLd: [{ name: title }] })
  assert.equal(count(html, /<title>/g), 1)
  assert.ok(html.includes("<title>Who the #$&amp;% Is Jackson Pollock? $' $` $$</title>"))
  assert.deepEqual(JSON.parse(ldOf(html)), [{ name: title }])
  assert.equal(count(html, /<\/head>/g), 1)
})

test('the API guide is complete without JavaScript', () => {
  const html = apiBody()
  assert.match(html, /<h1>Film and TV data API<\/h1>/)
  for (const e of API_GROUPS.flatMap((g) => g.endpoints)) assert.ok(html.includes(`href="${API_URL}/${e.example}"`), e.example)
  assert.equal(html.match(/<pre/g)?.length, API_EXAMPLES.length + 1, 'every example, and the credit line')
  assert.ok(html.includes('=&gt;') && !html.includes('(f) => f.id'), 'code is escaped')
  for (const r of API_RULES) assert.ok(html.includes(r.slice(0, 40).replace(/'/g, '&#39;')) || html.includes(r.slice(0, 40)), r)
})
