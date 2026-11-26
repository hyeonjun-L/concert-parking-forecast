import json,glob,re,collections,os
rx=re.compile(r'입차시간:(\d{4}-\d{2}-\d{2}) (\d{2}).*출차시간:(\d{4}-\d{2}-\d{2})')
B=50000
bins=collections.defaultdict(list); xbins=collections.defaultdict(list)
perday=collections.Counter()
for f in sorted(glob.glob('raw/inout_p*.json')):
    it=json.load(open(f,encoding='utf-8'))['response']['body']['items']['item']
    for x in it:
        i=int(x['LOCAL_ID'].split('-')[1]); m=rx.search(x.get('DESCRIPTION') or '')
        if not m: continue
        bins[i//B].append(m.group(1)); xbins[i//B].append(m.group(3)); perday[m.group(1)]+=1
print('bin(ID 시작) | 받은 행 | 채움율 | 입차일 최소·5%·중앙·95%·최대 | 서로 다른 날짜 수 | 출차일 최소·최대')
for b in range(0,2411225//B+1):
    v=sorted(bins.get(b,[])); 
    if not v: print(f'{b*B:>8} | 0'); continue
    q=lambda p:v[min(len(v)-1,int(len(v)*p))]
    xv=sorted(xbins[b])
    print(f'{b*B:>8} | {len(v):>6} | {len(v)/B:.2f} | {v[0]} {q(.05)} {q(.5)} {q(.95)} {v[-1]} | {len(set(v)):>3} | {xv[0]} {xv[-1]}')
# 월별 일자 분포(받은 표본): 일별 건수의 최소/중앙/최대와 날짜 수
bym=collections.defaultdict(list)
for d,n in perday.items(): bym[d[:7]].append((d,n))
print('월 | 날짜 수 | 일별 건수 최소·중앙·최대 | 합계')
for m in sorted(bym):
    a=sorted(n for _,n in bym[m]); print(m,len(a),a[0],a[len(a)//2],a[-1],sum(a))
print('8월 일별',sorted(bym['2025-08'])[:40])
print('12월 일별',sorted(bym['2025-12'])[:40])
print('11월 일별',sorted(bym['2025-11'])[:40])
