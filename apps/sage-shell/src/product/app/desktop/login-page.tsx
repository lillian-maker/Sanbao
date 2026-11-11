/** Locked Figma S001 (663:2 「01 登录」): the signed-out front door.
 *
 *  The design shows Google / 企业 SSO / 邮箱验证码 as three separate affordances. The app has
 *  exactly one auth act — the OIDC authorization flow, whose provider choice (social, enterprise
 *  SSO, email) happens on the Logto sign-in page the flow opens. Rendering three buttons that
 *  all fired the same request would fake a choice the client cannot make, so the surface keeps
 *  the designed layout and collapses the methods into the single real CTA. The divergence is
 *  recorded in the S001 evidence and ADR-0463.
 */
import type { ReactNode } from 'react'
import { Icon, SageBrandMark } from './icons.js'

export function LoginPage({ busy, notice, onLogin, onTrial }: {
  readonly busy: boolean
  readonly notice: string | null
  readonly onLogin: () => void
  readonly onTrial: () => void
}): ReactNode {
  return <div className="sage-desktop login-page" data-sage-screen="S001">
    <div className="login-card">
      <SageBrandMark width={64} height={82} className="login-mark" />
      <h1 className="login-title">登录 Sage</h1>
      <p className="login-tagline">出海品牌的 AI 数字同事与多专家协作工作台</p>
      <button type="button" className="login-primary" aria-label="使用账号登录" disabled={busy} onClick={onLogin}>
        <Icon name="user" size={18} />
        {busy ? '等待授权…' : '使用账号登录'}
      </button>
      <p className="login-hint">登录将打开系统浏览器完成账号授权。</p>
      {notice !== null && notice !== '' ? <p className="login-note" role="status">{notice}</p> : null}
      <p className="login-terms">继续即表示同意《服务条款》与《隐私政策》。</p>
      <button type="button" className="login-trial" aria-label="以本机试用身份进入" onClick={onTrial}>
        想先体验？以本机试用身份进入（数据只保存在本机）
      </button>
    </div>
  </div>
}
