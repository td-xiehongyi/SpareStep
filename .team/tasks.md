# FTM 共享任务索引

当前首版发布候选：[SpareStep 0.1.0-rc.1](changes/main-20261125-sparestep-v1-rc1.md)。研发任务 DEV-SPARESTEP-V1 已验收。

主对话维护。当前首版入口：[首版范围与验收条件](../docs/first-release-acceptance.md)。2026-11-25 已按角色首页汇总直接授权任务，执行状态及授权边界见各自 work 记录。

```json
{
  "tasks": [
    {
      "id": "PRODUCT-WIREFRAME-V2",
      "owner": "product",
      "goal": "交付文档式八张静态原型及九点菜单、选中块高亮修订，保留 V2/V3/V4 证据。",
      "dependencies": [],
      "plan_state": "ready",
      "acceptance": [
        "交付八张 V2 图和 V3/V4 菜单状态图、交互说明及来源哈希。",
        "保留九点点击菜单与拖动、正文长按完成、左滑二次删除及记录恢复的边界说明。",
        "用户视觉评审及真机手势验证分别记录；静态图不证明实际手势通过。"
      ],
      "must_read": [
        "AGENTS.md",
        ".team/work/PRODUCT-WIREFRAME-V2.md",
        ".team/changes/product-20261124-document-wireframes-v2.md",
        ".team/changes/product-20261124-block-menu-v3.md",
        ".team/changes/product-20261124-menu-focus-v4.md"
      ],
      "evidence": [
        "docs/prototypes/2026-11-24-document-v2/README.md",
        "docs/prototypes/2026-11-24-document-v2/manifest.json",
        "docs/prototypes/2026-11-24-block-menu-v3/README.md",
        "docs/prototypes/2026-11-24-block-menu-v3/manifest.json",
        "docs/prototypes/2026-11-24-selected-menu-v4/README.md",
        "docs/prototypes/2026-11-24-selected-menu-v4/manifest.json"
      ],
      "record": ".team/work/PRODUCT-WIREFRAME-V2.md",
      "decision_sources": [
        "product-20261124-document-wireframes-v2",
        "product-20261124-block-menu-v3",
        "product-20261124-menu-focus-v4"
      ],
      "authorization_source": "01a20c87-5e73-73d1-84db-d9748811c410"
    },
    {
      "id": "PRODUCT-HTML-PROTOTYPE",
      "owner": "product",
      "goal": "交付沿用 V2/V4 黑白风格、手机外形与可操作流程的独立 HTML 演示，保持本机预览。",
      "dependencies": [
        "PRODUCT-WIREFRAME-V2"
      ],
      "plan_state": "ready",
      "acceptance": [
        "浏览器可操作新增、原位编辑、分类、事项移动、长按完成、左滑删除及记录恢复。",
        "保留手机画布和黑白视觉，证据明确对应源码或构建版本。",
        "明确内存演示刷新重置；用户评审、实体手机、长文边界与正式持久化未验收项保持可见。"
      ],
      "must_read": [
        "AGENTS.md",
        ".team/work/PRODUCT-HTML-PROTOTYPE.md",
        ".team/changes/product-20261124-html-prototype.md"
      ],
      "evidence": [
        "prototypes/ftm-mobile/design-qa-report.md"
      ],
      "record": ".team/work/PRODUCT-HTML-PROTOTYPE.md",
      "decision_sources": [
        "product-20261124-html-prototype"
      ],
      "authorization_source": "01a20c87-5e73-73d1-84db-d9748811c410"
    },
    {
      "id": "PRODUCT-CATEGORY-TOGGLE",
      "owner": "product",
      "goal": "FTM 空分类与展开收起",
      "dependencies": [],
      "plan_state": "ready",
      "acceptance": [
        "完成两项原型调整与相关验证后交付；不扩展正式业务、提交、发布或其他角色任务"
      ],
      "must_read": [
        ".team/work/PRODUCT-CATEGORY-TOGGLE.md"
      ],
      "evidence": [
        ".team/work/PRODUCT-CATEGORY-TOGGLE.md"
      ],
      "record": ".team/work/PRODUCT-CATEGORY-TOGGLE.md",
      "decision_sources": [
        "product-20261124-category-toggle"
      ],
      "authorization_source": "01a20dcd-06fb-7473-9eb3-1976835fab27"
    },
    {
      "id": "PRODUCT-SPARESTEP-NAME",
      "owner": "product",
      "goal": "SpareStep 原型更名",
      "dependencies": [],
      "plan_state": "ready",
      "acceptance": [
        "完成界面名称替换并验证本地预览"
      ],
      "must_read": [
        ".team/work/PRODUCT-SPARESTEP-NAME.md"
      ],
      "evidence": [
        ".team/work/PRODUCT-SPARESTEP-NAME.md"
      ],
      "record": ".team/work/PRODUCT-SPARESTEP-NAME.md",
      "decision_sources": [
        "product-20261124-sparestep-name"
      ],
      "authorization_source": "01a20dcd-06fb-7473-9eb3-1976835fab27"
    },
    {
      "id": "PRODUCT-UI-STYLE-REVIEW",
      "owner": "product",
      "goal": "SpareStep 首批 UI 组件候选",
      "dependencies": [],
      "plan_state": "ready",
      "acceptance": [
        "交付候选清单等审核"
      ],
      "must_read": [
        ".team/work/PRODUCT-UI-STYLE-REVIEW.md"
      ],
      "evidence": [
        ".team/work/PRODUCT-UI-STYLE-REVIEW.md"
      ],
      "record": ".team/work/PRODUCT-UI-STYLE-REVIEW.md",
      "decision_sources": [
        "product-20261124-prototype-review"
      ],
      "authorization_source": "01a20dcd-06fb-7473-9eb3-1976835fab27"
    },
    {
      "id": "PRODUCT-UI-STATIC-PREVIEW",
      "owner": "product",
      "goal": "SpareStep 静态 UI 样稿",
      "dependencies": [],
      "plan_state": "ready",
      "acceptance": [
        "交付可直接打开的静态 HTML 并核对浏览器显示"
      ],
      "must_read": [
        ".team/work/PRODUCT-UI-STATIC-PREVIEW.md"
      ],
      "evidence": [
        ".team/work/PRODUCT-UI-STATIC-PREVIEW.md",
        "prototypes/ftm-mobile/public/sparestep-style.html"
      ],
      "record": ".team/work/PRODUCT-UI-STATIC-PREVIEW.md",
      "decision_sources": [
        "product-20261125-static-style"
      ],
      "authorization_source": "01a20dcd-06fb-7473-9eb3-1976835fab27"
    },
    {
      "id": "PRODUCT-LOOSELEAF-PREVIEW",
      "owner": "product",
      "goal": "SpareStep Looseleaf 预览",
      "dependencies": [],
      "plan_state": "ready",
      "acceptance": [
        "交付预览并说明实际复用范围与 HTML 运行条件"
      ],
      "must_read": [
        ".team/work/PRODUCT-LOOSELEAF-PREVIEW.md"
      ],
      "evidence": [
        ".team/work/PRODUCT-LOOSELEAF-PREVIEW.md",
        "prototypes/ftm-mobile/public/sparestep-looseleaf.html"
      ],
      "record": ".team/work/PRODUCT-LOOSELEAF-PREVIEW.md",
      "decision_sources": [
        "product-20261125-looseleaf-preview"
      ],
      "authorization_source": "01a20dcd-06fb-7473-9eb3-1976835fab27"
    },
    {
      "id": "PRODUCT-LOOSELEAF-SCREENS",
      "owner": "product",
      "goal": "SpareStep Looseleaf 全界面样稿",
      "dependencies": [],
      "plan_state": "ready",
      "acceptance": [
        "展示并核对原型已有界面的静态样稿"
      ],
      "must_read": [
        ".team/work/PRODUCT-LOOSELEAF-SCREENS.md"
      ],
      "evidence": [
        ".team/work/PRODUCT-LOOSELEAF-SCREENS.md",
        "prototypes/ftm-mobile/public/sparestep-looseleaf.html"
      ],
      "record": ".team/work/PRODUCT-LOOSELEAF-SCREENS.md",
      "decision_sources": [
        "product-20261125-looseleaf-screens"
      ],
      "authorization_source": "01a20dcd-06fb-7473-9eb3-1976835fab27"
    },
    {
      "id": "PRODUCT-LOOSELEAF-PHONE",
      "owner": "product",
      "goal": "SpareStep 原图布局手机样稿",
      "dependencies": [],
      "plan_state": "ready",
      "acceptance": [
        "展示本机视觉修订版和案例依据"
      ],
      "must_read": [
        ".team/work/PRODUCT-LOOSELEAF-PHONE.md"
      ],
      "evidence": [
        "prototypes/ftm-mobile/design-qa.md"
      ],
      "record": ".team/work/PRODUCT-LOOSELEAF-PHONE.md",
      "decision_sources": [
        "product-20261125-looseleaf-phone",
        "product-20261125-looseleaf-whole-surface",
        "product-20261125-looseleaf-visual-refinement"
      ],
      "authorization_source": "01a20dcd-06fb-7473-9eb3-1976835fab27"
    },
    {
      "id": "PRODUCT-DETAILED-STATIC-V1",
      "owner": "product",
      "goal": "SpareStep 详细静态原型 v1",
      "dependencies": [],
      "plan_state": "ready",
      "acceptance": [
        "交付静态 HTML 并完成渲染自检；不改现有 Prototype.tsx、已有样稿、受保护运行时，不提交、推送或部署"
      ],
      "must_read": [
        ".team/work/PRODUCT-DETAILED-STATIC-V1.md"
      ],
      "evidence": [
        ".team/work/PRODUCT-DETAILED-STATIC-V1.md"
      ],
      "record": ".team/work/PRODUCT-DETAILED-STATIC-V1.md",
      "decision_sources": [
        "product-20261125-detailed-static-v1"
      ],
      "authorization_source": "c3242f77-8ef2-4281-b0c7-912a0ba27238（Antigravity 对话，非 threads.md 登记入口）"
    },
    {
      "id": "PRODUCT-REACT-DETAILED",
      "owner": "product",
      "goal": "SpareStep 详细 React 原型",
      "dependencies": [],
      "plan_state": "ready",
      "acceptance": [
        "本地预览与交互验证后交付"
      ],
      "must_read": [
        ".team/work/PRODUCT-REACT-DETAILED.md"
      ],
      "evidence": [
        ".team/work/PRODUCT-REACT-DETAILED.md"
      ],
      "record": ".team/work/PRODUCT-REACT-DETAILED.md",
      "decision_sources": [
        "product-20261125-detailed-static-baseline"
      ],
      "authorization_source": "01a212b3-3240-7470-a4ec-33a37cc30c6b"
    },
    {
      "id": "PRODUCT-DRAG-FOLLOW",
      "owner": "product",
      "goal": "SpareStep 事项拖拽反馈",
      "dependencies": [],
      "plan_state": "ready",
      "acceptance": [
        "本机验证后交付"
      ],
      "must_read": [
        ".team/work/PRODUCT-DRAG-FOLLOW.md"
      ],
      "evidence": [
        ".team/work/PRODUCT-DRAG-FOLLOW.md"
      ],
      "record": ".team/work/PRODUCT-DRAG-FOLLOW.md",
      "decision_sources": [
        "product-20261125-drag-follow"
      ],
      "authorization_source": "01a212b3-3240-7470-a4ec-33a37cc30c6b"
    },
    {
      "id": "PRODUCT-DRAG-REFLOW",
      "owner": "product",
      "goal": "事项拖拽中的动态让位",
      "dependencies": [],
      "plan_state": "ready",
      "acceptance": [
        "本机验证并交付预览"
      ],
      "must_read": [
        ".team/work/PRODUCT-DRAG-REFLOW.md"
      ],
      "evidence": [
        ".team/work/PRODUCT-DRAG-REFLOW.md"
      ],
      "record": ".team/work/PRODUCT-DRAG-REFLOW.md",
      "decision_sources": [
        "product-20261125-drag-reflow"
      ],
      "authorization_source": "01a212b3-3240-7470-a4ec-33a37cc30c6b"
    },
    {
      "id": "PRODUCT-CATEGORY-DRAG",
      "owner": "product",
      "goal": "分类整组拖动",
      "dependencies": [],
      "plan_state": "ready",
      "acceptance": [
        "本机验证与预览交付"
      ],
      "must_read": [
        ".team/work/PRODUCT-CATEGORY-DRAG.md"
      ],
      "evidence": [
        ".team/work/PRODUCT-CATEGORY-DRAG.md"
      ],
      "record": ".team/work/PRODUCT-CATEGORY-DRAG.md",
      "decision_sources": [
        "product-20261125-category-drag"
      ],
      "authorization_source": "01a212b3-3240-7470-a4ec-33a37cc30c6b"
    },
    {
      "id": "PRODUCT-HOLD-FOCUS",
      "owner": "product",
      "goal": "长按聚焦与渐强抖动",
      "dependencies": [],
      "plan_state": "ready",
      "acceptance": [
        "本机验证并交付"
      ],
      "must_read": [
        ".team/work/PRODUCT-HOLD-FOCUS.md"
      ],
      "evidence": [
        ".team/work/PRODUCT-HOLD-FOCUS.md"
      ],
      "record": ".team/work/PRODUCT-HOLD-FOCUS.md",
      "decision_sources": [
        "product-20261125-hold-focus",
        "product-20261125-hold-tempo",
        "product-20261125-hold-progress",
        "product-20261125-hold-duration"
      ],
      "authorization_source": "01a212b3-3240-7470-a4ec-33a37cc30c6b"
    },
    {
      "id": "RELEASE-GITHUB-INITIAL-PUSH",
      "owner": "release",
      "goal": "SpareStep 仓库关联与首次推送",
      "dependencies": [],
      "plan_state": "ready",
      "acceptance": [
        "核实远端分支与本地提交一致后停止，不部署网站或启动新业务开发"
      ],
      "must_read": [
        ".team/work/RELEASE-GITHUB-INITIAL-PUSH.md"
      ],
      "evidence": [
        ".team/work/RELEASE-GITHUB-INITIAL-PUSH.md"
      ],
      "record": ".team/work/RELEASE-GITHUB-INITIAL-PUSH.md",
      "decision_sources": [],
      "authorization_source": "01a20c87-86b5-7d10-b765-dda7bd153b85"
    },
    {
      "id": "RELEASE-GITHUB-SYNC-20261125",
      "owner": "release",
      "goal": "SpareStep 当前项目同步",
      "dependencies": [],
      "plan_state": "ready",
      "acceptance": [
        "当前项目快照推送完成且远端提交一致；不部署、不改业务实现"
      ],
      "must_read": [
        ".team/work/RELEASE-GITHUB-SYNC-20261125.md"
      ],
      "evidence": [
        ".team/work/RELEASE-GITHUB-SYNC-20261125.md"
      ],
      "record": ".team/work/RELEASE-GITHUB-SYNC-20261125.md",
      "decision_sources": [],
      "authorization_source": "01a20c87-86b5-7d10-b765-dda7bd153b85"
    },
    {
      "id": "MAIN-V1-SCOPE",
      "owner": "main",
      "goal": "登记 SpareStep 首版范围和验收条件",
      "dependencies": [],
      "plan_state": "ready",
      "acceptance": [
        "范围文档含确认的平台、两类原型基准、保存与真机验收步骤及未定范围"
      ],
      "must_read": [
        "docs/first-release-acceptance.md",
        ".team/changes/main-20261125-first-release-scope.md"
      ],
      "evidence": [
        "docs/first-release-acceptance.md"
      ],
      "record": ".team/work/MAIN-V1-SCOPE.md",
      "authorization_source": "01a20c85-b771-7051-938d-24126b84d890",
      "decision_sources": [
        "main-20261125-first-release-scope"
      ]
    },
    {
      "id": "DEV-SPARESTEP-V1",
      "owner": "dev",
      "goal": "交付可在 iPhone Safari 使用并在本机保存事项的 SpareStep 首版",
      "dependencies": [
        "MAIN-V1-SCOPE"
      ],
      "plan_state": "accepted",
      "acceptance": [
        "按 docs/first-release-acceptance.md 核对首版范围与 V1-01 至 V1-08",
        "核对同址重开后保存顺序和归档恢复后的唯一性",
        "记录用户手机端整体验收结论"
      ],
      "must_read": [
        "docs/first-release-acceptance.md",
        ".team/work/DEV-SPARESTEP-V1.md"
      ],
      "evidence": [
        "app/tests/acceptance.mjs",
        ".team/work/DEV-SPARESTEP-V1.md",
        ".team/changes/dev-20261125-mobile-acceptance.md",
        ".team/changes/main-20261125-sparestep-v1-rc1.md"
      ],
      "record": ".team/work/DEV-SPARESTEP-V1.md",
      "authorization_source": "01a20c87-6a06-7ee1-bc52-5c9db76f0bae",
      "decision_sources": [
        "main-20261125-first-release-scope",
        "dev-20261125-mobile-acceptance",
        "main-20261125-sparestep-v1-rc1"
      ],
      "release_candidate": "SpareStep 0.1.0-rc.1"
    }
  ]
}
```

2026-11-24 历史登记：当时的两个任务在角色记录中均为 done，尚未标为产品验收 accepted。plan_state=ready 仅表示既有任务依赖已就绪，不表示重新开工；HTML 原型以已交付静态原型为输入，正式产品验收另行完成。

迁移基线：升级前 tasks=[]；五个入口不变。角色首页、旧任务或决定正文里的“待主对话登记”是汇总前历史状态，本索引已完成登记，不据此重复执行。

已汇总决定：V2 替代独立新增/编辑/分类页；V3 增加九点点击菜单并保留拖动；V4 突出选中块及菜单关联；HTML 决定授权独立前端演示。各决定的确认范围、默认值和限制以源文件为准；未启动研发、质量、发布的新任务。
