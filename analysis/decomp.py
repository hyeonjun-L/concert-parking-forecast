import sys; sys.path.insert(0,'/'.join(__file__.split('/')[:-1]))
from core import *
Y='2025-'
SAT=['01-18','01-25','02-01','02-08','02-15','02-22','03-01','03-08','03-15','03-22','03-29','10-04','12-06']
SUN=['01-19','01-26','02-02','02-09','02-16','02-23','03-02','03-09','03-16','03-23','03-30','12-07']
WKD=['01-10','01-17','02-07','02-14','02-21','03-06','03-07','03-21','03-28','12-05']
def prep(lst,net):
    out=[]
    for s in lst:
        d=doy(Y+s); P,X=findX(d); w=wave(d,X,net); ft=feat(d)
        S=min(w['q50']-MED_A, X-110) if w['q50']==w['q50'] else X-150
        out.append(dict(s=s,d=d,P=P,X=X,S=S,n=w['n'],bg=w['bg'],N=w['N'],wc=w['curve'],c=series(d),ft=ft))
    return out
sat=prep(SAT,False); sun=prep(SUN,False); wk=prep(WKD,True)
H=[10,12,14,15,16,17,18,19,20,21,22,23]; ix=lambda h:(h*60-T0)//10
def resid(L):
    R=np.array([x['c']-x['wc'] for x in L]); return R
RS=resid(sat); RU=resid(sun)
pr=lambda v:' '.join(f'{v[ix(h)]:5.0f}' for h in H)
print('시각                 ',' '.join(f'{h:>4}시' for h in H))
for nm,R in (('토',RS),('일',RU)):
    print(f'{nm} 나머지 중앙({len(R)}일)',pr(np.median(R,axis=0))); print(f'{nm} 나머지 25%      ',pr(np.quantile(R,.25,axis=0))); print(f'{nm} 나머지 75%      ',pr(np.quantile(R,.75,axis=0)))
np.savez(W+'/resid.npz',RS=RS,RU=RU,TG=TG)
# 주말 물결 차량 ~ 관객 종류별 회귀
L=sat+sun
Xm=np.array([[1,x['ft']['aud']['G'],x['ft']['aud']['T'],x['ft']['aud']['Y']] for x in L],float); y=np.array([x['n'] for x in L])
co,_,_,_=np.linalg.lstsq(Xm,y,rcond=None); fit=Xm@co
print('\n주말 물결 차량 = %.0f + %.3f×일반 성인 관객 + %.3f×트로트 팬덤 관객 + %.3f×그 외 관객  (날 %d, 잔차 표준편차 %.0f)'%(co[0],co[1],co[2],co[3],len(y),np.std(y-fit)))
print('날짜 | 관객 일반/트로트/그 외 | 최대@시각 | S(추정) X | 물결 차량 n (회귀값) | 재현: 최대 예측@시각 (오차) | 12~24시 RMSE')
def backtest(L,R,weekend=True):
    errs=[]; res=[]
    for i,x in enumerate(L):
        if weekend:
            Rl=np.median(np.delete(R,i,axis=0),axis=0); pred=Rl+x['n']*g(x['S'],x['X'])
        else:
            B=Bcurve(x['d']); pred=B[(TG//10)%144]+x['N']*g(x['S'],x['X'])
        a,b=ix(13),ix(23)+1; pa=a+int(np.argmax(x['c'][a:b])); pp=a+int(np.argmax(pred[a:b]))
        e=pred-x['c']; rm=float(np.sqrt(np.mean(e[ix(12):ix(24)]**2)))
        errs.append(e); res.append((x['c'][pa],pred[pp]))
        au=x['ft']['aud']; nn=x['n'] if weekend else x['N']
        fv=(' (%4.0f)'%(Xm[[k for k,z in enumerate(sat+sun) if z is x][0]]@co)) if weekend else ''
        print(f"{x['s']} {WD[wd(Y+x['s'])]} | {au['G']:>5}/{au['T']:>5}/{au['Y']:>5} | {x['c'][pa]:5.0f}@{tt(TG[pa])} | {tt(x['S'])} {tt(x['X'])} | {nn:5.0f}{fv} | {pred[pp]:5.0f}@{tt(TG[pp])} ({pred[pp]-x['c'][pa]:+5.0f}) | {rm:4.0f}")
    E=np.array(errs); return E,res
ES,_=backtest(sat,RS); EU,_=backtest(sun,RU)
print('--- 평일 저녁 공연일 (기준선 + 공연 차량)')
EW,_=backtest(wk,None,False)
np.savez(W+'/bt.npz',ES=ES,EU=EU,EW=EW)
sd=lambda E:np.sqrt(np.mean(E**2,axis=0))
print('\n시각별 재현 오차(RMSE)  ',' '.join(f'{h:>4}시' for h in H))
print('토                     ',pr(sd(ES))); print('일                     ',pr(sd(EU))); print('평일 저녁 공연         ',pr(sd(EW)))
pk=lambda E,L:[float(np.max((E+np.array([x['c'] for x in L]))[i][ix(13):ix(23)+1])-np.max(L[i]['c'][ix(13):ix(23)+1])) for i in range(len(L))]
for nm,E,L_ in (('토',ES,sat),('일',EU,sun),('평일',EW,wk)):
    p=np.array(pk(E,L_)); print(f'{nm}: 최대 주차대수 오차 평균 {p.mean():+.0f}, 표준편차 {p.std():.0f}, 최대 {np.abs(p).max():.0f}')
import pickle
pickle.dump(dict(sat=[{k:v for k,v in x.items() if k not in('wc','c')} for x in sat],sun=[{k:v for k,v in x.items() if k not in('wc','c')} for x in sun],wk=[{k:v for k,v in x.items() if k not in('wc','c')} for x in wk],co=co),open(W+'/ref.pkl','wb'))
