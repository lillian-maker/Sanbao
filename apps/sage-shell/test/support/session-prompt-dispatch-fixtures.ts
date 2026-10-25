/**
 * dispatch spec 两半共用的夹具。
 *
 * 单测半与 e2e 半测的是同一条会话线，必须用同一个 matter/revision 与同一份
 * 「已观测预设」事实；复制成两份就是 P-07 一条事实多个家。其余夹具按归属各自持有。
 */
import type { RuntimeEffectiveObservation } from '../../src/protocol.js'

export const MATTER_ID = 'matter:sage.dispatch-1'
export const REVISION_ID = 'revision:sage.dispatch-1'

export const OBSERVED: RuntimeEffectiveObservation = {
  kind: 'observed',
  defaultPresetId: 'preset:sage-default',
  presets: [{ id: 'preset:sage-default', isDefault: true }],
}
