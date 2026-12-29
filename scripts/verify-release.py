"""Verify the public blog after deployment, or use --dist to check a local build."""
import argparse
import hashlib
from html import unescape
from html.parser import HTMLParser
import json
from pathlib import Path
import re
import subprocess
import time
from urllib.parse import unquote, urlsplit
import xml.etree.ElementTree as ET

SITE = 'https://heyedwardchen.com'


def read(path, dist):
    if dist is not None:
        return (dist / path / 'index.html' if path.endswith('/') else dist / path).read_bytes()
    return subprocess.check_output([
        'curl', '--fail', '--silent', '--show-error', '--compressed', '--max-time', '20',
        SITE + '/' + path,
    ])


class FeedLinks(HTMLParser):
    def __init__(self):
        super().__init__()
        self.links = set()

    def handle_starttag(self, tag, attrs):
        href = dict(attrs).get('href')
        if tag == 'a' and href and '#' in href:
            self.links.add(href)


def verify(dist, since):
    info = json.loads(read('build-info.json', dist))
    if info['builtAt'] < since * 1000:
        raise ValueError('The new build has not reached this location yet.')

    def checked(path):
        data = read(path, dist)
        key = path + 'index.html' if path.endswith('/') else path
        if hashlib.sha256(data).hexdigest() != info['hashes'][key]:
            raise ValueError(f'{path} does not match the deployed build.')
        return data

    assets = {path: checked(path) for path in ['search-index.json', 'api/rss.xml', 'sitemap.xml']}
    index = json.loads(assets['search-index.json'])
    reading = json.loads(checked('reading-index.json'))
    entries = {'/blog/' + item['slug'] + '/': item['title'] for item in reading}
    if len(entries) != len(reading) or entries != {item['slug']: item['title'] for item in index}:
        raise ValueError('The reading map and search index disagree.')
    archive = read('blog/', dist).decode()
    compact = re.search(r'data-index="/(_astro/search-[a-f0-9]{16}\.json)"', archive)
    if not compact or json.loads(checked(compact[1])) != {post['slug']: post['content'] for post in index}:
        raise ValueError('The archive and full-text index disagree.')
    route = re.search(r'data-filter="/(_astro/filter-[a-f0-9]{16}\.json)"', archive)
    if not route:
        raise ValueError('Missing search filter manifest.')
    manifest = json.loads(checked(route[1]))
    filters = manifest['filters']
    for term, excerpts in manifest['excerpts'].items():
        expected = {p['slug'] for p in index if term in p['content'].lower()
                    and term not in (p['title'] + '\n' + p['description']).lower()}
        if set(excerpts) != expected or any(term not in text.lower() for text in excerpts.values()):
            raise ValueError(f'Incomplete search excerpts for {term}.')
    if set(filters) != {p['slug'] for p in index}:
        raise ValueError('Search filters and published articles disagree.')
    for i, post in enumerate(index):
        digest = hashlib.sha256(post['content'].encode()).hexdigest()
        path = '_astro/body-' + digest[:16] + '.txt'
        if filters[post['slug']][0] != digest[:16] or info['hashes'].get(path) != digest:
            raise ValueError(f'Invalid search body reference for {post["slug"]}.')
        if dist is not None or i == 0:
            checked(path)
    items = ET.fromstring(assets['api/rss.xml']).findall('channel/item')
    sitemap = ET.fromstring(assets['sitemap.xml'])
    pages = [node.text for node in sitemap.findall('{*}url/{*}loc')]
    articles = [url for url in pages if url.startswith(SITE + '/blog/') and url != SITE + '/blog/']
    search = {SITE + entry['slug']: entry['title'] for entry in index}
    feed = {item.findtext('link'): item.findtext('title') for item in items}
    if not index or feed != search or set(articles) != set(search):
        raise ValueError('RSS, search and sitemap disagree on the published articles.')
    if not len(items) == len(index) == len(articles) == len(search):
        raise ValueError('Duplicate article URLs in RSS, search or sitemap.')
    latest = items[0].findtext('link')
    # Check every article locally. The remote probe only fetches the newest pair.
    anchors = {}
    for url in search if dist is not None else [latest]:
        path = urlsplit(url).path
        if not re.fullmatch(r'/blog/[^/]+/', path):
            raise ValueError(f'Unexpected article URL: {url}')
        html = checked(path.lstrip('/')).decode()
        titles = re.findall(r'<h1\b[^>]*>(.*?)</h1>', html, re.S)
        if f'rel="canonical" href="{url}"' not in html or len(titles) != 1 or unescape(titles[0]).strip() != search[url].strip():
            raise ValueError(f'Canonical URL or article title mismatch on {url}.')
        anchors[url] = {unescape(value) for value in re.findall(r'\sid="([^"]+)"', html)}
        image = 'images/og/' + path.split('/')[2] + '.png'
        if SITE + '/' + image not in html or not checked(image).startswith(b'\x89PNG\r\n\x1a\n'):
            raise ValueError(f'Missing social image for {url}.')

    links = FeedLinks()
    for item in items:
        links.feed(item.findtext('{*}encoded') or '')
    links.close()
    for href in links.links:
        base, _, fragment = href.partition('#')
        if not base or (base.startswith(SITE + '/blog/') and base != SITE + '/blog/' and base not in search):
            raise ValueError(f'Broken RSS anchor: {href}')
        if base in anchors and unquote(fragment) not in anchors[base]:
            raise ValueError(f'Broken RSS anchor: {href}')
    print(f'Verified {len(search)} articles and {len(pages)} sitemap URLs. Latest article: {latest}')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--dist', type=Path, help='read static files locally instead of requesting the live site')
    parser.add_argument('--since', type=int, default=0, help='earliest acceptable build time in Unix seconds')
    parser.add_argument('--timeout', type=int, default=0, help='retry while deployment is in progress, in seconds')
    args = parser.parse_args()
    deadline = time.monotonic() + args.timeout
    while True:
        try:
            verify(args.dist, args.since)
            return
        except (ValueError, OSError, KeyError, ET.ParseError, subprocess.CalledProcessError) as exc:
            if time.monotonic() >= deadline:
                raise SystemExit(f'Release check failed: {exc}') from exc
            print(f'Waiting for publication. {exc}', flush=True)
            time.sleep(min(20, max(0, deadline - time.monotonic())))


if __name__ == '__main__':
    main()
