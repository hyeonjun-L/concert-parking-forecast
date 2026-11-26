import numpy as np, os, json, re, collections
from datetime import date, timedelta
# PROJ: 프로젝트 폴더(이 파일의 상위 폴더). W: 중간 결과를 두는 곳(기본 raw/_work, raw/는 .gitignore에 있음)
_HERE=os.path.dirname(os.path.abspath(__file__))
PROJ=os.environ.get('PF_PROJ') or os.path.dirname(_HERE)
W=os.environ.get('PF_WORK') or os.path.join(PROJ,'raw','_work')
os.makedirs(W,exist_ok=True)
BASE=date(2025,1,1)
def load():
    A=np.load(W+'/all.npy'); return {'id':A[:,0],'tin':A[:,1],'tout':A[:,2],'gin':A[:,3],'gout':A[:,4],'cmb':A[:,5]}
def dstr(doy): return (BASE+timedelta(days=int(doy))).isoformat()
def doy(s): y,m,d=map(int,s.split('-')); return (date(y,m,d)-BASE).days
MONTH_START=[(date(2025,m,1)-BASE).days for m in range(1,13)]+[365]
def month_of(day): return np.searchsorted(np.array(MONTH_START),day,side='right')   # 1..12 (13 = 2026)
def events():
    L=json.load(open(PROJ+'/link_all.json',encoding='utf-8'))['response']['body']['items']['item']
    ev=collections.defaultdict(dict)
    for x in L:
        t=(x.get('TITLE') or '').replace('\n','')
        m=re.match(r'공연명:(.*),공연관람객수:(\d+)',t)
        if m and m.group(1).strip(): ev[x['ISSUED_DATE'][:10]][int(x['ISSUED_DATE'][11:13])]=(m.group(1).strip(),int(m.group(2)))
    return ev
WD='월화수목금토일'
def wd(s): y,m,d=map(int,s.split('-')); return date(y,m,d).weekday()
