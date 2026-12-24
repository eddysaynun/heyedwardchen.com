import { postPath } from '../../utils/paths.mjs';
import remarkNotes, { noteIndex } from '../../plugins/remark-notes.mjs';
import rss from '@astrojs/rss';
import { getPublishedPosts } from '../../utils/published';
import { remark } from 'remark';
import remarkHtml from 'remark-html';
import remarkGfm from 'remark-gfm';

export const prerender = true;
declare const __BLOG_FEED_IMAGES__: Record<string, string>;

// RSS 按实际发布时间倒序排列，不受列表置顶影响。
function sortPostsByDateDescending(posts: any[]): any[] {
  return [...posts].sort((a, b) => {
    const dateA = a.data.pubDate || new Date(0);
    const dateB = b.data.pubDate || new Date(0);
    return dateB.getTime() - dateA.getTime(); // 最新的在前
  });
}

// 辅助函数：将 Markdown 转换为 HTML，并修复相对链接
async function markdownToHtml(markdown: string, siteUrl: string, names: Map<string, string>, title: string): Promise<string> {
  const result = await remark().use(remarkGfm).use(remarkNotes, {
    names, site: siteUrl, title, feedImages: __BLOG_FEED_IMAGES__,
  }).use(remarkHtml).process(markdown);
  let html = result.toString();
  
  // 添加表格样式
  const tableStyles = `
<style>
table {
  border-collapse: collapse;
  width: 100%;
  margin: 1em 0;
  font-size: 0.95em;
}
th, td {
  border: 1px solid #ddd;
  padding: 0.75em;
  text-align: left;
}
th {
  background-color: #f5f5f5;
  font-weight: 600;
  border-bottom: 2px solid #bbb;
  padding-top: 0.5em;
  padding-bottom: 0.5em;
}
td {
  padding-top: 0.6em;
  padding-bottom: 0.6em;
}
tr:nth-child(even) td {
  background-color: #fafafa;
}
tr:hover td {
  background-color: #f0f0f0;
}
</style>`;
  
  // 在 HTML 开头添加样式
  // Inline sizing survives readers that discard the feed's style block.
  html = tableStyles + html.replace(/<img src="([^"]+)"/g, (tag, src: string) => {
    if (!src.startsWith(siteUrl + '/images/blog/')) return tag;
    const max = src.includes('-mobile-') ? 375 : src.includes('-desktop') ? 1064 : 680;
    return tag + ' width="' + max + '" style="max-width:100%;height:auto"';
  });
  
  // Feed readers cannot resolve site-relative URLs against an article.
  return html.replace(/(href|src)="\/(?!\/)/g, `$1="${siteUrl}/`);
}

export async function GET() {
  const posts = await getPublishedPosts();
  const names = noteIndex(posts);
  // RSS 使用纯日期排序，确保最新文章在第一
  const sortedPosts = sortPostsByDateDescending(posts);
  const siteUrl = 'https://heyedwardchen.com';

  // 渲染所有文章的 HTML 内容
  const items = await Promise.all(
    sortedPosts.map(async (post) => {
      const htmlContent = await markdownToHtml(post.body, siteUrl, names, post.data.title);
      
      return {
        title: post.data.title,
        pubDate: post.data.pubDate,
        description: post.data.description,
        link: postPath(post.slug),
        content: htmlContent,
        categories: post.data.tags,
      };
    })
  );

  return rss({
    title: 'Edward Chen',
    description: '构建事物的笔记',
    site: siteUrl,
    items,
    // RSS 图标、Atom 自引用和 Folo 认证
    customData: `<image>
  <url>https://heyedwardchen.com/favicon.svg</url>
  <title>Edward Chen</title>
  <link>https://heyedwardchen.com/</link>
  <width>32</width>
  <height>32</height>
</image>
<atom:link href="https://heyedwardchen.com/api/rss.xml" rel="self" type="application/rss+xml" xmlns:atom="http://www.w3.org/2005/Atom"/>
<follow_challenge>
  <feedId>1210651946751229952</feedId>
  <userId>67422381549442048</userId>
</follow_challenge>`,
  });
}
