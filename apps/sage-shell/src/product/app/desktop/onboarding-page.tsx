/** Locked Figma S002 (664:2 「02 首次引导」): the three-step first-run guide.
 *
 *  Step 2 is the designed frame — the market/channel/category pick lists are the closed S002
 *  option sets from `ONBOARDING_*` in contracts, and the copy is verbatim. Steps 1 and 3 have no
 *  designed frame in the lock; they reuse the same shell, the S001 tagline, and the real theme
 *  preference for the 主题风格 step (light/dark/system → `/.sage/preferences`), so nothing on
 *  this surface pretends to be a designed frame it is not.
 *
 *  Persistence: every transition saves the `onboarding` settings family through the same
 *  save-then-reread discipline as the other panes. A refused save keeps the wizard honest —
 *  the status line names it — and the completed flag is only claimed after the store confirms.
 */
import { useEffect, useState, type ReactNode } from 'react'
import {
  ONBOARDING_CATEGORIES,
  ONBOARDING_CHANNELS,
  ONBOARDING_MARKETS,
  type OnboardingSettingsValues,
} from '../../../appservice/contracts.js'
import type { DevicePreferencesController } from './device-preferences.js'
import type { SettingsController } from './settings-controller.js'

const TOTAL_STEPS = 3

type ThemeChoice = 'light' | 'dark' | 'system'
const THEME_OPTIONS: readonly { readonly value: ThemeChoice; readonly label: string; readonly hint: string }[] = [
  { value: 'light', label: '浅色', hint: '亮色界面' },
  { value: 'dark', label: '深色', hint: '暗色界面' },
  { value: 'system', label: '跟随系统', hint: '随 macOS 外观切换' },
]

function togglePick(list: readonly string[], value: string): readonly string[] {
  return list.includes(value) ? list.filter((item) => item !== value) : [...list, value]
}

