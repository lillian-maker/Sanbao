import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'

import { describeTaxonomy, MATRIX_REL_PATH, TAXONOMY_REL_PATH, validateTaxonomy } from './sage-progress-taxonomy.mjs'

const repoRoot = resolve(fileURLToPath(import.meta.url), '..', '..', '..')
const readJson = (rel) => JSON.parse(readFileSync(join(repoRoot, rel), 'utf8'))

const tracked = () => readJson(TAXONOMY_REL_PATH)
const matrix = () => readJson(MATRIX_REL_PATH)
const clone = (value) => JSON.parse(JSON.stringify(value))
const codes = (issues) => issues.map(issue => issue.code)

test('tracked taxonomy covers every matrix row with a self-consistent three-level hierarchy', () => {
  assert.deepEqual(validateTaxonomy({ repoRoot }), [])
  const shape = describeTaxonomy(tracked())
  assert.equal(shape.rows, 215)
  assert.equal(shape.l1, 8)
  assert.ok(shape.l2 > 0 && shape.l3 > 0)
})

test('rejects a matrix row with no classification', () => {
  const ledger = clone(tracked())
  delete ledger.entries['QDR.P01.home.workspace']
  assert.ok(codes(validateTaxonomy({ ledger, matrix: matrix() })).includes('missing-classification'))
})

test('rejects a classification for a row the matrix does not carry', () => {
  const ledger = clone(tracked())
  ledger.entries['QDR.FAKE.row'] = { l1: 'X', l2: 'Y', l3: 'Z' }
  assert.ok(codes(validateTaxonomy({ ledger, matrix: matrix() })).includes('external-classification'))
})

test('rejects an entry missing a level', () => {
  const ledger = clone(tracked())
  delete ledger.entries['QDR.P01.home.workspace'].l3
  assert.ok(codes(validateTaxonomy({ ledger, matrix: matrix() })).includes('entry-shape'))
})

test('rejects an entry carrying an extra field', () => {
  const ledger = clone(tracked())
  ledger.entries['QDR.P01.home.workspace'].l4 = '违规第四级'
  assert.ok(codes(validateTaxonomy({ ledger, matrix: matrix() })).includes('entry-shape'))
})

test('rejects an empty level', () => {
  const ledger = clone(tracked())
  ledger.entries['QDR.P01.home.workspace'].l2 = '   '
  assert.ok(codes(validateTaxonomy({ ledger, matrix: matrix() })).includes('entry-empty'))
})

test('rejects one l2 hanging under two different l1', () => {
  const ledger = clone(tracked())
  const entries = Object.entries(ledger.entries)
  // 取两条真实存在于不同 l1 下的行，把后者的 l2 改成前者的 l2：
  // 同一个 l2 词条就同时挂到了两个 l1 上。
  const [firstId, firstEntry] = entries[0]
  const other = entries.find(([, e]) => e.l1 !== firstEntry.l1)
  assert.ok(other, 'tracked taxonomy must span at least two l1 to make this test meaningful')
  other[1].l2 = firstEntry.l2
  const issues = codes(validateTaxonomy({ ledger, matrix: matrix() }))
  assert.ok(issues.includes('l2-cross-l1'), `expected l2-cross-l1, got ${issues.join(',')} for ${firstId}`)
})

test('rejects one l3 hanging under two different l2', () => {
  const ledger = clone(tracked())
  const entries = Object.entries(ledger.entries)
  const other = entries.find(([, e]) => e.l2 !== entries[0][1].l2)
  other[1].l3 = entries[0][1].l3
  assert.ok(codes(validateTaxonomy({ ledger, matrix: matrix() })).includes('l3-cross-l2'))
})

test('rejects an override pointing at an unknown matrix row', () => {
  const ledger = clone(tracked())
  ledger.overrides = [{ ref: 'QDR.FAKE.override', kept: 'a', dropped: 'b' }]
  assert.ok(codes(validateTaxonomy({ ledger, matrix: matrix() })).includes('override-unknown-ref'))
})

test('rejects a taxonomy whose source no longer names the tracked matrix', () => {
  const ledger = clone(tracked())
  ledger.source = 'docs/specs/some-other-file.json'
  assert.ok(codes(validateTaxonomy({ ledger, matrix: matrix() })).includes('source-ref'))
})

test('rejects a taxonomy with the wrong kind', () => {
  const ledger = clone(tracked())
  ledger.kind = 'something-else'
  assert.ok(codes(validateTaxonomy({ ledger, matrix: matrix() })).includes('kind'))
})
