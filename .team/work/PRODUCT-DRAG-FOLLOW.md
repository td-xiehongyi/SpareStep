# SpareStep 事项拖拽反馈

```json
{
  "id": "PRODUCT-DRAG-FOLLOW",
  "role": "product",
  "state": "done",
  "authorization": {
    "instruction": "拖拽的动画 希望是可以看到语句块的运动 而不是最后闪现到目标位置",
    "source_thread": "01a212b3-3240-7470-a4ec-33a37cc30c6b",
    "scope": "React 事项块跟随拖拽与落位"
  },
  "stop_at": "本机验证后交付",
  "decisions": [
    "product-20261125-drag-follow"
  ],
  "files": [
    "prototypes/ftm-mobile/src/Prototype.tsx",
    "prototypes/ftm-mobile/src/prototype.css"
  ],
  "evidence": [
    ".team/work/PRODUCT-DRAG-FOLLOW.md"
  ],
  "version": {
    "prototypes/ftm-mobile/src/Prototype.tsx": "534eb7363b746f3b50ffd664d5c4473b81fbcf61aed368104ca37ad2a353e518",
    "prototypes/ftm-mobile/src/prototype.css": "7de54baf9fc1cdf8e00cfc114549fb4d4527065614d61afe1505797be379df4a"
  },
  "unverified": [
    "真机触控"
  ],
  "next": [
    "用户体验拖拽手感"
  ]
}
```

实测：npm run build 通过，28 个受保护文件校验通过。本机 4175 独立 Chrome 页面使用九点柄按下后两次移动，完整正文可见，位移分别为 (-12,15)、(-24,42) CSS 像素，两次排序测试均与指针一致。同分类最终 t2,t1，跨分类最终 t1,t3；松开均测得落位动画，单击菜单正常。第一次测试在首页入场过渡期间取坐标超时，等待初始布局稳定后复测通过。预览继续使用原进程。
