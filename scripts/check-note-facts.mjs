#!/usr/bin/env node
/**
 * P1-T42: validate `sage-facts` blocks in docs Notes.
 *
 * A Note opts in with one HTML comment block:
 *
 *   <!-- sage-facts
 *   descriptor.fields = 37
 *   composed.packages = 1
 *   matrix.rules = 4
 *   hook.violations = 0
 *   gate.coverage.current = 6
 *   gate.coverage.increment = 28
 *   gate.coverage.max = 34
 *   gate.coverage.runtime = 3
 *   -->
 *
 * Only fixed keys with fixed computations are accepted. Notes never carry commands:
 * executing text from a Note would let anyone who can edit docs run code in CI.
 *
 * Usage: node scripts/check-note-facts.mjs [--notes <dir>]
 * Exit 0 when every block matches; 1 otherwise. Not wired into the gate.
 */
import { spawnSync } from 'node:child_process'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

import { nodeCommand } from './lib/real-node.mjs'

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const shellRoot = join(repoRoot, 'apps', 'sage-shell')
const requireFromShell = createRequire(join(shellRoot, 'package.json'))
const ts = requireFromShell('typescript')

const MARKER = '<!-- sage-facts'
const KNOWN_KEYS = new Set([
  'descriptor.fields',
  'composed.packages',
  'matrix.rules',
  'hook.violations',
  'gate.coverage.current',
  'gate.coverage.increment',
  'gate.coverage.max',
  'gate.coverage.runtime',
])
const COVERAGE_KEYS = ['gate.coverage.current', 'gate.coverage.increment', 'gate.coverage.max', 'gate.coverage.runtime']

/** Parse one `sage-facts` block outside fenced code; reject anything that is not `key = integer`. */
export function parseFacts(text, file) {
  const lines = text.split('\n')
  let inFence = false
  let start = -1
  for (let index = 0; index < lines.length; index += 1) {
    const trimmed = lines[index].trimStart()
    if (trimmed.startsWith('```') || trimmed.startsWith('~~~')) {
      inFence = !inFence
      continue
    }
    if (!inFence && trimmed.startsWith(MARKER)) {
      if (start >= 0) throw new Error(`${file}: more than one sage-facts block`)
      start = index
    }
  }
  if (start < 0) return null
  const markerAt = lines[start].indexOf(MARKER)
  const endAt = lines.findIndex((line, index) => index >= start && line.includes('-->'))
  if (endAt < 0) throw new Error(`${file}: sage-facts block is not closed`)
  const inner = `${lines[start].slice(markerAt + MARKER.length)}\n${lines.slice(start + 1, endAt).join('\n')}`
  const content = inner.slice(0, inner.indexOf('-->') < 0 ? undefined : inner.indexOf('-->'))
  const facts = new Map()
  for (const raw of content.split('\n')) {
    const line = raw.trim()
    if (line === '') continue
    const match = /^([a-z][a-z0-9.]*)\s*=\s*(-?\d+)$/u.exec(line)
    if (match === null) throw new Error(`${file}: invalid sage-facts line ${JSON.stringify(line)}`)
    const key = match[1]
    if (!KNOWN_KEYS.has(key)) throw new Error(`${file}: unknown sage-facts key ${key}`)
    if (facts.has(key)) throw new Error(`${file}: duplicate sage-facts key ${key}`)
    facts.set(key, Number(match[2]))
  }
  return facts
}

