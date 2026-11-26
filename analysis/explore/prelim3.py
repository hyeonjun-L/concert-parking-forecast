import json,glob,re,collections,statistics as st
from datetime import datetime
L=json.load(open('link_all.json',encoding='utf-8'))['response']['body']['items']['item']
ev=collections.defaultdict(dict)
for x in L:
    t=(x.get('TITLE') or '').replace('\n','')
    m=re.match(r'공연명:(.*),공연관람객수:(\d+)',t)
    if m and m.group(1).strip(): ev[x['ISSUED_DATE'][:10]][int(x['ISSUED_DATE'][11:13])]=(m.group(1).strip(),int(m.group(2)))
rx=re.compile(r'입구:(.*?), 입차시간:(.*?), 출구:(.*?), 출차시간:(.*)$')
MAIN=('동2문','남2문','북2문')
diff=collections.defaultdict(lambda:[0]*1441); n=collections.Counter()
P='%Y-%m-%d %H:%M:%S'
for f in sorted(glob.glob('raw/inout_p*.json')):
    try: it=json.load(open(f,encoding='utf-8'))['response']['body']['items']['item']
    except Exception: continue
    for x in it:
        m=rx.match(x.get('DESCRIPTION') or '')
        if not m: continue
        gi,ti,go,to=[s.strip() for s in m.groups()]
        if not gi.startswith(MAIN) or not to: continue
        try: a=datetime.strptime(ti,P); b=datetime.strptime(to,P)
        except Exception: continue
        dw=(b-a).total_seconds()/60
        if dw<0 or dw>1440: continue
        d=ti[:10]; n[d]+=1
        s=a.hour*60+a.minute; e=b.hour*60+b.minute if to[:10]==d else 1440
        diff[d][s]+=1; diff[d][e]-=1
def curve(d):
    c=[];v=0
    for x in diff[d][:1440]: v+=x; c.append(v)
    return c
res={}
for d in n:
    c=curve(d); pk=max(c); t=c.index(pk)
    res[d]=(pk,t,c)
def hhmm(t): return f'{t//60:02d}:{t%60:02d}'
for mth in sorted({d[:7] for d in res}):
    days=[d for d in res if d[:7]==mth and n[d]>=200]
    if len(days)<10: continue
    mx=max(res[d][0] for d in days)
    grp=collections.defaultdict(list)
    for d in days:
        wk=datetime.strptime(d,'%Y-%m-%d').weekday()>=5
        aud=max((a for _,a in ev[d].values()),default=0) if d in ev else 0
        g='비공연 평일' if aud==0 and not wk else '비공연 주말' if aud==0 else ('공연 5천 미만' if aud<5000 else '공연 5천~1.5만' if aud<15000 else '공연 1.5만 이상')+(' 주말' if wk else ' 평일')
        pk,t,c=res[d]
        above=sum(1 for v in c if v>=0.8*mx)
        grp[g].append((pk/mx,t,above))
    print('==',mth,'일수',len(days),'(최대 동시 주차대수를 그 달 최댓값 대비 비율로 표시)')
    for g in sorted(grp):
        a=grp[g]
        print(f'  {g}: {len(a)}일, 최대치 평균 {st.mean(x[0] for x in a):.2f}, 최대 시각 중앙값 {hhmm(int(st.median(x[1] for x in a)))}, 그 달 최댓값의 80% 이상인 시간 평균 {st.mean(x[2] for x in a):.0f}분')
# 큰 공연일 하나의 곡선 (30분 간격, 그 달 최댓값 대비 %)
for d in ['2025-05-18','2025-05-17','2025-05-14','2025-05-21']:
    if d in res:
        mth=d[:7]; mx=max(res[x][0] for x in res if x[:7]==mth)
        c=res[d][2]; print(d, sorted({v[0] for v in ev.get(d,{}).values()})[:2], [round(100*c[t]/mx) for t in range(360,1440,60)])
