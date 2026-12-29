import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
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
        s.startsWith('#toc-drawer') ||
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

export async function optimizePages(dir, posts, dependencies) {
  // The archive already contains every title, description, date and tag.
  const bodies = JSON.stringify(Object.fromEntries(posts.map(p => [p.slug, p.content])));
  const hash = createHash('sha256').update(bodies).digest('hex').slice(0, 16);
  const index = '_astro/search-' + hash + '.json';
  await writeFile(new URL(index, dir), bodies);

  const cache = new Map();
  async function optimize(path, kind) {
    const file = new URL(path, dir);
    let html = await readFile(file, 'utf8');
    if (kind === 'archive') {
      html = html.replace('data-index="/search-index.json"', 'data-index="/' + index + '"');
    }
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
  return index;
}
