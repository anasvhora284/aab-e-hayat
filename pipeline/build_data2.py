import json, os, re, html
from bs4 import BeautifulSoup

import os
HERE=os.path.dirname(os.path.abspath(__file__))
RAW=os.path.join(HERE,'raw_chapters')
DEST=os.path.join(os.path.dirname(HERE),'site')
meta=json.load(open(os.path.join(RAW,'meta.json'),encoding='utf-8'))
parts=meta['parts']

EMOJI_RE = re.compile('[\U0001F000-\U0001FAFF\u2600-\u27BF\uFE0F\u25A0\u25A1\u2728\u270D\u270C\u2764]+')
ARABIC_PBUH = re.compile(r'وسلم\s*علیہ\s*ہللا\s*صلی|صلی\s*اللہ\s*علیہ\s*وسلم|ﷺ')
ARTIFACT_RE = [
    re.compile(r'^#?\s*chapter\s*\d+\s*#?$', re.I),
    re.compile(r'^aab\s*[-–]\s*e\s*[-–]\s*hayat$', re.I),
    re.compile(r'^to\s*be\s*continue', re.I),
    re.compile(r'^[\s\W_]+$'),
]

def clean_text(t):
    t=t.replace('\u00a0',' ')
    t=ARABIC_PBUH.sub(' (PBUH) ',t)
    t=EMOJI_RE.sub(' ',t)
    t=t.replace('■',' ')
    t=re.sub(r'[ \t]+',' ',t)
    # add missing spaces after sentence punctuation when followed by a capital/quote
    t=re.sub(r'([.!?…])(?=[A-Z0-9"\u201c\u201d])',r'\1 ',t)
    t=re.sub(r'([,;:])(?=[A-Z])',r'\1 ',t)
    t=re.sub(r'\s+([,.;:!?])',r'\1',t)
    return t.strip()

def is_artifact(t):
    tt=t.strip()
    if not tt: return True
    for r in ARTIFACT_RE:
        if r.match(tt): return True
    return False

def is_dialogue_quote(inner):
    inner=inner.strip()
    if not inner: return False
    no_pbuh=re.sub(r'\(pbuh\)','',inner,flags=re.I).strip()
    if ' ' in no_pbuh:
        return True
    if inner[-1] in '.?!…':
        return True
    return False

def segment(text):
    pieces=[]; buf=''; i=0; n=len(text)
    while i<n:
        if text[i]=='"':
            j=text.find('"',i+1)
            if j==-1:
                buf+=text[i:]; break
            inner=text[i+1:j]
            if is_dialogue_quote(inner):
                if buf.strip(): pieces.append((buf.strip(),'n'))
                pieces.append((text[i:j+1].strip(),'d'))
                buf=''
            else:
                buf+=text[i:j+1]
            i=j+1
        else:
            buf+=text[i]; i+=1
    if buf.strip(): pieces.append((buf.strip(),'n'))
    return pieces

def split_sentences(text,maxlen):
    if len(text)<=maxlen: return [text]
    sents=re.split(r'(?<=[.!?…])\s+',text)
    out=[]; cur=''
    for s in sents:
        if cur and len(cur)+len(s)+1>maxlen:
            out.append(cur.strip()); cur=s
        else:
            cur=(cur+' '+s).strip()
    if cur: out.append(cur.strip())
    return [x for x in out if x]

def build_paras(blocks):
    paras=[]
    for b in blocks:
        b=clean_text(b)
        if not b or is_artifact(b): continue
        for piece,kind in segment(b):
            piece=clean_text(piece)
            if not piece or is_artifact(piece): continue
            if kind=='d':
                for chunk in split_sentences(piece,900):
                    paras.append({'t':chunk,'d':True})
            else:
                for chunk in split_sentences(piece,520):
                    paras.append({'t':chunk,'d':False})
    return paras

chapters=[]
for idx,part in enumerate(parts,1):
    pid=part['id']; path=os.path.join(RAW,f'{pid}.html')
    blocks=[]
    if os.path.exists(path):
        soup=BeautifulSoup(open(path,encoding='utf-8').read(),'html.parser')
        for p in soup.find_all('p'):
            for br in p.find_all('br'):
                br.replace_with('\n')
            txt=p.get_text().replace('\r','')
            for sub in re.split(r'\n\s*\n+',txt):
                sub=' '.join(sub.split())
                if sub: blocks.append(sub)
    chapters.append({'id':idx,'title':part['title'].strip(),'paras':build_paras(blocks)})

print('chapters',len(chapters),'paras',sum(len(c['paras']) for c in chapters),
      'dialogues',sum(1 for c in chapters for p in c['paras'] if p['d']))
print('empty:',[c['id'] for c in chapters if len(c['paras'])<5])

def paginate(paras,limit=2600):
    pages=[];cur=[];n=0
    for par in paras:
        l=len(par['t'])
        if cur and n+l>limit:
            pages.append(cur);cur=[];n=0
        cur.append(par);n+=l
    if cur: pages.append(cur)
    return pages

def to_html(paras):
    out=[]
    for par in paras:
        cls=' class="dialogue"' if par['d'] else ''
        out.append('<p%s>%s</p>'%(cls,html.escape(par['t'])))
    return '\n'.join(out)

data=[]
for c in chapters:
    pages=paginate(c['paras']) or [[]]
    data.append({'id':c['id'],'title':c['title'],'pages':[to_html(pg) for pg in pages]})

json.dump(data,open(os.path.join(HERE,'data_preview.json'),'w'),ensure_ascii=False)
with open(os.path.join(DEST,'data.js'),'w',encoding='utf-8') as f:
    f.write('window.BOOK_DATA = ')
    json.dump(data,f,ensure_ascii=False,separators=(',',':'))
    f.write(';\n')
print('data.js bytes', os.path.getsize(os.path.join(DEST,'data.js')))
print('web pages',sum(len(c['pages']) for c in data))

print('\n--- CH1 ---')
for pg in data[0]['pages'][:2]:
    print(pg[:1400]); print('...')
print('\n--- CH3 ---')
for pg in data[2]['pages'][:2]:
    print(pg[:1400]); print('...')
