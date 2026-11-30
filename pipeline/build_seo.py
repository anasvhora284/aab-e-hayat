#!/usr/bin/env python3
"""Generate static SEO pages (site/chapter/N/index.html, index, sitemap.xml, robots.txt) from site/data.js.
Stdlib only, idempotent. Run: python3 pipeline/build_seo.py"""
import html, json, re, shutil
from pathlib import Path

SITE = Path(__file__).resolve().parent.parent / 'site'
BASE = 'https://aabehayat.anasvhora.tech'
LASTMOD = '2026-11-30'
OG = BASE + '/og-image.png'
WATTPAD = 'https://www.wattpad.com/story/397760034-aab-e-hayat-roman-english-hinglish'
APP_BY = 'https://anasvhora.tech'
E = html.escape

raw = (SITE / 'data.js').read_text(encoding='utf-8')
DATA = json.loads(raw[raw.index('['):raw.rindex(']') + 1])
N = len(DATA)
PAGES = sum(len(c['pages']) for c in DATA)


def plain(page_html):
    return html.unescape(re.sub(r'<[^>]+>', ' ', page_html))


def snippet(ch, n=150):
    t = re.sub(r'\s+', ' ', plain(ch['pages'][0])).strip()
    if len(t) <= n:
        return t
    return t[:n].rsplit(' ', 1)[0].rstrip(' ,;:-') + '…'


def ld(obj):
    return '<script type="application/ld+json">' + json.dumps(obj, ensure_ascii=False).replace('</', '<\\/') + '</script>'


BOOK = {
    '@type': 'Book', '@id': BASE + '/#book', 'name': 'Aab-e-Hayat (Roman English / Hinglish)',
    'alternateName': ['Aab e Hayat', 'Aab-e-Hayat novel'],
    'author': {'@type': 'Person', 'name': 'Umera Ahmed'},
    'translator': {'@type': 'Person', 'name': 'Miss__Khan', 'url': WATTPAD},
    'inLanguage': 'ur-Latn', 'numberOfPages': PAGES, 'genre': 'Novel',
    'description': 'Aab-e-Hayat by Umera Ahmed, the sequel to Peer-e-Kamil, in Roman English / Hinglish. Read all %d chapters online.' % N,
    'url': BASE + '/', 'image': OG, 'sameAs': [WATTPAD],
}

HEAD_COMMON = '''<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="color-scheme" content="light dark">
<meta name="theme-color" content="#0f5c4e">
<link rel="icon" href="/cover.svg" type="image/svg+xml">
<link rel="icon" href="/icons/favicon-32.png" sizes="32x32" type="image/png">
<link rel="apple-touch-icon" href="/icons/apple-touch-icon.png">
<link rel="manifest" href="/manifest.webmanifest">
<script src="/theme-init.js"></script>
<link rel="stylesheet" href="/styles.css">
<link rel="stylesheet" href="/seo.css">'''

FOOT = '''<footer class="seo-credits">
<p><strong>Aab-e-Hayat</strong> is the sequel to <em>Peer-e-Kamil</em>, written by <strong>Umera Ahmed</strong>. Roman English / Hinglish fan translation by <a href="%s" rel="noopener noreferrer">Miss__Khan on Wattpad</a>. Reading app by <a href="%s" rel="noopener noreferrer">Anas Vhora</a>.</p>
<p class="seo-notice">Shared for personal reading only. The original story and characters belong to Umera Ahmed. Rights holders can request removal via <a href="%s" rel="noopener noreferrer">anasvhora.tech</a>.</p>
</footer>''' % (WATTPAD, APP_BY, APP_BY)


def shell(title, desc, canon, body, extra_ld, kind='website'):
    return '''<!DOCTYPE html>
<html lang="en" data-theme="light">
<head>
%s
<title>%s</title>
<meta name="description" content="%s">
<link rel="canonical" href="%s">
<meta name="robots" content="index, follow, max-snippet:-1, max-image-preview:large">
<meta name="author" content="Umera Ahmed (translation: Miss__Khan)">
<meta property="og:type" content="%s">
<meta property="og:site_name" content="Aab-e-Hayat Reading Edition">
<meta property="og:title" content="%s">
<meta property="og:description" content="%s">
<meta property="og:url" content="%s">
<meta property="og:image" content="%s">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="Aab-e-Hayat by Umera Ahmed, Roman English reading edition">
<meta property="og:locale" content="en_US">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="%s">
<meta name="twitter:description" content="%s">
<meta name="twitter:image" content="%s">
%s
</head>
<body class="seo-page">
<div class="seo-wrap">
<header class="seo-top"><a class="seo-brand" href="/"><img src="/cover.svg" alt="" width="30" height="30"><span>Aab-e-Hayat</span></a>
<nav aria-label="Site"><a href="/">Home</a><a href="/chapter/">All chapters</a></nav></header>
%s
%s
</div>
</body>
</html>
''' % (HEAD_COMMON, E(title), E(desc, True), canon, kind, E(title, True), E(desc, True), canon, OG,
       E(title, True), E(desc, True), OG, extra_ld, body, FOOT)


