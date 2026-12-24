👋 Hey!

I'm Edward Chen.

🇬🇧 MSc (CS) graduate at University of Glasgow with distinction (2021 - 2022).
🇨🇳 BSc (CS) graduate at Chongqing University of Posts and Telecommunications (2016 - 2020).

🔗 [heyedwardchen.com](https://heyedwardchen.com/)

## Blog Build Sync

Blog posts are not maintained in this repository. Local development and Cloudflare builds run `npm run sync-blog`, which pulls posts from:

```text
git@github.com:eddysaynun/edward-obsidian-blog.git
```

The generated `src/content/blog/` directory is ignored by Git and should not be committed here.

### Scheduled Build

`.github/workflows/scheduled-cloudflare-build.yml` requests a Cloudflare build daily at 03:15 Asia/Shanghai. The build pulls the latest posts from `edward-obsidian-blog`. The workflow waits up to 15 minutes for a new `/build-info.json`, verifies the deployed RSS, sitemap and search index against that build, and checks the latest article and its social preview. A missing hook or a stale deployment fails the job.

Required secrets:

- Cloudflare build environment variable: `OBSIDIAN_BLOG_TOKEN`
- GitHub Actions secret: `CLOUDFLARE_DEPLOY_HOOK_URL`

## Publication and series

Optional article frontmatter:

```yaml
draft: false
pubDate: 2026-10-19
updatedDate: 2026-10-20
series: LangGraph 实战
seriesOrder: 1
```

- `draft: true` and future `pubDate` entries are excluded from article routes, lists, tags, recommendations, search, RSS and sitemap. Existing undated articles remain public for compatibility.
- Publication is evaluated at build time. Scheduled posts become visible after the next successful build, not automatically at their timestamp. Use an ISO timestamp with an explicit timezone when the exact publication time matters.
- `series` groups articles by exact name; `seriesOrder` is a positive integer. Missing order values follow ordered entries, sorted by publication date and slug. Previous/next links follow series order when configured. The four posts in the default Agent guide use the order in `src/utils/series.ts` unless they declare a series in frontmatter.
- Search covers full article text and supports shareable `q` and `tag` query parameters. `sort=updated` orders the article list by last update, keeping pinned posts first.

## Local verification

With Node.js 22.6+ and dependencies installed:

```sh
node --experimental-strip-types scripts/test-blog.mjs
node --experimental-strip-types scripts/test-blog.mjs --build
npm run build:local
python3 scripts/verify-release.py --dist dist
```

The build check creates temporary draft/future/series fixtures, verifies public output, and removes its fixtures and temporary output. `npm run build:local` uses already synced local content and checks all generated HTML links, fragments and previews. `npm run build` first synchronizes the blog repository.

Run `python3 scripts/verify-release.py` without `--dist` to check production. The optional UI suite uses Playwright for Python, Chrome and a running local static server. Set `BLOG_UI_EVIDENCE` to a writable directory and run `python3 scripts/test-blog-ui.py http://127.0.0.1:4327` against that server.

## Article images and social previews

The page uses the frontmatter `title` as its only main heading. Start the article with prose and use level-two headings for sections.

Keep diagrams and screenshots next to their source notes in `assets/<post-slug>/`. Reference the SVG directly from Markdown, for example `![Validation paths](assets/my-post/validation.svg)`. Include a matching `validation.png` for feed readers. The build copies referenced files from published posts and their PNG companions to `/images/blog/`. These files take precedence over the old copies in `public/images/blog/`. The feed uses absolute URLs and prefers the PNG when available.

The article keeps vector diagrams scalable and uses responsive WebP previews for screenshots. The lightbox opens the original file. Include `-mobile-` in a phone screenshot's filename to limit its display width to 375 pixels. The diagram palette follows the selected theme through the SVG's own color scheme.

Only published entries in `search-index.json` receive individual 1200 × 630 social images. The optional illustration choices are in `scripts/build-social-images.mjs`.

The build uses the unmodified 600-weight Latin and simplified Chinese WOFF files from `@fontsource/noto-sans-sc@5.3.2`. They are stored in `scripts/fonts/` with their [SIL Open Font License](scripts/fonts/LICENSE) and are not sent to readers.
