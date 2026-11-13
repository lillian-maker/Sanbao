# Sage

Sage 是面向跨境电商经营的桌面 AgenticOS。当前仓库以自有 `apps/sage-shell/` 为产品壳，通过 Capability Adapter 消费 Harness runtime；Sanbao 原型提供交互输入，Career 提供经营事项语义，历史插件暂时隔离、按需重新接入。

> 当前开发状态：**Sanbao 完整复刻面是 Sage 默认桌面**（[ADR-0265](docs/adr/ADR-0265.md)～[ADR-0267](docs/adr/ADR-0267.md)），206 状态接线进行中（[tracked 矩阵](docs/specs/2026-09-27-sanbao-to-sage-ui-state-map.json)）；Sage 0.1.0 已有本机自签内测 DMG 链（[ADR-0271](docs/adr/ADR-0271.md)），无 Developer ID / 公证 / 公开发布资格。异机交接与本轮清理边界见 [交接记录](docs/notes/implemented/process/2026-10-06-portable-cleanup-and-handoff.md)；BASE-01～05 的恢复与隔离边界见 [ADR-0160](docs/adr/ADR-0160.md)。
>
> 历史本地制品最高见 **v2.5.0**（DSH 2.0.10 / runtime 0.1.5-rc.2）；其正式发布状态与唯一分发渠道仍待核验。legacy 产品线已于 2026-11-14 随 Tier E 从仓库退役删除（见下节），相关 DMG 仅存在于已发货制品与 GitHub Releases 历史附件，不代表 Sage 已完成发布。

## 当前主线

| 模块 | 目录 | 当前边界 |
| --- | --- | --- |
| Sage 产品壳 | `apps/sage-shell/` | Electron 壳、产品状态、Capability Adapter、独立 profile / 数据根；本批不新增 UI |
| Sage 候选资产 | `assets/sage/` | 仅供内部工程验收；权属、商标、视觉批准和 release gate 仍未通过 |
| Harness runtime 参照 | `vendor/dsh-desktop/` | pin 的只读能力底座，不拥有 Sage 产品 UI |
| 产品决策 | `docs/adr/ADR-0159.md`、`docs/adr/ADR-0160.md` | 自有桌面端、活动仓基线、历史能力隔离与验收边界 |
| Sanbao 承载面来源 | `vendor/sanbao-prototype/`（`vendor/sanbao-prototype.pin`） | 收纳副本：surface、矩阵再生成与 crawl 的仓内默认来源；Sage 同级快照仓仅为历史回退 |
| 当前任务入口 | [集成票据](docs/plans/2026-10-05-sanbao-in-sage-integration-tickets.md) + [tracked 矩阵](docs/specs/2026-09-27-sanbao-to-sage-ui-state-map.json) | T01–T14 与 DMG-INTERNAL；票据只写范围与依赖，进度只读矩阵逐行事实 |

## Legacy 产品线（已退役）

旧 DSH/LUTE 产品线已于 2026-11-14 随 Tier E 剪枝从仓库删除：`packages/`（装配包
`dsh-task-board-local` 后于同日裁决退出 `COMPOSED_PACKAGES` 并删除，装配机制见
`apps/sage-shell/src/profile/layout.ts`）、
`packaging/`、`dsh-patches/`、`brand/`、`shared/`、`vendor/dsh-worktable`、
`vendor/worldpilot.pin`、legacy 门禁注册表与 `scripts/` 下全部 legacy 工具。
历史决策与理由保留在 `docs/adr/` 与 `docs/notes/`；退役边界记录见
[notes/implemented/process/2026-11-14-tier-e2b-legacy-scripts-retirement.md](docs/notes/implemented/process/2026-11-14-tier-e2b-legacy-scripts-retirement.md)。

| 模块 | 目录 | 当前边界 |
| --- | --- | --- |
| 文档 | `docs/`（ADR/架构/计划/白屏排查手册） | 决策与知识资产；指向已删路径的叙述按历史记录保留 |
| 发布清单 | `release/` | legacy DMG 的 sha256 完整性清单，保留作已发货制品证据（ADR-0057/0058） |

## 历史安装资料（非 Sage.app，仅存量 DMG 持有者）

### 客户安装（legacy DMG）

1. 从 [Releases](https://github.com/zjgulai/lute-dsh-platform/releases) 下载 `DSH-Desktop-LUTE-<版本>-mac-arm64.dmg`
2. 双击挂载 → 终端 `cd "/Volumes/DSH Desktop LUTE <版本>" && bash install.sh`；或双击 `LUTE Setup.app` 走向导
3. 安装后重启 DSH Desktop，重新授权 TCC：只需 **辅助功能** 与 **屏幕录制** 两项
   （不要授「输入监控」，它并非必需；「自动化」同样不生效）

> 仅支持 Apple 芯片 Mac（arm64，macOS 13+）。签名身份为固定自签证书（`LUTE Code Signing`）但**未公证**，
> 首启会被 Gatekeeper 拦（右键 → 打开）；**未公证与签名身份是两件事**：前者决定放行，后者决定 TCC 授权能否跨版本存活。
> 原安装手册/安装卡随 `packaging/` 退役删除；DMG 内附安装说明仍可用。
- 故障排查：`docs/dsh-desktop-white-screen-playbook.md`（DSH Desktop 白屏等二次开发常见故障速查，索引见 `docs/README.md`）。

## 历史版本与发布（legacy，已退役）

- 版本：平台侧使用单一版本 `vX.Y.Z`（git tag = 打包版本）；`CHANGELOG.md`（根）汇总变更。
- 发布链：`packaging/` 构建 DMG → GitHub Releases 附件 + `release/<version>.sha256` 入库清单的流程已随 Tier E 退役；`release/` 既有清单保留。
- Sage 内测 DMG：`packaging-sage/` 独立链（本机自签 `Sage Local Code Signing`、未公证、仅内测），流程见 [ADR-0271](docs/adr/ADR-0271.md) 与 `packaging-sage/README.md`。

## 开发与验收

```bash
pnpm run gate               # Sage BASE 提交前门禁：壳质量、边界、数据隔离、路径与 ADR
pnpm run gate:full          # Sage BASE 推送前门禁；当前与 quick 使用同一必跑集合
pnpm run test:gate          # Sage BASE 门禁自身的反向测试
```

规则与分层见 [AGENTS.md](AGENTS.md)；门禁校验项与阻塞级别见 [docs/architecture.md](docs/architecture.md) 第 0 节。

## 决策与贡献

- 架构决策：`docs/adr/`（ADR-NNNN，模板与索引见目录内 README）。
- 贡献：PR 制（main 分支保护），Conventional Commits，PR 模板见 `.github/`。
- 安全红线：凭证不进仓库（.env/credentials 已被 .gitignore），提交前执行 secret 扫描。

## License

[MIT](LICENSE)
