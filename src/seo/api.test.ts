import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { API_GROUPS, API_EXAMPLES, API_URL, findRecord, pickRecord } from './api.ts'

test('findRecord turns an id or a movi.guru address into its data file', () => {
  assert.deepEqual(findRecord('MOV-00305635'), { kind: 'film', id: 'MOV-00305635', file: 'content/003056.json' })
  assert.deepEqual(findRecord(' https://movi.guru/movie/MOV-00305635?x=1 '), { kind: 'film', id: 'MOV-00305635', file: 'content/003056.json' })
  assert.deepEqual(findRecord('nm0000138'), { kind: 'person', id: 'nm0000138', file: 'people/138.json' })
  assert.deepEqual(findRecord('https://movi.guru/person/nm0000138'), { kind: 'person', id: 'nm0000138', file: 'people/138.json' })
  assert.deepEqual(findRecord('TV-1399'), { kind: 'series', id: 'TV-1399', file: 'tv/399.json' })
  assert.deepEqual(findRecord('https://movi.guru/tv/1399/'), { kind: 'series', id: 'TV-1399', file: 'tv/399.json' })
  assert.equal(findRecord('tv-46')?.file, 'tv/046.json', 'short ids are padded to three digits')
})

test('findRecord refuses what it cannot place', () => {
  for (const x of ['', 'Inception', '1399', 'MOV-123', 'tt1375666', 'https://movi.guru/tv/genre/action']) assert.equal(findRecord(x), undefined, x)
})

test('pickRecord takes one record out of a shard', () => {
  assert.deepEqual(pickRecord(findRecord('MOV-00305635')!, [{ id: 'MOV-00305634' }, { id: 'MOV-00305635' }]), { id: 'MOV-00305635' })
  assert.deepEqual(pickRecord(findRecord('nm0000138')!, { nm0000138: { name: 'x' } }), { name: 'x' })
  assert.equal(pickRecord(findRecord('TV-1399')!, {}), undefined)
})

test('the examples call the data site, never the old /data path', () => {
  for (const e of API_EXAMPLES) {
    assert.ok(e.code.includes(API_URL), e.label)
    assert.doesNotMatch(e.code, /movi\.guru\/data|'\/data/)
  }
})

// public/data is not in git: checked wherever the data has been built
const DATA = new URL('../../public/data/', import.meta.url)
test('every documented file exists in the data', { skip: !existsSync(new URL('manifest.json', DATA)) }, () => {
  for (const e of API_GROUPS.flatMap((g) => g.endpoints)) assert.ok(existsSync(new URL(e.example, DATA)), e.example)
})

test('documented row columns match the rows', { skip: !existsSync(new URL('search/core.json', DATA)) }, () => {
  for (const e of API_GROUPS.flatMap((g) => g.endpoints)) {
    if (!e.columns || !e.example.startsWith('search/')) continue
    const { rows } = JSON.parse(readFileSync(new URL(e.example, DATA), 'utf8')) as { rows: unknown[][] }
    assert.equal(rows[0].length, e.columns.length, e.example)
  }
})
