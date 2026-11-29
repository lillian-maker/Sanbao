import type { ReactNode } from 'react'
import { Icon } from '../ui/icons.js'
import { SessionForkMenuItem } from './session-fork-menu-item.js'
import { MessageFlagMenuItem } from './session-message-flag.js'
import { submitDesktopFeedback, verifyDesktopFeedback } from './governance.js'
import { createDesktopSideChat } from './side-chats.js'
import { explainRefusal, recordRefusal } from '../ui/reason-copy.js'

/** W8-B: the settled reply's action row — copy / feedback / side-chat / more-menu — extracted
 *  so the flat transcript path and the turn-stream path render ONE implementation. Menu-open,
 *  note and feedback-request state stay with the view (the flag toggle writes the same note). */
export function SessionReplyActions({
  text, matterRef, sessionId, forkTurn,
  flagControls, assistantTurn, assistantFlagged, onToggleAssistantFlag,
  onSideChatChanged, onSuggest,
  menuOpen, onMenuOpenChange, note, onNote, feedbackRequestId, onFeedbackRequestId,
}: {
  readonly text: string
  readonly matterRef?: string
  readonly sessionId?: string | null
  /** The fork provenance's turn number — the durable turn when the stream knows it. */
  readonly forkTurn: number
  readonly flagControls: boolean
  readonly assistantTurn: number | null
  readonly assistantFlagged: boolean
  readonly onToggleAssistantFlag: () => void
  readonly onSideChatChanged?: () => void
  readonly onSuggest?: (text: string, forceAppend?: boolean) => void
  readonly menuOpen: boolean
  readonly onMenuOpenChange: (open: boolean) => void
  readonly note: string
  readonly onNote: (note: string) => void
  readonly feedbackRequestId: string | null
  readonly onFeedbackRequestId: (requestId: string | null) => void
}): ReactNode {
  return <>
    <div className="reply-actions" role="group" aria-label="回复操作">
      <button type="button" className="icon-button" aria-label="复制回复"
        onClick={() => {
          const writeText = typeof navigator !== 'undefined' ? navigator.clipboard?.writeText : undefined
          if (typeof writeText === 'function') {
            void writeText.call(navigator.clipboard, text).then(
              () => onNote('已复制回复内容到剪贴板。'),
              () => onNote('回复复制入口已记录；剪贴板写入未授权。'),
            )
          } else {
            onNote('回复复制入口已记录；本环境未提供系统剪贴板写入接口。')
          }
        }}><Icon name="copy" size={14} /><span className="icon-button-text">复制</span></button>
      <button type="button" className="icon-button" aria-label="评价回复"
        onClick={() => {
          void submitDesktopFeedback({ text: `评价回复：${text.slice(0, 120) || '空回复'}` }).then((outcome) => {
            if (outcome.kind === 'accepted') {
              onFeedbackRequestId(outcome.requestId)
              onNote(`已记录回复评价（回执 ${outcome.requestId}；仅保存在本机，遥测未启用）。`)
            } else {
              onNote('评价回复尚未接通服务写路径。')
            }
          })
        }}><Icon name="chat" size={14} /><span className="icon-button-text">评价</span></button>
      <button type="button" className="icon-button" aria-label="从回复新建侧聊"
        onClick={() => {
          if (matterRef === undefined || matterRef.trim() === '') {
            onNote('从回复新建侧聊尚未接通。')
            return
          }
          void createDesktopSideChat(matterRef).then((outcome) => {
            if (outcome.kind === 'created') {
              onNote(`已从当前回复新建侧聊 ${outcome.item.sideChatId}（派生自 ${outcome.item.sessionId}）。`)
              onSideChatChanged?.()
            } else if (outcome.kind === 'unknown') {
              onNote('从回复新建侧聊结果未知（网络或超时）。')
            } else {
              onNote(explainRefusal('从回复新建侧聊未完成', outcome.code))
            }
          })
        }}>⑂</button>
      <div className="reply-more-wrap">
        <button type="button" className="icon-button" aria-label="更多回复操作"
          aria-expanded={menuOpen}
          onClick={() => onMenuOpenChange(!menuOpen)}><span className="icon-button-text">更多</span>⋯</button>
        {menuOpen
          ? <div className="small-menu reply-more-menu" role="menu" aria-label="更多回复操作菜单">
            <button type="button" role="menuitem" onClick={() => {
              onMenuOpenChange(false)
              void submitDesktopFeedback({ text: `反馈回复：${text.slice(0, 120) || '空回复'}` }).then((outcome) => {
                if (outcome.kind === 'accepted') {
                  onFeedbackRequestId(outcome.requestId)
                  onNote(`已提交回复反馈（回执 ${outcome.requestId}；仅保存在本机，遥测未启用）。`)
                } else if (outcome.kind === 'unavailable') {
                  onNote(explainRefusal('反馈未提交', outcome.code, '未提交任何内容。'))
                } else if (outcome.kind === 'unknown') {
                  onFeedbackRequestId(outcome.requestId)
                  recordRefusal('反馈提交结果未知', outcome.code); onNote('反馈提交结果未知，请核对回执，勿重复提交。')
                } else {
                  onNote(explainRefusal('反馈被拒绝', outcome.code))
                }
              })
            }}>反馈此回复</button>
            <button type="button" role="menuitem" aria-label="引用此回复追问" onClick={() => {
              onMenuOpenChange(false)
              const quoteText = `> 引用回复：${text.slice(0, 120)}\n\n请基于上述结论补充确定性核算与可执行交付物：`
              if (onSuggest !== undefined) onSuggest(quoteText, true)
              onNote('已将该条回复作为引用上下文填入输入框。')
            }}>引用此回复追问</button>
            <button type="button" role="menuitem" aria-label="存为知识卡" onClick={() => {
              onMenuOpenChange(false)
              const dreamCmd = `/dream ${text.slice(0, 120)}`
              if (onSuggest !== undefined) onSuggest(dreamCmd, true)
              onNote('已把这条回复带入知识卡整理草稿。')
            }}>存为知识卡</button>
            <MessageFlagMenuItem visible={flagControls && assistantTurn !== null} flagged={assistantFlagged} onSelect={() => {
              onMenuOpenChange(false)
              onToggleAssistantFlag()
            }} />
            <SessionForkMenuItem sessionId={sessionId} turn={forkTurn} text={text} onNote={onNote} onClose={() => onMenuOpenChange(false)} />
          </div>
          : null}
      </div>
    </div>
    {note !== '' ? <p className="control-note" role="status">{note}
      {feedbackRequestId !== null
        ? <button type="button" className="text-button" aria-label="核对反馈回执" onClick={() => {
          void verifyDesktopFeedback(feedbackRequestId).then((v) => {
            if (v.kind === 'accepted') onNote(`反馈回执已核实（${v.requestId}）。`)
            else if (v.kind === 'refused') onNote(explainRefusal('反馈回执核对被拒绝', v.code))
            else onNote(v.kind === 'unavailable' ? explainRefusal('反馈回执暂时核对不到', v.code) : '反馈回执状态未知，请稍后重试。')
          })
        }}>核对反馈回执</button>
        : null}
    </p> : null}
  </>
}
