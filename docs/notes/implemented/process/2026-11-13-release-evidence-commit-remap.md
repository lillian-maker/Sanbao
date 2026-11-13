# Sage 0.1.5 发布证据 source.commit 重写后重映射

## Problem

2026-11-13 历史重写（`git filter-repo` 移除 `.scratch/desktop-audit/backup/`）改变了全部提交 SHA。0.1.5 内测 DMG 的发布证据记录 `source.commit = 226e47efb64dd9e32c57584009c5bc2c3b32cc88`（重写前 SHA），该对象在新历史中不存在，`sage-release-evidence` 门禁的 `git merge-base --is-ancestor` 检查失败，Sage gate 唯一红灯。

已分发的 DMG 不可变：其内嵌 `sage-build.json` 永远记录 `226e47ef`。重跑 accept-dmg / promote-evidence 也无法产生新证据——`readInstalledSourceCommit` 读到的仍是 `226e47ef`，同样过不了祖先检查。

## Decision

把证据中的 source commit 从重写前 SHA 重映射为重写后同一源状态的规范 SHA `27479d4ffc926d05ee73eab4d31d3de1847db154`：

- 树等价已证：重写前 bundle 中 `226e47ef^{tree}` = `5c1d3032a4ab57a6c02284eb016a97fbd12f2638`，与新历史 `27479d4f^{tree}` 完全一致。DMG 构建源状态未变，仅提交标识变了。
- 修改 4 个证据 JSON 共 5 处字段（40→40 字符等长替换，字节数不变）：
  - `current-release-manifest.json` → `source.commit`
  - `8ff9dbb2…-9ae888b2638d8fb2/acceptance-result.json` → `expectedSourceCommit`、`artifact.sourceCommit`
  - `8ff9dbb2…-9ae888b2638d8fb2/sage-build.json` → `source.commit`
  - `2026-11-13-verify-candidate-0.1.5-r6-result.json` → `candidate/sourceCommit`
- 同步重算 manifest `files[]` 中两个被改 JSON 的 sha256（bytes 不变）。
- 未触碰 `sourceEvidenceSha256` 字段——它哈希的是原始验收文件字节，属历史事实。
- 正文 Note（`2026-11-13-sage-015-release.md` 等）保留原 SHA 作为历史记录；新旧 SHA 对照的唯一权威表在 [历史重写留痕](2026-11-13-main-history-rewrite-and-force-push.md)。

## Alternatives considered

- **从当前 HEAD 重建 DMG 并重新验收晋升**：被否。已分发的 0.1.5 build 1 DMG 证据仍悬空；且剪枝提交改变了构建输入，新 DMG 是不同工件，需要新版本号与新一轮分发，成本与收益不匹配。
- **削弱门禁**（接受任意 SHA / 跳过祖先检查）：被否。门禁语义是"发布工件必须对应仓库内已提交源状态"，重映射后该语义依然成立。
- **保持红灯并文档化**：被否。`pnpm run gate` 必须绿灯才是有效验收基线。

## Consequences

- `sage-release-evidence` 恢复通过；Sage gate 回到全绿。
- 证据链现在指向新历史中真实存在的提交；DMG sha256、签名、验收事实全部未变。
- 审计路径：任一旧 SHA 可在历史重写留痕的对照表中译回新 SHA。
