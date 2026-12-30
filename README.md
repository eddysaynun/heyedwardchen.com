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

The generated `src/content/blog/` directory is ignored by Git. Sync validates a staged copy before replacing it. Articles must be top-level `.md` files. MDX, invalid frontmatter and a source without any published article stop the sync. Only the project’s default content directory can be replaced. Set `OBSIDIAN_BLOG_REPO`, `OBSIDIAN_BLOG_REF` or `OBSIDIAN_BLOG_SUBDIR` to change the source.

The site builds to static files in `dist/`. Wrangler serves the assets directly and uses `404.html` for unknown routes. `npm run preview` syncs and builds first. To reuse existing articles without a sync, run `npm run build:local` and then `npx wrangler dev --local`. `npm run deploy` syncs, builds, validates and deploys the static assets.

Browsers may reuse the homepage, archive and article HTML for 60 seconds after a visit, including across a deployment. The archive serves identical HTML for all searches. Supporting browsers can reuse it across changes to `q`, `tag` and `sort` via `No-Vary-Search`. Keep this rule in `public/_headers` in sync if those parameters ever affect the server response. The deployment marker remains uncached.

The archive previews search results using the static cards. On a query, a small hashed filter file selects candidate article bodies by overlapping Han character pairs and Latin letter or digit triples. The client verifies matches against original text. Common queries and typo recovery can use the complete hashed index, with `/search-index.json` as a fallback across deployments. Merely focusing the search field downloads no index.

The filter also carries up to 8 KB of excerpts for technical acronyms and version names. Each cached term covers every body-only match. Subsequent searches reuse downloaded text. Several distinct queries in quick succession can switch to the full index when they would fetch most of the collection. Slow connections and Data Saver skip this early switch. Browser query history stays out of persistent storage.

Internal blog links use moderate speculative prefetch. Desktop browsers that support it may fetch a destination after a short hover. Test cold visits separately from in-site navigation when comparing first-byte times.

### Reading tools

The desktop article outline stays visible when the header hides. In Map, switch between the graph at `/map/` and the list at `/tags/` without losing the selected topic, series, tag or article. Individual `/tags/<tag>/` archives link to the filtered graph.

Use `/`, `⌘K` or `Ctrl+K` to search from any page. A result can open a matching passage. Stepping through matches updates the URL fragment, for example `#find=json-rpc&hit=2`. Hover over a citation or tap it to preview the sources. Select article text and tap the quotation mark to edit and copy a Markdown excerpt with its section and sources. The reading header can be pinned in settings.

Reading positions and section comparisons stay in this browser's local storage. Resume uses the paragraph and the fraction already read, with nearby paragraphs, section and progress as fallbacks. The first visit establishes a baseline. Marking changes as read replaces it. The site stores up to 12 article snapshots of at most 120,000 serialized characters each. Clearing site data removes this history. A direct fragment takes priority over the resume prompt.

Code blocks reserve space using their unwrapped line count. Search reveals the matching text inside wide code and tables. Passage navigation, citation and excerpt tools, and the changes view load on demand. The comments script loads within 600 pixels of the comments section.

### Scheduled Build

`.github/workflows/scheduled-cloudflare-build.yml` requests a Cloudflare build daily at 03:15 Asia/Shanghai. The build pulls the latest posts from `edward-obsidian-blog`. The workflow waits up to 15 minutes for a new `/build-info.json` and verifies the hashes of the deployed RSS, sitemap, search index, newest article and its social preview. The article heading must match its title in the index. A missing hook or a stale deployment fails the job.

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

- `draft: true` and future `pubDate` entries are excluded from article routes, lists, tags, recommendations, search, RSS and sitemap. Undated articles remain public and omit the date. Displayed dates and timeline months use UTC.
- Publication is evaluated at build time. Scheduled posts become visible after the next successful build, not automatically at their timestamp. Use an ISO timestamp with an explicit timezone when the exact publication time matters.
- `series` groups articles by exact name; `seriesOrder` is a positive integer. Missing order values follow ordered entries, sorted by publication date and slug. Previous/next links follow series order when configured. The four posts in the default Agent guide use the order in `src/utils/series.ts` unless they declare a series in frontmatter.
- Search matches all whitespace-separated terms across titles, descriptions, tags and text. Exact phrases rank first. A single English word of 5–32 letters can fall back to a one-edit match when no exact results exist. Search supports shareable `q` and `tag` query parameters. `sort=updated` orders the article list by last update, keeping pinned posts first.

## Local verification

Use Node.js 24, Python 3 and Git.

```sh
npm ci
npm test
npm run build:local
```

`npm test` runs in GitHub Actions on pushes and pull requests without access to the article repository. It uses a local Git origin and temporary articles to cover sync failures, search, citations, publication, series, time zones and release verification. The tests remove their fixtures and temporary output.

CI also runs browser checks against the temporary build. To reproduce locally with Python Playwright and Chrome installed, run `BLOG_UI_TESTS=1 npm test`. Set `BLOG_BROWSER=""` to use Playwright’s own Chromium instead. These checks cover the desktop outline, graph and list filters, delayed scripts, search composition and results, touch and keyboard copying, landscape navigation, image selection and reading progress.

`npm run build:local` requires synced content. It runs the Markdown checks, builds the static site, checks TypeScript, validates links and citations, and verifies every article, social image and RSS anchor against local output. `npm run build` synchronizes first. Run `python3 scripts/verify-release.py` without `--dist` to probe the deployed site after its first release with the new manifest.

For the browser suite, install Playwright for Python and Chrome, then run `npx wrangler dev --local` against the build. In another terminal run `BLOG_UI_EVIDENCE="$(mktemp -d)" python3 scripts/test-blog-ui.py http://127.0.0.1:8787`. The suite uses real articles and blocks external requests on localhost.

## Article images and social previews

The page uses the frontmatter `title` as its only main heading. Start the article with prose and use level-two headings for sections.

Keep diagrams and screenshots next to their source notes in `assets/<post-slug>/`. Reference the SVG directly from Markdown, for example `![Validation paths](assets/my-post/validation.svg)`. Include a matching `validation.png` for feed readers. The build copies referenced files from published posts and their PNG companions to `/images/blog/`. Historical originals keep their public URLs. Only referenced raster images get WebP previews. Synced files take precedence over old copies in `public/images/blog/`. The feed uses absolute URLs and prefers the PNG when available.

The article keeps vector diagrams scalable and uses responsive WebP previews for screenshots. The build discards narrower WebP candidates that cost as many bytes as a wider one. The lightbox reuses a loaded full-resolution lossless WebP when available and otherwise opens the original file. Include `-mobile-` in a phone screenshot's filename to limit its display width to 375 pixels. The diagram palette follows the selected theme through the SVG's own color scheme.

Only published entries in `search-index.json` receive individual 1200 × 630 social images. The optional illustration choices are in `scripts/build-social-images.mjs`.

The build uses the unmodified 600-weight Latin and simplified Chinese WOFF files from `@fontsource/noto-sans-sc@5.3.2`. They are stored in `scripts/fonts/` with their [SIL Open Font License](scripts/fonts/LICENSE) and are not sent to readers.
