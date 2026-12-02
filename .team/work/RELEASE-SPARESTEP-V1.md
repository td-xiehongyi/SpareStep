# SpareStep 0.1.0 首版发布

```json
{
  "id": "RELEASE-SPARESTEP-V1",
  "role": "release",
  "state": "blocked",
  "authorization": {
    "instruction": "按这个方案部署，仅允许这台 iPhone 访问",
    "source_thread": "01a20c87-86b5-7d10-b765-dda7bd153b85",
    "scope": "复用现有阿里云杭州ECS Ubuntu24.04与已验收三文件，通过Tailscale私有HTTPS，仅指定iPhone访问；公网发布暂停；不购买资源、不推送工作区或上传用户数据"
  },
  "stop_at": "完成私有部署、设备访问控制、手机Wi-Fi/蜂窝与保存验收；遇账号登录/手机配置需用户操作时明确交接",
  "decisions": [
    "main-20261125-sparestep-v1-rc1",
    "release-20261126-private-iphone"
  ],
  "files": [
    ".team/work/RELEASE-SPARESTEP-V1.md",
    ".team/handoff/release.md",
    "releases/0.1.0/"
  ],
  "evidence": [
    ".team/work/RELEASE-SPARESTEP-V1.md",
    "releases/0.1.0/manifest.json",
    "releases/0.1.0/release-plan.md"
  ],
  "version": "0.1.0；复用0.1.0-rc.1，清单指纹54F33CF09A5AF3189C4AFE453B9DA7EA9A0DBF594E91CD33EEFA18B4E9EC5868",
  "unverified": [
    "Tailscale账号与指定iPhone设备身份待登记",
    "ECS到Tailscale必要服务连接超时，私有HTTPS尚未部署",
    "拒绝其他设备、Wi-Fi/蜂窝与同域保存待实测"
  ],
  "next": [
    "待用户授权将下方工单草稿发送阿里云技术支持，核查外网链路/出口限制；未授权发送",
    "恢复Tailscale必要服务连通后，继续私用部署；不开放公网Web、不新购资源",
    "确认指定iPhone身份后核验唯一设备访问及同域保存"
  ]
}
```

## 准备结果

现存3文件逐字节匹配候选，已锁定至 releases/0.1.0/public，附manifest、发布与回退计划、verify-assets.py。个人及NOPE团队均无Vercel项目/域名；Sites只有无关站点。建议新建NOPE团队静态项目 sparestep-nope-501f，拟用根域 https://sparestep-nope-501f.vercel.app/（待创建分配），仅免费边界；账户套餐未返回。不创建、不上传或部署，等待用户确认。正式地址验收未执行。


## 2026-11-26 私用部署获准

用户明确确认Tailscale私用方案，仅指定iPhone可访问。此前Vercel公网建议暂停，不再执行。锁定副本本轮再次验证三文件哈希一致。当前Chrome已有阿里云Workbench会话；本地未发现SSH配置，先只读核对服务器。


## 2026-11-26 ECS部署尝试与网络阻塞

通过已登录阿里云Workbench的Shell核对现有杭州ECS：Ubuntu 24.04.5 LTS，未安装Tailscale，nginx/caddy/tailscaled均inactive；当时仅SSH22对外监听，无HTTP/HTTPS服务；/opt/sparestep和/srv/sparestep不存在。

尝试从官方https://tailscale.com/install.sh下载安装脚本，curl在15秒连接超时，后续sh因&&未执行。再次核对脚本文件未生成、command -v tailscale无输出，未安装软件或上传站点。

官方pkgs.tailscale.com、login.tailscale.com、controlplane.tailscale.com各HTTPS请求8秒连接超时；强制IPv4复测仍三项超时，HTTP code 000。pkgs DNS可解析18.66.122.*；阿里云镜像HTTPS与HTTP均返回301，UFW inactive。证据表明并非所有HTTPS出网都失败，具体阻断位置尚未确定；不据此断言地区性封锁。全部检查命令已返回root提示符，无后台安装/传输/部署操作。

