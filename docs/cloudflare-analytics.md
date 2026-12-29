# Cloudflare Web Analytics

站点域名为 `heyedwardchen.com`。仓库中的页面模板未嵌入 Web Analytics 脚本，构建也不读取 `CF_ANALYTICS_SITE_ID`。

在 Cloudflare 控制台核对该域名的 Web Analytics 设置和脚本注入方式。用生产页面的浏览器网络面板确认是否加载统计脚本及发送事件，再对照控制台确认数据。仅凭本地静态页面无法判断线上开关状态。

发布校验会对比最新文章 HTML 与静态产物的哈希。若启用边缘脚本注入或 HTML 改写，请同步验证 `python3 scripts/verify-release.py`，避免页面被改写后持续触发内容不一致告警。
