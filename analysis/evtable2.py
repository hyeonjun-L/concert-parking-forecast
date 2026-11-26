import sys; sys.path.insert(0,'/'.join(__file__.split('/')[:-1]))
from lib import *
Z=np.load(W+'/daily.npz'); occ10=Z['occ10']; valid=Z['valid']; carry_ok=Z['carry_ok']
ev=events()
def info(d):
    s=dstr(d)
    if s not in ev: return (0,None,None,'',{})
    hs=sorted(ev[s]); names=[]
    for h in hs:
        for nm in ev[s][h][0].split(', '):
            if nm not in names: names.append(nm)
    return (max(a for _,a in ev[s].values()),hs[0],hs[-1],' / '.join(n[:16] for n in names),{h:ev[s][h][1] for h in hs})
HOL={'01-01','01-27','01-28','01-29','01-30','03-01','03-03','05-01','05-05','05-06','06-03','06-06','08-15','10-03','10-06','10-07','10-08','10-09','12-25'}
print('날짜 요일 | 관람객(최대) 공연시간대 | 최대 주차대수 @시각 | 12시 14시 16시 17시 18시 19시 20시 21시 22시 23시 | 공연')
for m in (2,3,10,11,12):
    for d in range(MONTH_START[m-1],MONTH_START[m]):
        if not valid[d]: continue
        s=dstr(d); w=wd(s); a,h0,h1,nm,hr=info(d)
        if a==0 and w<5: continue
        c=occ10[d]; g=lambda h:int(c[h*6])
        flag=('휴' if s[5:] in HOL else '')+('' if (m<=9 or carry_ok[d]) else '*')
        print(f'{s[5:]} {WD[w]}{flag} | {a:>6} {h0}~{h1}시 | {c.max():5.0f} @{c.argmax()*10//60:02d}:{c.argmax()*10%60:02d} | '+' '.join(f'{g(h):>4}' for h in (12,14,16,17,18,19,20,21,22,23))+f' | {nm}')
# 평일 기준선: 공연 없는 평일(공휴일 제외) 시간대별 중앙값, 계절별
def base(months):
    ds=[d for m in months for d in range(MONTH_START[m-1],MONTH_START[m]) if valid[d] and info(d)[0]==0 and wd(dstr(d))<5 and dstr(d)[5:] not in HOL and (m<=9 or carry_ok[d])]
    M=np.array([occ10[d] for d in ds]); return ds,np.median(M,axis=0),M.min(axis=0),M.max(axis=0)
for label,ms in (('2월',[2]),('3월',[3]),('10~12월',[10,11,12])):
    ds,med,lo,hi=base(ms)
    print(f'평일 기준선 {label} ({len(ds)}일):',' '.join(f'{h}시 {med[h*6]:.0f}[{lo[h*6]:.0f}~{hi[h*6]:.0f}]' for h in (8,10,11,12,14,16,17,18,19,20,21,22,23)))