function loadInterfaces(path) {
  const source = ts.createSourceFile(path, readFileSync(path, 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TS)
  const interfaces = new Map()
  const visit = (node) => {
    if (ts.isInterfaceDeclaration(node)) interfaces.set(node.name.text, node)
    ts.forEachChild(node, visit)
  }
  visit(source)
  return interfaces
}

function countType(type, interfaces, seen) {
  if (ts.isArrayTypeNode(type)) return 1
  if (ts.isTypeOperatorNode(type)) return countType(type.type, interfaces, seen)
  if (ts.isTypeReferenceNode(type) && ts.isIdentifier(type.typeName)) {
    const name = type.typeName.text
    if (interfaces.has(name)) return countInterface(name, interfaces, seen)
  }
  return 1
}

function countInterface(name, interfaces, seen) {
  if (seen.has(name)) return 0
  seen.add(name)
  const node = interfaces.get(name)
  if (node === undefined) return 0
  let count = 0
  for (const clause of node.heritageClauses ?? []) {
    for (const type of clause.types) {
      if (ts.isIdentifier(type.expression)) count += countInterface(type.expression.text, interfaces, seen)
    }
  }
  for (const member of node.members) {
    if (!ts.isPropertySignature(member) || member.type === undefined) continue
    count += countType(member.type, interfaces, seen)
  }
  seen.delete(name)
  return count
}

/** Leaf fields of the emitted descriptor (RuntimeDescriptorV2, including its derived digest). */
export function computeDescriptorFields() {
  const interfaces = loadInterfaces(join(shellRoot, 'src', 'security', 'compatibility.ts'))
  return countInterface('RuntimeDescriptorV2', interfaces, new Set())
}

/** Number of entries in COMPOSED_PACKAGES. */
export function computeComposedPackages() {
  const path = join(shellRoot, 'src', 'profile', 'layout.ts')
  const source = ts.createSourceFile(path, readFileSync(path, 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TS)
  let count = null
  const visit = (node) => {
    if (count === null && ts.isVariableDeclaration(node) && ts.isIdentifier(node.name)
      && node.name.text === 'COMPOSED_PACKAGES' && node.initializer !== undefined
      && ts.isArrayLiteralExpression(node.initializer)) {
      count = node.initializer.elements.length
    }
    ts.forEachChild(node, visit)
  }
  visit(source)
  if (count === null) throw new Error('COMPOSED_PACKAGES array literal not found')
  return count
}

/** Number of rules across the shipped matrix publication artifacts. */
export function computeMatrixRules() {
  const path = join(shellRoot, 'publications', 'session-prompt.compatibility-matrix-bundle.json')
  const bundle = JSON.parse(readFileSync(path, 'utf8'))
  const artifacts = Array.isArray(bundle.artifacts) ? bundle.artifacts : []
  let count = 0
  for (const artifact of artifacts) {
    const matrix = JSON.parse(artifact.canonicalMatrix)
    count += Array.isArray(matrix.rules) ? matrix.rules.length : 0
  }
  return count
}

/** Violation count reported by the hook-order checker. */
export function computeHookViolations() {
  const script = join(shellRoot, 'scripts', 'check-hook-order.mjs')
  // ADR-0040：pnpm 生命周期下 `process.execPath` 是宿主 Electron，子进程会
  // 「退出码 0 且没有输出」——正是本函数用正则解析输出的地方会静默失配。
  const { command, env } = nodeCommand()
  const result = spawnSync(command, [script], { encoding: 'utf8', env })
  const output = `${result.stdout ?? ''}${result.stderr ?? ''}`
  const match = /; (\d+) violation\(s\)/u.exec(output)
  if (match === null) throw new Error('check-hook-order summary line not found')
  return Number(match[1])
}

function walkNotes(dir) {
  const files = []
  for (const name of readdirSync(dir)) {
    const path = join(dir, name)
    const info = statSync(path)
    if (info.isDirectory()) files.push(...walkNotes(path))
    else if (name.endsWith('.md')) files.push(path)
  }
  return files
}

/** Validate every block under one notes directory; returns mismatch lines. */
export function validateNotes(notesDir, computed = {}) {
  const mismatches = []
  const cache = new Map()
  const value = (key) => {
    if (cache.has(key)) return cache.get(key)
    let result
    if (key === 'descriptor.fields') result = computed.descriptorFields ?? computeDescriptorFields()
    else if (key === 'composed.packages') result = computed.composedPackages ?? computeComposedPackages()
    else if (key === 'matrix.rules') result = computed.matrixRules ?? computeMatrixRules()
    else if (key === 'hook.violations') result = computed.hookViolations ?? computeHookViolations()
    else result = undefined
    cache.set(key, result)
    return result
  }
  let blocks = 0
  for (const file of walkNotes(notesDir)) {
    const facts = parseFacts(readFileSync(file, 'utf8'), relative(repoRoot, file))
    if (facts === null) continue
    blocks += 1
    const relativeLabel = relative(repoRoot, file)
    const label = relativeLabel.startsWith('..') ? file : relativeLabel
    for (const key of ['descriptor.fields', 'composed.packages', 'matrix.rules', 'hook.violations']) {
      if (!facts.has(key)) continue
      const actual = value(key)
      if (facts.get(key) !== actual) mismatches.push(`${label}: ${key}: computed=${String(actual)} found=${String(facts.get(key))}`)
    }
    if (COVERAGE_KEYS.some((key) => facts.has(key))) {
      const missing = COVERAGE_KEYS.filter((key) => !facts.has(key))
      if (missing.length > 0) {
        mismatches.push(`${label}: gate.coverage group is incomplete (missing ${missing.join(', ')})`)
      } else {
        const current = facts.get('gate.coverage.current')
        const increment = facts.get('gate.coverage.increment')
        const max = facts.get('gate.coverage.max')
        const runtime = facts.get('gate.coverage.runtime')
        if (current < 0 || increment < 0 || max < 0 || runtime < 0) mismatches.push(`${label}: gate.coverage values must be non-negative`)
        if (current + increment !== max) mismatches.push(`${label}: gate.coverage invariants: current+increment=${String(current + increment)} max=${String(max)}`)
        const fields = value('descriptor.fields')
        if (max + runtime !== fields) mismatches.push(`${label}: gate.coverage invariants: max+runtime=${String(max + runtime)} descriptor.fields=${String(fields)}`)
      }
    }
  }
  return { mismatches, blocks }
}

function parseArgs(argv) {
  let notesDir = join(repoRoot, 'docs', 'notes')
  for (let index = 0; index < argv.length; index += 1) {
    if (argv[index] === '--notes') {
      const next = argv[index + 1]
      if (next === undefined) throw new Error('--notes requires a directory')
      notesDir = resolve(next)
      index += 1
    } else {
      throw new Error(`unknown argument ${argv[index]}`)
    }
  }
  return { notesDir }
}

function main() {
  const { notesDir } = parseArgs(process.argv.slice(2))
  const { mismatches, blocks } = validateNotes(notesDir)
  for (const line of mismatches) process.stdout.write(`${line}\n`)
  process.stdout.write(`check-note-facts: ${String(blocks)} notes with facts; ${String(mismatches.length)} mismatch(es)\n`)
  process.exitCode = mismatches.length === 0 ? 0 : 1
}

if (process.argv[1] !== undefined && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    main()
  } catch (error) {
    process.stderr.write(`check-note-facts: ${error instanceof Error ? error.message : String(error)}\n`)
    process.exitCode = 1
  }
}
