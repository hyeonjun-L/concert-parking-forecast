import sys,pickle; sys.path.insert(0,'/'.join(__file__.split('/')[:-1]))
from lib import *
D_=load(); tin=D_['tin']; tout=D_['tout']; gin=D_['gin']
day=tin//1440; mon=month_of(day); dwell=tout-tin
NT={1:188799,2:239516,3:268516,4:291217,5:297275,6:287365,7:297554,8:297000,9:287000}
f={m:(mon==m).sum()/NT[m] for m in NT}; f.update({10:1.0,11:1.0,12:1.0})
main=(gin<=2)&(dwell>=0)&(dwell<=7*1440)
Z=np.load(W+'/daily.npz'); occ=Z['occ10'].reshape(-1); valid=Z['valid']; carry_ok=Z['carry_ok']; ev=events()
HOL={'01-01','01-27','01-28','01-29','01-30','03-01','03-03','10-03','10-06','10-07','10-08','10-09'}
def basedays(months):
    return [d for m in months for d in range(MONTH_START[m-1],MONTH_START[m]) if valid[d] and (m<=9 or carry_ok[d]) and dstr(d) not in ev and wd(dstr(d))<5 and dstr(d)[5:] not in HOL and not (m==1 and d>=24)]
BD={1:basedays([1]),2:basedays([2,3]),3:basedays([2,3]),10:basedays([10,11,12]),12:basedays([10,11,12])}
def stays(d,x0,x1):
    k=main&(tout>=d*1440+x0)&(tout<d*1440+x1)&(dwell>=30)&(tin>=d*1440+360)
    return tin[k]-d*1440, tout[k]-d*1440
def findX(d,lo,hi):
    # lo~hi(분, 그날 0시 기준) 사이에서 60분 동안 가장 많이 빠진 구간의 시작
    best=None
    for x in range(lo,hi+1,10):
        k=d*144+x//10; dr=occ[k]-occ[k+6]
        if best is None or dr>best[0]: best=(dr,x)
    return best[1]
hm=lambda s:int(s[:2])*60+int(s[3:])
CLEAN=[('2025-01-10','19:30',True),('2025-03-07','20:00',True),('2025-12-05','20:00',True),('2025-01-11','19:30',False),('2025-01-12','19:30',False)]
GA=np.arange(-600,241,10); GL=np.arange(-240,1,10); GD=np.arange(-10,131,10)
Apre=[];Late=[];Dep=[];pl=[]
t=lambda v:f'{int(v)//60:02d}:{int(v)%60:02d}'
print('날짜 | 시작 S | 퇴장 시작 X | 물결 차량 | 평소분 | 공연 차량 N | 늦게 들어온 비율 | 도착 25/50/75%(S 기준 분) | 퇴장 25/50/75/90%(X 기준 분)')
for s,S,wk in CLEAN:
    d=doy(s); m=int(s[5:7]); S=hm(S); w=1/f[m]
    X={'2025-01-10':22*60+10,'2025-03-07':22*60+40,'2025-12-05':23*60+40,'2025-01-11':22*60+10,'2025-01-12':22*60+30}[s]; x0=X-10; x1=X+130
    a,b=stays(d,x0,x1); wa=np.full(len(a),w)
    nb=0
    if wk:
        for x in BD[m]:
            a2,b2=stays(x,x0,x1); wm=1/f[int(dstr(x)[5:7])]/len(BD[m])
            a=np.concatenate([a,a2]); b=np.concatenate([b,b2]); wa=np.concatenate([wa,np.full(len(a2),-wm)]); nb+=len(a2)*wm
    N=wa.sum(); late=a>S+30
    cdf=lambda v,wt,g: np.array([wt[v<=x].sum() for x in g])
    A=cdf(a[~late]-S,wa[~late],GA)/wa[~late].sum(); L=cdf(a[late]-X,wa[late],GL)/max(wa[late].sum(),1e-9); Dd=cdf(b-X,wa,GD)/N
    Apre.append(A); Late.append(L); Dep.append(Dd); pl.append(wa[late].sum()/N)
    qq=lambda c,g,p: g[min(int(np.searchsorted(c,p)),len(g)-1)]
    print(f"{s[5:]} | {t(S)} | {t(X%1440)}{'(+1)' if X>=1440 else ''} | {(wa[wa>0]).sum():5.0f} | {nb:4.0f} | {N:5.0f} | {pl[-1]:.2f} | {qq(A,GA,.25)} {qq(A,GA,.5)} {qq(A,GA,.75)} | {qq(Dd,GD,.25)} {qq(Dd,GD,.5)} {qq(Dd,GD,.75)} {qq(Dd,GD,.9)}")
mono=lambda c: np.clip(np.maximum.accumulate(c),0,1)
A=mono(np.mean(Apre,axis=0)); A=A/A[-1]; L=mono(np.mean(Late,axis=0)); L=L/L[-1]; Dp=mono(np.mean(Dep,axis=0)); Dp=Dp/Dp[-1]; p_late=float(np.mean(pl))
np.savez(W+'/shape.npz',GA=GA,A=A,GL=GL,L=L,GD=GD,D=Dp,p_late=p_late)
print('늦게 들어온 차 비율 평균',round(p_late,3))
print('도착 곡선(S 기준 분:누적):',' '.join(f'{g}:{v:.2f}' for g,v in zip(GA,A) if g%30==0 and -360<=g<=30))
print('늦은 도착(X 기준):',' '.join(f'{g}:{v:.2f}' for g,v in zip(GL,L) if g%30==0 and g>=-150))
print('퇴장 곡선(X 기준 분:누적):',' '.join(f'{g}:{v:.2f}' for g,v in zip(GD,Dp)))