状态：部署受阻，无正式URL、未开放公网、未改安全组或DNS、未创建云资源。用户手机Tailscale状态问题已发出，尚待回答。候选手机验收仍有效，但不等于本次正式环境验收通过。


## 2026-11-26 继续排查（约23:00–23:05，UTC+8）

本轮指令：用户要求“先解决服务器连接 Tailscale 超时的问题，继续排查”。本轮仅执行只读探测和必要记录维护，未变更服务器/云端配置。

- DNS：系统100.100.2.136/138与223.5.5.5均解析login/controlplane到192.200.0.*，pkgs到CloudFront的18.66.122.*。1.1.1.1 UDP53探测超时，不将其当作DNS正确性证据。Tailscale官方文档确认192.200.0.0/24为其控制服务地址段。
- 主机：iptables三链policy ACCEPT且无其他规则；nft ruleset空；默认路由存在。
- 云侧：唯一普通安全组sg-bp1848o3ifh5kesp9333，无自定义出方向规则；官方文档规定普通安全组默认出方向放行。交换机vsw-bp17yeymbrbxs0iuv4gc6的网络ACL栏显示“绑定”（未绑定）；使用系统路由表vtb-bp1fmx76zjh5d01b843e8，自定义路由列表无数据，未开IPv6。
- 固定目标对照：curl --resolve controlplane.tailscale.com:443:192.200.0.105 --noproxy '*'，7秒TCP超时，time_connect=0，time_appconnect=0，HTTP000。限时tcpdump只采此目标TCP SYN/RST头，捕获5个发出的SYN重传，无SYN-ACK或RST；未抓应用载荷或保存pcap。
- 对照：百度HTTPS HTTP200，TCP约0.0146秒、TLS约0.0565秒；先前阿里云HTTPS正常。GitHub/Microsoft HTTPS均5秒TCP超时。login、pkgs、GitHub HTTP80也均5秒超时。
- tracepath限时15秒：收到11.206.*、11.73.*、10.54.*、10.216.*、124.160.190.149的跳点回复，后续no reply。路径探测未到目标，不能凭不响应精确判断丢包点。
- Tailscale状态页当时报告fully operational；不排除特定线路问题。

结论：当前故障发生在TCP握手前，非证书、TLS或网页产物错误；不只影响Tailscale。没有证据支持修改DNS、安全组或重装服务能解决，需云厂商进一步核查公网路径/出口限制或对端回程。不能断言具体运营商或政策原因。所有探测和抓包已退出，jobs无输出，终端返回提示符；未安装软件、上传产物或开放公网。

官方参考：https://tailscale.com/docs/reference/faq/firewall-ports ；https://help.aliyun.com/zh/ecs/user-guide/security-group-rules/ ；https://status.tailscale.com/ 。

### 待授权发送的阿里云工单草稿

标题：杭州ECS访问多个外网服务TCP连接超时，国内HTTPS正常

实例i-bp1ayje9kg639fualxw3（cn-hangzhou），公网IP121.199.53.86，Ubuntu24.04。2026-11-26约23:00–23:05（UTC+8）访问login.tailscale.com、controlplane.tailscale.com、pkgs.tailscale.com的TCP443持续超时，GitHub、Microsoft HTTPS同样超时，百度HTTPS200、阿里云HTTPS正常。HTTP80对照也超时。

已核对主机iptables ACCEPT且无过滤规则、nft为空；普通安全组无自定义出站限制，交换机未绑定网络ACL。DNS解析192.200.0.*与Tailscale官方地址段一致。固定192.200.0.105:443测试仅见SYN重传，无SYN-ACK/RST。tracepath曾收到124.160.190.149响应，后续无响应，但尚不能确定丢包位置。

请核查该实例公网出口、网络限制、到以上目标的路由与回程，并提供无需开放本站公网入站端口的修复建议。请勿直接创建收费资源、更换IP、重启实例或修改安全组；如需此类动作，请先说明原因和影响。

此草稿尚未发送；仅包含实例标识、公网IP和网络诊断信息，无密钥、口令或用户任务内容。
