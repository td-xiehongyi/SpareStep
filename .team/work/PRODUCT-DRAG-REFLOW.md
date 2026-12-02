# 事项拖拽中的动态让位

```json
{
  "id": "PRODUCT-DRAG-REFLOW",
  "role": "product",
  "state": "done",
  "authorization": {
    "instruction": "我希望移动的时候 其他语句块也会让开位置 并且有一定的动效",
    "source_thread": "01a212b3-3240-7470-a4ec-33a37cc30c6b",
    "scope": "拖动事项时其他事项提前让位并平滑过渡"
  },
  "stop_at": "本机验证并交付预览",
  "decisions": [
    "product-20261125-drag-reflow"
  ],
  "files": [
    "prototypes/ftm-mobile/src/Prototype.tsx",
    "prototypes/ftm-mobile/src/prototype.css",
    "prototypes/ftm-mobile/AGENTS.md"
  ],
  "evidence": [
    ".team/work/PRODUCT-DRAG-REFLOW.md"
  ],
  "version": {
    "prototypes/ftm-mobile/src/Prototype.tsx": "a3f7a0a721f7dbf814ca8311163f6d602db8ded20f7cfe96338d5ef169410b38",
    "prototypes/ftm-mobile/src/prototype.css": "f3c4323f2c171e4d84395c8209428cca837e6352dd2d54ff187ab8285c39b066",
    "prototypes/ftm-mobile/AGENTS.md": "0c26f7d2fd8d242844710f9afb0640420c5ba7a12c768418f7f6032058dc66af"
  },
  "unverified": [
    "真机触控"
  ],
  "next": [
    "用户体验拖动中的让位"
  ]
}
```

实测：本机 Chrome 1100×900、原 4175 预览独立页面。拖动 t1 越过 t2 中线后保持按下，测得 t2 在松手前上移 79 CSS 像素，动画时长 210 ms。松手得到 t2,t1。跨分类插在 t3 前，松手得到 t1,t3。指针取消后还原 t1,t3 并移除占位。减少动态效果模式下仍可预览插入顺序，兄弟卡片无位移动画。npm run build 与 28 个受保护文件校验通过。
