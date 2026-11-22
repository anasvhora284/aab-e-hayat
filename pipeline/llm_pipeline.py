import json, os, re, sys, time, urllib.request, urllib.error, difflib, datetime, argparse
from bs4 import BeautifulSoup

RAW = '/data/data/com.termux/files/usr/tmp/opencode/raw_chapters'
CACHE = '/data/data/com.termux/files/usr/tmp/opencode/llm_chapters'
LOG = '/data/data/com.termux/files/usr/tmp/opencode/llm_progress.log'
os.makedirs(CACHE, exist_ok=True)

ARTIFACT_RE = re.compile(r'#\s*CHAPTER\s*\d+\s*#?|AAB\s*-\s*E\s*-\s*HAYAT|To\s*Be\s*Continue[^\n]*|[\U0001F000-\U0001FAFF\u2600-\u27BF\uFE0F\u25A0\u2728\u270D\u270C\u2764]+', re.I)
ARABIC_PBUH = re.compile(r'وسلم\s*علیہ\s*ہللا\s*صلی|صلی\s*اللہ\s*علیہ\s*وسلم|ﷺ')

def log(msg):
    line = datetime.datetime.now().isoformat() + ' ' + msg
    print(line, flush=True)
    with open(LOG, 'a', encoding='utf-8') as f:
        f.write(line + '\n')

def chapter_text(part):
    soup = BeautifulSoup(open(os.path.join(RAW, str(part['id']) + '.html'), encoding='utf-8').read(), 'html.parser')
    ps = []
    for p in soup.find_all('p'):
        for br in p.find_all('br'):
            br.replace_with('\n')
        t = p.get_text(' ', strip=True)
        if t:
            ps.append(t)
    text = '\n\n'.join(ps)
    text = text.replace('\u00a0', ' ')
    text = ARABIC_PBUH.sub(' (PBUH) ', text)
    text = ARTIFACT_RE.sub(' ', text)
    text = re.sub(r'[ \t]+', ' ', text)
    text = re.sub(r'([.!?…])(?=[A-Z0-9"\'])', r'\1 ', text)
    text = re.sub(r'([,;:])(?=[A-Z])', r'\1 ', text)
    text = re.sub(r'\s+([,.;:!?])', r'\1', text)
    return text.strip()

def norm_compare(s):
    s = s.lower()
    s = re.sub(r'[^a-z0-9]+', '', s)
    return s

INSTRUCTIONS = (
    "You are a meticulous literary editor formatting a Roman Urdu novel for a reading app. "
    "You split chapters into ordered narration and dialogue blocks and identify speakers only when the text makes it unambiguous. "
    "You never paraphrase, summarize, translate, shorten, or add story content. You preserve the author's exact wording, spelling, and order. "
    "You output only valid JSON, with no markdown fences and no commentary."
)

def make_prompt(ch, title, text):
    return f"""Format Chapter {ch} ({title}) as JSON with exactly this schema:
{{"blocks":[{{"type":"narration","text":"..."}},{{"type":"dialogue","speaker":"Salar","text":"..."}}]}}

Rules:
1. Preserve every story sentence exactly once, in order. Do not paraphrase, translate, summarize, shorten, or invent anything.
2. Remove only these non-story artifacts if present: '#CHAPTER N#', 'AAB - E - HAYAT', 'To Be Continue', decorative emoji.
3. A block is "dialogue" when a character speaks aloud. Do not include the surrounding quotation marks in the dialogue text; the reader adds them. If the source is missing a closing quote, infer the correct dialogue boundary from the dialogue tag and surrounding narration.
4. Everything else is "narration". Inline quoted words used as titles or emphasis stay inside narration.
5. Split into readable paragraphs of roughly 250-650 characters at natural boundaries (scene shift, new speaker, before/after a speech). Never split a single sentence. If a single sentence is longer than 650 characters, split it only at a natural clause boundary.
6. "speaker" is optional. Use a character name only when the text clearly identifies the speaker (e.g. Salar, Imama, Furqan, Saeeda Amma, Aamna, Jibreel). Otherwise omit the key entirely. Never guess.
7. Output only the JSON object. No markdown fences, no notes.

CHAPTER TEXT:
{text}
"""

def call_model(model, prompt, max_tokens=12000):
    body = json.dumps({
        'reference': 'model:' + model,
        'input': {'input': prompt, 'instructions': INSTRUCTIONS, 'temperature': 0.1, 'max_output_tokens': max_tokens}
    }).encode()
    req = urllib.request.Request('https://api.beatapi.io/v1/capabilities/run', data=body,
        headers={'Content-Type': 'application/json', 'Authorization': 'Bearer ' + os.environ['BEATAPI_API_KEY']})
    with urllib.request.urlopen(req, timeout=240) as r:
        return json.load(r)

def extract_json(out):
    out = out.strip()
    if out.startswith('```'):
        out = re.sub(r'^```[a-zA-Z]*\s*', '', out)
        out = re.sub(r'\s*```$', '', out)
    m = re.search(r'\{.*\}', out, re.S)
    if not m:
        return None
    try:
        return json.loads(m.group(0))
    except Exception:
        return None

