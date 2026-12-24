// Resolve links as the browser does, including relative links on trailing-slash pages.
import { parse } from 'parse5';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { socialImagePath } from '../src/utils/paths.mjs';

const root = process.argv[2] || 'dist';
const site = new URL('https://heyedwardchen.com/');
const files = new Set(readdirSync(root, { recursive: true })
  .filter(name => !name.startsWith('_worker.js') && statSync(join(root, name)).isFile()));
const pages = new Map();
const links = [];
const errors = [];
for (const name of files) {
  if (!name.endsWith('.html')) continue;
  const route = '/' + name.replace(/(^|\/)index\.html$/, '$1');
  const ids = new Set();
  const article = route.match(/^\/blog\/([^/]+)\/$/);
  const meta = {};
  let h1 = 0;
  let canonical;
  pages.set(route, ids);
  const doc = parse(readFileSync(join(root, name), 'utf8'));
  function visit(node) {
    const attrs = Object.fromEntries((node.attrs ?? []).map(attr => [attr.name, attr.value]));
    if (attrs.id) {
      if (ids.has(attrs.id)) errors.push(`${route} duplicate id: ${attrs.id}`);
      ids.add(attrs.id);
    }
    const href = node.tagName === 'a' ? attrs.href : node.tagName === 'img' ? attrs.src : undefined;
    if (href) links.push([route, href]);
    if (node.tagName === 'h1') h1++;
    if (node.tagName === 'meta') meta[attrs.property || attrs.name] = attrs.content;
    if (node.tagName === 'link' && attrs.rel === 'canonical') canonical = attrs.href;
    if (node.tagName === 'img' && attrs.src?.startsWith('/images/blog/')) {
      if (!(Number(attrs.width) > 0 && Number(attrs.height) > 0)) errors.push(`${route} missing dimensions: ${attrs.src}`);
      for (const image of (attrs.srcset ?? '').split(',')) {
        if (image.trim()) links.push([route, image.trim().split(/\s+/)[0]]);
      }
    }
    node.childNodes?.forEach(visit);
  }
  visit(doc);
  if (article && h1 !== 1) errors.push(`${route} has ${h1} main headings`);
  if (meta.robots !== 'noindex' && (!canonical || decodeURIComponent(new URL(canonical).pathname) !== route)) {
    errors.push(`${route} unexpected canonical: ${canonical}`);
  }
  const expectedImage = new URL(socialImagePath(article?.[1]), site).href;
  if (meta['og:image'] !== expectedImage || meta['twitter:image'] !== expectedImage) {
    errors.push(`${route} missing or inconsistent social image`);
  }
  links.push([route, expectedImage]);
}

if (!pages.has('/')) throw new Error('Build the site before checking links.');
for (const [route, href] of links) {
  const url = new URL(href, new URL(encodeURI(route), site));
  if (url.origin !== site.origin) continue;
  const target = decodeURIComponent(url.pathname);
  const ids = pages.get(target) ?? pages.get(target + '/');
  if (!ids && !files.has(target.slice(1))) errors.push(`${route} → ${href} (missing page or file)`);
  if (ids && url.hash && !ids.has(decodeURIComponent(url.hash.slice(1)))) errors.push(`${route} → ${href} (missing anchor)`);
}
if (errors.length) throw new Error([...new Set(errors)].join('\n'));
console.log(`Checked links, images and fragments on ${pages.size} pages.`);
