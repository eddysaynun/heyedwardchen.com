import type { Entry } from '../scripts/library';

export type Vertex = { article?: Entry; tag?: string; degree: number };
export type Edge = { from: number; to: number; kind: 'citation' | 'series' | 'tag'; label: string };

// A frequently used tag gets a single junction instead of a complete graph
// of every pair of articles. Only actual article links have citation arrows.
export function network(posts: Entry[]) {
  const nodes: Vertex[] = posts.map(article => ({ article, degree: 0 }));
  const ids = new Map(posts.map((post, i) => [post.slug, i]));
  const edges: Edge[] = [];
  const pairs = new Set<string>();
  function connect(from: number, to: number, kind: Edge['kind'], label = '') {
    if (from === to) return;
    const pair = Math.min(from, to) + ':' + Math.max(from, to);
    if (kind === 'tag' && pairs.has(pair)) return;
    pairs.add(pair);
    edges.push({ from, to, kind, label });
    nodes[from].degree++;
    nodes[to].degree++;
  }
  const groups = new Map<string, number[]>();
  const series = new Map<string, number[]>();
  posts.forEach((post, i) => {
    for (const link of post.links) {
      const target = ids.get(link);
      if (target !== undefined) connect(i, target, 'citation');
    }
    for (const tag of post.tags) {
      if (!groups.has(tag)) groups.set(tag, []);
      groups.get(tag)!.push(i);
    }
    if (post.series) {
      if (!series.has(post.series)) series.set(post.series, []);
      series.get(post.series)!.push(i);
    }
  });
  for (const [name, members] of series) {
    members.sort((a, b) => posts[a].order! - posts[b].order!);
    members.slice(1).forEach((id, i) => connect(members[i], id, 'series', name));
  }
  for (const [tag, members] of groups) {
    if (members.length < 2) continue;
    if (members.length === 2) connect(members[0], members[1], 'tag', tag);
    else {
      const hub = nodes.push({ tag, degree: 0 }) - 1;
      for (const i of members) connect(i, hub, 'tag', tag);
    }
  }
  return { nodes, edges };
}

export type Graph = ReturnType<typeof network>;

// Seed by subject, then relax linked nodes and repel nearby pairs. No random
// state or perpetual animation. Clicking an article keeps the layout stable.
export function layout({ nodes, edges }: Graph, width: number, height: number) {
  const topics = [...new Set(nodes.flatMap(n => n.article ? [n.article.topic] : []))];
  const spacing = Math.sqrt(width * height / nodes.length);
  const points = nodes.map(({ article }, i) => {
    const angle = 2 * Math.PI * topics.indexOf(article?.topic || '') / topics.length - 1.9;
    const offset = article && topics.length > 1 ? .27 : 0;
    const cx = width * (.5 + offset * Math.cos(angle));
    const cy = height * (.5 + offset * Math.sin(angle));
    return { x: cx + Math.cos(i * 2.4) * spacing * .6, y: cy + Math.sin(i * 2.4) * spacing * .6,
      cx, cy, dx: 0, dy: 0 };
  });
  const count = points.length;
  // Cool the springs gradually so collision avoidance wins near hubs.
  for (let step = 0; step < 110; step++) {
    const cooling = Math.min(1, (110 - step) / 24);
    for (const p of points) {
      p.dx = (p.cx - p.x) * .038;
      p.dy = (p.cy - p.y) * .038;
    }
    for (const { from, to, kind } of edges) {
      const a = points[from], b = points[to];
      const dx = a.x - b.x, dy = a.y - b.y;
      const force = Math.max(0, 1 - spacing * .8 / (Math.hypot(dx, dy) || 1)) * (kind === 'tag' ? .04 : .08);
      a.dx -= dx * force; b.dx += dx * force;
      a.dy -= dy * force; b.dy += dy * force;
    }
    for (const p of points) {
      p.dx *= cooling;
      p.dy *= cooling;
    }
    for (let i = 0; i < count; i++) {
      for (let j = i + 1; j < count; j++) {
        const a = points[i], b = points[j];
        const dx = a.x - b.x, dy = a.y - b.y;
        const distance = Math.sqrt(dx * dx + dy * dy) || .01;
        const force = Math.max(0, spacing * .96 - distance) * (step < 80 ? .18 : .38) / distance;
        a.dx += dx * force; b.dx -= dx * force;
        a.dy += dy * force; b.dy -= dy * force;
      }
    }
    for (const p of points) {
      p.x = Math.min(width - 30, Math.max(30, p.x + p.dx));
      p.y = Math.min(height - 34, Math.max(24, p.y + p.dy));
    }
  }
  if (count > 3) {
    // Use the available aspect ratio, including portrait phone screens.
    for (const axis of ['x','y'] as const) {
      const min = Math.min(...points.map(p => p[axis]));
      const max = Math.max(...points.map(p => p[axis]));
      const size = axis === 'x' ? width : height;
      const margin = axis === 'x' ? Math.min(64, width*.085) : 34;
      for (const p of points) p[axis] = margin + (p[axis] - min) / (max - min || 1) * (size - margin*2);
    }
  }
  return points;
}