def clean_blocks(obj, raw_text):
    blocks = obj.get('blocks')
    if not isinstance(blocks, list) or not blocks:
        return None, 'no blocks'
    cleaned = []
    for b in blocks:
        if not isinstance(b, dict):
            continue
        typ = b.get('type')
        text = b.get('text')
        if typ not in ('narration', 'dialogue') or not isinstance(text, str):
            continue
        text = re.sub(r'\s+', ' ', text).strip()
        if not text:
            continue
        if typ == 'dialogue':
            text = re.sub(r'^["“”\s]+|["“”\s]+$', '', text).strip()
            if not text:
                continue
        if ARTIFACT_RE.search(text):
            text = ARTIFACT_RE.sub(' ', text)
            text = re.sub(r'\s+', ' ', text).strip()
            if not text:
                continue
        speaker = b.get('speaker')
        if not isinstance(speaker, str) or not speaker.strip():
            speaker = None
        else:
            speaker = speaker.strip()
            if len(speaker) > 40 or not re.match(r'^[A-Z][A-Za-z .\'-]+$', speaker):
                speaker = None
        cleaned.append({'type': typ, 'text': text, 'speaker': speaker})
    if not cleaned:
        return None, 'empty cleaned blocks'
    joined = ' '.join(b['text'] for b in cleaned)
    a, b = norm_compare(raw_text), norm_compare(joined)
    ratio = difflib.SequenceMatcher(None, a, b).ratio() if a and b else 0
    if ratio < 0.97:
        return None, f'coverage {ratio:.4f} (raw {len(a)} vs out {len(b)})'
    if any(len(b['text']) > 1400 for b in cleaned):
        return None, 'block too long'
    return cleaned, f'coverage {ratio:.4f}'

def process(ch, part, model, force=False):
    cache_path = os.path.join(CACHE, f'{ch:03d}.json')
    if os.path.exists(cache_path) and not force:
        return 'cached'
    raw = chapter_text(part)
    prompt = make_prompt(ch, part['title'].strip(), raw)
    for attempt in range(1, 5):
        log(f'CH {ch:03d} {model} attempt {attempt} chars={len(raw)}')
        try:
            d = call_model(model, prompt)
        except urllib.error.HTTPError as e:
            body = e.read().decode()
            log(f'CH {ch:03d} HTTP {e.code} {body[:300]}')
            if e.code == 429:
                try:
                    wait = json.loads(body)['error'].get('retry_after_seconds', 65)
                except Exception:
                    wait = 65
                time.sleep(wait + 5)
                continue
            time.sleep(10)
            continue
        except Exception as e:
            log(f'CH {ch:03d} ERR {e!r}')
            time.sleep(15)
            continue
        out = d.get('output_text') or ''
        log(f'CH {ch:03d} finish={d.get("finish_reason")} out={len(out)} usage={d.get("usage")}')
        if d.get('finish_reason') == 'length':
            log(f'CH {ch:03d} hit length limit; retrying with 16000')
            try:
                d = call_model(model, prompt, 16000)
                out = d.get('output_text') or ''
                log(f'CH {ch:03d} retry finish={d.get("finish_reason")} out={len(out)}')
            except Exception as e:
                log(f'CH {ch:03d} retry ERR {e!r}')
                continue
        obj = extract_json(out)
        if obj is None:
            log(f'CH {ch:03d} invalid JSON: {out[:200]!r}')
            time.sleep(5)
            continue
        cleaned, msg = clean_blocks(obj, raw)
        log(f'CH {ch:03d} validate: {msg}')
        if cleaned:
            data = {'chapter': ch, 'title': part['title'].strip(), 'model': model,
                    'blocks': cleaned, 'validation': msg, 'usage': d.get('usage')}
            with open(cache_path, 'w', encoding='utf-8') as f:
                json.dump(data, f, ensure_ascii=False)
            return 'ok'
        time.sleep(5)
    return 'failed'

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--model', default='glm-5.3-flash-free')
    ap.add_argument('--chapters', default='')
    ap.add_argument('--force', action='store_true')
    ap.add_argument('--sleep', type=int, default=72)
    args = ap.parse_args()
    meta = json.load(open(os.path.join(RAW, 'meta.json')))
    parts = meta['parts']
    if args.chapters:
        ids = []
        for part in args.chapters.split(','):
            if '-' in part:
                a, b = part.split('-'); ids += list(range(int(a), int(b)+1))
            else:
                ids.append(int(part))
    else:
        ids = list(range(1, len(parts)+1))
    log(f'START model={args.model} chapters={ids[:3]}...{ids[-3:]} count={len(ids)}')
    for i, ch in enumerate(ids):
        part = parts[ch-1]
        status = process(ch, part, args.model, args.force)
        log(f'CH {ch:03d} status={status}')
        if status == 'failed':
            log(f'CH {ch:03d} will retry later')
        if i < len(ids)-1:
            time.sleep(args.sleep)
    log('DONE')

if __name__ == '__main__':
    main()
