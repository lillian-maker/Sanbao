/** Number, time and error wording shared by the conversation workflow cards. */
import type { DesktopCopyCatalog } from '../ui/copy-catalog-en.js'
import { isStoreSignInCode } from './store-catalog-client.js'

export type StoreRunCopy = DesktopCopyCatalog['storeRun']
export type StoreRunLang = 'zh' | 'en'

export function fillCopy(template: string, values: Readonly<Record<string, string | number>>): string {
  return template.replace(/\{([a-z]+)\}/gu, (whole, key: string) => key in values ? String(values[key]) : whole)
}

/** The website prints "0 credit", "1 credit" and "2 credits" in both languages. */
export function credits(value: number, lang: StoreRunLang): string {
  const amount = value.toLocaleString(lang === 'en' ? 'en-US' : 'zh-CN', { maximumFractionDigits: 2 })
  return `${amount} ${value === 0 || value === 1 ? 'credit' : 'credits'}`
}

export function moment(value: string, lang: StoreRunLang): string {
  const at = Date.parse(value)
  if (!Number.isFinite(at)) return ''
  return new Date(at).toLocaleString(lang === 'en' ? 'en-US' : 'zh-CN', {
    month: lang === 'en' ? 'short' : 'long', day: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  })
}

export function appealCountdown(deadline: string, now: number, copy: StoreRunCopy): string {
  const at = Date.parse(deadline)
  if (!Number.isFinite(at)) return ''
  const left = at - now
  if (left <= 0) return copy.countdownClosed
  const minutes = Math.floor(left / 60_000)
  const days = Math.floor(minutes / 1440)
  const hours = Math.floor((minutes % 1440) / 60)
  return days > 0
    ? fillCopy(copy.countdownDays, { days, hours })
    : fillCopy(copy.countdownHours, { hours, minutes: minutes % 60 })
}

const ERROR_COPY: Readonly<Record<string, keyof StoreRunCopy>> = {
  'store-unavailable': 'errorUnavailable',
  RATE_LIMITED: 'errorRateLimited',
  DAILY_LIMIT_REACHED: 'errorDailyLimit',
  WORKFLOW_NOT_READY: 'errorNotReady',
  QUOTE_EXPIRED: 'errorQuoteExpired',
  QUOTE_REJECTED: 'errorQuoteRejected',
  TRIAL_USED: 'errorTrialUsed',
  INPUT_INVALID: 'errorInputInvalid',
  RUN_FINISHED: 'errorRunFinished',
  RUN_NOT_RETRYABLE: 'errorNotRetryable',
  APPEAL_EXISTS: 'errorAppealExists',
  APPEAL_WINDOW_CLOSED: 'errorAppealClosed',
  APPEAL_OPEN: 'errorAppealOpen',
  APPEAL_DECIDED: 'errorAppealDecided',
  ACCOUNT_REQUIRED: 'errorAccount',
  ACCOUNT_UNAVAILABLE: 'errorAccount',
}

/** The visible sentence for a refusal. The code itself only rides `data-reason`. */
export function storeErrorText(code: string, copy: StoreRunCopy): string {
  if (isStoreSignInCode(code)) return copy.errorSignIn
  const key = ERROR_COPY[code]
  return key === undefined ? copy.errorGeneric : copy[key]
}

export interface StoreInlineError {
  readonly text: string
  readonly reason?: string
}

export const errorOf = (code: string, copy: StoreRunCopy): StoreInlineError => ({ text: storeErrorText(code, copy), reason: code })
