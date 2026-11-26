import json,glob,re,collections,sys,os
from datetime import datetime,timedelta
files=sorted(glob.glob('raw/inout_p*.json'))
rx=re.compile(r'입구:(.*?), 입차시간:(.*?), 출구:(.*?), 출차시간:(.*)$')
n=0; bad=0; noexit=0
months=collections.Counter(); gin=collections.Counter(); gout=collections.Counter(); od=collections.Counter()
ids=[]; pagemonths=[]
dwell=[]
perday=collections.Counter()
for f in files:
    try: it=json.load(open(f,encoding='utf-8'))['response']['body']['items']['item']
    except Exception as e: print('skip',f,e); continue
    pm=collections.Counter()
    for x in it:
        n+=1
        m=rx.match(x.get('DESCRIPTION') or '')
        if not m: bad+=1; continue
        gi,ti,go,to=[s.strip() for s in m.groups()]
        months[ti[:7]]+=1; pm[ti[:7]]+=1; perday[ti[:10]]+=1
        g1=re.sub(r'(입구|출구).*','',gi); g2=re.sub(r'(입구|출구|CMB).*','',go)
        gin[gi]+=1; gout[go]+=1; od[(g1,g2)]+=1
        if not to: noexit+=1; continue
        try:
            a=datetime.strptime(ti,'%Y-%m-%d %H:%M:%S'); b=datetime.strptime(to,'%Y-%m-%d %H:%M:%S')
            dwell.append((b-a).total_seconds()/60)
        except Exception: bad+=1
    pagemonths.append((os.path.basename(f)[7:11],dict(pm.most_common(3))))
print('files',len(files),'rows',n,'bad',bad,'noexit',noexit)
print('months',sorted(months.items()))
print('page->months',pagemonths[:60])
print('days covered',len(perday))
print('gin',gin.most_common(20)); print('gout',gout.most_common(24))
print('OD top',od.most_common(40))
dwell.sort()
q=lambda p: dwell[int(len(dwell)*p)]
print('dwell min q05..q99',[round(q(p)) for p in (0.05,0.25,0.5,0.75,0.9,0.95,0.99)],'neg',sum(1 for d in dwell if d<0),'>24h',sum(1 for d in dwell if d>1440),'>72h',sum(1 for d in dwell if d>4320),'max',round(dwell[-1]))
