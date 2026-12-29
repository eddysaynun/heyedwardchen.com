import { createReadStream, existsSync } from 'node:fs';
import { copyFile, mkdir, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { remark } from 'remark';
import remarkGfm from 'remark-gfm';
import sharp from 'sharp';
import { noteImageName } from './remark-notes.mjs';

// Keep the unmodified source in src for the lightbox. The article itself
// can use a smaller preview without waiting to discover the aspect ratio.
const sizes = '(max-width: 640px) calc(100vw - 40px), (min-width: 1240px) min(1064px, 100vw - 432px), min(1064px, 100vw - 56px)';

// Smaller lossless screenshots can cost more bytes after resampling.
// Keep only widths that save bandwidth over every larger candidate.
async function encodeVariants(input, path, width, lossless) {
  const widths = [640, 1080, 1600, 2160].filter(w => w * 1.2 < width);
  const variants = [];
  for (const w of [width, ...widths.reverse()]) {
    const bytes = await sharp(input).resize(w)
      .webp(w === width || lossless ? { lossless: true } : { quality: 88, smartSubsample: true })
      .toBuffer();
    if (!variants.length || bytes.length < variants[0].bytes.length) {
      variants.unshift({ width: w, path: path + '.' + w + '.webp', bytes });
    }
  }
  return variants;
}

// Only publish attachments embedded by a published article. The synced
// directory can also contain drafts, unused exports and old figure sources.
export function noteImages(notes, bundled = new Set(), site = 'https://heyedwardchen.com') {
  const files = new Set();
  function collect(node) {
    if (node.type === 'image') {
      const name = noteImageName(node.url);
      if (name) files.add(name);
    }
    if ((node.type === 'image' || node.type === 'definition') && node.url.includes('/images/blog/')) {
      const url = new URL(node.url, site);
      const path = url.pathname.match(/^\/images\/blog\/([a-z0-9_@./-]+\.(?:png|jpe?g|svg))$/i);
      if (path && url.origin === new URL(site).origin) bundled.add(path[1]);
    }
    node.children?.forEach(collect);
  }
  const parser = remark().use(remarkGfm);
  for (const { content } of notes) {
    if (content.includes('assets/') || content.includes('/images/blog/')) collect(parser.parse(content));
  }
  return files;
}

export function blogImages(notes) {
  const images = new Map();
  let site;
  const integration = {
    name: 'blog-images',
    hooks: {
      'astro:config:setup': async ({ config, command, updateConfig }) => {
        site = config.site;
        const folder = new URL('images/blog/', config.publicDir);
        // Keep historical URLs, but render variants only for images still in use.
        const bundled = new Set();
        const embedded = noteImages(notes, bundled, site);
        const attachments = new URL('content/blog/assets/', config.srcDir);
        const local = new Set(embedded);
        const feedImages = {};
        for (const name of embedded) {
          const png = name.replace(/\.svg$/i, '.png');
          if (png !== name && existsSync(new URL(png, attachments))) {
            local.add(png);
            feedImages[name] = png;
          }
        }
        // Give the RSS renderer the PNG companions of published diagrams.
        updateConfig({ vite: { define: { __BLOG_FEED_IMAGES__: JSON.stringify(feedImages) } } });
        for (const name of new Set([...bundled, ...local])) {
          const input = fileURLToPath(new URL(name, local.has(name) ? attachments : folder));
          const { width, height } = await sharp(input).metadata();
          const path = new URL('/images/blog/' + name, site).pathname;
          const feedOnly = !embedded.has(name) && !bundled.has(name);
          const variants = command === 'build' && !feedOnly && !/\.svg$/i.test(name)
            ? await encodeVariants(input, path, width, local.has(name))
            : [];
          images.set(path, { input, width, height, variants, local: local.has(name) });
        }
      },
      'astro:server:setup': ({ server }) => {
        server.middlewares.use((req, res, next) => {
          const image = images.get(req.url?.split('?')[0]);
          if (!image?.local) return next();
          const type = image.input.split('.').pop().toLowerCase();
          res.setHeader('Content-Type', { svg: 'image/svg+xml', png: 'image/png' }[type] ?? 'image/jpeg');
          createReadStream(image.input).on('error', next).pipe(res);
        });
      },
      'astro:build:done': async ({ dir }) => {
        for (const [path, { input, variants, local }] of images) {
          if (local) {
            const dest = fileURLToPath(new URL(path.slice(1), dir));
            await mkdir(dirname(dest), { recursive: true });
            await copyFile(input, dest);
          }
          for (const variant of variants) {
            await writeFile(new URL(variant.path.slice(1), dir), variant.bytes);
          }
        }
      },
    },
  };

  function rehype() {
    function visit(node) {
      if (node.type === 'element' && node.tagName === 'img') {
        const props = node.properties;
        props.loading ??= 'lazy';
        props.decoding ??= 'async';
        const url = new URL(props.src, site);
        const image = url.origin === new URL(site).origin && images.get(url.pathname);
        if (!image) return;
        props.src = url.pathname + url.search + url.hash;
        props.width ??= image.width;
        props.height ??= image.height;
        if (image.variants.length && !props.srcSet) {
          props.dataFullWebp = image.variants.at(-1).path;
          props.srcSet = image.variants.map(v => v.path + ' ' + v.width + 'w').join(', ');
          props.sizes = url.pathname.includes('-mobile-') ? '(max-width: 415px) calc(100vw - 40px), 375px' : sizes;
        }
      }
      node.children?.forEach(visit);
    }
    return visit;
  }

  return { integration, rehype };
}
