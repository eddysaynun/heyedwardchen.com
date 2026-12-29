# Cloudflare Web Analytics

站点域名为 `heyedwardchen.com`。仓库中的页面模板未嵌入 Web Analytics 脚本，构建也不读取 `CF_ANALYTICS_SITE_ID`。

在 Cloudflare 控制台核对该域名的 Web Analytics 设置和脚本注入方式。用生产页面的浏览器网络面板确认是否加载统计脚本及发送事件，再对照控制台确认数据。仅凭本地静态页面无法判断线上开关状态。

发布校验会对比最新文章 HTML 与静态产物的哈希。若启用边缘脚本注入或 HTML 改写，请同步验证 `python3 scripts/verify-release.py`，避免页面被改写后持续触发内容不一致告警。

## 发布后的移动端复核

在 Web Analytics 选择 heyedwardchen.com，记录发布时间和时区。对比发布前后等长的完整时段，排除发布当天的混合版本流量。

1. 先按移动端和桌面端分组，再分别筛选主要访问国家或地区。记录每组样本量，样本不足时延长时间窗口。
2. 按路径分开查看首页 `/`、归档 `/blog/`、正文 `/blog/<slug>/`。对照 TTFB、LCP、CLS 和 INP 的分布及面板可用的分位数。单独查看代码密集的 Ansible 长文。缺少交互样本时把 INP 留空。
3. 如果首页慢请求集中在某个地区，先看该地区的首字节等待，再用当地网络复测静态资源。记录缓存状态和 Cloudflare 节点。模拟限速下的长任务不能换算成真实用户 INP。

[Cloudflare Web Analytics 的自定义事件限制](https://developers.cloudflare.com/web-analytics/faq/#does-web-analytics-support-custom-events)意味着站内搜索的两个耗时需要单独查看。归档页通过浏览器 User Timing 记录到结果 DOM 更新为止的时间。新计时逻辑只写入本页性能时间线，不附带查询词，也不发送网络请求。

- `blog:search-first` 记录首次出现匹配文章的时间。仅正文命中时要等到全文索引就绪，零命中时没有这条记录。
- `blog:search-full` 记录全文结果更新完成的时间，包含零命中。加载失败和已被后续输入取代的请求不计入完成时间。

直接打开带查询词的链接时从导航开始计时。页内搜索从触发搜索处理时开始。分开测量冷缓存、重复访问、标题命中和仅正文命中。浏览器控制台可以读取本页的全部记录。

```js
console.table(performance.getEntriesByType('measure')
  .filter(entry => entry.name.startsWith('blog:search-'))
  .map(({ name, startTime, duration }) => ({
    name, startMs: Math.round(startTime), durationMs: Math.round(duration),
  })))
```

首次打开普通归档页时不应下载全文。聚焦搜索框或打开带非空查询词的链接时，检查网络面板中的 `/_astro/search-*.json`。正常情况下只请求一次。跨版本访问导致该文件不可用时，页面会回退到 `/search-index.json`。发布校验已覆盖两份文件的内容一致性。
