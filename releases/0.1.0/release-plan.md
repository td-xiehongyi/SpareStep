# SpareStep 0.1.0 发布准备

状态：本地准备完成，生产目标与公开上线授权待用户确认。来源：主对话 01a20c85-b771-7051-938d-24126b84d890 的发布指令。

## 锁定产物

沿用已验收候选 0.1.0-rc.1，对外版本 0.1.0（app/package.json 已为0.1.0）。仅部署 public/ 下3个文件，总计256814字节，不重建、不改字节；manifest.json保存相对路径、大小和SHA256。清单指纹54F33CF09A5AF3189C4AFE453B9DA7EA9A0DBF594E91CD33EEFA18B4E9EC5868。public是app/dist逐字节副本，也是重新部署备份。发布清单与脚本不放入公开站点。

## 现有目标检查

2026-11-25 Vercel list_projects/list_domains：默认个人范围为空；NOPE团队（slug nope-501f，team_n2iZfbD2sqMDYjas0SIoZA2L）也均为空。Sites只发现无关站点“小黄鸭的像素书房”，不作为目标；原型hosting.json没有project_id。本地没有Vercel/Netlify/Cloudflare站点关联配置。GitHub td-xiehongyi/SpareStep仅为代码仓库，未指定生产目标。

## 提请确认的首选方案

在现有Vercel NOPE团队新建独立静态项目 sparestep-nope-501f，拟用 https://sparestep-nope-501f.vercel.app/ 。URL尚未创建/占用核验，不能称已分配；若名称不可用，先报告实际可用域名再决定。不连接Git自动构建，仅上传锁定的3个文件，站点根路径对应public/。公开生产域名无需Vercel登录；保持无后台、无数据库、无分析或用户数据上传。记录项目ID、部署ID、正式域名与内容清单对应关系。

入口引用 /assets/index-DQ9LSq8J.js 和 /assets/index-CAN-h3gH.css，与根路径部署匹配。GitHub Pages仓库子路径 /SpareStep/ 不能直接使用当前绝对路径，不能悄悄调整。若用户选已有自定义站点，应先核对该站点根路径和维护权；本授权不含DNS或购买。

费用：工具未返回当前账户套餐。Vercel官方Hobby为个人非商业免费方案，有使用额度；不能承诺任意账户零费用。建议确认边界为仅可在现有免费方案内部署；若需付费/升级/新增收费服务则停下。不购买域名。资料：https://vercel.com/docs/plans/hobby 。对外影响：网页代码和公开页面可被任何访客读取；用户事项保存在访客自己的同域localStorage。旧HTTP局域网地址的数据不会自动迁移到新HTTPS域名，后续应固定正式域名。

## 发布步骤与验收

1. 获得具体平台、团队/项目、正式域名和公开上线授权；核实免费约束。重新核对manifest与public和app/dist。
2. 创建独立静态项目；仅上传public中3个文件，不改源码、不推整个仓库、不上传用户网站数据。配置index无需长缓存、带hash静态资源可长期缓存；不得重写或压缩改变解码后内容。若平台需生成包装配置，保留3文件字节与URL映射。
3. 保存部署ID和正式URL；等待ready，再执行 verify-assets.py --url 正式URL，独立GET核对首页、JS/CSS状态码、MIME、大小和SHA256。
4. 在app目录设置 SPARESTEP_URL=正式URL 后运行现有 node tests/acceptance.mjs。该脚本创建隔离浏览器上下文和自造数据，关闭标签页后重开同域，覆盖跨分类、保存、长按归档/恢复与唯一性，且不读用户浏览器配置。将终端输出保存到本发布目录，记录浏览器版本；执行前核对脚本仍为已阅读版本。
5. 线上测试是桌面Edge移动视口/触摸模拟，区别于已通过的iPhone候选用户验收。最终明确正式HTTPS在实际iPhone Safari是否已另行验证；未做不得宣称线上真机已通过。

## 回退与停止

这是全新站点，当前没有上一版生产部署，因此不存在可立即切回的历史版本。保留本地public/和清单，并保存此次immutable部署ID。若部署失败或上线验证失败，不宣称正式发布完成；在同一项目/同一正式域名重新部署锁定副本可恢复此候选。如出现阻断错误且不能恢复，应向用户说明并按其授权撤下或暂停新站点，不删除访客数据。

后续升级前记录上一正常部署ID，使用同一生产域名回滚至该部署，不改localStorage key（sparestep.notebook.v1）或schema。代码回滚不等于用户数据回滚；不清除网站数据。回退前核对版本兼容性，回退后重复资源与隔离数据检查。未获授权不删除站点或修改其他项目。
