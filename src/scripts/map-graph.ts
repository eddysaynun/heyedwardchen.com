import { layout, network } from '../utils/network';
import { postPath } from '../utils/paths.mjs';
import type { Entry } from './library';

// Short captions keep technical terms intact. Full article titles are always
// used for links, accessible names and in the accompanying reading list.
const captions: Record<string, string> = {
  'lightweight-agent-skill-system': 'Skill 工具调用',
  'agent-long-term-memory': 'Agent 长期记忆',
  'mcp-protocol-mechanisms': 'MCP 协议',
  'reliable-agent-cli': '可靠的 CLI',
  'agent-extension-boundaries': 'Agent 扩展边界',
  'openclaw-vs-hermes': 'OpenClaw vs Hermes',
  'langchain-custom-tools': 'LangChain 工具',
  'langgraph-state-machine-patterns': 'LangGraph 状态机',
  'langchain-langgraph-tutorial': 'LangChain / LangGraph',
  'reasoning-effort-vs-thinking-budget': '推理预算',
  'moe-routing-load-balancing': 'MoE 路由',
  'open-vs-closed-ai-models-2026': '开源与闭源模型',
  'llm-security-strategies-comparison': 'LLM 安全',
  'llm-evaluation-system': 'LLM 评估',
  'llm-fine-tuning-strategies': '模型微调',
  'llm-algorithm-engineer-roadmap': '算法工程师路线',
  'ansible-ui-deployment-workbench': 'Ansible 工作台',
  'ssh-bastion-port-forwarding-without-tcp-forwarding': 'SSH 跳板机',
  'ansible-complete-guide': 'Ansible 运维',
  'k8s-cluster-setup-arm64': 'Kubernetes',
  'ui-design-acceptance': '界面验收',
  'astro-blog-setup': 'Astro 博客',
  'karpathy-llm-wiki-obsidian-knowledge-base': 'LLM Wiki',
  'obsidian-complete-guide': 'Obsidian',
};

