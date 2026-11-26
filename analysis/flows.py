import sys,pickle; sys.path.insert(0,'/'.join(__file__.split('/')[:-1]))
from lib import *
D_=load(); tin=D_['tin']; tout=D_['tout']; gin=D_['gin']
day=tin//1440; mon=month_of(day); dwell=tout-tin
NT={1:188799,2:239516,3:268516,4:291217,5:297275,6:287365,7:297554,8:297000,9:287000}
f={m:(mon==m).sum()/NT[m] for m in NT}; f.update({10:1.0,11:1.0,12:1.0})
main=(gin<=2)&(dwell>=0)&(dwell<=7*1440)
rows=pickle.load(open(W+'/rows.pkl','rb'))
Z=np.load(W+'/daily.npz'); valid=Z['valid']; carry_ok=Z['carry_ok']; ev=events()
HOL={'01-01','01-27','01-28','01-29','01-30','03-01','03-03','10-03','10-06','10-07','10-08','10-09'}
def basedays(months,we):
    out=[]
    for m in months:
        for d in range(MONTH_START[m-1],MONTH_START[m]):
            s=dstr(d); isw=wd(s)>=5 or s[5:] in HOL
            if valid[d] and (m<=9 or carry_ok[d]) and s not in ev and isw==we: out.append(d)
    return out
BW=basedays([2,3,10,11,12],False); BJ=[d for d in basedays([1],False) if d<24]
def wave(d,x0,x1,scale=True):
    # d일에 [x0,x1) (그날 0시 기준 분) 사이에 나간 본 주차장 차량 중, 30분 이상 머문 차
    k=main&(tout>=d*1440+x0)&(tout<d*1440+x1)&(dwell>=30)&(tin>=d*1440)
    m=month_of(np.array([d]))[0]; w=1/f[m] if scale else 1
    return (tin[k]-d*1440),(tout[k]-d*1440),w
q=lambda a,p:np.quantile(a,p) if len(a) else float('nan')
t=lambda v:'--:--' if v!=v else f'{int(v)//60:02d}:{int(v)%60:02d}'
print('날짜 요일 | 퇴장 시작 X | 물결 차량(환산) | 같은 시간대 평소 | 입차 시각 5% 25% 50% 75% 90% 95% | 머문 시간 중앙 | 출차 X+ 25% 50% 75% 90%(분)')
res={}
for s,we,ft,P,X,N,Dd,eP in rows:
    d=doy(s); m=int(s[5:7]); x0=X*10-10; x1=X*10+80
    a,b,w=wave(d,x0,x1); n=len(a)*w
    bd=BJ if (m==1 and not we) else BW
    nb=np.mean([len(wave(x,x0,x1)[0])*wave(x,x0,x1)[2] for x in bd])
    res[s]=dict(X=X*10,n=n,nb=nb,ent=[float(q(a,p)) for p in (.05,.25,.5,.75,.9,.95)])
    if ft['A']+ft['Y']<5000 and not s.endswith(('01-10','03-28')): continue
    print(f"{s[5:]} {WD[wd(s)]} | {t(X*10)} | {n:5.0f} | {nb:4.0f} | "+' '.join(t(q(a,p)) for p in (.05,.25,.5,.75,.9,.95))+f" | {q(b-a,.5):4.0f}분 | "+' '.join(f'{q(b,p)-X*10:4.0f}' for p in (.25,.5,.75,.9)))
pickle.dump(res,open(W+'/flows.pkl','wb'))
