import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import test from 'node:test'

import {
  computeComposedPackages,
  computeDescriptorFields,
  computeHookViolations,
  computeMatrixRules,
  parseFacts,
  validateNotes,
} from './check-note-facts.mjs'
import { nodeCommand } from './lib/real-node.mjs'

const script = join(dirname(fileURLToPath(import.meta.url)), 'check-note-facts.mjs')
// ADR-0040：pnpm 下 `process.execPath` 是宿主 Electron，子进程「退出码 0 且没有输出」，
// 正是本文件断言 stdout 内容的地方会静默判绿。
const { command: NODE, env: NODE_ENV } = nodeCommand()

const validBlock = (`\
<!-- sage-facts
descriptor.fields = 37
composed.packages = 0
matrix.rules = 4
gate.coverage.current = 6
gate.coverage.increment = 28
gate.coverage.max = 34
gate.coverage.runtime = 3
-->
`)

test('computed keys match the repository', () => {
  assert.equal(computeDescriptorFields(), 37)
  assert.equal(computeComposedPackages(), 0)
  assert.equal(computeMatrixRules(), 4)
  assert.equal(computeHookViolations(), 0)
})

test('parseFacts accepts one unfenced block and ignores fenced examples', () => {
  const fenced = `\`\`\`html\n${validBlock}\n\`\`\`\n`
  assert.equal(parseFacts(fenced, 'fenced.md'), null)
  const facts = parseFacts(`# Note\n${validBlock}`, 'note.md')
  assert.equal(facts.get('descriptor.fields'), 37)
  assert.equal(facts.get('gate.coverage.max'), 34)
})

test('parseFacts rejects unknown keys and malformed lines', () => {
  assert.throws(() => parseFacts('<!-- sage-facts\nunknown.key = 1\n-->', 'x.md'), /unknown sage-facts key/u)
  assert.throws(() => parseFacts('<!-- sage-facts\ndescriptor.fields: 37\n-->', 'x.md'), /invalid sage-facts line/u)
  assert.throws(() => parseFacts('<!-- sage-facts\ndescriptor.fields = 37', 'x.md'), /not closed/u)
})

test('validateNotes reports arithmetic and value mismatches', () => {
  const dir = mkdtempSync(join(tmpdir(), 'sage-note-facts-'))
  try {
    const file = join(dir, 'note.md')
    writeFileSync(file, validBlock)
    assert.deepEqual(validateNotes(dir).mismatches, [])
    writeFileSync(file, validBlock.replace('descriptor.fields = 37', 'descriptor.fields = 36'))
    const wrongField = validateNotes(dir).mismatches
    assert.equal(wrongField.length, 1)
    assert.match(wrongField[0], /descriptor\.fields: computed=37 found=36/u)
    writeFileSync(file, validBlock.replace('gate.coverage.increment = 28', 'gate.coverage.increment = 27'))
    const wrongArithmetic = validateNotes(dir).mismatches
    assert.equal(wrongArithmetic.length, 1)
    assert.match(wrongArithmetic[0], /current\+increment=33 max=34/u)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('CLI is red on a changed number and green after restoring it', () => {
  const dir = mkdtempSync(join(tmpdir(), 'sage-note-facts-cli-'))
  try {
    const file = join(dir, 'note.md')
    writeFileSync(file, validBlock)
    const green = spawnSync(NODE, [script, '--notes', dir], { encoding: 'utf8', env: NODE_ENV })
    assert.equal(green.status, 0, green.stdout + green.stderr)
    assert.match(green.stdout, /1 notes with facts; 0 mismatch\(es\)/u)

    writeFileSync(file, validBlock.replace('descriptor.fields = 37', 'descriptor.fields = 36'))
    const red = spawnSync(NODE, [script, '--notes', dir], { encoding: 'utf8', env: NODE_ENV })
    assert.equal(red.status, 1)
    assert.match(red.stdout, /descriptor\.fields: computed=37 found=36/u)

    writeFileSync(file, validBlock)
    const restored = spawnSync(NODE, [script, '--notes', dir], { encoding: 'utf8', env: NODE_ENV })
    assert.equal(restored.status, 0, restored.stdout + restored.stderr)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('CLI fails on an unknown key instead of executing note content', () => {
  const dir = mkdtempSync(join(tmpdir(), 'sage-note-facts-unknown-'))
  try {
    mkdirSync(dir, { recursive: true })
    writeFileSync(join(dir, 'note.md'), '<!-- sage-facts\nsneaky.command = 1\n-->')
    const result = spawnSync(NODE, [script, '--notes', dir], { encoding: 'utf8', env: NODE_ENV })
    assert.equal(result.status, 1)
    assert.match(`${result.stdout}${result.stderr}`, /unknown sage-facts key/u)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})
