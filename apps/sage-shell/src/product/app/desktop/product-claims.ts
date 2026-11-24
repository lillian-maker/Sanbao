/** W6 (ADR-0507): product-level claims shared by the first-run surfaces (登录 S001 /
 *  引导 S002 / 关于), recovery copy, and the DMG window. The canonical home is
 *  `apps/sage-shell/config/first-run-copy.json` — the DMG guide text is rendered from it by
 *  `packaging-sage/scripts/render-dmg-guide.mjs`, and
 *  `desktop-first-run-copy.spec.ts` pins every key here equal to `claims.*` so the
 *  surfaces cannot drift into different words for the same fact. */
export const PRODUCT_CLAIMS = {
  internalChannel: '内测版',
  releaseChannel: '正式版',
  signingDisclosure: '本机自签名，未公证',
  developerIdDisclosure: 'Developer ID 签名，未公证',
  notarizedDisclosure: 'Developer ID 签名，已通过 Apple 公证',
  gatekeeperWarning: 'macOS 可能提示「无法验证开发者」或「已损坏」。',
  gatekeeperReason: '这是因为当前构建未经过 Apple 公证，不是公开发布版。',
  dataLocality: '数据只保存在这台电脑上，不会上传。',
  diagnosticsEntry: '设置 › 帮助与诊断',
  diagnosticsAction: '导出诊断包',
} as const
