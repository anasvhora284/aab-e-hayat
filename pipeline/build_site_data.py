import json, os, re, html, argparse

BASE = os.path.dirname(os.path.abspath(__file__))
CACHE = os.path.join(BASE, 'agy_chapters')
DEST = os.path.join(os.path.dirname(BASE), 'site')
RAW_META = os.path.join(BASE, 'raw_chapters', 'meta.json')
OLD_DATA = os.path.join(BASE, 'data_preview.json')

def block_html(b):
    text = re.sub(r'\s+', ' ', b.get('text', '')).strip()
    if not text:
        return ''
    typ = b.get('type')
    if typ == 'dialogue':
        text = text.strip()
        if not (text.startswith('“') and text.endswith('”')) and not (text.startswith('"') and text.endswith('"')):
            text = '“' + text + '”'
        speaker = b.get('speaker')
        attr = ' data-speaker="' + html.escape(speaker, quote=True) + '"' if speaker else ''
        return '<p class="dialogue"' + attr + '>' + html.escape(text) + '</p>'
    if len(text) < 70 and text.isupper() and re.search(r'[A-Z]', text):
        return '<p class="section-heading">' + html.escape(text) + '</p>'
    return '<p class="narration">' + html.escape(text) + '</p>'

def paginate(blocks, limit=2500):
    pages = []
    cur = []
    n = 0
    for b in blocks:
        h = block_html(b)
        if not h:
            continue
        l = len(b.get('text', '')) + 24
        if cur and n + l > limit:
            pages.append('\n'.join(cur))
            cur = []
            n = 0
        cur.append(h)
        n += l
    if cur:
        pages.append('\n'.join(cur))
    if len(pages) > 1 and len(re.sub(r'<[^>]+>', '', pages[-1])) < 180:
        # merge a very short final page into the previous one if it stays reasonable
        merged = pages[-2] + '\n' + pages[-1]
        if len(re.sub(r'<[^>]+>', '', merged)) < 3300:
            pages[-2:] = [merged]
    return pages

def clean_old_page(page):
    page = re.sub(r'<p>\s*\.?\s*#CHAPTER\s*\d+\s*#?\s*</p>', '', page, flags=re.I)
    page = re.sub(r'<p>\s*\.?\s*(?:✨\s*)?AAB\s*-\s*E\s*-\s*HAYAT\s*(?:✨)?\s*</p>', '', page, flags=re.I)
    page = re.sub(r'<p[^>]*>\s*To Be Continue[^<]*</p>', '', page, flags=re.I)
    page = re.sub(r'<p[^>]*>\s*\.\s*</p>', '', page)
    return page.strip()

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--preview', action='store_true')
    ap.add_argument('--out', default='')
    args = ap.parse_args()
    meta = json.load(open(RAW_META, encoding='utf-8'))
    parts = meta['parts']
    old = json.load(open(OLD_DATA, encoding='utf-8')) if os.path.exists(OLD_DATA) else []
    old_by_id = {c['id']: c for c in old}
    out = []
    stats = {'chapters': 0, 'llm': 0, 'fallback': 0, 'pages': 0, 'paras': 0, 'dialogues': 0, 'speakers': 0}
    for i, part in enumerate(parts, 1):
        cache_path = os.path.join(CACHE, f'{i:03d}.json')
        if os.path.exists(cache_path):
            d = json.load(open(cache_path, encoding='utf-8'))
            blocks = d.get('blocks', [])
            pages = paginate(blocks)
            stats['llm'] += 1
        else:
            oldc = old_by_id.get(i)
            pages = [clean_old_page(p) for p in (oldc['pages'] if oldc else [])]
            pages = [p for p in pages if p]
            blocks = []
            stats['fallback'] += 1
        if not pages:
            pages = ['<p class="narration">This chapter could not be prepared.</p>']
        out.append({'id': i, 'title': part['title'].strip(), 'pages': pages})
        stats['chapters'] += 1
        stats['pages'] += len(pages)
        for p in pages:
            stats['paras'] += p.count('<p')
            stats['dialogues'] += p.count('class="dialogue"')
            stats['speakers'] += p.count('data-speaker=')
    js = 'window.BOOK_DATA = ' + json.dumps(out, ensure_ascii=False, separators=(',', ':')) + ';\n'
    target = args.out or (os.path.join(DEST, 'data_preview_llm.js') if args.preview else os.path.join(DEST, 'data.js'))
    with open(target, 'w', encoding='utf-8') as f:
        f.write(js)
    json.dump(stats, open(os.path.join(BASE, 'data_stats.json'), 'w'), indent=2)
    print(json.dumps(stats, indent=2))
    print('wrote', target, os.path.getsize(target), 'bytes')

if __name__ == '__main__':
    main()
