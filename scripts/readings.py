# 用法：python readings.py [編號開頭…]  比對例句標音和斷詞器的讀音，列出不同的地方（僅供人工判斷）
# 需要先安裝：python -m pip install sudachipy sudachidict_core
import warnings;warnings.simplefilter('ignore')
import sys,re,glob,os
S=os.path.dirname(os.path.abspath(__file__));sys.stdout.reconfigure(encoding='utf-8')
from sudachipy import Dictionary,SplitMode
T=Dictionary().create()
H=lambda s:''.join(chr(ord(c)-96) if 'ァ'<=c<='ヶ' else c for c in s)
W={}
for l in open(S+'/words.tsv',encoding='utf-8'):
    p=l.split('\t');W.setdefault(p[1],set()).add(H(p[2]))
A=sys.argv[1:]
for f in sorted(glob.glob('D:/Dev/japanese/content/*/*.mdx')):
    i=os.path.basename(f)[:-4]
    if A and not any(i==a or i.startswith(a+'-') for a in A):continue
    s=open(f,encoding='utf-8').read()
    for x in dict.fromkeys(re.findall(r'\b(?:ja|good|bad)="([^"]*)"',s)+re.findall(r'`([^`]+)`',s)):
        if '[' not in x:continue
        y=re.sub(r'（[^）]*）','',x).replace('{',' ').replace('}',' ')
        surf=re.sub(r' ?([^\s\[\]]+)\[[^\]]+\]',r'\1',y).replace(' ','')
        mine=H(re.sub(r' ?([^\s\[\]]+)\[([^\]]+)\]',lambda m:(re.match(r'^[ぁ-んァ-ヶー]*(?=[^ぁ-んァ-ヶー])',m[1])[0] if not m[2].startswith(m[1][0]) else '')+m[2],y).replace(' ',''))
        auto=H(''.join(t.surface() if not re.search(r'[一-龯々0-9]',t.surface()) else t.reading_form() for t in T.tokenize(surf,SplitMode.C)))
        for a,b in [('あす','あした'),('わたくし','わたし'),('にっぽん','にほん'),('なん','なに'),('はやし','りん'),('たいわんにん','たいわんじん')]:mine=mine.replace(a,b);auto=auto.replace(a,b)
        if mine!=auto:print(f'{i}\t{surf}\n\t標音 {mine}\n\t斷詞 {auto}')
