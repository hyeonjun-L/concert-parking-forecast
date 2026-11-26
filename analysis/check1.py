import sys; sys.path.insert(0,'/'.join(__file__.split('/')[:-1]))
from lib import *
D=load(); tin=D['tin']; tout=D['tout']; ids=D['id']; gin=D['gin']
day=tin//1440; mon=month_of(day); dwell=tout-tin; hour=(tin%1440)//60
print('행',len(ids),'고유 ID',len(np.unique(ids)))
# 1) 월 안에서 ID와 시간·체류시간·출입문이 무관한지 (ID 20분위별)
for m in (1,3,5,7):
    k=(mon==m); i=ids[k]; q=np.quantile(i,np.linspace(0,1,11)); 
    print(f'== {m}월: 받은 행 {k.sum()}, ID {i.min()}~{i.max()}')
    for a,b in zip(q[:-1],q[1:]):
        s=k&(ids>=a)&(ids<=b); dw=dwell[s]
        print(f'  ID {int(a):>8}~{int(b):>8}: 행 {s.sum():>6} 평균 날짜(일) {((day[s]-MONTH_START[m-1]).mean()+1):5.1f} 평균 입차시각 {hour[s].mean():5.2f} 체류 중앙값 {np.median(dw):5.0f}분 10분이내 {np.mean((dw>=0)&(dw<=10)):.2f} 본주차장 비율 {np.mean(gin[s]<=2):.2f}')
