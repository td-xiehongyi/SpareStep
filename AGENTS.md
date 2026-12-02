# SpareStep 项目规则

SpareStep 是面向 iPhone Safari 的个人事项工具，支持随手记录、分类整理、归档和恢复。Git 仓库位于 `D:\MyProject\FTM`。

## OMP 协作

- Gemini 主对话负责需求沟通、原型讨论与最终汇报；Plan 模式由 Astra 制定详细计划，不实施修改。
- 用户授权实施后，主对话将目标、允许修改的范围和验收条件交给 Astra `task` 执行与验证。执行者直接完成分工，不再嵌套委派。
- 由独立的 Astra `reviewer` 只读审查本次实际改动及验证结果；阻断问题交回执行者修复后复审。最后由 Gemini 汇报结果、验证证据和未验证项。

## 修改范围

- 讨论、方案比较、审查和原因排查默认只读。用户明确要求实施后，在约定范围内完成修改和验证。
- 开始修改前，核对工作目录、Git 工作区状态及目标子目录的有效规则，保留已有的未提交修改。
- 提交、推送、合并、发布、删除及对外发送消息须有当前明确授权。现有部署范围为指定 iPhone 私用，任何访问范围变更须单独确认。

## 代码与设计依据

- 正式应用位于 [app/](app/)，使用 React、TypeScript 和 Vite。事项和分类的交互实现见 [SpareStep.tsx](app/src/SpareStep.tsx)。[storage.ts](app/src/storage.ts) 使用 `localStorage` 的 `sparestep.notebook.v1` 键保存数据。涉及存储的改动须兼容已有记录，并核对重开后的内容、顺序、归属及归档状态。
- 首版功能范围与 V1-01 至 V1-08 用例见[首版验收文档](docs/first-release-acceptance.md)。视觉以 [14 屏静态稿](prototypes/ftm-mobile/public/sparestep-detailed.html) 为基准，手势反馈参照 [React 交互原型](prototypes/ftm-mobile/src/Prototype.tsx)。早期设计稿位于 [docs/prototypes/](docs/prototypes/)。
- 修改交互原型前，先读[原型目录规则](prototypes/ftm-mobile/AGENTS.md)，按其中的编辑边界维护设备外框、模拟键盘和手势组件。
- [releases/0.1.0/](releases/0.1.0/) 保存已锁定的静态文件、资源清单和校验脚本。应用功能修改在 `app/` 中进行，保留已锁定版本以便复核。

## 验证入口

| 验证对象 | 工作目录 | 操作 |
| --- | --- | --- |
| 正式应用构建 | `app/` | 运行 `npm run build` 做 TypeScript 检查并生成静态文件。 |
| 正式应用浏览器回归 | `app/` | 构建后运行 `npm run preview -- --host 127.0.0.1 --port 4186 --strictPort`，在另一终端运行 `npm test`。脚本默认使用 Edge 并访问该端口，可用 `SPARESTEP_URL` 指向其他受测地址。 |
| iPhone Safari 验收 | 实体 iPhone | 按首版验收文档检查系统中文键盘、拖动与滚动、长按取消，以及同址关闭重开后的本机数据。分别记录真机结果和桌面浏览器模拟结果。 |
| 交互原型 | `prototypes/ftm-mobile/` | 预览前运行 `npm run check:runtime`。构建用 `npm run build`，运行时回归用 `npm run test:runtime`。 |
| 0.1.0 产物完整性 | 仓库根目录 | 运行 `python releases/0.1.0/verify-assets.py`，按清单核对本地静态文件的大小与 SHA-256。 |
