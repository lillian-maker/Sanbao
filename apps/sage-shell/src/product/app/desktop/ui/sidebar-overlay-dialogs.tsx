import type { ReactNode } from 'react'
import { Modal } from './dialog.js'
import { MenuSurface } from './menu-surface.js'
import type { SidebarMatterGroup } from '../desktop-sidebar-shell.js'

/** UX-W3-4: mutually-exclusive overlay union for Sidebar menus and modal dialogs. */
export type SidebarOverlay =
  | { readonly kind: 'none' }
  | { readonly kind: 'ws-menu'; readonly key: string }
  | { readonly kind: 'ws-dialog'; readonly mode: 'rename' | 'delete'; readonly key: string; readonly label: string }
  | {
      readonly kind: 'matter-menu'
      readonly matterRef: string; readonly title: string
      readonly pinned: boolean; readonly unread: boolean; readonly workspaceRef: string | null
      readonly x: number; readonly y: number; readonly moveOpen: boolean
    }
  | { readonly kind: 'matter-dialog'; readonly mode: 'rename' | 'archive'; readonly matterRef: string; readonly title: string }

export const NO_SIDEBAR_OVERLAY: SidebarOverlay = { kind: 'none' }

export interface SidebarOverlayDialogsProps {
  readonly overlay: SidebarOverlay
  readonly wsRenameTitle: string
  readonly onWsRenameTitleChange: (value: string) => void
  readonly wsDialogBusy: boolean
  readonly wsDialogNote: string
  readonly onCloseWsDialog: () => void
  readonly onSubmitWorkspaceMutation: () => void
  readonly matterGroups?: readonly SidebarMatterGroup[]
  readonly onCloseMatterMenu: (title: string) => void
  readonly onOpenMatterDialog: (mode: 'rename' | 'archive') => void
  readonly onRunMatterBatch: (op: 'pin' | 'unpin' | 'mark-read' | 'mark-unread') => void
  readonly onToggleMatterMove: () => void
  readonly onPickMatterMove: (workspaceRef: string | null) => void
  readonly matterRenameTitle: string
  readonly onMatterRenameTitleChange: (value: string) => void
  readonly matterArchiveGround: 'completed' | 'stopped'
  readonly onMatterArchiveGroundChange: (value: 'completed' | 'stopped') => void
  readonly matterDialogBusy: boolean
  readonly matterDialogNote: string
  readonly onCloseMatterDialog: () => void
  readonly onSubmitMatterDialog: () => void
}

