# 用法：python check_sources.py  統計校對狀態，並確認來源網址能開
import glob,os,re,sys,concurrent.futures as cf,subprocess,collections
sys.stdout.reconfigure(encoding='utf-8')
U=collections.defaultdict(list);no=[]
for f in sorted(glob.glob('D:/Dev/japanese/content/*/*.mdx')):
    i=os.path.basename(f)[:-4];h=open(f,encoding='utf-8').read().split('\n---\n')[0]
    u=re.findall(r'https?://[^\s"]+',h)
    if 'checked: true' not in h:no.append(i)
    elif not u:print('已校對但沒有來源',i)
    for x in u:U[x].append(i)
print('未校對',len(no),' '.join(no));print('不同網址',len(U))
if '--net' in sys.argv:
    def g(x):
        r=subprocess.run(['curl','-sSL','-o','NUL','-m','15','-A','Mozilla/5.0','-w','%{http_code}',x],capture_output=True,text=True);return x,r.stdout
    with cf.ThreadPoolExecutor(8) as p:
        for x,c in p.map(g,U):
            if c!='200':print(c,x,U[x])
