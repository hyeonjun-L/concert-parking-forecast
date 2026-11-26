import sys; sys.path.insert(0,'/'.join(__file__.split('/')[:-1]))
from lib import *
D=load(); tin=D['tin']; tout=D['tout']; ids=D['id']; gin=D['gin']; gout=D['gout']
day=tin//1440; mon=month_of(day); dwell=tout-tin
# 월별 받은 비율 (ID 경계로 계산; 5·6월은 일평균이 같다고 가정, 8·9월은 다른 달 일평균 9.9천 건 가정)
NTOT={1:188799,2:239516,3:268516,4:291217,5:297275,6:287365,7:297554,8:297000,9:287000}
f={m:(mon==m).sum()/NTOT[m] for m in NTOT}; f.update({10:1.0,11:1.0,12:1.0})
print('받은 비율:',{m:round(v,3) for m,v in f.items()})
main=(gin<=2)&(dwell>=0)&(dwell<=7*1440)
w=np.array([1/f[m] if m in f else 0 for m in range(14)])[mon]
T=366*1440+8*1440
diff=np.zeros(T+1)
np.add.at(diff,tin[main],w[main]); np.add.at(diff,np.minimum(tout[main],T),-w[main])
occ=np.cumsum(diff)[:366*1440]
occ10=occ.reshape(366,1440)[:,::10]          # 날짜 x 10분
# 날짜별 완전성: 1~9월은 표본(균등), 10~12월은 그날 ID 범위를 다 받았는지
valid=np.zeros(366,bool); nrow=np.bincount(day,minlength=366)
for d in range(366):
    m=month_of(np.array([d]))[0]
    if m<=9: valid[d]=nrow[d]>0
    elif m<=12 and nrow[d]>3000:
        i=ids[day==d]; valid[d]=(len(i)/(i.max()-i.min()+1))>0.995
# 10~12월은 전날이 불완전하면 넘어온 차가 빠지므로 표시
carry_ok=np.array([valid[d-1] if d>0 else True for d in range(366)])
np.savez(W+'/daily.npz',occ10=occ10,valid=valid,carry_ok=carry_ok,nrow=nrow)
ev=events()
def aud(d): 
    s=dstr(d); return max((a for _,a in ev[s].values()),default=0) if s in ev else 0
print('== 공연 없는 평일의 최대 주차대수(환산), 월별 중앙값 [최소~최대] / 날짜 수 / 최대 시각 중앙값')
for m in range(1,13):
    ds=[d for d in range(MONTH_START[m-1],MONTH_START[m]) if valid[d] and aud(d)==0 and wd(dstr(d))<5 and (m<=9 or carry_ok[d])]
    if not ds: print(m,'없음'); continue
    pk=[occ10[d].max() for d in ds]; tt=[occ10[d].argmax()*10 for d in ds]
    print(f'{m:>2}월: {np.median(pk):6.0f} [{min(pk):.0f}~{max(pk):.0f}] / {len(ds)}일 / {int(np.median(tt))//60:02d}:{int(np.median(tt))%60:02d}')
print('== 공연 없는 주말·공휴일성 날(토·일)의 최대 주차대수')
for m in range(1,13):
    ds=[d for d in range(MONTH_START[m-1],MONTH_START[m]) if valid[d] and aud(d)==0 and wd(dstr(d))>=5 and (m<=9 or carry_ok[d])]
    if ds: print(m,'월',[(dstr(d)[5:],WD[wd(dstr(d))],int(occ10[d].max()),f'{occ10[d].argmax()*10//60:02d}:{occ10[d].argmax()*10%60:02d}') for d in ds])
print('유효한 날 수(월별):',{m:int(valid[MONTH_START[m-1]:MONTH_START[m]].sum()) for m in range(1,13)})
print('10~12월 유효한 날:',[dstr(d)[5:] for d in range(MONTH_START[9],365) if valid[d]])
