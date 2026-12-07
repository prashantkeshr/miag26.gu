import { test } from 'node:test'
import assert from 'node:assert/strict'
import { movieLd, seriesLd, personLd, itemListLd, breadcrumbLd, siteLd } from './jsonld.ts'
import { rrr, bare, breakingBad, person, entry } from './fixtures.ts'

const clean = (o: unknown) => {
  const s = JSON.stringify(o)
  assert.doesNotMatch(s, /aggregateRating|undefined|null|\[\]|""/, s)
}

test('movieLd describes the film without third-party ratings', () => {
  const ld = movieLd(rrr)
  clean(ld)
  assert.equal(ld['@type'], 'Movie')
  assert.equal(ld.url, 'https://movi.guru/movie/MOV-00726588')
  assert.equal(ld.duration, 'PT3H7M')
  assert.equal(ld.datePublished, '2022-03-24')
  assert.equal(ld.contentRating, 'UA')
  assert.deepEqual((ld.director as { name: string }[]).map((d) => d.name), ['S.S. Rajamouli'])
  assert.equal((ld.trailer as { embedUrl: string }).embedUrl, 'https://www.youtube-nocookie.com/embed/NgBoMJy386M')
  assert.ok((ld.sameAs as string[]).includes('https://www.imdb.com/title/tt8178634/'))
})

test('movieLd of a bare record is still a valid Movie', () => {
  const ld = movieLd(bare)
  clean(ld)
  assert.equal(ld['@type'], 'Movie')
  assert.equal(ld.datePublished, '1999')
})

test('seriesLd and personLd', () => {
  const s = seriesLd(breakingBad)
  clean(s)
  assert.equal(s['@type'], 'TVSeries')
  assert.equal(s.numberOfSeasons, 5)
  assert.equal(s.url, 'https://movi.guru/tv/1396')
  const p = personLd(person)
  clean(p)
  assert.equal(p['@type'], 'Person')
  assert.equal(p.birthDate, '1973')
})

test('itemListLd numbers items from 1 with absolute URLs', () => {
  const ld = itemListLd([entry('MOV-1'), entry('MOV-2')], (e) => `/movie/${e.id}`)
  const items = ld.itemListElement as { position: number; url: string }[]
  assert.deepEqual(items.map((i) => i.position), [1, 2])
  assert.equal(items[1].url, 'https://movi.guru/movie/MOV-2')
})

test('breadcrumbLd and siteLd', () => {
  const b = breadcrumbLd([{ name: 'Home', url: '/' }, { name: 'RRR', url: '/movie/MOV-00726588' }])
  assert.equal((b.itemListElement as { item: string }[])[1].item, 'https://movi.guru/movie/MOV-00726588')
  const site = siteLd()
  assert.deepEqual(site.map((x) => x['@type']), ['Organization', 'WebSite'])
  assert.match(JSON.stringify(site), /contact@dhurta\.org/)
})
