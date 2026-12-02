# 分类整组拖动

```json
{
  "id": "PRODUCT-CATEGORY-DRAG",
  "role": "product",
  "state": "done",
  "authorization": {
    "instruction": "分类拖拽也用同样的动效吧，拖动分类时里面的语句块一起跟着走，其他分类平滑让开位置。要求所有的拖动特效要更加丝滑一点",
    "source_thread": "01a212b3-3240-7470-a4ec-33a37cc30c6b",
    "scope": "整组跟随、其他分类让位及两种拖动的流畅度"
  },
  "stop_at": "本机验证与预览交付",
  "decisions": [
    "product-20261125-category-drag"
  ],
  "files": [
    "prototypes/ftm-mobile/src/Prototype.tsx",
    "prototypes/ftm-mobile/src/prototype.css",
    "prototypes/ftm-mobile/AGENTS.md"
  ],
  "evidence": [
    ".team/work/PRODUCT-CATEGORY-DRAG.md"
  ],
  "version": {
    "prototypes/ftm-mobile/src/Prototype.tsx": "88b8375c6083b2d8d197c1166fb0af84d32acbb6ac4241c463f82f7063ba823f",
    "prototypes/ftm-mobile/src/prototype.css": "dfa935445e44dbb7465a65e0bddcdc7d295ab1a1d4e47ef25c672ec753779116",
    "prototypes/ftm-mobile/AGENTS.md": "dfb4a2030a0ef9b4c5e2085c1ca3eba7a94c4375a9c945f3a9c52f4055f67f19"
  },
  "unverified": [
    "真机手感"
  ],
  "next": [
    "用户体验分类与事项拖动手感"
  ]
}
```

实测：本机 Chrome 独立页面，1100×920，原 4175 预览。短期分类的两条事项随标题同步移动，测试中拖动指针再向下 20 像素，预览等量移动。松手前长期分类平滑上移 243 CSS 像素，松手后排序正确。折叠分类仅显示标题，取消保留原顺序及折叠状态。事项同类排序、跨类移动、减少动态效果下的分类排序均通过。构建与 28 个受保护文件校验通过。跟随位置按动画帧更新，仅在插入位置变化时更新 React 列表。未测真机帧率。
