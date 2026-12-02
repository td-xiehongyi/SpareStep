# 长按聚焦与渐强抖动

```json
{
  "id": "PRODUCT-HOLD-FOCUS",
  "role": "product",
  "state": "done",
  "authorization": {
    "instruction": "现在增加长按完成的动效 要求长按后视野聚焦于当前的语句块 其他部分略微模糊 然后开始当前语句块开始轻微抖动 随着长按的时间变长 抖动加剧",
    "source_thread": "01a212b3-3240-7470-a4ec-33a37cc30c6b",
    "scope": "长按聚焦、背景轻度模糊、渐强抖动与取消反馈",
    "followup": "目前抖动的动画明显偏快 请你适当延长",
    "progress_feedback": "当前长按的进度条可以先慢后快 这样动效更好",
    "duration_feedback": "再增加一下长按的时间"
  },
  "stop_at": "本机验证并交付",
  "decisions": [
    "product-20261125-hold-focus",
    "product-20261125-hold-tempo",
    "product-20261125-hold-progress",
    "product-20261125-hold-duration"
  ],
  "files": [
    "prototypes/ftm-mobile/src/Prototype.tsx",
    "prototypes/ftm-mobile/src/prototype.css",
    "prototypes/ftm-mobile/AGENTS.md"
  ],
  "evidence": [
    ".team/work/PRODUCT-HOLD-FOCUS.md"
  ],
  "version": {
    "prototypes/ftm-mobile/src/Prototype.tsx": "75d37c28b271a00e97ce36421cda4340591bbb299f3ce09120cfc1dcef540a1c",
    "prototypes/ftm-mobile/src/prototype.css": "c78a8163e59e9238280a67c4bae25e6813993bad9fb97096bab965bb0ce78212",
    "prototypes/ftm-mobile/AGENTS.md": "d43faf551bd8085a533c4a4bad9e31f41e30fd826e3ea5507a960b92e5778e2c"
  },
  "unverified": [
    "真机手感"
  ],
  "next": [
    "用户体验长按动效"
  ]
}
```

本机 Chrome 独立页面实测：目标保持清晰，邻块模糊 1.6 CSS px。一次连续按压采样中，前段与后段水平位移峰值分别约 0.50 和 2.12 CSS px。提前松手后恢复清晰，未打开编辑器，事项仍在；按住后纵向移动亦取消归档。减少动态效果模式无抖动，按满 800ms 后设置显示归档 1。npm run build 和 28 项受保护运行时完整性检查通过。

节奏反馈修订：抖动从 550 ms 内 11 个峰值调整为 580 ms 内 6 个峰值，转向加入缓入缓出。浏览器实际动画为 580 ms；提前松手保留事项，按满归档 1 条。构建与 28 个运行时文件校验通过。

填充节奏修订：Chrome 对实际 CSS 动画按时间轴采样，200/400/600/800 ms 对应约 9%/32%/62%/100%。另外实测提前松手保留事项、按满归档一条。构建及 28 个运行时文件校验通过。

长按阈值修订为 1100 ms。Chrome 实测按住 850 ms 后松手仍保留事项，实际填充动画为 1100 ms；重新持续按住后归档 1 条。构建及运行时完整性校验通过。
