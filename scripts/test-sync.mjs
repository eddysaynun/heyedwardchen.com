import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

// Exercise the real sync script with a disposable target and a local Git origin.
const root = mkdtempSync(join(tmpdir(), 'blog-sync-'));
const repo = join(root, 'origin');
const target = join(root, 'src/content/blog');
const script = join(root, 'scripts/sync-obsidian-blog.sh');
const git = (...args) => execFileSync('git', ['-C', repo, ...args]);
const valid = '---\ntitle: Hello\ndescription: Blog\n---\nContent';
function sync(subdir, env = {}) {
  return spawnSync('bash', [script], {
    encoding: 'utf8',
    env: { ...process.env, OBSIDIAN_BLOG_REPO: repo, OBSIDIAN_BLOG_SUBDIR: subdir,
      OBSIDIAN_BLOG_FALLBACK_REPO: '', OBSIDIAN_BLOG_REF: '', PROJECT_BLOG: '', ...env },
  });
}
try {
  mkdirSync(target, { recursive: true });
  writeFileSync(join(target, 'previous.md'), 'keep');
  mkdirSync(join(root, 'scripts'));
  copyFileSync('scripts/sync-obsidian-blog.sh', script);
  symlinkSync(resolve('scripts/read-notes.mjs'), join(root, 'scripts/read-notes.mjs'));
  mkdirSync(repo);
  git('init', '-q');
  const sources = {
    empty: { 'README.md': 'Empty' },
    invalid: { 'bad.md': 'No frontmatter' },
    draft: { 'draft.md': valid.replace('title:', 'draft: true\ntitle:') },
    mdx: { 'good.md': valid, 'skipped.mdx': valid },
    good: { 'hello.md': valid },
  };
  for (const [name, files] of Object.entries(sources)) {
    mkdirSync(join(repo, name));
    for (const [file, body] of Object.entries(files)) writeFileSync(join(repo, name, file), body);
  }
  git('add', '.');
  git('-c', 'user.name=Test', '-c', 'user.email=test@example.invalid', 'commit', '-qm', 'fixtures');
  for (const subdir of ['empty', 'invalid', 'draft', 'mdx', 'missing', '..']) {
    const result = sync(subdir);
    assert.notEqual(result.status, 0, subdir);
    if (subdir === 'mdx') assert.match(result.stderr, /MDX is not supported/);
    assert.equal(readFileSync(join(target, 'previous.md'), 'utf8'), 'keep');
  }
  assert.notEqual(sync('good', { PROJECT_BLOG: join(root, 'src') }).status, 0);
  const result = sync('good');
  assert.equal(result.status, 0, result.stderr);
  assert.equal(readFileSync(join(target, 'hello.md'), 'utf8'), valid);
  assert.ok(!existsSync(join(target, 'previous.md')));
  console.log('Sync validation and replacement passed.');
} finally {
  rmSync(root, { recursive: true, force: true });
}
