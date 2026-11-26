# 원본 페이지(JSON)를 분석용 배열로 바꿔 캐시에 저장한다. 이미 바꾼 페이지는 건너뛴다.
import json,glob,re,os,sys,time
import numpy as np
from datetime import date
from lib import PROJ,W
RAW=os.path.join(PROJ,'raw'); CACHE=os.path.join(W,'cache'); os.makedirs(CACHE,exist_ok=True)
rx=re.compile(r'입구:(.*?), 입차시간:(\d{4})-(\d\d)-(\d\d) (\d\d):(\d\d):(\d\d), 출구:(.*?), 출차시간:(\d{4})-(\d\d)-(\d\d) (\d\d):(\d\d):(\d\d)')
G={'동2문':0,'남2문':1,'북2문':2,'서1문':3,'서2문':4,'남3문':5,'남4문':6}
BASE=date(2025,1,1).toordinal(); dcache={}
def dmin(y,m,d,H,M):
    k=(y,m,d); o=dcache.get(k)
    if o is None: o=dcache[k]=(date(int(y),int(m),int(d)).toordinal()-BASE)*1440
    return o+int(H)*60+int(M)
def gate(s):
    for k,v in G.items():
        if s.startswith(k): return v
    return 7
t0=time.time(); done=0
for f in sorted(glob.glob(RAW+'/inout_p*.json')):
    p=os.path.basename(f)[7:11]; out=f'{CACHE}/p{p}.npy'
    if os.path.exists(out) and os.path.getmtime(out)>=os.path.getmtime(f): continue
    if time.time()-t0>150: print('시간 제한으로 중단, 다시 실행하면 이어서 함'); break
    it=json.load(open(f,encoding='utf-8'))['response']['body']['items']['item']
    a=np.zeros((len(it),6),dtype=np.int32); n=0
    for x in it:
        m=rx.match(x.get('DESCRIPTION') or '')
        if not m: continue
        g=m.groups()
        a[n]=(int(x['LOCAL_ID'].split('-')[1]), dmin(*g[1:6]), dmin(*g[8:13]), gate(g[0]), gate(g[7]), 1 if 'CMB' in g[0] or 'CMB' in g[7] else 0); n+=1
    np.save(out,a[:n]); done+=1
files=sorted(glob.glob(CACHE+'/p*.npy'))
A=np.concatenate([np.load(f) for f in files]) if files else np.zeros((0,6),np.int32)
np.save(os.path.join(W,'all.npy'),A)
print('새로 변환',done,'캐시 페이지',len(files),'행',len(A),'걸린 시간',round(time.time()-t0),'초')