export function createGraph(posts: Entry[]) {
  const canvas = document.getElementById('map-canvas')!;
  const svg = document.getElementById('map-lines')!;
  const graph = network(posts);
  const { nodes, edges } = graph;
  const paths = edges.map(({ kind, label, from, to }) => {
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.classList.add('edge', kind === 'tag' ? 'tag-edge' : kind);
    if (kind === 'citation') path.setAttribute('marker-end', 'url(#map-arrow)');
    svg.append(path);
    return { path, from, to, kind, label };
  });
  const compact = matchMedia('(max-width: 600px)').matches;
  const buttons = nodes.map(({ article, tag, degree }) => {
    const link = document.createElement('a');
    link.className = 'graph-node';
    link.draggable = false;
    const caption = document.createElement('span');
    caption.className = 'caption';
    const radius = article ? Math.min(compact ? 9 : 13, 5 + degree * (compact ? .45 : .85)) : 6;
    link.style.setProperty('--size', radius * 2 + 'px');
    if (article) {
      link.dataset.topic = article.topic;
      link.title = article.title;
      link.href = '/map/?article=' + encodeURIComponent(article.slug);
      caption.textContent = captions[article.slug] || article.title;
    } else {
      link.classList.add('junction');
      link.title = '#' + tag;
      link.href = '/map/?tag=' + encodeURIComponent(tag!);
      caption.textContent = link.title;
    }
    link.setAttribute('aria-label', link.title);
    link.append(caption);
    canvas.append(link);
    return { link, caption, radius, size:0 };
  });

  let width = 0, height = 0, zoom = 1, panX = 0, panY = 0;
  let points: ReturnType<typeof layout> = [];
  let selected = -1;
  const order = nodes.map((_, i) => i).sort((a, b) => nodes[b].degree - nodes[a].degree);
  const plus = document.querySelector<HTMLButtonElement>('[data-zoom=in]')!;
  const minus = document.querySelector<HTMLButtonElement>('[data-zoom=out]')!;
  function draw() {
    if (!points.length) return;
    panX = Math.max(width * (1 - zoom), Math.min(0, panX));
    panY = Math.max(height * (1 - zoom), Math.min(0, panY));
    const positions = points.map(p => ({ x: p.x * zoom + panX, y: p.y * zoom + panY }));
    for (const { path, from, to, kind } of paths) {
      const a = positions[from], b = positions[to];
      const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1;
      const end = (buttons[to].radius + 4) / d;
      const bend = kind === 'series' ? -18 : kind === 'citation' ? 9 : 0;
      path.setAttribute('d', 'M' + a.x + ' ' + a.y + ' Q' + ((a.x+b.x)/2 - dy*bend/d) + ' ' +
        ((a.y+b.y)/2 + dx*bend/d) + ' ' + (b.x-dx*end) + ' ' + (b.y-dy*end));
    }
    // Try the four sides of a node. Leave out low-priority captions when
    // they would obscure a node. Zoom, hover and keyboard focus reveal them.
    const boxes = positions.map(({ x, y }, i) => ({ x, y, w:buttons[i].radius+3, h:buttons[i].radius+3 }));
    const priority = selected < 0 ? order : [selected, ...order.filter(i => i !== selected)];
    for (const i of priority) {
      const { x, y } = positions[i];
      const { link, caption, radius, size } = buttons[i];
      link.style.left = x + 'px';
      link.style.top = y + 'px';
      const w = size/2 + 2, h = 10;
      if (x < 0 || y < 0 || x > width || y > height) {
        caption.classList.add('crowded');
        caption.style.transform = '';
        continue;
      }
      const cx = Math.max(w, Math.min(width-w,x));
      const options = [[cx,y+radius+14],[cx,y-radius-14],[x+w+radius+5,y],[x-w-radius-5,y]];
      const spot = options.find(([u,v]) => u >= w && u <= width-w && v >= h && v <= height-h &&
        !boxes.some(r => Math.abs(r.x-u) < r.w+w && Math.abs(r.y-v) < r.h+h));
      const [u,v] = spot || options[y > height/2 ? 1 : 0];
      if (spot) boxes.push({ x:u,y:v,w,h });
      caption.style.transform = 'translate(' + (u-x) + 'px,' + (v-y) + 'px)';
      caption.classList.toggle('crowded', !spot);
    }
    canvas.classList.toggle('zoomed', zoom > 1);
    plus.disabled = zoom >= 3;
    minus.disabled = zoom <= 1;
  }

  function reset() {
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    if (!width || !height) return;
    zoom = 1;
    panX = panY = 0;
    points = layout(graph, width, height);
    for (const b of buttons) b.size = b.caption.offsetWidth;
    draw();
  }
  new ResizeObserver(reset).observe(canvas);
  function scale(next: number) {
    const factor = next / zoom;
    panX = width/2 - (width/2 - panX) * factor;
    panY = height/2 - (height/2 - panY) * factor;
    zoom = next;
    draw();
  }
  plus.onclick = () => scale(Math.min(3, zoom + .5));
  minus.onclick = () => scale(Math.max(1, zoom - .5));
  document.querySelector<HTMLButtonElement>('[data-zoom=reset]')!.onclick = reset;

  let drag: { id:number; index:number; x:number; y:number; left:number; top:number } | undefined;
  let moved = false;
  canvas.onpointerdown = event => {
    if (!event.isPrimary || event.button !== 0) return;
    moved = false;
    const index = buttons.findIndex(b => b.link.contains(event.target as Node));
    if (index < 0 && zoom === 1) return;
    const point = points[index];
    drag = { id:event.pointerId, index, x:event.clientX, y:event.clientY, left:point?.x ?? panX, top:point?.y ?? panY };
  };
  canvas.onpointermove = event => {
    if (!drag || drag.id !== event.pointerId || !event.buttons) return;
    const dx = event.clientX - drag.x, dy = event.clientY - drag.y;
    if (!moved && Math.hypot(dx, dy) < 5) return;
    canvas.setPointerCapture(event.pointerId);
    moved = true;
    if (drag.index < 0) {
      panX = drag.left + dx; panY = drag.top + dy;
    } else {
      const p = points[drag.index];
      p.x = Math.max(20, Math.min(width-20, drag.left + dx/zoom));
      p.y = Math.max(20, Math.min(height-20, drag.top + dy/zoom));
    }
    draw();
  };
  canvas.onpointercancel = canvas.onpointerup = canvas.onlostpointercapture = () => { drag = undefined; };
  canvas.onclick = event => {
    if (moved && event.detail) event.preventDefault();
  };
  canvas.addEventListener('focusin', event => {
    if (zoom === 1 || drag || !(event.target instanceof Element) || !event.target.matches(':focus-visible')) return;
    const point = points[buttons.findIndex(b => b.link === event.target)];
    if (!point) return;
    canvas.scrollTop = canvas.scrollLeft = 0;
    panX = width/2 - point.x * zoom; panY = height/2 - point.y * zoom;
    draw();
  });

  return function highlight(active: Set<Entry>, current: Entry | undefined, tag: string | undefined, visited: Set<string>) {
    selected = nodes.findIndex(n => current ? n.article === current : !!tag && n.tag === tag);
    const tags = new Set(current ? current.tags : tag ? [tag] : [...active].flatMap(p => p.tags));
    const lit = nodes.map(n => n.article ? active.has(n.article) : tags.has(n.tag!));
    buttons.forEach(({ link }, i) => {
      const post = nodes[i].article;
      link.classList.toggle('selected', i === selected);
      link.classList.toggle('dim', !lit[i]);
      link.classList.toggle('visited', !!post && visited.has(postPath(post.slug)));
      if (i === selected) link.setAttribute('aria-current','true'); else link.removeAttribute('aria-current');
    });
    for (const { path, from, to, label } of paths) {
      const relevant = current ? from === selected || to === selected || (nodes[to].tag && current.tags.includes(label))
        : lit[from] && lit[to];
      path.classList.toggle('dim', !relevant);
      path.classList.toggle('lit', !!relevant && active.size < posts.length);
    }
    draw();
  };
}
