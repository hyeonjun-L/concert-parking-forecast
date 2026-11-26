import sys; sys.path.insert(0,'/'.join(__file__.split('/')[:-1]))
from lib import *
D=load(); tin=D['tin']; gin=D['gin']; day=tin//1440; mon=month_of(day)
Z=np.load(W+'/daily.npz'); occ10=Z['occ10']; valid=Z['valid']; carry_ok=Z['carry_ok']
ev=events()
NT={1:188799,2:239516,3:268516,4:291217,5:297275,6:287365,7:297554,8:297000,9:287000}
print('== 월별 일평균 입차(환산), 문별: 동2 남2 북2 서1 서2 남3 남4')
for m in range(1,13):
    k=mon==m; nd=len(np.unique(day[k])); sc=(NT[m]/k.sum()) if m in NT else 1
    if m>=10:
        ds=[d for d in np.unique(day[k]) if valid[d]]; k=k&np.isin(day,ds); nd=len(ds)
    c=np.bincount(gin[k],minlength=8)*sc/max(nd,1)
    print(f'{m:>2}월 ({nd}일):',' '.join(f'{x:6.0f}' for x in c[:7]),'| 합',f'{c.sum():6.0f}')
print('== 1월 날짜별 본 주차장 최대 주차대수(환산)와 공연')
def info(d):
    s=dstr(d)
    if s not in ev: return (0,None,None,'')
    hs=sorted(ev[s]); names=[]
    for h in hs:
        for nm in ev[s][h][0].split(', '):
            if nm not in names: names.append(nm)
    return (max(a for _,a in ev[s].values()),hs[0],hs[-1],' / '.join(n[:18] for n in names))
for d in range(0,31):
    if not valid[d]: continue
    a,h0,h1,nm=info(d); c=occ10[d]
    print(dstr(d)[5:],WD[wd(dstr(d))],f'최대 {c.max():5.0f} @{c.argmax()*10//60:02d}:{c.argmax()*10%60:02d}',f'| {a:>6}명 {h0}~{h1}시 {nm}' if a else '')
