import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { bodyFilter, maxBodies, searchExcerpt } from '../src/utils/search-filter.mjs';
import postcss from 'postcss';

function secondaryArchiveRule(selector) {
  // Only the archive's own hero, search and article cards appear above the fold.
  // The fixed desktop timeline paints independently once the complete sheet arrives.
  return /^(?:\.tl-|\.timeline-side|\.sec|\.back-to-top|\.hero (?!h1$)|\.post:before|\.mb-6|\.font-medium|\.text-accent)/.test(selector)
    || /^(?:abbr|hr|code|sub|sup|table|progress|summary|fieldset|legend|dialog|textarea|::-webkit-|:-moz-)/.test(selector);
}

// Keep the original cascade order. Deferred sheets supply the remaining rules.
function criticalStyles(source, kind) {
  const css = postcss.parse(source);
  // Tailwind's generated utilities precede the site theme. Only the utilities
  // actually used in the header and initial article metadata belong here.
  let utilities = source.includes('--tw-border-spacing-x');
  css.walkRules(rule => {
    const s = rule.selector;
    if (s === ':root') utilities = false;
    if ((utilities && s.startsWith('.') && !['.sr-only', '.mb-6', '.font-medium', '.text-accent'].includes(s)) ||
        rule.first?.prop === '--tw-border-spacing-x' ||
        /:hover|::-webkit-scrollbar|^footer\.site|^\.(?:project|tweak-|copy-code-btn|code-copy-toast|share-|qr-|giscus|article-lightbox|lightbox-|series-nav|post-card|posts-grid)/.test(s) ||
        s.startsWith('#toc-drawer') || /^(?:#command|\.command-|html:has\(#commands)/.test(s) ||
        /^(?:#reader\b|\.reader-|#quote-selection\b|#source-|#changes-list\b|#article-changes\b|::highlight\(|html\[data-header|html\.reading-down|html:has\(\.reader-dialog)/.test(s) ||
        /^(?:\.prose|\.posts-container|\.hero \.dot)/.test(s) ||
        (kind === 'archive' && secondaryArchiveRule(s)) ||
        (kind !== 'article' && s.includes('.markdown-body')) ||
        (kind === 'article' && /^(?:\.hero \.links|\.sec-head|ol\.posts|\.post\b|\.tags?\b)/.test(s))) {
      rule.remove();
    }
  });
  if (kind === 'archive') {
    css.walkDecls(/^transition/, decl => decl.remove());
    if (source.includes('.timeline-side')) css.append('.timeline-side{display:none}');
  }
  css.walkAtRules(rule => { if (rule.nodes?.length === 0) rule.remove(); });
  return css.toString();
}

// Reserve the height of unwrapped Shiki lines. The final newline does not
// create an additional line box. Keep the text and token wrappers intact.
function optimizeCode(html) {
  const colors = new Map();
  html = html.replace(/<pre class="astro-code [^>]*>[\s\S]*?<\/pre>/g, block => {
    const lines = block.replace(/<[^>]*>/g, '').replace(/\n$/, '').split('\n').length;
    return block.replace(' style="', ` style="--code-lines:${lines};`)
      .replace(/<span style="(--shiki-light:#[0-9a-f]{6};--shiki-dark:#[0-9a-f]{6})">/gi, (_, pair) => {
        if (!colors.has(pair)) colors.set(pair, 'tok' + colors.size);
        return `<span class="${colors.get(pair)}">`;
      });
  });
  if (!colors.size) return html;
  const rules = Array.from(colors, ([pair, name]) => `.astro-code .${name}{${pair}}`).join('');
  return html.replace('</head>', '<style>' + rules + '</style></head>');
}

// Common subjects in article titles can bypass the filter request entirely.
// Only publish a bounded list of plain text terms in the HTML attribute.
function frequentTerms(posts) {
  const terms = new Set();
  const counts = new Map();
  for (const { title, tags } of posts) {
    for (const [, pair, word] of [title, ...tags].join(' ').toLowerCase().matchAll(/(?=([一-鿿]{2}))|([a-z0-9]{3,24})/g)) {
      terms.add(pair || word);
    }
  }
  for (const { title, description, content } of posts) {
    const card = (title + '\n' + description).toLowerCase();
    const body = content.toLowerCase();
    for (const term of terms) {
      if (!card.includes(term) && body.includes(term)) counts.set(term, (counts.get(term) ?? 0) + 1);
    }
  }
  return [...counts].filter(([, n]) => n > maxBodies).sort((a, b) => b[1] - a[1])
    .slice(0, 80).map(([term]) => term).join(' ');
}

// Technical acronyms and version names often fit on a handful of cards.
// Cache complete sets of body-only excerpts, never a partial result list.
function quickExcerpts(posts) {
  const terms = new Set();
  for (const { title, tags } of posts) {
    for (const word of [title, ...tags].join(' ').match(/[a-zA-Z][a-zA-Z0-9.-]{2,}/g) ?? []) {
      if (/^[A-Z\d.-]+$|\d/.test(word)) terms.add(word.toLowerCase());
    }
  }
  let budget = 8192;
  const cached = {};
  for (const term of terms) {
    const matches = posts.filter(p => !(p.title + '\n' + p.description).toLowerCase().includes(term)
      && p.content.toLowerCase().includes(term));
    if (matches.length > 4) continue;
    const excerpts = Object.fromEntries(matches.map(p => [p.slug, searchExcerpt(p.content, term)]));
    const cost = Buffer.byteLength(JSON.stringify(excerpts)) + term.length + 4;
    if (cost > budget) continue;
    cached[term] = excerpts;
    budget -= cost;
  }
  return cached;
}

export async function optimizePages(dir, posts, dependencies) {
  // The archive already contains every title, description, date and tag.
  const bodies = JSON.stringify(Object.fromEntries(posts.map(p => [p.slug, p.content])));
  const hash = createHash('sha256').update(bodies).digest('hex').slice(0, 16);
  const index = '_astro/search-' + hash + '.json';
  await writeFile(new URL(index, dir), bodies);

  const filters = {};
  const assets = [index];
  for (const { slug, content } of posts) {
    const id = createHash('sha256').update(content).digest('hex').slice(0, 16);
    const path = '_astro/body-' + id + '.txt';
    filters[slug] = [id, bodyFilter(content)];
    assets.push(path);
    await writeFile(new URL(path, dir), content);
  }
  const manifest = JSON.stringify({ filters, excerpts: quickExcerpts(posts) });
  const filter = '_astro/filter-' + createHash('sha256').update(manifest).digest('hex').slice(0, 16) + '.json';
  await writeFile(new URL(filter, dir), manifest);
  assets.push(filter);

  const cache = new Map();
  async function optimize(path, kind) {
    const file = new URL(path, dir);
    let html = await readFile(file, 'utf8');
    if (kind === 'archive') {
      html = html.replace('data-index="/search-index.json"', `data-index="/${index}" data-filter="/${filter}" data-common="${frequentTerms(posts)}"`);
    }
    if (kind === 'article') html = optimizeCode(html);
    const end = html.indexOf('</head>');
    const head = html.slice(0, end);
    const links = head.matchAll(/<link rel="stylesheet" href="\/(_astro\/[^"]+\.css)">/g);
    // Start the shared layout module alongside its importer on article pages.
    const imports = new Set();
    for (const [, entry] of head.matchAll(/<script type="module" src="\/([^"]+)"/g)) {
      for (const path of dependencies.get(entry) ?? []) imports.add(path);
    }
    let output = head + [...imports].map(path => `<link rel="modulepreload" href="/${path}">`).join('');
    for (const [link, href] of links) {
      const key = kind + href;
      if (!cache.has(key)) cache.set(key, criticalStyles(await readFile(new URL(href, dir), 'utf8'), kind));
      const deferred = link.slice(0, -1) + ' media="print" onload="this.media=\'all\'">';
      output = output.replace(link, () =>
        '<style data-critical>' + cache.get(key) + '</style>' + deferred + '<noscript>' + link + '</noscript>');
    }
    await writeFile(file, output + html.slice(end));
  }
  await optimize('index.html', 'home');
  await optimize('blog/index.html', 'archive');
  for (const { slug } of posts) await optimize(slug.slice(1) + 'index.html', 'article');
  return assets;
}
