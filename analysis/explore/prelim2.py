import json,glob,re,collections,statistics as st
from datetime import datetime
# 공연 라벨
L=json.load(open('link_all.json',encoding='utf-8'))['response']['body']['items']['item']
ev=collections.defaultdict(dict)  # date -> hour -> (name,aud)
for x in L:
    t=(x.get('TITLE') or '').replace('\n','')
    m=re.match(r'공연명:(.*),공연관람객수:(\d+)',t)
    if not m: continue
    name,aud=m.group(1).strip(),int(m.group(2))
    if name: ev[x['ISSUED_DATE'][:10]][int(x['ISSUED_DATE'][11:13])]=(name,aud)
rx=re.compile(r'입구:(.*?), 입차시간:(.*?), 출구:(.*?), 출차시간:(.*)$')
MAIN=('동2문','남2문','북2문')
ent=collections.defaultdict(lambda:[0]*24); ext=collections.defaultdict(lambda:[0]*24)
short=collections.Counter(); tot=collections.Counter()
files=sorted(glob.glob('raw/inout_p*.json'))
for f in files:
    try: it=json.load(open(f,encoding='utf-8'))['response']['body']['items']['item']
    except Exception: continue
    for x in it:
        m=rx.match(x.get('DESCRIPTION') or '')
        if not m: continue
        gi,ti,go,to=[s.strip() for s in m.groups()]
        if not gi.startswith(MAIN): continue
        d=ti[:10]; ent[d][int(ti[11:13])]+=1; tot[d]+=1
        if to:
            ext[to[:10]][int(to[11:13])]+=1
            try:
                dw=(datetime.strptime(to,'%Y-%m-%d %H:%M:%S')-datetime.strptime(ti,'%Y-%m-%d %H:%M:%S')).total_seconds()/60
                if 0<=dw<=10: short[d]+=1
            except Exception: pass
print('files',len(files),'days',len(tot),'event days in label data',len(ev))
bym=collections.defaultdict(lambda:{'ev':[], 'no':[]})
for d,n in tot.items():
    wk=datetime.strptime(d,'%Y-%m-%d').weekday()>=5
    bym[d[:7]]['ev' if d in ev else 'no'].append((n,wk,d))
print('month | 공연일 수·일평균 입차 | 비공연 주말 일평균 | 비공연 평일 일평균 (표본 내 건수)')
for mth in sorted(bym):
    e=[n for n,_,_ in bym[mth]['ev']]; nw=[n for n,w,_ in bym[mth]['no'] if w]; nd=[n for n,w,_ in bym[mth]['no'] if not w]
    f=lambda a: round(st.mean(a)) if a else None
    print(mth,len(e),f(e),'|',len(nw),f(nw),'|',len(nd),f(nd))
# 공연일: 출차 최대 시간대 vs 공연 마지막 시간대
diff=collections.Counter(); rows=[]
for d,h in ev.items():
    if d not in ext or sum(ext[d])<300: continue
    last=max(h); aud=max(a for _,a in h.values()); name=h[last][0]
    eve=ext[d][12:]  # 정오 이후
    pk=12+eve.index(max(eve))
    diff[pk-last]+=1; rows.append((aud,d,name[:24],min(h),last,pk,max(eve),sum(ext[d]),tot.get(d,0)))
print('출차 최대 시간대 - 공연 마지막 시간대 (시간 차이: 일수)',sorted(diff.items()))
rows.sort(reverse=True)
for r in rows[:14]: print(r)
# 대표 공연일의 시간대별 입차·출차와 비공연 같은 요일 평균
if rows:
    aud,d,name,*_=rows[0]
    wd=datetime.strptime(d,'%Y-%m-%d').weekday()
    same=[x for x in tot if x[:7]==d[:7] and x not in ev and datetime.strptime(x,'%Y-%m-%d').weekday()==wd]
    print('대표일',d,name,aud,'비교일',same)
    print('입차',ent[d]); print('출차',ext[d])
    if same:
        print('비교 입차',[round(st.mean(ent[s][h] for s in same)) for h in range(24)])
        print('비교 출차',[round(st.mean(ext[s][h] for s in same)) for h in range(24)])
sh=[(short[d]/tot[d]) for d in tot if tot[d]>300]
print('10분 이내 출차 비율: 중앙값',round(st.median(sh),3),'공연일',round(st.median([short[d]/tot[d] for d in tot if tot[d]>300 and d in ev]),3),'비공연일',round(st.median([short[d]/tot[d] for d in tot if tot[d]>300 and d not in ev]),3))
