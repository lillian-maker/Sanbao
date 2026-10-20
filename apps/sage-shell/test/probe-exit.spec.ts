/**
 * 探针退出链的反向自测（窗口探针泄漏，2026-10-20）。
 *
 * 这条测试只证明一件事：**写结果失败时，销毁窗口与退出仍然发生。**
 *
 * 为什么必须有它：修完之后「正常情况还能跑」不能证明修复有效——原来的代码在
 * 正常情况下也完全正常，泄漏只在管道已断时出现。没有这条，改完只能证明「没改坏」。
 *
 * 为什么 import 真实模块而不是内联复制逻辑（P-74）：判据的执行路径必须是探针
 * 实际走的路径。四个探针都 import `probe-exit.mjs`，测试检的也是它，因此
 * 「测试绿」与「探针真的走了这条链」是同一个事实。
 */
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

import { exitProbe } from './support/probe-exit.mjs'

const PROBES = [
  'test/support/desktop-send-probe.mjs',
  'test/support/desktop-first-run-probe.mjs',
  'test/support/desktop-experts-window-probe.mjs',
  'test/support/session-control-real-probe.mjs',
]

describe('probe exit chain survives a dead pipe', () => {
  it('still destroys the window and exits when writing stdout throws EPIPE', () => {
    const calls: string[] = []
    const result = exitProbe({
      writeStdout: () => { calls.push('write'); throw Object.assign(new Error('broken pipe'), { code: 'EPIPE' }) },
      destroy: () => { calls.push('destroy') },
      exit: () => { calls.push('exit') },
    })
    // 顺序是要求的：先尝试写（可能失败），再无条件收尾。
    expect(calls).toEqual(['write', 'destroy', 'exit'])
    expect(result.failures).toEqual(['stdout: EPIPE'])
  })

  it('exits even when the result-file write throws as well', () => {
    const calls: string[] = []
    const result = exitProbe({
      writeStdout: () => { throw Object.assign(new Error('broken pipe'), { code: 'EPIPE' }) },
      writeFiles: () => { throw Object.assign(new Error('read only'), { code: 'EROFS' }) },
      destroy: () => { calls.push('destroy') },
      exit: () => { calls.push('exit') },
    })
    expect(calls).toEqual(['destroy', 'exit'])
    expect(result.failures).toEqual(['stdout: EPIPE', 'files: EROFS'])
  })

  it('exits when destroy itself throws', () => {
    const calls: string[] = []
    exitProbe({
      writeStdout: () => { calls.push('write') },
      destroy: () => { throw new Error('window already gone') },
      exit: () => { calls.push('exit') },
    })
    // destroy 失败不是退出失败——它只说明窗口已经没了。
    expect(calls).toEqual(['write', 'exit'])
  })

  it('passes the exit code through', () => {
    const codes: number[] = []
    exitProbe({ exit: (code) => { codes.push(code) }, code: 1 })
    expect(codes).toEqual([1])
  })

  it('reports no failures on the happy path', () => {
    const result = exitProbe({
      writeStdout: () => {},
      writeFiles: () => {},
      destroy: () => {},
      exit: () => {},
    })
    expect(result.failures).toEqual([])
  })
})

describe('every window probe routes its exit through probe-exit', () => {
  // 这条检的是「探针真的用上了」。四个探针各自内联一份 finish() 时，
  // 上面五条测试全绿也说明不了它们的退出链有问题——这正是 P-74 的第二种形态：
  // 仪器看着的是逻辑等价物，不是被断言的那条路径。
  for (const path of PROBES) {
    it(`${path} imports exitProbe`, () => {
      const text = readFileSync(fileURLToPath(new URL(`../${path}`, import.meta.url)), 'utf8')
      expect(text, `${path} must import exitProbe from ./probe-exit.mjs`)
        .toMatch(/import\s*\{[^}]*exitProbe[^}]*\}\s*from\s*['"]\.\/probe-exit\.mjs['"]/u)
    })

    it(`${path} routes the result write through exitProbe`, () => {
      const text = readFileSync(fileURLToPath(new URL(`../${path}`, import.meta.url)), 'utf8')
      const finishAt = text.indexOf('function finish(')
      expect(finishAt, `${path} must still have a finish()`).toBeGreaterThan(-1)
      const body = text.slice(finishAt, finishAt + 1600)
      // 必须真的走共用退出链。
      expect(body, `${path} finish() must call exitProbe`).toMatch(/exitProbe\(\{/u)
      // 缺陷形状是「writeFileSync(1, …) 作为 finish() 的直接语句」——
      // 行首即 writeFileSync，后面才 destroy/quit/forceExit，写抛就全跳过。
      // 修复后它出现在 `writeStdout: () => { … }` 里，行首是 writeStdout。
      // 按行首判断，不按「字符串是否出现」判断：后者在修复后仍然匹配
      //（本测试第一版就是这么错的——仪器比断言粗，P-74）。
      expect(body, `${path} finish() must not write to fd 1 as a bare statement`)
        .not.toMatch(/^\s*writeFileSync\(\s*1\s*,/mu)
    })
  }
})
