---
title: device-instance-config 准入家族源码契约门禁与 D6 状态对账
doc_type: security
module: sage-shell
topic: device-instance-config-source-gate
status: stable
created: 2026-10-29
updated: 2026-10-29
owner: self
source: human+ai
---

# `device-instance-config` 准入家族源码契约门禁与 D6 状态对账

对应决策：[ADR-0421](../../../adr/ADR-0421.md)。

## Problem

1. **[ADR-0381](../../../adr/ADR-0381.md) 登记的门禁缺口：`sage-route-authority` 只按路径表给 `compliant`，未校验 `admitDeviceInstanceConfig` 的源码调用**（`scripts/gates/sage-route-authority.mjs:108-111`、`:282-284`）：
   - [ADR-0381](../../../adr/ADR-0381.md) 的备选方案表明确否决了「只把两条 path 塞进集合而不校验 `admitDeviceInstanceConfig` 契约」（「把审计标签改成通行证」）。
   - 然而 `scripts/gates/sage-route-authority.mjs` 的 `authorityFor()` 仅凭 `DEVICE_INSTANCE_CONFIG_ADMISSION_PATHS.has(path)` 即返回 `{ status: 'compliant', mode: 'device-instance-config-admission-unavailable-first' }`，从未读取或检查 `src/appservice/device-instance-config-admission.ts`、`src/main/instance-credential.ts` 与 `src/main/model-config.ts`。若任一端口删掉 `admitDeviceInstanceConfig` 调用或在调用前先调 `callBridgeAnswer`，门禁仍报绿（P-02）。
2. **文档状态与矩阵真实状态脱节**（`docs/adr/ADR-0381.md:3`、`docs/adr/README.md:388`、`docs/notes/proposed/architecture/2026-10-21-device-instance-config-admission-family.md:17`）：
   - `QDR.P06.settings.models.*` 的 11 行已在 `docs/specs/2026-09-27-sanbao-to-sage-ui-state-map.json` 中由真实路由驱动测试（`desktop-settings-model-routes.spec.tsx`）验证并升为 `verified` / `integrated`，但 ADR-0381 头部与索引仍写「D6 待取证 / 仍未升 verified」。

## Decision

1. **D1 · 在 `sage-route-authority` 新增 `deviceInstanceConfigAdmissionViolations` 与 3 项反向突变自测**：
   - 校验 `src/appservice/device-instance-config-admission.ts` 导出 `admitDeviceInstanceConfig`，对 `input.identitySession() === null` 返回具名拒绝码 `credential-identity-unavailable` / `model-config-identity-unavailable`。
   - 校验 `src/main/instance-credential.ts` 与 `src/main/model-config.ts` 分别以 `'credentials'` 与 `'model-config'` 调用 `admitDeviceInstanceConfig` 并在第一个 `await callBridgeAnswer(` 之前拦截 `admission.state === 'refused'`。
   - 在 `scripts/gates/sage-route-authority.test.mjs` 新增 3 项反向突变自测（去掉内核 `null` 检查、去掉 `instance-credential.ts` 门禁、去掉 `model-config.ts` 门禁），逐一验证判红。
2. **D2 · 同步 [ADR-0381](../../../adr/ADR-0381.md)、对应 Note 与索引中的 D6 完成状态，并收口 [物化根复用判据](../../proposed/architecture/2026-10-18-materialized-root-reuse-criteria.md) 的跨文档链接说明**。

## Alternatives considered

- **仅依赖 `test/model-config.spec.ts` 与 `test/instance-credential.spec.ts` 的单元测试而不进 `sage-route-authority`**：否决。`sage-route-authority` 将这两条路由标记为 `compliant / device-instance-config-admission-unavailable-first`，门禁自身必须验证该分类的前提在源码中成立（与 `matter-governance`、`draft-custody`、`side-chat` 家族同构）。

## Consequences

- `sage-route-authority.test.mjs` 68/68 通过；`device-instance-config` 家族从「路径集合白名单」升级为「内核 + 双端口源码位置守卫」。
