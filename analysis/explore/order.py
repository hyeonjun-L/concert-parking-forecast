import json,glob,re,collections,os
rx=re.compile(r'입차시간:(\d{4}-\d{2})')
seen=set(); dup=0; rows=0
info=[]
months=collections.Counter()
for f in sorted(glob.glob('raw/inout_p*.json')):
    p=int(os.path.basename(f)[7:11])
    it=json.load(open(f,encoding='utf-8'))['response']['body']['items']['item']
    ids=[int(x['LOCAL_ID'].split('-')[1]) for x in it]
    asc=sum(1 for a,b in zip(ids,ids[1:]) if b>a)/ (len(ids)-1)
    pm=collections.Counter()
    for x in it:
        m=rx.search(x.get('DESCRIPTION') or '')
        if m: pm[m.group(1)]+=1; months[m.group(1)]+=1
    for i in ids:
        if i in seen: dup+=1
        else: seen.add(i)
    rows+=len(ids)
    info.append((p,ids[0],ids[-1],min(ids),max(ids),round(asc,3),dict(pm.most_common(3)),sorted({x['LOCAL_ID'].split('-')[0] for x in it})))
print('pages',len(info),'rows',rows,'unique ids',len(seen),'dups',dup)
print('months so far',sorted(months.items()))
for r in info:
    if r[0]<=3 or r[0]%8==0 or r[0]>=100: print(r)
# 연속 페이지 사이에서 ID가 이어지는지
cont=sum(1 for a,b in zip(info,info[1:]) if b[0]==a[0]+1 and b[1]==a[2]+1)
adj=sum(1 for a,b in zip(info,info[1:]) if b[0]==a[0]+1)
print('adjacent pages',adj,'where next.first == prev.last+1:',cont)
