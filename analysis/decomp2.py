import sys,pickle; sys.path.insert(0,'/'.join(__file__.split('/')[:-1]))
from core import *
Y='2025-'
SAT=['01-18','01-25','02-08','02-15','03-01','03-08','03-15','03-22','03-29','10-04','12-06']
SUN=['01-19','01-26','02-09','02-16','03-02','03-09','03-16','03-30','12-07']
BGREF=['02-22','02-23']
def bgcurve(X):
    cs=[];ns=[]
    for s in BGREF:
        d=doy(Y+s); a,b=stays(d,X-10,X+130); w=np.full(len(a),1/f[int(s[:2])]); cs.append(curve(a,b,w)); ns.append(w.sum())
    return np.mean(cs,axis=0),float(np.mean(ns))
def prep(lst):
    out=[]
    for s in lst:
        d=doy(Y+s); P,X=findX(d); w=wave(d,X,False); bc,bn=bgcurve(X)
        S=min(w['q50']-MED_A, X-110)
        out.append(dict(s=s,d=d,P=P,X=X,S=S,n=w['n'],bg=bn,N=w['n']-bn,c=series(d),B0=series(d)-w['curve']+bc,ft=feat(d)))
    return out
sat=prep(SAT); sun=prep(SUN)
H=[8,10,12,14,15,16,17,18,19,20,21,22,23]; ix=lambda h:(h*60-T0)//10
pr=lambda v:' '.join(f'{v[ix(h)]:5.0f}' for h in H)
print('저녁 물결을 뺀 주말 바탕(B0)  ',' '.join(f'{h:>4}시' for h in H))
for nm,L in (('토',sat),('일',sun)):
    for x in L: print(f"  {x['s']} {nm}                 ",pr(x['B0']))
    M=np.array([x['B0'] for x in L]); print(f'{nm} 중앙값({len(L)}일)            ',pr(np.median(M,axis=0)))
    print(f'{nm} 25%~75%                 ',pr(np.quantile(M,.25,axis=0))); print('                            ',pr(np.quantile(M,.75,axis=0)))
print('\n날짜 | 관객 일반/트로트/그 외 | X | 물결 n | 평소분 | 공연 차량 N | N/관객 | 실제 최대@시각 | 재현 최대@시각 (오차) | X-10분 수준 오차 | 12~24시 RMSE')
def backtest(L):
    M=np.array([x['B0'] for x in L]); E=[]; pe=[]
    for i,x in enumerate(L):
        B=np.median(np.delete(M,i,axis=0),axis=0); pred=B+x['N']*g(x['S'],x['X'])
        a,b=ix(13),ix(23)+1; pa=a+int(np.argmax(x['c'][a:b])); pp=a+int(np.argmax(pred[a:b])); e=pred-x['c']; E.append(e); pe.append(pred[pp]-x['c'][pa])
        kx=int((x['X']-10-T0)//10); au=x['ft']['aud']; tot=sum(au.values())
        print(f"{x['s']} | {au['G']:>5}/{au['T']:>5}/{au['Y']:>5} | {tt(x['X'])} | {x['n']:5.0f} | {x['bg']:4.0f} | {x['N']:5.0f} | {x['N']/tot:.3f} | {x['c'][pa]:5.0f}@{tt(TG[pa])} | {pred[pp]:5.0f}@{tt(TG[pp])} ({pe[-1]:+5.0f}) | {e[kx]:+5.0f} | {np.sqrt(np.mean(e[ix(12):ix(24)]**2)):4.0f}")
    return np.array(E),np.array(pe)
ES,ps=backtest(sat); EU,pu=backtest(sun)
sd=lambda E:np.sqrt(np.mean(E**2,axis=0))
print('\n시각별 재현 오차(RMSE)       ',' '.join(f'{h:>4}시' for h in H)); print('토                          ',pr(sd(ES))); print('일                          ',pr(sd(EU)))
print(f'최대 주차대수 오차: 토 평균 {ps.mean():+.0f} 표준편차 {ps.std():.0f} / 일 평균 {pu.mean():+.0f} 표준편차 {pu.std():.0f}')
np.savez(W+'/we.npz',B0S=np.array([x['B0'] for x in sat]),B0U=np.array([x['B0'] for x in sun]),ES=ES,EU=EU)
pickle.dump(dict(sat=[{k:v for k,v in x.items() if k not in('c','B0')} for x in sat],sun=[{k:v for k,v in x.items() if k not in('c','B0')} for x in sun]),open(W+'/ref2.pkl','wb'))
