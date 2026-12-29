/**
 * 多语言配置
 */

export type Language = 'zh-CN' | 'en';

export const LANGS: readonly Language[] = ['zh-CN', 'en'] as const;
export const DEFAULT_LANG: Language = 'zh-CN';

export interface Translations {
  [key: string]: {
    [key in Language]: string;
  };
}

export const translations: Translations = {
  'post.updated': { 'zh-CN': '更新于', en: 'Updated' },
  'post.series': { 'zh-CN': '系列文章', en: 'Series' },
  'blog.sort': { 'zh-CN': '排序', en: 'Sort' },
  'blog.newest': { 'zh-CN': '最近发布', en: 'Newest' },
  'blog.updated': { 'zh-CN': '最近更新', en: 'Recently updated' },
  'error.notFound': { 'zh-CN': '页面未找到', en: 'Page not found' },
  'error.search': { 'zh-CN': '搜索', en: 'Search' },
  // 导航
  'nav.home': { 'zh-CN': '首页', en: 'Home' },
  'nav.blog': { 'zh-CN': '文章', en: 'Blog' },
  'nav.map': { 'zh-CN': '图谱', en: 'Map' },
  'nav.tags': { 'zh-CN': '标签', en: 'Tags' },
  'nav.projects': { 'zh-CN': '项目', en: 'Projects' },
  'nav.search': { 'zh-CN': '搜索文章', en: 'Search articles' },
  'nav.searchTitle': { 'zh-CN': '搜索与命令 (⌘K / Ctrl+K)', en: 'Search and commands (⌘K / Ctrl+K)' },
  'settings.header': { 'zh-CN': '阅读时页头', en: 'Reading header' },
  'settings.header.auto': { 'zh-CN': '自动收起', en: 'Auto-hide' },
  'settings.header.fixed': { 'zh-CN': '固定', en: 'Always visible' },
  'nav.about': { 'zh-CN': '关于', en: 'About' },
  
  // 首页
  'home.greeting': { 'zh-CN': '你好，我是', en: 'Hi, I\'m' },
  'home.lede': { 'zh-CN': '我写 AI 工程和开发工具，记录 Agent 如何调用工具、协议如何协作，以及哪些想法经得起实验。', en: 'I write about AI engineering and developer tools, from how agents use tools and protocols to what holds up in experiments.' },
  'home.readPosts': { 'zh-CN': '阅读文章', en: 'Read Posts' },
  'home.viewProjects': { 'zh-CN': '查看项目', en: 'View Projects' },
  'home.latestPosts': { 'zh-CN': '最新文章', en: 'Latest Posts' },
  'home.viewAll': { 'zh-CN': '查看全部 →', en: 'View All →' },
  'home.projects': { 'zh-CN': '项目', en: 'Projects' },
  
  // 博客
  'blog.title': { 'zh-CN': '文章 - Edward Chen', en: 'Blog - Edward Chen' },
  'blog.viewAll': { 'zh-CN': '查看全部 →', en: 'View All →' },
  'blog.all': { 'zh-CN': '全部', en: 'All' },
  'blog.timeline': { 'zh-CN': '时间线', en: 'Timeline' },
  'blog.copyCode': { 'zh-CN': '复制代码', en: 'Copy code' },
  'blog.closeToc': { 'zh-CN': '关闭目录', en: 'Close contents' },
  'blog.openToc': { 'zh-CN': '目录', en: 'Contents' },
  'blog.toc': { 'zh-CN': '目录', en: 'Table of Contents' },
  'blog.pinned': { 'zh-CN': '置顶', en: 'Pinned' },
  'blog.comments': { 'zh-CN': '💬 评论', en: '💬 Comments' },
  'blog.searchPlaceholder': { 'zh-CN': '搜索文章...', en: 'Search posts...' },

  // 标签
  'tags.title': { 'zh-CN': '主题与标签 - Edward Chen', en: 'Topics and tags - Edward Chen' },
  'tags.heading': { 'zh-CN': '主题与标签', en: 'Topics and tags' },
  'tags.list': { 'zh-CN': '标签', en: 'Tags' },
  'tags.total': { 'zh-CN': '共 {count} 个标签', en: '{count} tags' },
  'tags.postCount': { 'zh-CN': '{count} 篇文章', en: '{count} posts' },
  'tags.backToList': { 'zh-CN': '返回标签列表', en: 'Back to Tags' },
  'map.graph': { 'zh-CN': '图谱', en: 'Graph' },
  'map.list': { 'zh-CN': '列表', en: 'List' },
  'map.citation': { 'zh-CN': '引用', en: 'Cites' },
  'map.series': { 'zh-CN': '系列', en: 'Series' },
  'map.shared': { 'zh-CN': '同标签', en: 'Tags' },
  'map.in': { 'zh-CN': '放大', en: 'Zoom in' },
  'map.out': { 'zh-CN': '缩小', en: 'Zoom out' },
  'map.reset': { 'zh-CN': '重置视图', en: 'Reset view' },
  'map.title': { 'zh-CN': '知识地图', en: 'Knowledge map' },
  'tags.more': { 'zh-CN': '加载更多标签', en: 'Load more tags' },
  'topics.knowledge': { 'zh-CN': '知识管理', en: 'Knowledge management' },
  'topics.operations': { 'zh-CN': '部署与运维', en: 'Deployment and operations' },
  'topics.web': { 'zh-CN': '前端与设计', en: 'Frontend and design' },
  'topics.agents': { 'zh-CN': 'Agent 开发', en: 'Agent development' },
  'topics.models': { 'zh-CN': '模型与评估', en: 'Models and evaluation' },
  'topics.other': { 'zh-CN': '其他', en: 'Other' },
  'tags.expand': { 'zh-CN': '更多', en: 'More' },
  'tags.collapse': { 'zh-CN': '收起', en: 'Collapse' },
  
  // 项目
  'projects.title': { 'zh-CN': '项目 - Edward Chen', en: 'Projects - Edward Chen' },
  'projects.meta': { 'zh-CN': '开源项目 · 工具 · 实验', en: 'Open Source · Tools · Experiments' },
  'projects.lede': { 'zh-CN': '我开发的 macOS 工具、搜索服务和 AI 应用。', en: 'macOS utilities, search services and AI applications I build.' },
  'projects.status.active': { 'zh-CN': '活跃', en: 'Active' },
  'projects.status.wip': { 'zh-CN': '开发中', en: 'WIP' },
  'projects.status.archive': { 'zh-CN': '归档', en: 'Archive' },
  'projects.viewGithub': { 'zh-CN': '查看 GitHub', en: 'View on GitHub' },
  'projects.notchPilot.description': { 'zh-CN': '在 Mac 的刘海面板里查看多个 AI 助手的任务进度。', en: 'Track AI coding sessions from your Mac’s notch.' },
  'projects.notchPilot.detail': { 'zh-CN': '面板从本地日志读取会话状态，还能显示各账号的剩余额度，直接处理 Codex 和 Claude Code 的审批请求。', en: 'The panel reads local session logs, shows remaining usage by account and lets you handle approval requests from Codex and Claude Code.' },
  'projects.notchPilot.signal': { 'zh-CN': '默认快捷键', en: 'Default shortcut' },
  'projects.sourceScout.description': { 'zh-CN': '跨站搜索影视、图书、软件、论文和 AI 模型。', en: 'Search across sites for films, books, software, papers and AI models.' },
  'projects.sourceScout.detail': { 'zh-CN': '各来源的结果陆续显示，重复条目自动合并。可按网盘、文件格式、大小和链接检测状态筛选。', en: 'Results appear as each source responds. Duplicates are merged, and you can filter by storage provider, file format, size and link status.' },
  'projects.sourceScout.signal': { 'zh-CN': '流式搜索接口', en: 'Streaming API' },
  'projects.continuum.description': { 'zh-CN': '让 MacBook 在合盖时保持运行。', en: 'Keep a MacBook running with the lid closed.' },
  'projects.continuum.detail': { 'zh-CN': '这款 macOS 菜单栏工具会监测电量、温度和传感器状态，出现风险时恢复正常休眠。', en: 'A macOS menu bar tool that monitors charge, temperature and sensor status, restoring normal sleep when needed.' },
  'projects.continuum.signal': { 'zh-CN': '安全默认值', en: 'Safety defaults' },
  'projects.ideaSpark.description': { 'zh-CN': '把初步想法整理成可以验证的产品假设。', en: 'Turn an early idea into a product hypothesis you can test.' },
  'projects.ideaSpark.detail': { 'zh-CN': '面向独立开发者与小团队的 AI 工作台，通过独立探索、评审与定稿，呈现证据、假设、风险和置信度。', en: 'An AI workbench for indie developers and small teams that separates exploration, critique, and editing while surfacing evidence, assumptions, risks, and confidence.' },
  'projects.ideaSpark.signal': { 'zh-CN': '模型流水线', en: 'Model pipeline' },
  
  // 关于
  'about.title': { 'zh-CN': '关于 - Edward Chen', en: 'About - Edward Chen' },
  'about.meta': { 'zh-CN': '个人介绍 · 技能 · 经历', en: 'Introduction · Skills · Experience' },
  'about.intro1': { 'zh-CN': '我是 Edward Chen，开发者，主要关注 AI 应用、开发工具和自动化部署。', en: 'I’m Edward Chen, a developer focused on AI applications, developer tools and deployment automation.' },
  'about.intro2': { 'zh-CN': '我喜欢从具体问题出发，读协议、跑实验、做工具。这里收录了我做项目时的设计取舍和实践记录。', en: 'I start with a concrete problem, read specifications, run experiments and build tools. These notes document the design decisions and trade-offs along the way.' },
  'about.techStack': { 'zh-CN': '技术栈', en: 'Tech Stack' },
  'about.contact': { 'zh-CN': '联系方式', en: 'Contact' },
  
  // 设置
  'settings.theme': { 'zh-CN': '主题', en: 'Theme' },
  'settings.theme.light': { 'zh-CN': '浅色', en: 'Light' },
  'settings.theme.dark': { 'zh-CN': '深色', en: 'Dark' },
  'settings.theme.auto': { 'zh-CN': '跟随', en: 'Auto' },
  'settings.typeface': { 'zh-CN': '字体', en: 'Typeface' },
  'settings.typeface.sans': { 'zh-CN': '无衬线', en: 'Sans' },
  'settings.typeface.serif': { 'zh-CN': '衬线', en: 'Serif' },
  'settings.density': { 'zh-CN': '密度', en: 'Density' },
  'settings.density.compact': { 'zh-CN': '紧凑', en: 'Compact' },
  'settings.density.normal': { 'zh-CN': '正常', en: 'Normal' },
  'settings.density.comfy': { 'zh-CN': '宽松', en: 'Comfy' },
  'settings.language': { 'zh-CN': '语言', en: 'Language' },
  'settings.language.zh-CN': { 'zh-CN': '简体中文', en: '中文' },
  'settings.language.en': { 'zh-CN': 'English', en: 'English' },
  'settings.customize': { 'zh-CN': '自定义设置', en: 'Customize settings' },

  // 分享
  'share.title': { 'zh-CN': '分享', en: 'Share' },
  'share.aria': { 'zh-CN': '分享文章', en: 'Share article' },
  'share.twitter': { 'zh-CN': '分享到 Twitter', en: 'Share to Twitter' },
  'share.weibo': { 'zh-CN': '分享到微博', en: 'Share to Weibo' },
  'share.weiboLabel': { 'zh-CN': '微博', en: 'Weibo' },
  'share.copy': { 'zh-CN': '复制文章链接', en: 'Copy article link' },
  'share.copyFailed': { 'zh-CN': '复制失败，请手动复制链接', en: 'Copy failed. Copy the link manually.' },
  'share.copyLabel': { 'zh-CN': '复制链接', en: 'Copy link' },
  'share.qr': { 'zh-CN': '显示二维码', en: 'Show QR code' },
  'share.qrLabel': { 'zh-CN': '二维码', en: 'QR code' },
  'share.qrAlt': { 'zh-CN': '二维码：{title}', en: 'QR code: {title}' },

  // 搜索
  'search.clear': { 'zh-CN': '清除', en: 'Clear' },
  'search.noDescription': { 'zh-CN': '暂无描述', en: 'No description' },
  
  // 通用
  'common.undated': { 'zh-CN': '无日期', en: 'Undated' },
  'common.yearMonth': { 'zh-CN': '{year}年{month}月', en: '{month} {year}' },
  
  // 文章详情页
  'post.readTime': { 'zh-CN': '约 {minutes} 分钟阅读', en: 'About {minutes} min read' },
  'post.related': { 'zh-CN': '相关文章', en: 'Related Posts' },
  'post.prev': { 'zh-CN': '上一篇：{title}', en: 'Previous: {title}' },
  'post.next': { 'zh-CN': '下一篇：{title}', en: 'Next: {title}' },
  'post.backToList': { 'zh-CN': '返回文章列表', en: 'Back to List' },

  // 页脚
  'footer.copyright': { 'zh-CN': '© 2026 Edward Chen', en: '© 2026 Edward Chen' },
  'footer.rss': { 'zh-CN': 'RSS 订阅', en: 'RSS' },
};

/**
 * 获取翻译文本
 */
export function t(key: string, lang: Language = 'zh-CN', params?: Record<string, string | number>): string {
  let text = translations[key]?.[lang] || key;
  
  // 替换参数
  if (params) {
    Object.entries(params).forEach(([k, v]) => {
      text = text.replace(`{${k}}`, String(v));
    });
  }
  
  return text;
}