def chapter_page(i):
    ch = DATA[i]
    n = ch['id']
    url = '%s/chapter/%d/' % (BASE, n)
    title = 'Aab-e-Hayat Chapter %d (Roman English) – Umera Ahmed' % n
    desc = 'Read Aab e Hayat chapter %d online in Roman English / Hinglish: %s' % (n, snippet(ch, 110))
    if len(desc) > 160:
        desc = desc[:157].rsplit(' ', 1)[0] + '…'
    text = '\n'.join(ch['pages'])
    prev = '<a class="nav-btn" href="/chapter/%d/">← Chapter %d</a>' % (n - 1, n - 1) if i > 0 else '<span></span>'
    nxt = '<a class="nav-btn" href="/chapter/%d/">Chapter %d →</a>' % (n + 1, n + 1) if i < N - 1 else '<span></span>'
    pager = '<nav class="seo-pager" aria-label="Chapter navigation">%s<a class="seo-all" href="/chapter/">All chapters</a>%s</nav>' % (prev, nxt)
    body = '''<main>
<nav class="seo-crumbs" aria-label="Breadcrumb"><a href="/">Home</a> › <a href="/chapter/">Chapters</a> › Chapter %d</nav>
<h1>Aab-e-Hayat — Chapter %d</h1>
<p class="seo-sub">Roman English / Hinglish · by Umera Ahmed · Chapter %d of %d</p>
<p class="seo-cta"><a class="btn btn-primary" href="/#/ch/%d/p/1">Open in the reader app</a></p>
%s
<article class="page-card" lang="ur-Latn">
%s
</article>
%s
<p class="seo-cta"><a class="btn btn-primary" href="/#/ch/%d/p/1">Continue in the reader app (offline, bookmarks, themes)</a></p>
</main>''' % (n, n, n, N, n, pager, text, pager, n)
    chap_ld = {'@context': 'https://schema.org', '@graph': [
        {'@type': 'Chapter', 'name': 'Aab-e-Hayat Chapter %d' % n, 'position': n, 'url': url,
         'inLanguage': 'ur-Latn', 'isPartOf': BOOK, 'author': {'@type': 'Person', 'name': 'Umera Ahmed'},
         'translator': {'@type': 'Person', 'name': 'Miss__Khan'}, 'description': desc},
        {'@type': 'BreadcrumbList', 'itemListElement': [
            {'@type': 'ListItem', 'position': 1, 'name': 'Home', 'item': BASE + '/'},
            {'@type': 'ListItem', 'position': 2, 'name': 'Chapters', 'item': BASE + '/chapter/'},
            {'@type': 'ListItem', 'position': 3, 'name': 'Chapter %d' % n, 'item': url}]}]}
    return shell(title, desc, url, body, ld(chap_ld), 'article')


def index_page():
    url = BASE + '/chapter/'
    title = 'Aab-e-Hayat — All %d Chapters (Roman English)' % N
    desc = 'All %d chapters of Aab e Hayat by Umera Ahmed in Roman English / Hinglish, the complete novel and sequel to Peer e Kamil. Read online.' % N
    items = ''.join('<li><a href="/chapter/%d/">Chapter %d</a></li>' % (c['id'], c['id']) for c in DATA)
    body = '''<main>
<nav class="seo-crumbs" aria-label="Breadcrumb"><a href="/">Home</a> › Chapters</nav>
<h1>Aab-e-Hayat — All %d Chapters</h1>
<p class="seo-sub">Complete Aab e Hayat novel by Umera Ahmed, Roman English / Hinglish. The sequel to <em>Peer-e-Kamil</em> following Salar Sikandar and Imama Hashim.</p>
<p class="seo-cta"><a class="btn btn-primary" href="/">Open the reader app</a></p>
<ol class="seo-grid">%s</ol>
</main>''' % (N, items)
    d = {'@context': 'https://schema.org', '@graph': [
        {'@type': 'CollectionPage', 'name': title, 'url': url, 'isPartOf': {'@id': BASE + '/#book'}},
        {'@type': 'BreadcrumbList', 'itemListElement': [
            {'@type': 'ListItem', 'position': 1, 'name': 'Home', 'item': BASE + '/'},
            {'@type': 'ListItem', 'position': 2, 'name': 'Chapters', 'item': url}]}]}
    return shell(title, desc, url, body, ld(d))


def main():
    out = SITE / 'chapter'
    out.mkdir(exist_ok=True)
    for d in out.iterdir():  # drop stale pages so reruns are exact
        if d.is_dir():
            shutil.rmtree(d)
    (out / 'index.html').write_text(index_page(), encoding='utf-8')
    for i in range(N):
        d = out / str(DATA[i]['id'])
        d.mkdir()
        (d / 'index.html').write_text(chapter_page(i), encoding='utf-8')
    urls = [BASE + '/', BASE + '/chapter/'] + ['%s/chapter/%d/' % (BASE, c['id']) for c in DATA]
    pri = lambda u: '1.0' if u == BASE + '/' else '0.8' if u.endswith('/chapter/') else '0.6'
    (SITE / 'sitemap.xml').write_text(
        '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
        + ''.join('<url><loc>%s</loc><lastmod>%s</lastmod><priority>%s</priority></url>\n' % (u, LASTMOD, pri(u)) for u in urls)
        + '</urlset>\n', encoding='utf-8')
    (SITE / 'robots.txt').write_text('User-agent: *\nAllow: /\n\nSitemap: %s/sitemap.xml\n' % BASE, encoding='utf-8')
    print('generated %d chapter pages + index, sitemap (%d urls), robots.txt' % (N, len(urls)))


if __name__ == '__main__':
    main()
