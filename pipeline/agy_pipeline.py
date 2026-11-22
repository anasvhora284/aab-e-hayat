import json, os, re, sys, time, shutil, tempfile, subprocess, datetime, difflib, argparse, threading
from concurrent.futures import ThreadPoolExecutor
from bs4 import BeautifulSoup

BASE = os.path.dirname(os.path.abspath(__file__))
RAW = os.path.join(BASE, 'raw_chapters')
WORK = os.path.join(BASE, 'agywork')
CACHE = os.path.join(BASE, 'agy_chapters')
SCHEMA = os.path.join(WORK, 'schema.json')
LOG = os.path.join(BASE, 'agy_pipeline.log')
AGY = shutil.which('agy') or 'agy'
os.makedirs(CACHE, exist_ok=True)
os.makedirs(WORK, exist_ok=True)

EMOJI_RE = re.compile(r'[\U0001F000-\U0001FAFF\u2600-\u27BF\uFE0F\u25A0\u2728\u270D\u270C\u2764]+')
ARTIFACT_LINE_RE = re.compile(r'^\s*\.?\s*(?:#\s*CHAPTER\s*\d+\s*#?|(?:✨\s*)?AAB\s*-\s*E\s*-\s*HAYAT(?:\s*✨)?|To\s*Be\s*Continue.*)\s*$', re.I)
ARABIC_PBUH = re.compile(r'وسلم\s*علیہ\s*ہللا\s*صلی|صلی\s*اللہ\s*علیہ\s*وسلم|ﷺ')
NAMES = set('Salar Imama Furqan Aamna Saeeda Jalal Sikander Tayyaba Jibreel Hashim Usman Ammi Abbu Papa Mama Nani Dadi Atif Zainab Rafia Mehwish Haroon Naveed Saima Ali Ahmed Hassan Hussain Maryam Fatima Ayesha Khadija Bilal Umar Sana Hira Mahnoor Areeba Rida Zara Saad Faizan Hamza Talha Ibrahim Yusuf Musa Isa Noor Aiman Anaya Iqra Rabia Sumaira Shazia Nadia Farah Sadia Adeel Faisal Kamran Rashid Nadeem Shahid Waqar Yasir Zubair Tariq Imran Adnan Salman Arslan Danish Ehsan Fahad Gohar Haris Irfan Junaid Kashif Lubna Madiha Nida Omair Qasim Rizwan Sohail Tanveer Usama Viqar Waleed Yasmeen Zeeshan'.split())

_log_lock = threading.Lock()

def log(msg):
    line = datetime.datetime.now().isoformat() + ' ' + msg
    with _log_lock:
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
    ps = [p for p in ps if not ARTIFACT_LINE_RE.match(p.strip())]
    text = '\n\n'.join(ps)
    text = text.replace('\u00a0', ' ')
    text = ARABIC_PBUH.sub(' (PBUH) ', text)
    text = EMOJI_RE.sub(' ', text)
    text = re.sub(r'[ \t]+', ' ', text)
    text = re.sub(r'([.!?…])(?=[A-Z0-9"\'])', r'\1 ', text)
    text = re.sub(r'([,;:])(?=[A-Z])', r'\1 ', text)
    text = re.sub(r'\s+([,.;:!?])', r'\1', text)
    return text.strip()

def norm(s):
    return re.sub(r'[^a-z0-9]+', '', s.lower())

def make_prompt(ch, title, text):
    return f'''Format Chapter {ch} ({title}) as JSON with exactly this schema:
{{"blocks":[{{"type":"narration","text":"..."}},{{"type":"dialogue","speaker":"Salar","text":"..."}}]}}

Rules:
1. Preserve every story sentence exactly once, in order. Do not paraphrase, translate, summarize, shorten, or invent anything.
2. Remove only these non-story artifacts if present: '#CHAPTER N#', 'AAB - E - HAYAT', 'To Be Continue', decorative emoji.
3. A block is "dialogue" when a character speaks aloud. Do not include the surrounding quotation marks in the dialogue text; the reader adds them. If the source is missing a closing quote, infer the correct dialogue boundary from the dialogue tag and surrounding narration.
4. Everything else is "narration". Inline quoted words used as titles or emphasis stay inside narration.
5. Split into readable paragraphs of roughly 250-650 characters at natural boundaries (scene shift, new speaker, before/after a speech). Never split a single sentence. If a single sentence is longer than 650 characters, split it only at a natural clause boundary.
6. "speaker" is optional. Use a character name only when the text clearly identifies the speaker (e.g. Salar, Imama, Furqan, Saeeda Amma, Aamna, Jibreel). Otherwise omit the key entirely. Never guess.
7. Output only the JSON object. No markdown fences, no notes.
8. Do not use any tools, do not write files or run code. Answer directly.

CHAPTER TEXT:
{text}
'''

