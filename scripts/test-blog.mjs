import { bodyFilter, mayContain, searchBits } from '../src/utils/search-filter.mjs';
import sharp from 'sharp';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, writeFile, readFile, readdir, rm, access } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { isPublished } from '../src/utils/publication.mjs';
import { defaultSeries, getSeriesPosts } from '../src/utils/series.ts';
import { network, layout } from '../src/utils/network.ts';
import { countTags, groupByTopic } from '../src/utils/tags.ts';
import { formatDate, groupPostsByYearMonth } from '../src/utils/posts.ts';
import { searchPosts, searchExcerpt, toSearchText } from '../src/utils/search.ts';
import { getRelatedPosts } from '../src/utils/related-posts.ts';
import remarkNotes, { noteIndex } from '../src/plugins/remark-notes.mjs';
import { noteImages } from '../src/plugins/blog-images.mjs';
import { normalizeTags } from '../src/utils/taxonomy.ts';
import { remark } from 'remark';

// A shared tag is a junction, not a clique. Preserve directed references
// independently of the series path and never link unpublished destinations.
const graph = network(['one', 'two', 'three', 'isolated'].map((slug, i) => ({
  slug, topic: 'topics.other', tags: i < 3 ? ['Agent'] : [],
  links: i === 0 ? ['three', 'draft'] : i === 2 ? ['one'] : [],
  series: i < 3 ? 'Test' : undefined, order: [2, 1, 3][i],
})));
assert.equal(graph.nodes.length, 5);
assert.equal(graph.nodes[3].degree, 0);
assert.equal(graph.nodes[4].tag, 'Agent');
const endpoints = kind => graph.edges.filter(edge => edge.kind === kind).map(e => [e.from, e.to]);
assert.deepEqual(endpoints('citation'), [[0, 2], [2, 0]]);
assert.deepEqual(endpoints('series'), [[1, 0], [0, 2]]);
assert.deepEqual(endpoints('tag'), [[0, 4], [1, 4], [2, 4]]);
const points = layout(graph, 280, 350);
assert.deepEqual(points, layout(graph, 280, 350));
assert.ok(points.every(p => p.x > 0 && p.x < 280 && p.y > 0 && p.y < 350));

