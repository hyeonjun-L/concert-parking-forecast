import json,glob,re,collections,statistics as st
from datetime import datetime,timedelta
P='%Y-%m-%d %H:%M:%S'
# 공연 라벨
L=json.load(open('link_all.json',encoding='utf-8'))['response']['body']['items']['item']
ev=collections.defaultdict(dict)
for x in L:
    t=(x.get('TITLE') or '').replace('\n','')
    m=re.match(r'공연명:(.*),공연관람객수:(\d+)',t)
    if m and m.group(1).strip(): ev[x['ISSUED_DATE'][:10]][int(x['ISSUED_DATE'][11:13])]=(m.group(1).strip(),int(m.group(2)))
rx=re.compile(r'입구:(.*?), 입차시간:(.*?), 출구:(.*?), 출차시간:(.*)$')
MAIN=('동2문','남2문','북2문')
diff=collections.defaultdict(lambda:[0]*1441)   # 날짜별 분 단위 증감 (그날 들어온 차만)
n=collections.Counter(); ids=collections.defaultdict(list)
stays=[]  # (입차, 출차) 10~12월 본 주차장
for f in sorted(glob.glob('raw/inout_p*.json')):
    it=json.load(open(f,encoding='utf-8'))['response']['body']['items']['item']
    for x in it:
        m=rx.match(x.get('DESCRIPTION') or '')
        if not m: continue
        gi,ti,go,to=[s.strip() for s in m.groups()]
        d=ti[:10]
        if d>='2025-10-01': ids[d].append(int(x['LOCAL_ID'].split('-')[1]))
        if not gi.startswith(MAIN): continue
        try: a=datetime.strptime(ti,P); b=datetime.strptime(to,P)
        except Exception: continue
        dw=(b-a).total_seconds()/60
        if dw<0 or dw>7*1440: continue
        n[d]+=1
        s=a.hour*60+a.minute; e=b.hour*60+b.minute if to[:10]==d else 1440
        diff[d][s]+=1; diff[d][e]-=1
        if d>='2025-10-01': stays.append((a,b))
def curve(d):
    c=[];v=0
    for x in diff[d][:1440]: v+=x; c.append(v)
    return c
hh=lambda t:f'{t//60:02d}:{t%60:02d}'
wd='월화수목금토일'
def evs(d):
    if d not in ev: return ''
    names=[]; 
    for h in sorted(ev[d]):
        for nm in ev[d][h][0].split(', '):
            if nm[:14] not in names: names.append(nm[:14])
    return f"{max(a for _,a in ev[d].values())}명 {min(ev[d])}~{max(ev[d])}시 "+' / '.join(names)[:60]
print('== 10~12월: 날짜별 완전성(받은 행 / ID 범위)과 본 주차장(동2·남2·북2) 최대 동시 주차대수')
complete=[]
for d in sorted(ids):
    v=ids[d]; cov=len(v)/(max(v)-min(v)+1)
    c=curve(d) if d in diff else [0]; pk=max(c); t=c.index(pk)
    ok = cov>0.995 and len(v)>5000
    if ok: complete.append(d)
    print(d,wd[datetime.strptime(d,'%Y-%m-%d').weekday()],f'행 {len(v):>6} 채움 {cov:.3f}',('완전' if ok else '불완전'),f'| 본주차장 입차 {n[d]:>5} 최대 {pk:>4}대 @{hh(t)} |',evs(d))
# 완전한 날의 새벽 4시 실제 주차대수(전날까지 들어와 아직 안 나간 차)
print('== 기록으로 본 새벽 4시 주차대수 (완전한 날이 이어진 경우)')
for d in complete:
    prev=(datetime.strptime(d,'%Y-%m-%d')-timedelta(days=1)).strftime('%Y-%m-%d')
    if prev not in complete: continue
    t=datetime.strptime(d+' 04:00:00',P)
    print(d, sum(1 for a,b in stays if a<t<=b))
# 완전한 날의 곡선(한 시간 간격, 전날 넘어온 차 포함)
print('== 완전한 날의 시간대별 주차대수 (6시~23시, 전날에서 넘어온 차 포함)')
for d in complete:
    row=[]
    for h in range(6,24):
        t=datetime.strptime(f'{d} {h:02d}:00:00',P); row.append(sum(1 for a,b in stays if a<=t<b))
    print(d,wd[datetime.strptime(d,'%Y-%m-%d').weekday()],row)
