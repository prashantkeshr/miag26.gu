import { test } from 'node:test'
import assert from 'node:assert/strict'
import { LEGAL_PAGES, legalPage } from './legal.ts'

const text = (path: string) => {
  const p = legalPage(path)!
  return [p.title, p.description, ...p.sections.flatMap((s) => [s.heading, ...s.paragraphs, ...(s.list ?? [])])].join('\n')
}

test('eight governance pages, each dated and with real sections', () => {
  assert.deepEqual(LEGAL_PAGES.map((p) => p.path),
    ['/privacy', '/terms', '/about', '/sources', '/disclaimer', '/corrections', '/accessibility', '/contact'])
  for (const p of LEGAL_PAGES) {
    assert.equal(p.updated, ['/terms', '/sources'].includes(p.path) ? '2026-12-22' : '2026-12-07', p.path)
    assert.ok(p.sections.length >= 2, p.path)
    assert.ok(p.description.length <= 155, p.path)
  }
})

test('privacy and corrections name the contact address and the response promise', () => {
  assert.match(text('/privacy'), /contact@dhurta\.org/)
  assert.match(text('/privacy'), /movi_prefs/)
  assert.match(text('/privacy'), /DPDP/)
  assert.match(text('/corrections'), /contact@dhurta\.org/)
  assert.match(text('/corrections'), /15 days/)
  assert.match(text('/corrections'), /24 hours/)
  assert.match(text('/corrections'), /Grievance Officer/)
})

test('terms and sources state the non-commercial basis honestly', () => {
  assert.match(text('/terms'), /non-commercial/)
  assert.match(text('/terms'), /India/)
  assert.match(text('/sources'), /not endorsed or certified by TMDB/)
  assert.match(text('/sources'), /IMDb/)
})

test('no page uses piracy-flavoured wording', () => {
  for (const p of LEGAL_PAGES) assert.doesNotMatch(text(p.path), /free movies|download|full movie|watch free/i, p.path)
})

test('unknown path returns undefined', () => {
  assert.equal(legalPage('/nope'), undefined)
})

test('the policies name the address the data files are really at', () => {
  const text = JSON.stringify(LEGAL_PAGES)
  assert.doesNotMatch(text, /under \/data/)
  assert.match(JSON.stringify(legalPage('/terms')), /data\.movi\.guru/)
  assert.match(JSON.stringify(legalPage('/sources')), /data\.movi\.guru/)
})
