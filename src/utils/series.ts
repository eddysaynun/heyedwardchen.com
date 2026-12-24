interface SeriesPost {
  slug: string;
  data: { series?: string; seriesOrder?: number; pubDate?: Date };
}

const agentPath = [
  'agent-extension-boundaries',
  'mcp-protocol-mechanisms',
  'reliable-agent-cli',
  'llm-evaluation-system',
];

export function defaultSeries(post: SeriesPost) {
  const order = agentPath.indexOf(post.slug);
  if (post.data.series || order < 0) return {};
  return { series: 'Agent 工程实践', seriesOrder: order + 1 };
}

export function getSeriesPosts<T extends SeriesPost>(posts: T[], series?: string): T[] {
  if (!series) return [];
  return posts.filter(post => post.data.series === series).sort((a, b) =>
    (a.data.seriesOrder ?? Infinity) - (b.data.seriesOrder ?? Infinity) ||
    (a.data.pubDate?.getTime() ?? 0) - (b.data.pubDate?.getTime() ?? 0) || a.slug.localeCompare(b.slug));
}
