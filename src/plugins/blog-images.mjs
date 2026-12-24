import { readdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

// Keep the unmodified source in src for the lightbox. The article itself
// can use a smaller preview without waiting to discover the aspect ratio.
const sizes = '(max-width: 640px) calc(100vw - 40px), (min-width: 1240px) min(1064px, 100vw - 432px), min(1064px, 100vw - 56px)';

export function blogImages() {
  const images = new Map();
  let site;
  const integration = {
    name: 'blog-images',
    hooks: {
      'astro:config:setup': async ({ config, command }) => {
        site = config.site;
        const folder = new URL('images/blog/', config.publicDir);
        const files = await readdir(folder, { recursive: true });
        for (const name of files.filter(file => /\.(png|jpe?g)$/i.test(file))) {
          const input = fileURLToPath(new URL(name, folder));
          const { width, height } = await sharp(input).metadata();
          const path = new URL('/images/blog/' + name, site).pathname;
          const variants = command === 'build'
            ? [640, 1080].filter(w => w * 1.2 < width).concat(width).map(w => ({
                width: w, path: path + '.' + w + '.webp',
              }))
            : [];
          images.set(path, { input, width, height, variants });
        }
      },
      'astro:build:done': async ({ dir }) => {
        for (const { input, variants, width } of images.values()) {
          await Promise.all(variants.map(variant => sharp(input)
            .resize(variant.width)
            .webp(variant.width === width ? { lossless: true } : { quality: 88, smartSubsample: true })
            .toFile(fileURLToPath(new URL(variant.path.slice(1), dir)))));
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
          props.srcSet = image.variants.map(v => v.path + ' ' + v.width + 'w').join(', ');
          props.sizes = sizes;
        }
      }
      node.children?.forEach(visit);
    }
    return visit;
  }

  return { integration, rehype };
}
