import { toString } from 'mdast-util-to-string';
import { postPath } from '../utils/paths.mjs';

// Older notebook filenames and short titles that differ from the published slug.
const aliases = {
  'Karpathy-LLM-Wiki-模式-Obsidian-知识库重构指南': 'karpathy-llm-wiki-obsidian-knowledge-base',
  'LangGraph 状态机设计模式': 'langgraph-state-machine-patterns',
  'SSH 跳板机端口穿透进阶': 'ssh-bastion-port-forwarding-without-tcp-forwarding',
};

export function noteIndex(posts) {
  const names = new Map();
  for (const { slug, data } of posts) {
    names.set(slug, postPath(slug));
    names.set(data.title, postPath(slug));
  }
  for (const [name, slug] of Object.entries(aliases)) {
    if (names.has(slug)) names.set(name, names.get(slug));
  }
  return names;
}

// Keep note-relative attachments usable in Obsidian, HTML and feed readers.
export function noteImageName(url) {
  return /^(?:\.\/)?assets\/([a-z0-9_-]+\/[a-z0-9_@-]+\.(?:png|jpe?g|svg))$/i.exec(url)?.[1];
}

/**
 * @typedef {{ names: Map<string, string>, site?: string, title?: string, feedImages?: Record<string, string> }} NoteOptions
 * @type {import('unified').Plugin<[NoteOptions], import('mdast').Root>}
 */
export default function remarkNotes({ names, site, title, feedImages = {} }) {
  function resolve(name) {
    const path = names.get(name.trim());
    return path && site ? new URL(path, site).href : path;
  }

  function rewrite(node) {
    if (node.type === 'image') {
      const name = noteImageName(node.url);
      if (name) {
        const path = '/images/blog/' + (feedImages[name] ?? name);
        node.url = site ? new URL(path, site).href : path;
      }
      return node;
    }
    if (node.type === 'link') {
      const match = node.url.match(/^(?:\.\/|\/)?(?:blog|wiki)\/([^/?#]+)\.md(?:#(.*))?$/i);
      if (match) {
        const url = resolve(decodeURIComponent(match[1]));
        if (!url) return node.children;
        node.url = url + (match[2] ? '#' + match[2] : '');
      }
      return node;
    }
    if (node.type === 'text' && node.value.includes('[[')) {
      const parts = [];
      let start = 0;
      for (const match of node.value.matchAll(/\[\[([^\[\]\n|]+)(?:\|([^\[\]\n]+))?\]\]/g)) {
        if (match.index > start) parts.push({ type: 'text', value: node.value.slice(start, match.index) });
        const label = { type: 'text', value: match[2] ?? match[1] };
        const url = resolve(match[1]);
        parts.push(url ? { type: 'link', url, children: [label] } : label);
        start = match.index + match[0].length;
      }
      if (!start) return node;
      if (start < node.value.length) parts.push({ type: 'text', value: node.value.slice(start) });
      return parts;
    }
    // Leave code, raw HTML, image alt text and existing link labels intact.
    if (node.children && node.type !== 'linkReference') node.children = node.children.flatMap(rewrite);
    return node;
  }
  return (tree, file) => {
    const first = tree.children[0];
    const heading = title ?? file.data.astro?.frontmatter?.title;
    if (first?.type === 'heading' && first.depth === 1 && toString(first).trim() === heading) {
      // Older notes may still repeat the title supplied by the page template.
      tree.children.shift();
    }
    return rewrite(tree);
  };
}
