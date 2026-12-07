# Stitch Design System Assets (`Sage2.0`)

本目录保存由 Google Stitch 与 `@google/design.md@0.4.0` 同步沉淀的设计系统资产。页面结构与左侧栏拓扑的唯一权威仍为 Figma `dnmr3E1NLP19pX3X3ZSRxo`（见 [ADR-0631](../../docs/adr/ADR-0631.md)）；颜色、字体、圆角、间距与视觉工艺单点契约见 [apps/sage-shell/DESIGN.md](../../apps/sage-shell/DESIGN.md)。

## 目录清单

- [tokens.dtcg.json](tokens.dtcg.json)：从 [apps/sage-shell/DESIGN.md](../../apps/sage-shell/DESIGN.md) 导出的 W3C DTCG 令牌文件（32 色板、8 级排版、4 级圆角、6 级间距）。
- [tokens.css](tokens.css)：从 [apps/sage-shell/DESIGN.md](../../apps/sage-shell/DESIGN.md) 导出的标准 CSS Custom Properties 令牌表。
- [metadata.json](metadata.json)：Stitch 项目 `Sage2.0`（`projects/9802098687329149060`）、上传的 `DESIGN.md` 画布节点（`node_6465864095221638907`）与生成桌面画屏索引。
- [screens/sage-task-home.png](screens/sage-task-home.png)：Stitch 基于 `DESIGN.md` 生成的桌面任务主页视觉参考图。

## 复现与校验命令

1. 校验 `DESIGN.md` 契约合规性（要求 0 errors / 0 warnings）：

   ```bash
   npx --yes @google/design.md@0.4.0 lint apps/sage-shell/DESIGN.md
   ```

2. 从 `DESIGN.md` 重新导出 DTCG 与 CSS 令牌：

   ```bash
   npx --yes @google/design.md@0.4.0 export apps/sage-shell/DESIGN.md --format dtcg -o assets/stitch-design-system/tokens.dtcg.json
   npx --yes @google/design.md@0.4.0 export apps/sage-shell/DESIGN.md --format css -o assets/stitch-design-system/tokens.css
   ```

3. 校验 `DESIGN.md` 与 `apps/sage-shell/src/product/theme-tokens.ts` 同步性：

   ```bash
   pnpm --dir apps/sage-shell exec vitest run test/product-app/desktop-design-md-sync.spec.ts
   ```

## 安全边界

- 本目录禁止写入任何 API Key、Token、账号凭证或个人隐私信息。
- 本目录内容仅作为设计系统对照与令牌导出产物；运行时构建与离线打包不依赖外网访问 Stitch 服务。
