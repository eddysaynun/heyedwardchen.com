import { mkdir, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import opentype from 'opentype.js';
import sharp from 'sharp';
import { socialImagePath } from '../src/utils/paths.mjs';

const illustrations = new Map([
  ['mcp-protocol-mechanisms', 'architecture.png'],
  ['moe-routing-load-balancing', 'routing.png'],
  ['ui-design-acceptance', 'b-desktop.png'],
]);

// Render glyph outlines so the build doesn't depend on installed system fonts.
function typography() {
  const [latin, chinese] = ['latin', 'chinese-simplified'].map(subset =>
    opentype.loadSync(fileURLToPath(new URL('./fonts/noto-sans-sc-' + subset + '-600-normal.woff', import.meta.url))));
  function shape(text, size, x = 0, baseline) {
    let path = '';
    let width = 0;
    for (const char of text) {
      const font = latin.charToGlyphIndex(char) > 0 ? latin : chinese;
      const glyph = font.charToGlyph(char);
      if (baseline !== undefined) path += glyph.getPath(x + width, baseline, size).toPathData(1);
      width += glyph.advanceWidth * size / font.unitsPerEm;
    }
    return { width, path };
  }
  function draw(text, x, baseline, size, color = '#1c1a17') {
    return '<path fill="' + color + '" d="' + shape(text, size, x, baseline).path + '"/>';
  }
  const segmenter = new Intl.Segmenter('zh', { granularity: 'word' });
  function title(text, available) {
    // Prefer natural subtitle breaks. Balance the remaining lines by word,
    // keeping punctuation attached to the preceding word.
    const units = [...segmenter.segment(text)].map(part => part.segment);
    const widths = units.map(word => shape(word, 1).width);
    const options = [];
    for (let size = 66; size >= 36; size -= 2) {
      const best = [{ cost: 0, lines: [] }];
      for (let end = 1; end <= units.length; end++) {
        let width = 0;
        for (let start = end - 1; start >= 0; start--) {
          width += widths[start] * size;
          if (width > available) break;
          if (!best[start] || /^[，。？！：、）)]/u.test(units[start])) continue;
          const line = units.slice(start, end).join('').trim();
          if (!line || /[(（]$/u.test(line)) continue;
          const cost = best[start].cost + 1 + (1 - width / available) ** 2 - (line.endsWith('：') ? 0.32 : 0);
          if (!best[end] || cost < best[end].cost) best[end] = { cost, lines: [...best[start].lines, line] };
        }
      }
      const result = best[units.length];
      if (result && result.lines.length * size * 1.36 <= 342) {
        options.push({ size, lines: result.lines, score: result.cost + (66 - size) * 0.06 });
      }
    }
    const { size, lines } = options.sort((a, b) => a.score - b.score)[0] ??
      { size: 44, lines: [Array.from(text).slice(0, 10).join('') + '…'] };
    const first = 316 - (lines.length - 1) * size * 0.68 + size * 0.35;
    return lines.map((line, i) => draw(line, 74, first + i * size * 1.36, size)).join('');
  }
  return { draw, title };
}

export async function buildSocialImages(dir) {
  const { draw, title } = typography();
  // The published index is the source of truth, including for scheduled posts.
  const posts = JSON.parse(await readFile(new URL('search-index.json', dir), 'utf8'));
  await mkdir(new URL('images/og/', dir), { recursive: true });
  const cards = [{ title: 'AI 工程与开发工具', tags: ['Edward Chen'] }, ...posts];
  for (const card of cards) {
    const slug = card.slug?.split('/')[2];
    const file = illustrations.get(slug);
    const layers = [];
    if (file) {
      const { data, info } = await sharp(fileURLToPath(new URL('images/blog/' + slug + '/' + file, dir)))
        .resize(430, 336, { fit: 'inside' }).png().toBuffer({ resolveWithObject: true });
      layers.push({ input: data, left: 1128 - info.width, top: Math.round((630 - info.height) / 2) });
    }
    const content = `<svg width="1200" height="630" xmlns="http://www.w3.org/2000/svg">
      <rect width="1200" height="630" fill="#faf9f7"/>
      <path d="M74 124H1126 M74 505H1126" stroke="#e1ded7" stroke-width="2"/>
      <rect x="74" y="48" width="49" height="49" rx="10" fill="#1c1a17"/>
      <path d="M87 74C94 58 103 87 111 71" fill="none" stroke="#faf9f7" stroke-width="4"/>
      ${draw('edward', 144, 84, 32)}
      <rect x="278" y="58" width="14" height="29" fill="#e56d20"/>
      ${draw('heyedwardchen.com', 871, 83, 25, '#635e55')}
      ${title(card.title, file ? 575 : 1010)}
      <circle cx="83" cy="560" r="8" fill="#e56d20"/>
      ${draw(card.tags.slice(0, 3).join('   /   ').slice(0, 38), 112, 569, 25, '#635e55')}
    </svg>`;
    const dest = new URL(socialImagePath(slug).slice(1), dir);
    await sharp(Buffer.from(content)).composite(layers).png().toFile(fileURLToPath(dest));
  }
}
