---
title: main 历史重写——清除误提交的 182MB 备份二进制并 force-push GitHub
doc_type: other
module: process
topic: git-history-rewrite
status: stable
created: 2026-11-13
updated: 2026-11-13
owner: self
source: ai
---

# main 历史重写与 force-push

## Problem

`git push origin main` 被 GitHub 拒绝：`GH001: Large files detected`。Cascade 快照 `40319ebd`（旧 SHA `40319ebd`）误将本地备份 `Sage-0.1.0-prev.app` 的 457 个二进制文件纳入跟踪，其中 `Electron Framework` 单文件 182.22MB，超过 GitHub 100MB 上限。`3ab29196` 已把该目录移出索引（磁盘文件保留），但 blob 仍存在于待推送历史中。

推送前另发现：远端 `origin/main`（旧 SHA 线，tip `ae089b4b`，2026-11-09）与本地 main 是同一项目的两条 SHA 线，merge-base 为 `a21ffc01`（2026-09-09）。已验证远端 tip 的 tree 与本地 `66d625ef` 的 tree 逐字节一致（`adbe18ff…`），即远端全部内容已包含在本地历史中，本地另有 11-09 之后约 126 个提交的新工作。

## Decision

1. 备份：`git bundle create /tmp/sage-pre-filter-repo-20261113.bundle --all` + 旧 SHA 清单 `/tmp/pre-rewrite-log.txt`。
2. `git filter-repo --force --path .scratch/desktop-audit/backup --invert-paths`，仅从全部历史中移除该目录，其余内容不动。
3. 分块推送：GitHub 对整包推送两次返回 HTTP 408 / sideband disconnect；改为约 214→24→25 个提交的分块 fast-forward 推送，并显式走 `http://127.0.0.1:7890` 代理（直连间歇性超时）。
4. 首块 `0e941e54` 用 `--force-with-lease` 覆盖远端旧 SHA 线；其余分块均为 fast-forward。终态 `origin/main = ecd62319`（本地 HEAD），`git ls-remote` 已核验。

## Alternatives considered

- **压扁成一个快照提交**：丢失 1283 个提交的 granular 历史，否决。
- **merge 双 SHA 线**：把已作废的旧 SHA 线永久写入历史，否决。
- **推到新分支**：main 仍指旧线，达不到「最新版本在 main」的目标，否决。
- **git LFS migrate**：同样重写历史且引入 LFS 依赖，对单个误提交文件收益为零，否决。

## Consequences

- 约 109 个提交（旧 `40319ebb` 之后的全部本地提交）SHA 改变；`3ab29196` 因变为空提交被 prune。
- 文档/证据中指向旧 SHA 的引用在新历史上不可解析。关键对应关系（旧 → 新）：

| 旧 SHA | 新 SHA | 内容 |
| --- | --- | --- |
| `226e47ef` | `27479d4f` | 版本升到 0.1.5（DMG `source.commit` 原记录值） |
| `5401c12a` | `f6f1e53b` | 版本升到 0.1.4 |
| `6fab4db3` | `3ec740de` | Figma 缎带 S 应用图标 |
| `efc02db0` | `08ebc249` | 删除「已打开事项」冗余通知 |
| `2b46cae2` | `b58b0dd1` | 侧栏任务交互族 S2 |
| `74aac459` | `d018dfb0` | 会话过程装配层 A1 |
| `f12a35c2` | `5d5c31ce` | 会话投影族 A2 第一批 |
| `6e546639` | `78ece1e1` | 会话投影族 A2 第二批（标为重要） |
| `c6755c96` | `6fcc0641` | ADR-0448 批 1 删除壳层噪音 |
| `c0745171` | `59c0398d` | verify-candidate 仪器对齐（TODO-C01） |
| `3dbf7f65` | `ecd62319` | 0.1.5 r6 验证回执（重写后 HEAD） |

- 完整新历史中 `40319ebd` 快照及其余 audit 文件保留，仅 backup 二进制路径被移除；磁盘上的 `.scratch/desktop-audit/backup/` 文件不受影响。
- 远端旧 SHA 线成为孤儿提交；如其他机器持有该线克隆，需 reset 到新 main。
- 备份 bundle 存于 `/tmp/sage-pre-filter-repo-20261113.bundle`（临时目录，重启后失效；如需长期保留应移入 archive）。
