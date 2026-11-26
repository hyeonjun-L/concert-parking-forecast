import sys; sys.path.insert(0,'/'.join(__file__.split('/')[:-1]))
from lib import *
D=load(); tin=D['tin']; ids=D['id']; gin=D['gin']
day=tin//1440; mon=month_of(day)
print('월 | 받은 행 | ID 최소~최대 | ID 폭 | 받은 비율(행/폭) | 날짜 수 | 첫날~끝날')
rng={}
for m in range(1,13):
    k=mon==m
    if not k.any(): continue
    i=ids[k]; d=day[k]; rng[m]=(i.min(),i.max(),k.sum())
    print(f'{m:>2} | {k.sum():>7} | {i.min():>8}~{i.max():>8} | {i.max()-i.min()+1:>7} | {k.sum()/(i.max()-i.min()+1):.3f} | {len(np.unique(d)):>2} | {dstr(d.min())}~{dstr(d.max())}')
print('경계 확인(앞 달 최대 ID, 다음 달 최소 ID):',[(m,rng[m][1],rng[m+1][0]) for m in range(1,12) if m in rng and m+1 in rng])
print('2026년 입차 행:',int((day>=365).sum()),' 2025-01-01 이전:',int((day<0).sum()))
# ID 1만 단위 구간별 받은 비율 (0인 구간 = 아직 못 받은 곳)
b=ids//10000; cnt=np.bincount(b,minlength=242)
miss=[i for i in range(242) if cnt[i]==0]; part=[(i,int(cnt[i])) for i in range(242) if 0<cnt[i]<9990 and i<241]
def runs(a):
    out=[];s=None;p=None
    for x in a:
        if s is None: s=p=x
        elif x==p+1: p=x
        else: out.append((s,p)); s=p=x
    if s is not None: out.append((s,p))
    return out
print('전혀 못 받은 ID 구간(만 단위):',runs(miss))
print('일부만 받은 구간:',part)
