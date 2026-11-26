import sys,csv,pickle,hashlib,datetime; sys.path.insert(0,'/'.join(__file__.split('/')[:-1]))
from core import *
WE=np.load(W+'/we.npz'); BT=np.load(W+'/bt.npz'); R2=pickle.load(open(W+'/ref2.pkl','rb'))
keep=lambda L:[i for i,x in enumerate(L) if not x['s'].startswith('01-')]     # 1월은 평일·주말 모두 수준이 낮아 바탕 계산에서 뺀다
kS,kU=keep(R2['sat']),keep(R2['sun'])
BASE={'fri':BASE_['Bwd_late'][(TG//10)%144],'sat':np.mean(WE['B0S'][kS],axis=0),'sun':np.mean(WE['B0U'][kU],axis=0)}
def smooth(v,k=5): return np.convolve(np.pad(v,(k//2,k//2),mode='edge'),np.ones(k)/k,mode='valid')
SIG={'fri':smooth(np.sqrt(np.mean(BT['EW']**2,axis=0))),'sat':smooth(np.sqrt(np.mean(WE['ES']**2,axis=0))),'sun':smooth(np.sqrt(np.mean(WE['EU']**2,axis=0)))}
# 공연: (이름, 시작, 퇴장 시작 = 시작+공연 시간+10분, 공연 차량 가운데·낮은·높은 값)
import os
VER=os.environ.get('FC_VER','v1')
# 판별 공연 차량 수. v2: KOPIS 판매 수로 관객 수를 맞춘 뒤 100명당 14대(나훈아 15.2, god 13.4)로 올림
PARAM={'v1':(dict(mid=1200,lo=850,hi=1500),dict(mid=300,lo=150,hi=420)),'v2':(dict(mid=1400,lo=1050,hi=1650),dict(mid=280,lo=150,hi=400))}
YP,DD=PARAM[VER]
DAYS=[('2026-11-27','fri',[('조용필&위대한탄생','19:00','21:20',YP),('다이나믹 듀오','20:00','22:40',DD)]),
      ('2026-11-28','sat',[('조용필&위대한탄생','18:00','20:20',YP),('다이나믹 듀오','18:00','20:40',DD)]),
      ('2026-11-29','sun',[('조용필&위대한탄생','17:00','19:20',YP),('다이나믹 듀오','17:00','19:40',DD)])]
# 실시간 값 환산: 행사 없는 평일(11/25 밤~11/26)의 실시간 값과 2025년 평일 기준선을 맞춘다
rt={}
for r in csv.DictReader(open(PROJ+'/realtime/parking.csv',encoding='utf-8')):
    if r['ok']=='1' and r['parking_sum']!='': rt[r['slot_kst']]=int(r['parking_sum'])
import os
UNTIL=os.environ.get('RT_UNTIL','9999')   # 예: RT_UNTIL=2026-11-26T11:40 (v1을 만들 때 쓴 마지막 실시간 표본)
agg={}
for k,v in rt.items():
    if k[:10] in ('2026-11-25','2026-11-26') and k[:16]<=UNTIL: agg.setdefault((k[:10],(int(k[11:13])*60+int(k[14:16]))//10),[]).append(v)
x=np.array([BASE_['Bwd_late'][b] for (d,b) in agg]); y=np.array([np.mean(v) for v in agg.values()])
Am=np.vstack([np.ones_like(x),x]).T; (ra,rb),_,_,_=np.linalg.lstsq(Am,y,rcond=None); rsd=float(np.std(y-Am@np.array([ra,rb])))
res=dict(rt=dict(a=float(ra),b=float(rb),sd=rsd,n=int(len(x)),last=max(k for k in rt if k[:10] in ('2026-11-25','2026-11-26') and k[:16]<=UNTIL)),days=[])
ix=lambda t:(hm(t)-T0)//10
for date,key,evs in DAYS:
    B=BASE[key]; E=np.zeros_like(B); var=SIG[key]**2; parts=[]
    for nm,S,X,N in evs:
        gg=g(hm(S),hm(X)); E=E+N['mid']*gg; var=var+((N['hi']-N['lo'])/2/1.2816*gg)**2; parts.append(N['mid']*gg)
    C=B+E; sd=np.sqrt(var); lo=C-1.2816*sd; hi=C+1.2816*sd
    a,b=ix('12:00'),ix('23:50')+1; p=a+int(np.argmax(C[a:b]))
    above=[tt(TG[i]) for i in range(a,b) if C[i]>=2000]
    Xm=hm(evs[0][2]); kx=(Xm-T0)//10
    res['days'].append(dict(date=date,key=key,t=TG.tolist(),base=B.tolist(),event=E.tolist(),mid=C.tolist(),lo=lo.tolist(),hi=hi.tolist(),parts=[q.tolist() for q in parts],
        peak=dict(time=tt(TG[p]),mid=float(C[p]),lo=float(lo[p]),hi=float(hi[p])),above2000=(above[0],above[-1]) if above else None,
        exit=dict(start=evs[0][2],at0=float(C[kx]),at30=float(C[kx+3]),at60=float(C[kx+6]),at90=float(C[kx+9]))))
    print(f"\n== {date} ({'금토일'[['fri','sat','sun'].index(key)]})  최대 {C[p]:.0f}대 @{tt(TG[p])}  [80% 범위 {lo[p]:.0f}~{hi[p]:.0f}]  2,000대 이상: {(above[0]+'~'+above[-1]) if above else '없음'}")
    print('   퇴장: 시작 %s %.0f대 → 30분 뒤 %.0f → 60분 뒤 %.0f → 90분 뒤 %.0f'%(evs[0][2],C[kx],C[kx+3],C[kx+6],C[kx+9]))
    for h in range(0):
        for mm in ((0,30) if 15<=h<=22 else (0,)):
            i=(h*60+mm-T0)//10
            print(f'   {h%24:02d}:{mm:02d}{"+" if h>=24 else " "} {B[i]:5.0f} {E[i]:6.0f} {C[i]:7.0f}  [{lo[i]:5.0f}~{hi[i]:5.0f}]  {ra+rb*C[i]:6.0f} ({(ra+rb*C[i])/2200*100:3.0f}%)')
print('\n실시간 환산: 실시간 ≈ %.0f + %.3f × 기록 기준 주차대수 (표본 %d, 잔차 표준편차 %.0f, 마지막 표본 %s)'%(ra,rb,len(x),rsd,max(rt)))
print('바탕에 쓴 날: 금=10~12월 행사 없는 평일 %d일, 토=%s, 일=%s'%(len(BD[10]),[R2['sat'][i]['s'] for i in kS],[R2['sun'][i]['s'] for i in kU]))
res.update(ver=VER,YP=YP,DD=DD)
pickle.dump(res,open(W+'/fc.pkl','wb'))
