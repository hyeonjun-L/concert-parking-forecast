# 공통: 자료 불러오기, 공연 차량(공연이 끝난 뒤 두 시간 안에 나간 차) 떼어 내기, 표준 도착·퇴장 곡선
import sys,pickle; sys.path.insert(0,'/'.join(__file__.split('/')[:-1]))
from lib import *
D_=load(); tin=D_['tin']; tout=D_['tout']; gin=D_['gin']
day=tin//1440; mon=month_of(day); dwell=tout-tin
NT={1:188799,2:239516,3:268516,4:291217,5:297275,6:287365,7:297554,8:297000,9:287000}
f={m:(mon==m).sum()/NT[m] for m in NT}; f.update({10:1.0,11:1.0,12:1.0})
main=(gin<=2)&(dwell>=0)&(dwell<=7*1440)
Z=np.load(W+'/daily.npz'); occ=Z['occ10'].reshape(-1); valid=Z['valid']; carry_ok=Z['carry_ok']; ev=events(); EV=json.load(open(W+'/events.json'))
BASE_=np.load(W+'/base.npz'); SH=np.load(W+'/shape.npz')
HOL={'01-01','01-27','01-28','01-29','01-30','03-01','03-03','10-03','10-06','10-07','10-08','10-09'}
GEN=['나훈아','god','DAVICHI','이승환','허용별','검정치마','정승환']
TROT=['김희재','황영웅','박지현','영탁','정동원','미스터트롯','손태진']
OVR={'2025년 이승환 콘서트':2800,'2024-25 aespa':9000,'2025 god CONCERT':15000,'2025 정승환의 안녕':5004,'겨울':0}
def audof(n):
    for k,v in OVR.items():
        if n.startswith(k): return v
    return EV[n]['aud'] if n in EV else 0
def kind(n): return 'G' if any(k in n for k in GEN) else ('T' if any(k in n for k in TROT) else 'Y')
def feat(d):
    s=dstr(d)
    if s not in ev: return None
    best=None
    for h,(names,tot) in ev[s].items():
        ns=[n.strip() for n in names.split(', ') if n.strip()]
        a={k:sum(audof(n) for n in ns if kind(n)==k) for k in 'GTY'}
        if best is None or tot>best[0]: best=(tot,a,ns)
    return dict(tot=best[0],aud=best[1],names=best[2])
def is_we(d): return wd(dstr(d))>=5 or dstr(d)[5:] in HOL
def okday(d): m=int(dstr(d)[5:7]); return valid[d] and (m<=9 or carry_ok[d])
def basedays(months): return [d for m in months for d in range(MONTH_START[m-1],MONTH_START[m]) if okday(d) and dstr(d) not in ev and not is_we(d) and not (m==1 and d>=24)]
BD={1:basedays([1]),2:basedays([2,3]),3:basedays([2,3]),10:basedays([10,11,12]),11:basedays([10,11,12]),12:basedays([10,11,12])}
def Bcurve(d):
    m=int(dstr(d)[5:7])
    if is_we(d): return BASE_['Bwe']
    return BASE_['Bjan'] if m==1 else (BASE_['Bwd_late'] if m>=10 else BASE_['Bwd'])
T0,T1=360,1560   # 06:00 ~ 다음 날 02:00 (분)
TG=np.arange(T0,T1+1,10)
def series(d): return occ[d*144+TG//10]
def findX(d,lo=13*60,hi=1500):
    c=series(d); B=Bcurve(d); k0=(lo-T0)//10
    P=k0+int(np.argmax(c[k0:(22*60-T0)//10]))
    best=None
    for k in range(P,(hi-T0)//10):
        t=TG[k]; dr=(c[k]-c[k+6])-(B[(t//10)%144]-B[((t+60)//10)%144])
        if best is None or dr>best[0]: best=(dr,t)
    return TG[P],best[1]
def stays(d,x0,x1):
    k=main&(tout>=d*1440+x0)&(tout<d*1440+x1)&(dwell>=30)&(tin>=d*1440+T0)
    return tin[k]-d*1440, tout[k]-d*1440
def curve(a,b,w):
    # 들어온 시각 a, 나간 시각 b(분)인 차들이 10분 격자에서 몇 대 안에 있는지
    diff=np.zeros(T1+12-T0+1)
    np.add.at(diff,np.clip(a-T0,0,len(diff)-1),w); np.add.at(diff,np.clip(b-T0,0,len(diff)-1),-w)
    return np.cumsum(diff)[TG-T0]
def wave(d,X,net_bg=False):
    m=int(dstr(d)[5:7]); x0,x1=X-10,X+130; a,b=stays(d,x0,x1); w=np.full(len(a),1/f[m]); nb=0.0
    if net_bg and not is_we(d):
        for x in BD[m]:
            a2,b2=stays(x,x0,x1); wm=1/f[int(dstr(x)[5:7])]/len(BD[m])
            a=np.concatenate([a,a2]); b=np.concatenate([b,b2]); w=np.concatenate([w,np.full(len(a2),-wm)]); nb+=len(a2)*wm
    pos=w>0; pre=a[pos][a[pos]<=X-100]
    q=float(np.quantile(pre,0.5)) if len(pre) else float('nan')
    return dict(n=float(w[pos].sum()),bg=nb,N=float(w.sum()),curve=curve(a,b,w),q50=q)
GA,A_,GL,L_,GD,D__,PL=SH['GA'],SH['A'],SH['GL'],SH['L'],SH['GD'],SH['D'],float(SH['p_late'])
MED_A=float(GA[np.searchsorted(A_,0.5)])
def g(S,X,t=TG,p=PL):
    A=np.interp(t-S,GA,A_,left=0,right=1); A=np.where(t-S<GA[0],A_[0]*np.clip((t-T0)/max(S+GA[0]-T0,1),0,1),A)
    L=np.interp(t-X,GL,L_,left=0,right=1); Dd=np.interp(t-X,GD,D__,left=0,right=1)
    return (1-p)*A+p*L-Dd
hm=lambda s:int(s[:2])*60+int(s[3:])
tt=lambda v:f'{int(v)//60%24:02d}:{int(v)%60:02d}'+('+' if v>=1440 else '')
