export interface TagEntry {
  name: string;
  count: number;
}

export function countTags(posts: { data: { tags: string[] } }[]): TagEntry[] {
  const counts = new Map<string, number>();
  for (const { data } of posts) {
    for (const tag of data.tags) counts.set(tag, (counts.get(tag) ?? 0) + 1);
  }
  return Array.from(counts, ([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count);
}

// Match more specific subjects before cross-cutting tags like Agent and LLM.
const topics = [
  { key: 'topics.knowledge', tags: ['Obsidian', '知识管理', '知识库'] },
  { key: 'topics.operations', tags: ['DevOps', '运维', 'SSH', 'Kubernetes', 'Ansible'] },
  { key: 'topics.web', tags: ['Astro', '前端开发', '界面设计'] },
  { key: 'topics.agents', tags: ['Agent', 'LangChain', 'LangGraph', 'MCP'] },
  { key: 'topics.models', tags: ['LLM', 'LLM 安全', 'MoE', '机器学习'] },
];

export function groupByTopic<T extends { data: { tags: string[] } }>(posts: T[]) {
  const groups = new Map<string, T[]>();
  for (const post of posts) {
    const topic = topics.find(t => t.tags.some(tag => post.data.tags.includes(tag)));
    const key = topic?.key ?? 'topics.other';
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(post);
  }
  return Array.from(groups, ([key, articles]) => ({ key, articles }))
    .sort((a, b) => b.articles.length - a.articles.length);
}
