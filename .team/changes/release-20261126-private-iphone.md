# SpareStep 私用部署决定

任务 RELEASE-SPARESTEP-V1。来源 release 对话 01a20c87-86b5-7d10-b765-dda7bd153b85。主对话转交用户选择现有杭州ECS、本人iPhone私用；用户本轮确认「按这个方案部署，仅允许这台 iPhone 访问」。

替代此前待定Vercel公网发布目标：采用现有ECS + Tailscale Serve私有HTTPS，设备审批和精确到指定iPhone的访问规则；不启用Funnel、不公开Web入口。原验收三文件和0.1.0版本不变。影响main/release的发布状态；不启动其他角色，不授权Git推送、购买或覆盖无关服务。
