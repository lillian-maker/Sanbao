---
title: Qoder 观察原始记录（随附副本与来源登记）
doc_type: knowledge
module: sanbao-matrix
topic: qoder-capture-records-provenance
status: stable
created: 2026-10-21
updated: 2026-10-21
owner: self
source: human+ai
---

# Qoder 观察原始记录（随附副本与来源登记）

## 为什么有这份登记

`docs/specs/2026-09-27-sanbao-to-sage-ui-state-map.json` 的 203 行 `source.evidence`
引用了 21 个 `docs/qoder-*.md` / `docs/research/qoder/*.md` 路径。这些字符串来自
`vendor/sanbao-prototype/src/catalog-data.json`（上游 catalog，sha256 钉死）。

2026-10-21 核查发现：**这 21 个路径在 Sage 仓与上游 `sanbao_ui` 仓里都不存在**。

- 上游 `zjgulai/sanbao_ui` @ `879f1f14` 全树 261 文件、54 目录，`docs/` 下只有
  `core-observed-structure-calibration.md` 等 4 个文件与 `wiring/`，**无 `research/` 目录**；
  全树搜 `qoder|batch\d|capture` 只命中 2 个无关文件。
- Sage 仓 `git log --all`、`git fsck` 的 1025 个不可达 blob 里也没有。
- 上游 `scripts/prepare-static.mjs` 与一个 dangling README blob 都写文档在**原型仓的同级
  `../../docs/`**——即宿主工作区，不在任何一个 Git 仓内。

记录本身存在于本机三个位置的 `Sanbao` 工作区（非 Git 仓）。本目录是**随附副本**，
目的是让矩阵的 `source.evidence` 在换机器、换 clone 之后仍然可达、可复核。

## 来源

| 项 | 值 |
|---|---|
| 主来源 | `/Users/pray/project/Sage_hub/Sanbao/`（非 Git 仓，无 commit 级来源） |
| `docs/` 级文件 | `Sanbao/docs/`（mtime 2026-09-21） |
| batch 级文件 | `Sanbao/repository-snapshot/docs/research/qoder/`（mtime 2026-10-07，156 条目） |
| 备份副本 1 | `/Users/pray/产品库/Sanbao/`（research 目录 107 条目，是较旧/较少的镜像） |
| 备份副本 2 | iCloud `com~apple~CloudDocs/Sage_hub/Sanbao/` |
| 上游 catalog | `vendor/sanbao-prototype`，`sanbao_ui @ 879f1f14`，见 `vendor/sanbao-prototype.pin` |

**三份副本抽检（batch03 / batch15 / batch20）逐字节一致**。无第三份独立来源。

因为主来源不是 Git 仓，**这批文件没有 commit sha**。身份用内容哈希钉住，见下表。

## 随附清单（21 个文件，逐字节复制）

`docs/` 级（3）：

| 文件 | 字节 | sha256 |
|---|---|---|
| `docs/qoder-dsh-discovery.md` | 18947 | `219d4006d7f1c1706a4e25973337e4a9f299a7dd58f4309d201743bb3e2910f2` |
| `docs/qoder-observed-states.md` | 7937 | `50736aadce76b4532f483026f557ccdf14984032b7f54505027c5ca1a65c4eea` |
| `docs/qoder-static-candidates.md` | 18869 | `5425eb076c5be3dfe7dbead79e52023faf144bf0a637dc9404a0beffa953acd5` |

`docs/research/qoder/` 级（18）：

