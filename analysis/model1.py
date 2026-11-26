import sys; sys.path.insert(0,'/'.join(__file__.split('/')[:-1]))
from lib import *
Z=np.load(W+'/daily.npz'); occ=Z['occ10']; valid=Z['valid']; carry_ok=Z['carry_ok']
ev=events(); EV=json.load(open(W+'/events.json'))
HOL={'01-01','01-27','01-28','01-29','01-30','03-01','03-03','05-01','05-05','05-06','06-03','06-06','08-15','10-03','10-06','10-07','10-08','10-09','12-25'}
ADULT=['나훈아','김희재','황영웅','박지현','영탁','정동원','미스터트롯','손태진','이승환','god','쎄시봉','신승훈','이문세','임영웅','이승철','김동률','박창근','윤종신','허용별','DAVICHI']
OVR={'2025년 이승환 콘서트':2800,'2024-25 aespa':9000,'2025 god CONCERT':15000,'2025 정승환의 안녕':5004,'겨울':0}
def audof(n):
    for k,v in OVR.items():
        if n.startswith(k): return v
    return EV[n]['aud'] if n in EV else 0
def isadult(n): return any(k in n for k in ADULT)
def feat(d):
    s=dstr(d)
    if s not in ev: return None
    best=None
    for h,(names,tot) in ev[s].items():
        ns=[n.strip() for n in names.split(', ') if n.strip()]
        a=sum(audof(n) for n in ns if isadult(n)); y=sum(audof(n) for n in ns if not isadult(n))
        if best is None or tot>best[0]: best=(tot,a,y,ns)
    hs=sorted(ev[s]); return dict(tot=best[0],A=best[1],Y=best[2],names=best[3],h0=hs[0],h1=hs[-1])
def ok(d,m): return valid[d] and (m<=9 or carry_ok[d])
def days(months): return [(d,m) for m in months for d in range(MONTH_START[m-1],MONTH_START[m]) if ok(d,m)]
def is_we(d): return wd(dstr(d))>=5 or dstr(d)[5:] in HOL
wdl=[d for d,m in days([2,3,10,11,12]) if not is_we(d) and feat(d) is None]
wdl_late=[d for d,m in days([10,11,12]) if not is_we(d) and feat(d) is None]
jan=[d for d,m in days([1]) if not is_we(d) and feat(d) is None and d<24]
Bwd=np.median(occ[wdl],axis=0); Bwd_late=np.median(occ[wdl_late],axis=0); Bjan=np.median(occ[jan],axis=0)
wel=[d for d,m in days([2,3,10,12]) if is_we(d) and dstr(d)[5:] not in ('10-05',)]
WE=occ[wel]; q=lambda p: np.quantile(WE,p,axis=0)
Bwe=q(0.2)
np.savez(W+'/base.npz',Bwd=Bwd,Bwd_late=Bwd_late,Bjan=Bjan,Bwe=Bwe,we10=q(0.1),we25=q(0.25),we50=q(0.5),wd_lo=np.quantile(occ[wdl],0.1,axis=0),wd_hi=np.quantile(occ[wdl],0.9,axis=0))
H=[6,8,10,11,12,13,14,15,16,17,18,19,20,21,22,23]
pr=lambda v:' '.join(f'{v[h*6]:5.0f}' for h in H)
print('시각              ',' '.join(f'{h:>4}시' for h in H))
print(f'평일 기준({len(wdl)}일)   ',pr(Bwd)); print(f'평일 10~12월({len(wdl_late)}일)',pr(Bwd_late)); print(f'평일 1월({len(jan)}일)     ',pr(Bjan))
print(f'주말 {len(wel)}일 10%     ',pr(q(0.1))); print('주말 20%(바닥선)   ',pr(Bwe)); print('주말 중앙값        ',pr(q(0.5))); print('주말 90%           ',pr(q(0.9)))
def analyze(d,B):
    c=occ[d]; exc=c-B
    k0=13*6; P=k0+int(np.argmax(c[k0:22*6])); 
    # 퇴장 물결: 평소보다 60분 동안 가장 많이 줄어든 구간의 시작
    best=None
    for k in range(P,23*6):
        dr=(c[k]-c[min(k+6,143)])-(B[k]-B[min(k+6,143)])
        if best is None or dr>best[0]: best=(dr,k)
    X=best[1]; k9=min(X+9,143)
    N=c[X]-B[X]; D=(c[X]-c[k9])-(B[X]-B[k9])
    return P,X,N,D,exc[P]
t=lambda k:f'{k//6:02d}:{k%6*10:02d}'
print('\n날짜 요일 | 관객 합(중장년/그 외) | 최대 @시각 | 최대 때 초과분 | 퇴장 시작 | 퇴장 직전 초과분 N | 90분 퇴장 초과 D | N/관객 D/관객 | 공연')
rows=[]
for d,m in days([1,2,3,10,12]):
    f=feat(d)
    if f is None: continue
    s=dstr(d); we=is_we(d)
    B=Bwe if we else (Bjan if m==1 else (Bwd_late if m>=10 else Bwd))
    P,X,N,D,eP=analyze(d,B); tot=f['A']+f['Y']
    rows.append((s,we,f,P,X,N,D,eP))
    print(f"{s[5:]} {WD[wd(s)]}{'휴' if s[5:] in HOL else ' '} | {tot:>6} ({f['A']:>5}/{f['Y']:>5}) | {occ[d][P]:5.0f} @{t(P)} | {eP:5.0f} | {t(X)} | {N:5.0f} | {D:5.0f} | {N/max(tot,1):.3f} {D/max(tot,1):.3f} | "+' / '.join(n[:10] for n in f['names']))
import pickle; pickle.dump(rows,open(W+'/rows.pkl','wb'))
