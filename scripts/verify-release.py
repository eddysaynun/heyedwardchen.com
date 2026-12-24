"""Verify the public blog after deployment, or use --dist to check a local build."""
import argparse
import hashlib
import json
from pathlib import Path
import re
import subprocess
import time
from urllib.parse import urlsplit
import xml.etree.ElementTree as ET

SITE = 'https://heyedwardchen.com'


def read(path, dist):
    if dist is not None:
        return (dist / path / 'index.html' if path.endswith('/') else dist / path).read_bytes()
    return subprocess.check_output([
        'curl', '--fail', '--silent', '--show-error', '--compressed', '--max-time', '20',
        SITE + '/' + path,
    ])


def verify(dist, since):
    info = json.loads(read('build-info.json', dist))
    if info['builtAt'] < since * 1000:
        raise ValueError('The new build has not reached this location yet.')
    assets = {}
    for path in ['search-index.json', 'api/rss.xml', 'sitemap.xml']:
        data = read(path, dist)
        if hashlib.sha256(data).hexdigest() != info['hashes'][path]:
            raise ValueError(f'{path} does not match the deployed build.')
        assets[path] = data
    index = json.loads(assets['search-index.json'])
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
    path = urlsplit(latest).path
    if not re.fullmatch(r'/blog/[^/]+/', path):
        raise ValueError('Unexpected latest post URL.')
    html = read(path.lstrip('/'), dist).decode()
    if f'rel="canonical" href="{latest}"' not in html or html.count('<h1') != 1:
        raise ValueError(f'Missing canonical URL or ambiguous heading on {latest}.')
    image = 'images/og/' + path.split('/')[2] + '.png'
    if SITE + '/' + image not in html or not read(image, dist).startswith(b'\x89PNG\r\n\x1a\n'):
        raise ValueError(f'Missing social image for {latest}.')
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
