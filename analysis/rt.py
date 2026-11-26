import sys,csv; sys.path.insert(0,'/'.join(__file__.split('/')[:-1]))
from lib import *
B=np.load(W+'/base.npz'); Bl=B['Bwd_late']; lo=B['wd_lo']; hi=B['wd_hi']
rows={}
for r in csv.DictReader(open(PROJ+'/realtime/parking.csv',encoding='utf-8')):
    if r['ok']=='1' and r['parking_sum']!='': rows[r['slot_kst']]=int(r['parking_sum'])
ks=sorted(rows); print('실시간 표본',len(ks),ks[0],'~',ks[-1])
# 10분 단위로 평균
agg={}
for k in ks:
    d=k[:10]; m=int(k[11:13])*60+int(k[14:16]); agg.setdefault((d,m//10),[]).append(rows[k])
pts=[(d,b,np.mean(v)) for (d,b),v in sorted(agg.items())]
print('시각 | 실시간 | 2025 평일 기준(10~12월) | 차이')
for d,b,v in pts:
    if b%3==0: print(f'{d[5:]} {b//6:02d}:{b%6*10:02d} | {v:5.0f} | {Bl[b]:5.0f} | {v-Bl[b]:5.0f}')
x=np.array([Bl[b] for d,b,v in pts]); y=np.array([v for d,b,v in pts])
A=np.vstack([np.ones_like(x),x]).T; coef,res,_,_=np.linalg.lstsq(A,y,rcond=None)
pred=A@coef; print('맞춤: 실시간 ≈ %.0f + %.3f × 기준  (표본 %d, 잔차 표준편차 %.0f, 최대 잔차 %.0f)'%(coef[0],coef[1],len(x),np.std(y-pred),np.abs(y-pred).max()))
print('기울기 1로 고정했을 때 차이의 중앙값 %.0f, 10~90%% %.0f~%.0f'%(np.median(y-x),np.quantile(y-x,.1),np.quantile(y-x,.9)))
