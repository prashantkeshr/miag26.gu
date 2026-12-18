import { test } from 'node:test'
import assert from 'node:assert/strict'
import { filmLead, filmSections, languagesAnswer, moneyAnswer, releaseAnswer, seriesLead, seriesSections, personLead, hubLinks } from './facts.ts'
import { rrr, bare, breakingBad, person, entry } from './fixtures.ts'
import type { Content } from '../types/index.ts'

const NOISE = /undefined|null|NaN|\[\]/

test('filmLead states the facts in one answer-first paragraph', () => {
  assert.equal(filmLead(rrr),
    'RRR is a 2022 Telugu action and drama film directed by S.S. Rajamouli, starring N.T. Rama Rao Jr., Ram Charan and Ajay Devgn. It is rated 7.8/10 on IMDb from 228K votes.')
})

test('filmLead stays grammatical with almost no data', () => {
  const lead = filmLead(bare)
  assert.doesNotMatch(lead, NOISE)
  assert.equal(lead, 'Untitled is a 1999 film.')
  assert.equal(filmLead({ ...bare, year: 0, languages: ['en'], genres: ['Action'] } as Content), 'Untitled is an English action film.')
})

test('filmSections only lists sections the data can answer', () => {
  assert.deepEqual(filmSections(bare).map((s) => s.id), ['release'])
  const s = filmSections(rrr)
  assert.deepEqual(s.map((x) => x.id), ['watch', 'languages', 'cast', 'money', 'release', 'similar'])
  assert.equal(s.find((x) => x.id === 'watch')!.heading, 'Where to watch RRR online in India')
  assert.equal(s.find((x) => x.id === 'languages')!.heading, 'Is RRR available in Hindi?')
  assert.equal(s.find((x) => x.id === 'money')!.heading, 'RRR budget and box office collection')
  assert.equal(s.find((x) => x.id === 'similar')!.heading, 'Movies like RRR')
  assert.equal(filmSections(rrr, 'US')[0].heading, 'Where to watch RRR online in USA')
})

test('a Hindi original asks which languages, not whether it is in Hindi', () => {
  const hindi = { ...rrr, title: 'Dangal', languages: ['hi'], releaseLanguages: { IN: ['hi', 'ta', 'te'] } } as Content
  assert.equal(filmSections(hindi).find((x) => x.id === 'languages')!.heading, 'Which languages is Dangal available in?')
})

test('languagesAnswer puts the original first and Hindi next', () => {
  assert.equal(languagesAnswer(rrr), 'Yes. RRR was released in India in Telugu (original), Hindi, Tamil, Kannada and Malayalam.')
  assert.equal(languagesAnswer(bare), null)
  assert.equal(languagesAnswer(breakingBad), 'Yes. Breaking Bad was released in India in English (original) and Hindi.')
})

test('moneyAnswer reports budget, gross and the multiple', () => {
  assert.equal(moneyAnswer(rrr), 'RRR was made on a reported budget of $69 million and earned $167 million worldwide (2.4× its budget).')
  assert.equal(moneyAnswer({ ...rrr, revenue: null } as Content), 'RRR was made on a reported budget of $69 million.')
  assert.equal(moneyAnswer(bare), null)
})

test('releaseAnswer uses the market date and lists certificates', () => {
  assert.equal(releaseAnswer(rrr), 'RRR was released in India on 25 March 2022. Certificates: UA in India, 15 in UK, NR in USA.')
  assert.equal(releaseAnswer(bare), 'Untitled was released in 1999.')
})

test('seriesLead and seriesSections', () => {
  assert.equal(seriesLead(breakingBad),
    'Breaking Bad is an English crime and drama TV series on AMC (2008–2013), with 5 seasons and 62 episodes. It is rated 9.5/10 on IMDb from 2.7M votes.')
  assert.deepEqual(seriesSections(breakingBad).map((s) => s.id), ['watch', 'languages', 'cast', 'seasons'])
  assert.equal(seriesSections(breakingBad).find((s) => s.id === 'seasons')!.heading, 'Breaking Bad seasons and episodes')
})

test('personLead names what the person is known for', () => {
  const known = [entry('MOV-00726588', { title: 'RRR', year: 2022 }), entry('MOV-00444413', { title: 'Baahubali: The Beginning', year: 2015 })]
  assert.equal(personLead(person, known), 'S.S. Rajamouli is known for RRR (2022) and Baahubali: The Beginning (2015).')
  assert.doesNotMatch(personLead(person, []), NOISE)
})

test('hubLinks only links hubs that exist', () => {
  const hubs = new Set(['/language/telugu', '/genre/action', '/year/2022', '/streaming/netflix-india'])
  assert.deepEqual(hubLinks(rrr, hubs).map((l) => l.href), ['/language/telugu', '/genre/action', '/year/2022', '/streaming/netflix-india'])
  assert.equal(hubLinks(rrr, hubs)[0].label, 'Best Telugu movies')
  assert.deepEqual(hubLinks(bare, hubs), [])
})

test('hubLinks links the language-by-year and language-on-service lists', () => {
  const hubs = new Set(['/language/telugu', '/language/telugu/2022', '/streaming/netflix-india', '/streaming/netflix-india/telugu'])
  const links = hubLinks(rrr, hubs)
  assert.deepEqual(links.map((l) => l.href), ['/language/telugu', '/language/telugu/2022', '/streaming/netflix-india/telugu', '/streaming/netflix-india'])
  assert.equal(links[1].label, 'Best Telugu movies of 2022')
  assert.equal(links[2].label, 'Best Telugu movies on Netflix India')
})

test('hubLinks puts the genre-in-language list right after the language list', () => {
  const hubs = new Set(['/language/telugu', '/genre/action/telugu', '/genre/action'])
  const links = hubLinks(rrr, hubs)
  assert.deepEqual(links.map((l) => l.href), ['/language/telugu', '/genre/action/telugu', '/genre/action'])
  assert.equal(links[1].label, 'Best Telugu action movies')
})

test('leads count one episode and pick a/an by sound', () => {
  const one = { ...breakingBad, seasonCount: 1, episodeCount: 1, endYear: 2013, startYear: 2013, networks: [], rating: undefined, mini: true } as typeof breakingBad
  assert.match(seriesLead(one), /with 1 episode\./)
  const film = (lang: string) => filmLead({ ...bare, year: undefined, languages: [lang] } as unknown as Content)
  assert.equal(film('uk'), 'Untitled is a Ukrainian film.')
  assert.equal(film('ur'), 'Untitled is an Urdu film.')
  assert.equal(film('en'), 'Untitled is an English film.')
})

test('in the global mode the where-to-watch question names no country', () => {
  const watch = filmSections(rrr, 'GLOBAL').find((s) => s.id === 'watch')
  assert.equal(watch?.heading, 'Where to watch RRR online')
})