export function SidebarOverlayDialogs(props: SidebarOverlayDialogsProps): ReactNode {
  const { overlay } = props
  if (overlay.kind === 'ws-dialog') {
    return <Modal className="sidebar-ws-dialog" role={overlay.mode === 'delete' ? 'alertdialog' : 'dialog'}
      label={overlay.mode === 'rename' ? '编辑工作区' : '移除工作区'}
      onClose={props.onCloseWsDialog} restoreFocus={false}
      closeOnBackdrop={overlay.mode !== 'delete' && !props.wsDialogBusy}
      closeOnEsc={!props.wsDialogBusy}
      initialFocus={overlay.mode === 'rename' ? 'input' : '[data-role="cancel"]'}>
      {overlay.mode === 'rename'
        ? <>
          <h2>编辑工作区</h2>
          <label className="sidebar-ws-field">名称
            <input value={props.wsRenameTitle} maxLength={200} disabled={props.wsDialogBusy}
              onChange={(event) => props.onWsRenameTitleChange(event.target.value)} />
          </label>
          <div className="sidebar-ws-actions">
            <button type="button" className="text-button" data-role="cancel" disabled={props.wsDialogBusy} onClick={props.onCloseWsDialog}>取消</button>
            <button type="button" className="primary-button" disabled={props.wsDialogBusy || props.wsRenameTitle.trim() === '' || props.wsRenameTitle.trim() === overlay.label}
              onClick={props.onSubmitWorkspaceMutation}>保存</button>
          </div>
        </>
        : <>
          <h2>移除工作区</h2>
          <p className="sidebar-ws-note">移除「{overlay.label}」的注册，不删除本机文件；其任务将归入「未关联工作区」。</p>
          <div className="sidebar-ws-actions">
            <button type="button" className="text-button" data-role="cancel" disabled={props.wsDialogBusy} onClick={props.onCloseWsDialog}>取消</button>
            <button type="button" className="primary-button" data-danger="true" disabled={props.wsDialogBusy}
              onClick={props.onSubmitWorkspaceMutation}>移除工作区</button>
          </div>
        </>}
      {props.wsDialogNote !== '' ? <p className="sidebar-ws-note" role="status">{props.wsDialogNote}</p> : null}
    </Modal>
  }

  if (overlay.kind === 'matter-menu') {
    const moveTargets = (props.matterGroups ?? []).filter((group) => group.key !== '__unassigned__' && group.key !== overlay.workspaceRef)
    const moveHasTargets = moveTargets.length > 0 || overlay.workspaceRef !== null
    return <MenuSurface className="small-menu sidebar-tree-matter-menu" label={`任务 ${overlay.title} 操作`}
      style={{ left: overlay.x, top: overlay.y }}
      onClose={() => props.onCloseMatterMenu(overlay.title)}>
      <button type="button" className="sg-menu-item" role="menuitem"
        onClick={() => props.onOpenMatterDialog('rename')}>重命名</button>
      <button type="button" className="sg-menu-item" role="menuitem"
        onClick={() => props.onRunMatterBatch(overlay.pinned ? 'unpin' : 'pin')}>{overlay.pinned ? '取消置顶' : '置顶任务'}</button>
      <button type="button" className="sg-menu-item" role="menuitem"
        onClick={() => props.onRunMatterBatch(overlay.unread ? 'mark-read' : 'mark-unread')}>{overlay.unread ? '标为已读' : '标为未读'}</button>
      {moveHasTargets
        ? <div className="sidebar-tree-move">
          <button type="button" className="sg-menu-item" role="menuitem" aria-expanded={overlay.moveOpen}
            onClick={props.onToggleMatterMove}>移动到工作区</button>
          {overlay.moveOpen
            ? <div className="sidebar-tree-move-list" role="group" aria-label="选择目标工作区">
              {moveTargets.map((group) => <button type="button" key={group.key} role="menuitem"
                onClick={() => props.onPickMatterMove(group.key)}>{group.label}</button>)}
              {overlay.workspaceRef !== null
                ? <button type="button" role="menuitem" onClick={() => props.onPickMatterMove(null)}>未关联工作区</button>
                : null}
            </div>
            : null}
        </div>
        : null}
      <button type="button" className="sg-menu-item" role="menuitem" data-danger="true"
        onClick={() => props.onOpenMatterDialog('archive')}>归档任务</button>
    </MenuSurface>
  }

  if (overlay.kind === 'matter-dialog') {
    return <Modal className="sidebar-ws-dialog" role={overlay.mode === 'archive' ? 'alertdialog' : 'dialog'}
      label={overlay.mode === 'rename' ? '重命名任务' : '归档任务'}
      onClose={props.onCloseMatterDialog} restoreFocus={false}
      closeOnBackdrop={overlay.mode !== 'archive' && !props.matterDialogBusy}
      closeOnEsc={!props.matterDialogBusy}
      initialFocus={overlay.mode === 'rename' ? 'input' : '[data-role="cancel"]'}>
      {overlay.mode === 'rename'
        ? <>
          <h2>重命名任务</h2>
          <label className="sidebar-ws-field">名称
            <input value={props.matterRenameTitle} maxLength={200} disabled={props.matterDialogBusy}
              onChange={(event) => props.onMatterRenameTitleChange(event.target.value)} />
          </label>
          <div className="sidebar-ws-actions">
            <button type="button" className="text-button" data-role="cancel" disabled={props.matterDialogBusy} onClick={props.onCloseMatterDialog}>取消</button>
            <button type="button" className="primary-button" disabled={props.matterDialogBusy || props.matterRenameTitle.trim() === '' || props.matterRenameTitle.trim() === overlay.title}
              onClick={props.onSubmitMatterDialog}>保存</button>
          </div>
        </>
        : <>
          <h2>归档任务</h2>
          <p className="sidebar-ws-note">归档「{overlay.title}」：任务移出侧栏与进行中列表，可在归档管理中恢复；本机文件与会话记录保留。</p>
          <div className="sidebar-ws-ground" role="radiogroup" aria-label="归档依据">
            <label><input type="radio" name="matter-archive-ground" checked={props.matterArchiveGround === 'completed'} disabled={props.matterDialogBusy}
              onChange={() => props.onMatterArchiveGroundChange('completed')} />已完成</label>
            <label><input type="radio" name="matter-archive-ground" checked={props.matterArchiveGround === 'stopped'} disabled={props.matterDialogBusy}
              onChange={() => props.onMatterArchiveGroundChange('stopped')} />已停止</label>
          </div>
          <div className="sidebar-ws-actions">
            <button type="button" className="text-button" data-role="cancel" disabled={props.matterDialogBusy} onClick={props.onCloseMatterDialog}>取消</button>
            <button type="button" className="primary-button" data-danger="true" disabled={props.matterDialogBusy}
              onClick={props.onSubmitMatterDialog}>归档任务</button>
          </div>
        </>}
      {props.matterDialogNote !== '' ? <p className="sidebar-ws-note" role="status">{props.matterDialogNote}</p> : null}
    </Modal>
  }

  return null
}