def call_agy(prompt, model, timeout=600, effort=''):
    cmd = [AGY, '--model', model, '--mode', 'plan', '--json-schema', SCHEMA, '--output-format', 'json']
    if effort:
        cmd += ['--effort', effort]
    cmd += ['-p', prompt]
    # ponytail: own empty cwd per call so parallel agents can't see/clobber each other's files
    with tempfile.TemporaryDirectory() as tmp:
        p = subprocess.run(cmd, cwd=tmp, capture_output=True, text=True, timeout=timeout)
    if p.returncode != 0:
        raise RuntimeError(f'agy exit {p.returncode}: {p.stderr[-800:]}')
    out = p.stdout.strip()
    if not out:
        raise RuntimeError('agy empty stdout')
    try:
        d = json.loads(out)
    except Exception:
        m = re.search(r'\{.*\}', out, re.S)
        if not m:
            raise RuntimeError('agy no JSON: ' + out[:300])
        d = json.loads(m.group(0))
    if d.get('status') != 'SUCCESS':
        raise RuntimeError('agy status ' + str(d.get('status')) + ' ' + str(d.get('error'))[:300])
    obj = d.get('structured_output')
    if not obj:
        resp = d.get('response', '')
        m = re.search(r'\{.*\}', resp, re.S)
        if not m:
            raise RuntimeError('no structured_output/response JSON')
        obj = json.loads(m.group(0))
    return obj, d.get('usage')

def validate(obj, raw):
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
        if ARTIFACT_LINE_RE.match(text):
            continue
        if re.search(r'#\s*CHAPTER|To\s*Be\s*Continue', text, re.I):
            text = re.sub(r'#\s*CHAPTER\s*\d+\s*#?|To\s*Be\s*Continue[^.]*', ' ', text, flags=re.I)
            text = re.sub(r'\s+', ' ', text).strip()
            if not text:
                continue
        speaker = b.get('speaker')
        if not isinstance(speaker, str) or not speaker.strip():
            speaker = None
        else:
            speaker = speaker.strip()
            first = speaker.split()[0]
            if len(speaker) > 40 or first not in NAMES:
                speaker = None
        cleaned.append({'type': typ, 'text': text, 'speaker': speaker})
    if not cleaned:
        return None, 'empty'
    joined = ' '.join(b['text'] for b in cleaned)
    a, b = norm(raw), norm(joined)
    ratio = difflib.SequenceMatcher(None, a, b).ratio() if a and b else 0
    if ratio < 0.97:
        return None, f'coverage {ratio:.4f} raw={len(a)} out={len(b)}'
    if any(len(x['text']) > 1600 for x in cleaned):
        return None, 'block too long'
    return cleaned, f'coverage {ratio:.4f}'

def process(ch, part, model, force=False, effort='', timeout=600):
    cache_path = os.path.join(CACHE, f'{ch:03d}.json')
    if os.path.exists(cache_path) and not force:
        return 'cached'
    raw = chapter_text(part)
    prompt = make_prompt(ch, part['title'].strip(), raw)
    for attempt in range(1, 4):
        use_model = model if attempt < 3 else 'gemini-3.8-flash-high'
        log(f'CH {ch:03d} {use_model} attempt {attempt} chars={len(raw)}')
        try:
            obj, usage = call_agy(prompt, use_model, timeout=timeout, effort=effort)
        except Exception as e:
            log(f'CH {ch:03d} ERR {e!r}')
            time.sleep(20)
            continue
        cleaned, msg = validate(obj, raw)
        log(f'CH {ch:03d} validate {msg} usage={usage}')
        if cleaned:
            data = {'chapter': ch, 'title': part['title'].strip(), 'model': use_model,
                    'blocks': cleaned, 'validation': msg, 'usage': usage}
            with open(cache_path, 'w', encoding='utf-8') as f:
                json.dump(data, f, ensure_ascii=False)
            return 'ok'
        time.sleep(8)
    return 'failed'

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--model', default='gemini-3.8-flash-medium')
    ap.add_argument('--chapters', default='')
    ap.add_argument('--force', action='store_true')
    ap.add_argument('--jobs', type=int, default=6)
    ap.add_argument('--effort', default='')
    ap.add_argument('--timeout', type=int, default=600)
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
    log(f'START model={args.model} count={len(ids)} first={ids[:3]} last={ids[-3:]}')
    def run(ch):
        status = process(ch, parts[ch-1], args.model, args.force, args.effort, args.timeout)
        log(f'CH {ch:03d} status={status}')
        return status
    with ThreadPoolExecutor(max_workers=args.jobs) as ex:
        results = list(ex.map(run, ids))
    ok, cached = results.count('ok'), results.count('cached')
    fail = len(results) - ok - cached
    log(f'DONE ok={ok} cached={cached} fail={fail}')

if __name__ == '__main__':
    main()
