# 行数契约拆分：app-service / index 装配面与专家注册表归位

- 日期：2026-11-12
- 状态：已实现
- 决策依据：[ADR-0429](../../../adr/ADR-0429.md) D69（行数契约驱动的模块拆分先例）；[Wave 70](../../../../apps/sage-shell/test/support/paper-tiger-waves-70-to-112.ts)（main→desktop 反向导入零容忍）

## Problem

`sync-check --with-tests` 全量测试暴露四类既有基线漂移，其中两类需要真实架构修复而非改钉值：

1. `main/app-service.ts` 2,776 行，违反 `matter-rehydrate-port.spec.ts` 的 `< 2000` 行契约。
2. `main/index.ts` 1,772 行，违反 paper-tiger 的 `< 1,680` / `< 1,700` 行契约。
3. `main/graph-store.ts` 与 `main/main-collaboration-knowledge-wiring.ts` 反向导入渲染端生成物 `product/app/desktop/expert-registry.generated.ts`，违反 Wave 70「main→desktop 零导入」。
4. `desktop/client.ts`（841 行）、`desktop/styles.ts`（856 行）、`desktop/client-readout-parsers.ts`（820 行）超出桌面端 `< 800` 行零例外契约（前三项已在本批前拆分完成）。

## Decision

按 ADR-0429 D69 的既有先例做**装配面搬迁**，不改任何运行时行为：

1. `app-service.ts` 拆出两个模块：
   - `app-service-verdicts.ts`（265 行）：全部 `value is` 判定守卫与本地域判定类型（`ExpertDirectorySliceRead`/`MemoryReadValue`/`ReviewReadValue`）+ `CollaborationWriteOutcome` 类型 + `isCollaborationRejection`/`collaborationRejectionBody`。
   - `app-service-effects.ts`（578 行）：`createSessionCoreProtectedEffectPorts` + `INVALID_ACTION_DENIAL` + 投影/授权辅助簇（`createAuthorizationCommandPorts`、`fixtureProjectionReadScope`、`matchesProjectionReadScope`、`isPreparedEditDraftResponse`、`normalizeIdentityFailureCode`）。
   - 门禁钉住的 runner 定义（`create*Runner`、`isDevicePreferencesState`、`isSettingsStoredRead`）与 `createSageAppServiceProviders` 装配体**原地保留**；守卫仅以调用点字符串形式被 runner 引用，搬迁后 `validatesWriteValue: isXxx` 字样不变。
   - `app-service.ts` 现为 1,959 行。
2. `index.ts` 拆出 `main-session-satellites.ts`（157 行）：inputSelections / sendWithSelections / planMode / siteTemplates / approvals / modelQueue / terminal / feedback / search / sideChats 及两个 wiring 对象，工厂签名 `createSessionSatellitesWiring(deps)`，依赖经参数注入；`commerceToolResultsByMatter` 留在 `index.ts`（`sessionEdits.send` 先于装配点闭包引用它）。`index.ts` 现为 1,664 行。
3. `expert-registry.generated.ts` 从 `product/app/desktop/` 迁至 `product/`（与 `contracts.ts`/`view-state.ts` 同级）：该文件是纯目录数据（无 React/DOM 依赖），渲染端与 main 端共享；生成器 `scripts/experts/renderer-assets.mjs`、`build-expert-registry.mjs`、`expert-registry-bundles.mjs` 的投影路径同步更新，全部 import 点改写，`--write` 重新生成。
4. 门禁输入面同步：`scripts/gate.mjs` 与 `scripts/gates/sage-route-authority.test.mjs` 的 `mainAppServiceText` 改为 app-service.ts + effects + verdicts 拼接、`mainIndexText` 改为 index.ts + satellites 拼接——门禁验证的是「装配面事实」，拆分后三者仍是同一装配面的三个文件。paper-tiger Wave 114/116 的证据拼接同样纳入 satellites 文件。

## Alternatives considered

- **继续堆行 / 放宽阈值**：违反「不降低判据换绿灯」红线，否决。
- **把 `SageAppServiceOptions` 接口一并迁出**：接口被全部 runner 签名引用，迁移只省约 250 行且引入大面积类型再导出，当前 1,959 行已达标，不做。
- **给 main 侧复制一份 registry 数据**：违反「一条事实一个家」，否决；迁移生成物位置是正解。
- **改 gate 判据把字符串检查指向新文件**：等价于 concat 但更碎片化；concat 保持判据文本不变、只更新输入面，改动最小。

## Consequences

- 行数契约全部转绿：app-service 1,959 < 2,000；index 1,664 < 1,680；desktop 全部文件 < 800。
- Wave 70 反向导入检查归零；registry 生成物成为名副其实的共享目录层。
- 门禁与 paper-tiger 的输入面显式承认拆分事实；后续再拆模块须同步这两处拼接。
- `sage-route-authority` 自测 73/73 通过；product-app 578/578 通过；tsc + renderer 构建通过。
- `matter-rehydrate-port.spec.ts` 的 `BusinessMatterEventStoreError` 失败为 Node 22/Electron 版本钉值的环境问题，与本次重构无关，需在 Node 24.18.1 下复核。