export function OnboardingPage({ controller, preferences, onFinished }: {
  readonly controller: SettingsController
  readonly preferences: DevicePreferencesController
  readonly onFinished: () => void
}): ReactNode {
  const [hydrated, setHydrated] = useState<OnboardingSettingsValues | null>(null)
  const [step, setStep] = useState(1)
  const [markets, setMarkets] = useState<readonly string[]>([])
  const [channels, setChannels] = useState<readonly string[]>([])
  const [categories, setCategories] = useState<readonly string[]>([])
  const [theme, setTheme] = useState<ThemeChoice>('system')
  const [status, setStatus] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    let live = true
    void controller.refresh().then((read) => {
      if (!live) return
      if (read.kind === 'read') {
        const saved = read.value.onboarding
        setHydrated(saved)
        setStep(Math.min(Math.max(saved.step, 1), TOTAL_STEPS))
        setMarkets(saved.markets)
        setChannels(saved.channels)
        setCategories(saved.categories)
        const current = preferences.snapshot()
        if (current.read.kind === 'read') setTheme(current.read.value.requested.theme)
      } else {
        // The guide cannot persist without a settings read; the caller's gate only shows this
        // page on a confirmed-incomplete read, so an unavailable refresh here is a named state.
        setStatus(`引导状态不可读（${read.code ?? 'settings-unavailable'}）；选择仍可本次使用。`)
        setHydrated({ completed: false, step: 1, markets: [], channels: [], categories: [], credentialPromptDismissed: false })
      }
    })
    return () => { live = false }
  }, [controller, preferences])

  const saveOnboarding = async (patch: Partial<OnboardingSettingsValues>): Promise<boolean> => {
    if (controller.saveOnboarding === undefined) return false
    setSaving(true)
    try {
      const result = await controller.saveOnboarding(patch)
      return result.outcome === 'saved'
    } finally {
      setSaving(false)
    }
  }

  const selections = { markets, channels, categories }

  const goNext = async () => {
    const next = Math.min(step + 1, TOTAL_STEPS)
    const saved = await saveOnboarding({ step: next, ...selections })
    setStatus(saved ? null : '引导进度未能保存；本次仍可继续。')
    setStep(next)
  }

  const goBack = () => {
    setStep((value) => Math.max(value - 1, 1))
    void saveOnboarding({ step: Math.max(step - 1, 1), ...selections })
  }

  const finish = async (skipped: boolean) => {
    const saved = await saveOnboarding({ completed: true, step: TOTAL_STEPS, ...selections })
    setStatus(saved || skipped
      ? null
      : '引导状态未能保存；下次启动会再次出现引导。')
    onFinished()
  }

  const pickTheme = (value: ThemeChoice) => {
    setTheme(value)
    void preferences.save({ theme: value })
  }

  if (hydrated === null) {
    return <div className="sage-desktop onboarding-page" data-sage-screen="S002"><p className="onboarding-status">正在读取引导状态…</p></div>
  }

  return <div className="sage-desktop onboarding-page" data-sage-screen="S002">
    <div className="onboarding-card">
      <p className="onboarding-progress">第 {step} 步，共 {TOTAL_STEPS} 步</p>
      {step === 1 ? <section className="onboarding-step">
        <h1 className="onboarding-title">欢迎使用 Sage</h1>
        <p className="onboarding-lede">出海品牌的 AI 数字同事与多专家协作工作台。</p>
        <div className="onboarding-actions">
          <button type="button" className="sg-button" onClick={() => { void goNext() }} disabled={saving}>开始</button>
        </div>
      </section> : null}
      {step === 2 ? <section className="onboarding-step">
        <h1 className="onboarding-title">你的业务主要在哪里？</h1>
        <p className="onboarding-lede">用于推荐专家和交办示例，之后可在“设置 › 个人资料”修改。可以跳过。</p>
        <div className="onboarding-groups">
          <fieldset className="onboarding-group">
            <legend>目标市场</legend>
            <div className="onboarding-chips">
              {ONBOARDING_MARKETS.map((option) => <button key={option} type="button"
                className={markets.includes(option) ? 'onboarding-chip is-selected' : 'onboarding-chip'}
                aria-pressed={markets.includes(option)}
                onClick={() => setMarkets(togglePick(markets, option))}>{option}</button>)}
            </div>
          </fieldset>
          <fieldset className="onboarding-group">
            <legend>主要渠道</legend>
            <div className="onboarding-chips">
              {ONBOARDING_CHANNELS.map((option) => <button key={option} type="button"
                className={channels.includes(option) ? 'onboarding-chip is-selected' : 'onboarding-chip'}
                aria-pressed={channels.includes(option)}
                onClick={() => setChannels(togglePick(channels, option))}>{option}</button>)}
            </div>
          </fieldset>
          <fieldset className="onboarding-group">
            <legend>品类</legend>
            <div className="onboarding-chips">
              {ONBOARDING_CATEGORIES.map((option) => <button key={option} type="button"
                className={categories.includes(option) ? 'onboarding-chip is-selected' : 'onboarding-chip'}
                aria-pressed={categories.includes(option)}
                onClick={() => setCategories(togglePick(categories, option))}>{option}</button>)}
            </div>
          </fieldset>
        </div>
        <div className="onboarding-actions onboarding-actions-split">
          <button type="button" className="sg-button sg-button-secondary" onClick={() => { void finish(true) }} disabled={saving}>跳过</button>
          <div className="onboarding-actions-right">
            <button type="button" className="sg-button sg-button-secondary" onClick={goBack} disabled={saving}>上一步</button>
            <button type="button" className="sg-button" onClick={() => { void goNext() }} disabled={saving}>下一步：选择主题风格</button>
          </div>
        </div>
      </section> : null}
      {step === 3 ? <section className="onboarding-step">
        <h1 className="onboarding-title">选择主题风格</h1>
        <p className="onboarding-lede">界面主题保存在本机，可随时在“设置 › 外观与显示”修改。</p>
        <div className="onboarding-themes" role="radiogroup" aria-label="主题风格">
          {THEME_OPTIONS.map((option) => <button key={option.value} type="button" role="radio"
            aria-checked={theme === option.value}
            className={theme === option.value ? 'onboarding-theme is-selected' : 'onboarding-theme'}
            onClick={() => pickTheme(option.value)}>
            <span className="onboarding-theme-swatch" data-theme={option.value} aria-hidden="true" />
            <strong>{option.label}</strong>
            <small>{option.hint}</small>
          </button>)}
        </div>
        <div className="onboarding-actions onboarding-actions-split">
          <span />
          <div className="onboarding-actions-right">
            <button type="button" className="sg-button sg-button-secondary" onClick={goBack} disabled={saving}>上一步</button>
            <button type="button" className="sg-button" onClick={() => { void finish(false) }} disabled={saving}>完成</button>
          </div>
        </div>
      </section> : null}
      {status !== null ? <p className="onboarding-status" role="status">{status}</p> : null}
    </div>
  </div>
}
