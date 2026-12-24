import assert from 'node:assert/strict';
import { mkdir, mkdtemp, writeFile, readFile, rm, access } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { isPublished } from '../src/utils/publication.mjs';
import { defaultSeries, getSeriesPosts } from '../src/utils/series.ts';
import { countTags, groupByTopic } from '../src/utils/tags.ts';
import { searchExcerpt, toSearchText } from '../src/utils/search.ts';
import { getRelatedPosts } from '../src/utils/related-posts.ts';
import remarkNotes, { noteIndex } from '../src/plugins/remark-notes.mjs';
import { noteImages } from '../src/plugins/blog-images.mjs';
import { normalizeTags } from '../src/utils/taxonomy.ts';
import { remark } from 'remark';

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
console.log('Publication, series, full-text excerpts and related-post checks passed.');

if (process.argv.includes('--build')) {
  const out = await mkdtemp(join(tmpdir(), 'blog-check-'));
  const prefix = `test-${Date.now()}`;
  const fixtures = [
    {name:'draft', extra:'draft: true', marker:'PRIVATE_DRAFT_SENTINEL'},
    {name:'future', extra:'pubDate: 2999-01-01', marker:'PRIVATE_FUTURE_SENTINEL'},
    {name:'series-one', extra:'pubDate: 2020-01-01\nseries: Test series\nseriesOrder: 1', marker:'PUBLIC_SERIES_ONE'},
    {name:'series-two', extra:'pubDate: 2020-01-02\nseries: Test series\nseriesOrder: 2', marker:'PUBLIC_SERIES_TWO'},
  ];
  const blocks = '\n| Field | Value |\n| --- | ---: |\n| Width | 123456789 |\n\n~~~text\ncode-width-check\n~~~\n';
  const created = [];
  const folder = 'src/content/blog/assets/' + prefix;
  await mkdir('src/content/blog/assets', { recursive: true });
  await mkdir(folder);
  try {
    for (const fixture of fixtures) {
      const file = `src/content/blog/${prefix}-${fixture.name}.md`;
      const image = fixture.name + '.svg';
      await writeFile(join(folder, image), '<svg xmlns="http://www.w3.org/2000/svg" width="200" height="120"><title>Test</title></svg>');
      await writeFile(join(folder, fixture.name + '.png'), Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'base64'));
      await writeFile(file, `---\ntitle: ${fixture.marker}\ndescription: ${fixture.marker}\ntags: [${fixture.marker}, "2"]\n${fixture.extra}\n---\n## Heading\n### Nested heading\n${fixture.marker}\n\n![Example](assets/${prefix}/${image})\n${blocks}`, {flag:'wx'});
      created.push(file);
    }
    const build = spawnSync(process.execPath, ['node_modules/astro/astro.js','build','--outDir',out], {encoding:'utf8'});
    assert.equal(build.status, 0, build.stdout + build.stderr);
    const outputs = await Promise.all(['index.html','blog/index.html','tags/index.html','search-index.json','sitemap.xml','api/rss.xml'].map(file => readFile(join(out,file),'utf8')));
    for (const content of outputs) {
      assert.ok(!content.includes('PRIVATE_DRAFT_SENTINEL'));
      assert.ok(!content.includes('PRIVATE_FUTURE_SENTINEL'));
    }
    const feed = outputs.at(-1);
    const entry = feed.split('<item>').find(part => part.includes('PUBLIC_SERIES_ONE'));
    assert.ok(entry && entry.includes('code-width-check'));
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
    assert.match(article, /<div class="table-scroll"[^>]*>\s*<table>/);
    assert.ok(article.includes('/images/blog/' + prefix + '/series-one.svg'));
    assert.ok(article.includes('<h1 id="public_series_one"'));
    assert.ok((await readFile(join(out,'tags/2/index.html'),'utf8')).includes('PUBLIC_SERIES_ONE'));
    assert.doesNotMatch(await readFile(join(out,'_redirects'),'utf8'), /^\/tags\/2\/? /m);
    assert.ok(article.includes('Test series') && article.includes(`${prefix}-series-two`));
    assert.ok(article.includes('toc-drawer') && !article.includes('mobile-toc') && article.includes('#nested-heading'));
    console.log('Build integration passed: private posts excluded from all public feeds, routes and indexes; series and side navigation rendered.');
  } finally {
    await Promise.all(created.map(file => rm(file)));
    await rm(folder, {recursive:true, force:true});
    await rm(out, {recursive:true, force:true});
  }
}
