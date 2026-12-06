#!/usr/bin/env node
/**
 * P1-T22: detect component-level early returns that leave later hooks conditional.
 *
 * Rule: inside one component (uppercase function or uppercase const arrow), a hook call that
 * appears after the first component-level `return` changes the hook count between renders.
 * React rejects that with #300/#310 and unmounts the tree.
 *
 * Precision:
 * - Only top-level statements of the component body are inspected. A `return` nested in a
 *   `try`, a callback, a JSX arrow, or a hook callback is not a component-level return.
 * - Hooks inside nested functions are ignored (the rule is about the component's own render).
 * - A top-level `if (...) return ...` / `if (...) { return ... }` counts as the first return.
 *
 * Wired into the gate as `sage-hook-order` (P1-T39): gate runs it from the shell root where
 * `typescript` resolves; a direct run must do the same. An optional argv[2] scans one
 * directory instead of `src/product` — the gate selftest uses that to prove red/green on a
 * synthetic violation without touching tracked sources.
 *
 * Run: node scripts/check-hook-order.mjs [scanDir]
 */
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createRequire } from 'node:module'
import ts from 'typescript'

const shellRoot = fileURLToPath(new URL('..', import.meta.url))
const scanRoot = process.argv[2] === undefined ? join(shellRoot, 'src', 'product') : fileURLToPath(new URL(process.argv[2], import.meta.url))
const HOOK_NAME = /^use[A-Z0-9]/u
const COMPONENT_NAME = /^[A-Z]/u

// The shell's own typescript is not hoisted to the repo root; resolve from this script's
// location so both `pnpm run gate` (repo root) and a direct run get the same module.
const require = createRequire(import.meta.url)
if (require.resolve === undefined) throw new Error('check-hook-order: createRequire unavailable')

function collectFiles(dir) {
  const files = []
  for (const name of readdirSync(dir)) {
    const path = join(dir, name)
    const info = statSync(path)
    if (info.isDirectory()) files.push(...collectFiles(path))
    else if (name.endsWith('.ts') || name.endsWith('.tsx')) files.push(path)
  }
  return files
}

function returnsFromComponent(statement) {
  if (ts.isReturnStatement(statement)) return true
  if (!ts.isIfStatement(statement)) return false
  const branch = statement.thenStatement
  if (ts.isReturnStatement(branch)) return true
  return ts.isBlock(branch) && branch.statements.some((item) => ts.isReturnStatement(item))
}

function hookCallsAfter(fnBody, after) {
  const hooks = []
  const visit = (node) => {
    if (ts.isFunctionLike(node)) return
    if (ts.isCallExpression(node) && ts.isIdentifier(node.expression) && HOOK_NAME.test(node.expression.text)) {
      hooks.push(node)
    }
    ts.forEachChild(node, visit)
  }
  for (const statement of fnBody.statements) {
    if (statement.end <= after.end) continue
    visit(statement)
  }
  return hooks
}

function checkComponent(sourceFile, node, name) {
  const body = node.body
  if (body === undefined || !ts.isBlock(body)) return null
  const firstReturn = body.statements.find(returnsFromComponent)
  if (firstReturn === undefined) return null
  const hooks = hookCallsAfter(body, firstReturn)
  if (hooks.length === 0) return null
  const lineOf = (position) => sourceFile.getLineAndCharacterOfPosition(position).line + 1
  return {
    component: name,
    returnLine: lineOf(firstReturn.getStart(sourceFile)),
    hooks: hooks.map((hook) => ({ name: hook.expression.text, line: lineOf(hook.getStart(sourceFile)) })),
  }
}

const files = collectFiles(scanRoot)
const violations = []
let components = 0
for (const file of files) {
  const text = readFileSync(file, 'utf8')
  if (!text.includes('function') && !text.includes('=>')) continue
  const sourceFile = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, false, ts.ScriptKind.TSX)
  const visit = (node) => {
    let candidate = null
    let name = null
    if (ts.isFunctionDeclaration(node) && node.name !== undefined && COMPONENT_NAME.test(node.name.text) && node.body !== undefined) {
      candidate = node
      name = node.name.text
    } else if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && COMPONENT_NAME.test(node.name.text)
      && node.initializer !== undefined && (ts.isArrowFunction(node.initializer) || ts.isFunctionExpression(node.initializer))) {
      candidate = node.initializer
      name = node.name.text
    }
    if (candidate !== null && name !== null) {
      components += 1
      const violation = checkComponent(sourceFile, candidate, name)
      if (violation !== null) violations.push({ file: relative(shellRoot, file), ...violation })
    }
    ts.forEachChild(node, visit)
  }
  visit(sourceFile)
}

for (const violation of violations) {
  for (const hook of violation.hooks) {
    process.stdout.write(`${violation.file}:${hook.line} ${violation.component}: ${hook.name}() after component-level return at line ${String(violation.returnLine)}\n`)
  }
}
process.stdout.write(`check-hook-order: ${String(components)} components scanned in ${String(files.length)} files; ${String(violations.length)} violation(s)\n`)
process.exitCode = violations.length === 0 ? 0 : 1
