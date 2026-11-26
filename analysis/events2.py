import sys; sys.path.insert(0,'/'.join(__file__.split('/')[:-1]))
from lib import *
L=json.load(open(PROJ+'/link_all.json',encoding='utf-8'))['response']['body']['items']['item']
rows=[]
for x in L:
    t=(x.get('TITLE') or '').replace('\n','')
    m=re.match(r'공연명:(.*),공연관람객수:(\d+)',t)
    if m and m.group(1).strip():
        rows.append((x['ISSUED_DATE'][:10],int(x['ISSUED_DATE'][11:13]),[n.strip() for n in m.group(1).split(', ') if n.strip()],int(m.group(2))))
names=sorted({n for r in rows for n in r[2]}); ix={n:i for i,n in enumerate(names)}
A=np.zeros((len(rows),len(names))); b=np.zeros(len(rows))
for i,(d,h,ns,a) in enumerate(rows):
    for n in ns: A[i,ix[n]]+=1
    b[i]=a
x,res,rk,sv=np.linalg.lstsq(A,b,rcond=None)
err=A@x-b
print('행',len(rows),'공연',len(names),'계수',rk,'잔차 최대',round(float(np.abs(err).max()),1),'잔차>50인 행',int((np.abs(err)>50).sum()))
info={}
for d,h,ns,a in rows:
    for n in ns:
        e=info.setdefault(n,{'days':{}}); e['days'].setdefault(d,[]).append(h)
out={}
for n in names:
    ds=sorted(info[n]['days']); hrs=[(min(v),max(v)) for v in info[n]['days'].values()]
    out[n]={'aud':round(float(x[ix[n]])),'days':{d:[min(v),max(v)] for d,v in info[n]['days'].items()}}
    print(f"{ix[n]:>2} {round(float(x[ix[n]])):>6}명 {ds[0][5:]}~{ds[-1][5:]} {len(ds)}일 {min(h[0] for h in hrs)}~{max(h[1] for h in hrs)}시 | {n[:34]}")
json.dump(out,open(W+'/events.json','w'),ensure_ascii=False)
