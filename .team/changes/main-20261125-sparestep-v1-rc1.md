# SpareStep 0.1.0-rc.1 首版发布候选

2026-11-25 登记。候选编号 0.1.0-rc.1 对应包版本 0.1.0。交付目标为 iPhone Safari 网页，数据保存在本机。状态为发布候选。

用户在研发对话确认手机端验收通过，并在主对话明确要求汇总 DEV-SPARESTEP-V1、登记当前构建。该决定更新了[范围文档](../../docs/first-release-acceptance.md)编写时的待验收状态。研发自测记录覆盖 V1-01 至 V1-07 及桌面环境下的交互。手机整体验收采用用户反馈，机型、iOS 版本和逐项手机日志未记录。详见[研发交付与版本](../work/DEV-SPARESTEP-V1.md)和[手机端验收决定](dev-20261125-mobile-acceptance.md)。

候选取自现存 app/dist。入口引用的 JS 和 CSS 均与研发交付记录的 SHA-256 一致。逐文件清单如下。

| 构建内路径 | 字节数 | SHA-256 |
| --- | ---: | --- |
| assets/index-CAN-h3gH.css | 15764 | 2BDF20F44AA91B164BB9683BCC26FCC8ADC1DF7CD0EAAA53336692158460C543 |
| assets/index-DQ9LSq8J.js | 240632 | F134EE59DAFFF7C171F1AF6B2F46EF0FCDB1EC7862D55C75538EF94BCD02DA79 |
| index.html | 418 | 30401B3EE1FB48A2DEF35A4484E9CADC0CA87153E10A9BE23FA2EC1B6F01C2B0 |

清单指纹：54F33CF09A5AF3189C4AFE453B9DA7EA9A0DBF594E91CD33EEFA18B4E9EC5868。计算规则为按路径排序，每行使用大写 SHA-256、两个空格、相对路径和 LF，将 UTF-8 文本取 SHA-256。候选身份以此构建内容为准。正式发布另行决定。