| 文件 | sha256 |
|---|---|
| `batch03-capture.md` | `dcbe915d85bb309cbd5e71035a2866a1c8c9c40ea645e3662127ebedd6454cc6` |
| `batch05-capture.md` | `38ae05fd5328b25db89cc97a24492bb13664bd4f98b060e51215cdb833b4a0ea` |
| `batch06-capture.md` | `3327cf7f2a96be77adfa916a8990ffc4a46bbd75ab9ba1c31682cfba89cf633d` |
| `batch07-capture.md` | `30b607495e9520cb70ecab4df43d18ae0f364ed673863c3e321aaf55f8a7c6c0` |
| `batch08-capture.md` | `3524d0668e266cc9e1d569812f285135cc43174afcef28448d377eaaa593c81c` |
| `batch09-capture.md` | `a99e69984098e862d74264d8102ae21c8c7edeb635adcc85b0712bf0f72c94bd` |
| `batch10-capture.md` | `e9938056dbb3011914ec0633679293a4255659bd942af0a1e5b700f8c3e3aa89` |
| `batch11-capture.md` | `97fc238d06d761e4c8a99396fd302be8accfdbb20c2e22ddf9b610015399c745` |
| `batch12-capture.md` | `1c17e13b8b178a4a30ce845b7ad9cdb9797cb0a800e682133f044b677b69274f` |
| `batch13-capture.md` | `86bf57d439ad3fb2d5f6d41d404f22c364881b3932d20a7e8325435bd3986b38` |
| `batch14-capture.md` | `90b0ffb6d6c2e7244b03f57be5aced43e28c3bc10bbd9cc692e3f267fb129f71` |
| `batch15-capture.md` | `358d0909b958730ce8fa6ad067cdf40f5e928a8eedd8191af566297ce7aa699d` |
| `batch16-capture.md` | `b5ae75dd086a1885099d68736a46625288f4173778864c1aeac8cc70222671d5` |
| `batch17-capture.md` | `46112b841b50d41ce7064c7c456ff92952df2d630b9a046aca43802b8122570a` |
| `batch18-capture.md` | `2f8b7288af95a862d0a07419bfbd2a1ef3082d2553b471353e4001b669d859ca` |
| `batch19-capture.md` | `7e60797f6d28d37ca644bee39d800ee94a4aa3a9d0e8be01733a7e762f5f2802` |
| `batch20-capture.md` | `70aeceffdb7a0173c44240c3f39f36a4e63bf0444da2708c7192d4d5c06251c4` |
| `qoder-dsh-discovery.md`（research 版，19241 字节） | `bab51ebc98be28cd9b39aa51fe1766c5191d54f5f0ec081cad9be45f4f85163a` |

**两个 `qoder-dsh-discovery.md` 是不同版本，不是重复**：`docs/` 版 18947 字节、research 版
19241 字节（后者多一段 2026-10-07 状态注记）。矩阵把它们当两个不同路径引用
（24 次 / 7 次），所以两个版本各放各的位置。


## 补漏：batch21-capture.json（2026-10-21 二次随附）

首次随附只收了 18 份 `.md`，漏掉一份 `.json`。矩阵另有 3 条模型行引用它：

| 文件 | 字节 | sha256 |
|---|---|---|
| `batch21-capture.json` | 6320 | `9ea6bb92a0d17cab0fa43c5d4ebe56e8bf296865621a49b6263ae7a19b9c6415` |

引用它的 3 行：`QDR.P06.settings.models.add.openai-compatible`、
`QDR.P06.settings.models.openai-compatible.api-type.open`、
`QDR.P06.settings.models.add.anthropic-compatible`（QB21-01/02/03）。

源目录同批还有 `batch21-evidence/`（30 个 AX 日志 / OCR / PNG）与
`batch21-implementation-receipt.json`，矩阵未引用，未随附。

## 没随附的文件（不在本条范围）

- `batch01`：原始采集正文名为 `docs/qoder-capture-batch01.md`，矩阵未引用它，未随附。
- `batch02`：**没有 capture 正文**（只有 catalog-reconciliation、dsh-contracts、
  entry-inventory、figma-handoff、figma-map、artifacts、interaction-edges、implementation-receipt）。
  矩阵也未引用。
- `batch04`、`batch21` 及之后：矩阵未引用，未随附。
- `qoder-coverage-register.csv`（31208 字节）：矩阵未直接引用，未随附。

## 可追溯边界（诚实写清楚）

1. **随附副本证明的是「这些文字当时被写下来了」，不是「观察本身正确」。**
   记录里的「AX 与截图一致」这类断言，仍无原始 AX 树或截图文件可复核——
   batch15 自己就写着「工具未提供可导出的原图文件路径，不伪造截图编号或文件来源」。
2. **主来源不是 Git 仓**，所以这批文件没有 commit 级来源，只有内容哈希。
   本目录的副本**是**入库的，因此从本提交起它们有了自己的 git 历史。
3. **异机交接**：`AGENTS.md` 要求不得依赖 Sage 同级 Sanbao 目录。随附正是为了解掉这个依赖；
   但随附之后，矩阵的 `source.evidence` 指向仓内副本，不再指向仓外。
4. 上游 `sanbao_ui` 仓**永远不会有**这些文件（它只含应用子树）。若将来重新 vendor 上游，
   这些路径仍会悬空——届时看本目录，不看上游。