const notes = noteIndex([{ slug: 'notes', data: { title: '测试文章' } }]);
const parser = remark().use(remarkNotes, { names: notes, title: '首篇' });
const output = String(await parser.process('# 首篇\n\n[[测试文章|见这里]] [另一篇](blog/notes.md) [本地笔记](wiki/AGENTS.md) `[[测试文章]]`'));
assert.match(output, /\[见这里\]\(\/blog\/notes\/\)/);
assert.match(output, /\[另一篇\]\(\/blog\/notes\/\)/);
assert.ok(output.includes('本地笔记') && !output.includes('wiki/') && !output.includes('# 首篇'));
assert.ok(output.includes('`[[测试文章]]`'));
assert.match(String(await parser.process('# 另一标题')), /# 另一标题/);
const artwork = '![流程](assets/notes/flow.svg)\n\n![预览](./assets/notes/screen.png)';
const feedParser = remark().use(remarkNotes, {
  names: notes, site: 'https://example.com', feedImages: { 'notes/flow.svg': 'notes/flow.png' },
});
assert.ok(String(await parser.process(artwork)).includes('/images/blog/notes/flow.svg'));
assert.ok(String(await feedParser.process(artwork)).includes('https://example.com/images/blog/notes/flow.png'));
assert.deepEqual([...noteImages([{ content: artwork + '\n\n~~~\n![示例](assets/notes/unused.png)\n~~~\n\n![无效](assets/../hidden.svg)' }])],
  ['notes/flow.svg', 'notes/screen.png']);
assert.deepEqual(normalizeTags(['obsidian', ' Obsidian ', 'LLM 安全，AI 应用']), ['Obsidian', 'LLM 安全', 'AI 应用']);
const tagged = [['Agent','Obsidian'], ['MCP','Agent'], ['LLM'], ['New']].map(tags => ({ data: { tags } }));
assert.deepEqual(countTags(tagged)[0], { name: 'Agent', count: 2 });
assert.deepEqual(groupByTopic(tagged).map(group => group.key),
  ['topics.knowledge', 'topics.agents', 'topics.models', 'topics.other']);
assert.deepEqual(defaultSeries({ slug:'mcp-protocol-mechanisms',data:{} }), { series:'Agent 工程实践',seriesOrder:2 });
assert.deepEqual(defaultSeries({ slug:'mcp-protocol-mechanisms',data:{series:'Custom'} }), {});

const now = new Date('2026-10-19T00:00:00Z');
assert.equal(isPublished({draft: true}, now), false);
assert.equal(isPublished({pubDate: new Date('2026-10-20')}, now), false);
assert.equal(isPublished({pubDate: now}, now), true);
assert.equal(isPublished({}, now), true); // Preserve existing undated articles.
const series = [{slug:'b',data:{series:'Guide',seriesOrder:2}}, {slug:'a',data:{series:'Guide',seriesOrder:1}}, {slug:'x',data:{series:'Other'}}];
assert.deepEqual(getSeriesPosts(series, 'Guide').map(p=>p.slug), ['a','b']);
assert.deepEqual(getSeriesPosts(series), []);
assert.equal(series[0].slug, 'b');
const markdown = '# Heading\n\n' + '正文 '.repeat(1000) + '**文末关键词** [链接](https://example.com)\n\n<script>private()</script>';
const text = toSearchText(remark().parse(markdown));
assert.ok(text.indexOf('文末关键词') > 2000);
assert.ok(searchExcerpt(text, '文末关键词').includes('文末关键词'));
assert.ok(!text.includes('https://') && !text.includes('<script>'));
const post = (id, tags) => ({id,slug:id,tags,title:id,description:'',published:now});
assert.deepEqual(getRelatedPosts(post('a',['X','Y']), [post('a',['X','Y']),post('b',['X']),post('c',['X','Y']),post('d',['Z'])]).map(p=>p.id), ['c','b']);
const documents = [
  { title: 'Qwen3.5-27B', description: 'Reasoning Effort', content: '文末关键词', tags: ['LLM'] },
  { title: 'Reasoning', description: 'Kubernetes', content: 'Effort 3.5', tags: ['Ops'] },
  { title: 'Kubernets', description: '', content: '5', tags: [] },
];
const filterText = atob(bodyFilter('部署指南 Qwen3.5 代码 TEST-FILE'));
for (const term of ['部署', '署指南', 'QWen3.5', 'st-file', '3.5', '代', 'C++']) {
  assert.ok(mayContain(filterText, searchBits(term)), term);
}
assert.ok(!mayContain(filterText, searchBits('Kubernetes')));
const hits = (query, tag) => searchPosts(documents, query, tag).map(hit => hit.post.title);
assert.deepEqual(hits('Qwen3.5'), ['Qwen3.5-27B']);
assert.deepEqual(hits('Qwen3.5-27B'), ['Qwen3.5-27B']);
assert.deepEqual(hits('Qwen3.5 missing'), []);
assert.deepEqual(hits('reasoning effort'), ['Qwen3.5-27B', 'Reasoning']);
assert.deepEqual(hits('文末关键词 LLM'), ['Qwen3.5-27B']);
assert.deepEqual(hits('Kubernets'), ['Kubernets']);
assert.deepEqual(hits('Kubernets', 'Ops'), ['Reasoning']);
const boundary = new Date('2026-11-01T02:30:00+08:00');
assert.equal(formatDate(boundary, 'en-US'), '10/31/2026');
assert.deepEqual(Object.keys(groupPostsByYearMonth([{data:{pubDate:boundary}}, {data:{}}])), ['2026-10','undated']);
console.log('Publication, series, full-text excerpts and related-post checks passed.');

if (process.argv.includes('--build')) {
  const out = await mkdtemp(join(tmpdir(), 'blog-check-'));
  const prefix = `test-${Date.now()}`;
  const fixtures = [
    {name:'draft', extra:'draft: true', marker:'PRIVATE_DRAFT_SENTINEL'},
    {name:'future', extra:'pubDate: 2999-01-01', marker:'PRIVATE_FUTURE_SENTINEL'},
    {name:'undated', extra:'', marker:'PUBLIC_UNDATED'},
    {name:'series-one', extra:'pubDate: 2020-01-01\nseries: Test series\nseriesOrder: 1', marker:'PUBLIC_SERIES_ONE'},
    {name:'series-two', extra:'pubDate: 2020-01-02\nseries: Test series\nseriesOrder: 2', marker:'PUBLIC_SERIES_TWO'},
  ];
  const blocks = '\n[回到标题](#heading)\n\n| Field | Value |\n| --- | ---: |\n| Width | 123456789 |\n\n~~~text\ncode-width-check\n~~~\n';
  const created = [];
  const folder = 'src/content/blog/assets/' + prefix;
  await mkdir('src/content/blog/assets', { recursive: true });
  await mkdir(folder);
  try {
    // Fine vertical stripes compress better at native width than after resampling.
    const pixels = Buffer.alloc(1125 * 400);
    for (let i = 0; i < pixels.length; i++) pixels[i] = (i % 1125) % 7 ? 255 : 0;
    await sharp(pixels, {raw: {width: 1125, height: 400, channels: 1}})
      .png().toFile(join(folder, 'test-mobile-detail.png'));
    const mobile = `
~~~text
${'long code '.repeat(16)}far-right-token
~~~

![Mobile](assets/${prefix}/test-mobile-detail.png)

${'A paragraph for scrolling.\n\n'.repeat(12)}
引用[1][1] body-only-needle

split**Needle**Text

## References

1. [Example](https://example.org/)
`;
    for (const fixture of fixtures) {
      const file = `src/content/blog/${prefix}-${fixture.name}.md`;
      const image = fixture.name + '.svg';
      await writeFile(join(folder, image), '<svg xmlns="http://www.w3.org/2000/svg" width="200" height="120"><title>Test</title></svg>');
      await writeFile(join(folder, fixture.name + '.png'), Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'base64'));
      await writeFile(file, `---\ntitle: ${fixture.marker}\ndescription: ${fixture.marker}\ntags: [${fixture.marker}, "2"]\n${fixture.extra}\n---\n## Heading\n### Nested heading\n${fixture.marker}\n\n![Example](assets/${prefix}/${image})\n${fixture.name === 'series-one' ? mobile : ''}${blocks}`, {flag:'wx'});
      created.push(file);
    }
    const build = spawnSync(process.execPath, ['node_modules/astro/astro.js','build','--outDir',out], {encoding:'utf8'});
    assert.equal(build.status, 0, build.stdout + build.stderr);
    const check = (command, args) => {
      const result = spawnSync(command, args, {encoding:'utf8'});
      assert.equal(result.status, 0, result.stdout + result.stderr);
    };
    check(process.execPath, ['scripts/test-markdown-emphasis.mjs']);
    check(process.execPath, ['scripts/check-links.mjs', out]);
    check(process.execPath, ['scripts/test-citation-content.mjs', out]);
    check('python3', ['scripts/verify-release.py', '--dist', out]);
    await assert.rejects(access(join(out, '_worker.js')));
    const outputs = await Promise.all(['index.html','blog/index.html','tags/index.html','search-index.json','sitemap.xml','reading-index.json','api/rss.xml'].map(file => readFile(join(out,file),'utf8')));
    for (const content of outputs) {
      assert.ok(!content.includes('PRIVATE_DRAFT_SENTINEL'));
      assert.ok(!content.includes('PRIVATE_FUTURE_SENTINEL'));
    }
    const compact = outputs[1].match(/data-index="\/(_astro\/search-[a-f0-9]{16}\.json)"/);
    assert.ok(compact);
    assert.deepEqual(JSON.parse(await readFile(join(out, compact[1]), 'utf8')),
      Object.fromEntries(JSON.parse(outputs[3]).map(p => [p.slug, p.content])));
    const filter = outputs[1].match(/data-filter="\/(_astro\/filter-[a-f0-9]{16}\.json)"/);
    assert.ok(filter);
    const { filters, excerpts } = JSON.parse(await readFile(join(out, filter[1]), 'utf8'));
    for (const [term, matches] of Object.entries(excerpts)) {
      for (const post of JSON.parse(outputs[3])) {
        const hit = post.content.toLowerCase().includes(term)
          && !(post.title + '\n' + post.description).toLowerCase().includes(term);
        assert.equal(matches[post.slug], hit ? searchExcerpt(post.content, term) : undefined);
      }
    }
    assert.deepEqual(Object.keys(filters), JSON.parse(outputs[3]).map(p => p.slug));
    for (const {slug, content} of JSON.parse(outputs[3])) {
      const [id, bits] = filters[slug];
      assert.equal(bits, bodyFilter(content));
      assert.equal(await readFile(join(out, '_astro/body-' + id + '.txt'), 'utf8'), content);
    }
    const reading = JSON.parse(outputs[5]);
    assert.equal(reading.find(p => p.slug === prefix + '-series-one').order, 1);
    assert.equal(reading.find(p => p.slug === prefix + '-series-two').order, 2);
    assert.doesNotMatch(outputs[0], /home\.featured/);
    assert.match(outputs[2], /href="\/map\/"/);
    const feed = outputs.at(-1);
    const entry = feed.split('<item>').find(part => part.includes('PUBLIC_SERIES_ONE'));
    assert.ok(entry && entry.includes('code-width-check'));
    assert.ok(entry.includes('https://heyedwardchen.com/blog/' + prefix + '-series-one/#heading'));
    const undated = await readFile(join(out, 'blog', prefix + '-undated', 'index.html'), 'utf8');
    assert.doesNotMatch(undated, /未发布|datetime=""|1970-01-01/);
    assert.doesNotMatch(outputs[1], /未发布|datetime=""|1970-01-01/);
    assert.match(entry, /&lt;pre style=.*?overflow-x:auto/);
    assert.match(entry, /&lt;div style=.*?overflow-x:auto.*?&gt;&lt;table style=.*?width:100%/);
    assert.match(entry, /&lt;td align=(?:&quot;|")right(?:&quot;|") style=.*?&gt;123456789/);
    assert.ok(feed.includes('https://heyedwardchen.com/images/blog/' + prefix + '/series-one.png'));
    await access(join(out, 'images/blog', prefix, 'series-one.png'));
    await access(join(out, 'images/blog', prefix, 'series-one.svg'));
    for (const name of ['draft','future']) {
      for (const extension of ['png','svg']) {
        await assert.rejects(access(join(out, 'images/blog', prefix, name + '.' + extension)));
      }
      await assert.rejects(access(join(out,`blog/${prefix}-${name}/index.html`)));
      await assert.rejects(access(join(out,`images/og/${prefix}-${name}.png`)));
    }
    await access(join(out,`images/og/${prefix}-series-one.png`));
    const article = await readFile(join(out,`blog/${prefix}-series-one/index.html`),'utf8');
    for (const page of [outputs[0], outputs[1], article]) {
      assert.match(page, /<style data-critical>.*?header\.site/s);
      assert.match(page, /media="print" onload=.*?<noscript><link rel="stylesheet"/);
    }
    const headers = await readFile(join(out, '_headers'), 'utf8');
    assert.match(headers, /\/blog\/\n  Cache-Control: public, max-age=60\n  No-Vary-Search: params=\("q" "sort" "tag"\)/);
    assert.match(headers, /\/build-info\.json\n  Cache-Control: no-store/);
    assert.doesNotMatch(outputs[1], /data-tags=|data-pinned=/);
    assert.doesNotMatch(outputs[1], /siteHeader\.offsetHeight/);
    assert.match(article, /<div class="code-block"><pre/);
    assert.match(article, /--code-lines:1;/);
    assert.match(article, /<button [^>]*class="copy-code-btn"/);
    assert.doesNotMatch(feed, /copy-code-btn/);
    assert.match(article, /<div class="table-scroll"[^>]*>\s*<table>/);
    assert.ok(article.includes('/images/blog/' + prefix + '/series-one.svg'));
    const variants = (await readdir(join(out, 'images/blog', prefix))).filter(name => name.endsWith('.webp'));
    assert.deepEqual(variants, ['test-mobile-detail.png.1125.webp']);
    assert.ok(!article.includes('fonts.googleapis.com') && !article.includes('fonts.gstatic.com'));
    if (process.env.BLOG_UI_TESTS === '1') {
      check('python3', ['scripts/test-mobile.py', out, prefix + '-series-one']);
    }
    assert.ok(article.includes('<h1 id="public_series_one"'));
    assert.ok((await readFile(join(out,'tags/2/index.html'),'utf8')).includes('PUBLIC_SERIES_ONE'));
    assert.doesNotMatch(await readFile(join(out,'_redirects'),'utf8'), /^\/tags\/2\/? /m);
    assert.ok(article.includes('Test series') && article.includes(`${prefix}-series-two`));
    assert.ok(article.includes('toc-drawer') && !article.includes('mobile-toc') && article.includes('#nested-heading'));
    for (const [file, replacement] of [
      ['blog/' + prefix + '-series-one/index.html', article.replace(/<h1.*?<\/h1>/, '<h1>stale</h1>')],
      ['images/og/' + prefix + '-series-one.png', await readFile(join(out, 'images/og.png'))],
      ['api/rss.xml', feed.replace('https://heyedwardchen.com/blog/' + prefix + '-series-one/#heading', '#missing')],
    ]) {
      const path = join(out, file);
      const original = await readFile(path);
      await writeFile(path, replacement);
      const verify = () => spawnSync('python3', ['scripts/verify-release.py','--dist',out], {encoding:'utf8'});
      assert.match(verify().stderr, /does not match the deployed build/);
      if (file.endsWith('.html') || file.endsWith('.xml')) {
        const info = join(out, 'build-info.json');
        const before = await readFile(info);
        const manifest = JSON.parse(before);
        manifest.hashes[file] = createHash('sha256').update(replacement).digest('hex');
        await writeFile(info, JSON.stringify(manifest));
        assert.match(verify().stderr, file.endsWith('.html') ? /title mismatch/ : /Broken RSS anchor/);
        await writeFile(info, before);
      }
      await writeFile(path, original);
    }
    console.log('Build integration passed: private posts excluded from all public feeds, routes and indexes; series and side navigation rendered.');
  } finally {
    await Promise.all(created.map(file => rm(file)));
    await rm(folder, {recursive:true, force:true});
    await rm(out, {recursive:true, force:true});
  }
}
