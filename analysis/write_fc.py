import sys,pickle,json,csv,hashlib,datetime,os; sys.path.insert(0,'/'.join(__file__.split('/')[:-1]))
from lib import *
fc=pickle.load(open(W+'/fc.pkl','rb')); R2=pickle.load(open(W+'/ref2.pkl','rb')); R1=pickle.load(open(W+'/ref.pkl','rb')); SH=np.load(W+'/shape.npz'); BT=np.load(W+'/bt.npz'); WE=np.load(W+'/we.npz')
now=datetime.datetime.utcnow()+datetime.timedelta(hours=9); stamp=now.strftime('%Y-%m-%dT%H:%M:%S+09:00')
a,b=fc['rt']['a'],fc['rt']['b']
VER=sys.argv[1] if len(sys.argv)>1 else 'v1'
OUT=os.environ.get('PF_OUT') or PROJ+'/forecast'; os.makedirs(OUT,exist_ok=True)
tt=lambda v:f'{int(v)//60%24:02d}:{int(v)%60:02d}'
def iso(date,m):
    d=datetime.date.fromisoformat(date)+datetime.timedelta(days=int(m)//1440); return f'{d.isoformat()}T{tt(m)}:00+09:00'
r0=lambda v:int(round(float(v)))
def ev_row(x,kind):
    au=x['ft']['aud']; tot=sum(au.values()); return dict(date='2025-'+x['s'],type=kind,audience_general=au['G'],audience_trot=au['T'],audience_other=au['Y'],exit_start=tt(x['X']),event_cars=r0(x['N']),cars_per_100=round(100*x['N']/max(tot,1),1),events=[n[:40] for n in x['ft']['names']])
evidence=[ev_row(x,'평일 저녁') for x in R1['wk']]+[ev_row(x,'토') for x in R2['sat']]+[ev_row(x,'일') for x in R2['sun']]
evidence+= [dict(date='2025-01-11',type='토(2회차만)',audience_general=9008,audience_trot=0,audience_other=0,exit_start='22:10',event_cars=1306,cars_per_100=14.5,events=['나훈아 라스트 콘서트(19:30 회차)'],note='주말 늦은 시간대라 평소 나가는 차를 빼지 않은 값'),
            dict(date='2025-01-12',type='일(2회차만)',audience_general=9008,audience_trot=0,audience_other=4580,exit_start='22:30',event_cars=1331,cars_per_100=9.8,events=['나훈아 라스트 콘서트(19:30 회차)','벤슨 분 내한공연'],note='주말 늦은 시간대라 평소 나가는 차를 빼지 않은 값')]
rm=lambda E:float(np.sqrt(np.mean(E**2)))
QA=lambda p:int(round(float(np.interp(p,SH['A'],SH['GA']))))
QD=lambda p:int(round(float(np.interp(p,SH['D'],SH['GD']))))
doc=dict(
 title='올림픽공원 본 주차장(동2·남2·북2문) 공연일 주차 예보: 2026-11-27(금)~29(일)', version=VER, created_at_kst=stamp,
 unit='기록 기준 주차대수 = 입출차 기록으로 복원한, 그 시각에 본 주차장 안에 있는 차 수. 실시간 값과 비교할 때는 realtime_conversion으로 환산.',
 inputs=dict(inout='한국체육산업개발 올림픽공원 주차장 입출차정보(전체구역) 2025년, 문화공공데이터광장 API_CPM_008. 전체 2,411,225건 중 1,350,000건(135/242쪽)을 받은 상태에서 계산. 근거로 쓴 달은 1~3월과 10~12월. 1~3월은 월 안에서 고르게 섞인 자료를 일부만 받은 상태라 받은 비율(1월 59%, 2월 91%, 3월 65%)로 환산했고, 10~12월은 하루치가 온전한 날만 사용.',
             link='차량·공연·날씨 연계 데이터 API_CPM_009: 2025년 공연명과 관람객 수(공연일 표시와 관객 규모에만 사용)',
             realtime='올림픽공원 실시간 주차대수 API(5분 간격 수집, 2026-11-25 20:20부터): 환산식 맞춤에만 사용',
             schedule='올림픽공원 누리집 일정안내(2026-11-26 확인)'),
 events=[dict(name='2026 조용필 & 위대한탄생 콘서트',venue='KSPO DOME',start={'2026-11-27':'19:00','2026-11-28':'18:00','2026-11-29':'17:00'},running_min=130,audience_assumed=10000,event_cars=dict(mid=1200,lo=850,hi=1500)),
         dict(name='2026 다이나믹 듀오 단독 콘서트 "가끔씩 오래 보자"',venue='올림픽홀',start={'2026-11-27':'20:00','2026-11-28':'18:00','2026-11-29':'17:00'},running_min=150,running_note='공연 시간은 공개된 값이 없어 150분으로 가정',audience_assumed=2600,event_cars=dict(mid=300,lo=150,hi=420)),
         dict(name='최현우 30주년 기념 공연 LEGACY',venue='우리금융아트홀',start={'2026-11-28':'15:00, 19:00','2026-11-29':'14:00'},note='따로 더하지 않음. 우리금융아트홀 공연은 2025년 관객 자료에 없어 바탕 곡선에 섞여 있다고 봄')],
 assumptions=dict(exit_start='퇴장 시작 = 공연 시작 + 공연 시간 + 10분',
   cars_per_attendee='조용필: 관객 100명당 12대(범위 8.5~15), 다이나믹 듀오: 100명당 11.5대(범위 6~16). 2025년 하루 전체 관객 기준 실제 값은 나훈아 14(금), 다비치가 있던 날 10~11, god가 있던 날 6.5~9, 태연만 있던 날 5~8(evidence_reference_days 참고). 조용필은 관객층이 나훈아와 가장 가깝다고 보고 그보다 조금 낮게 잡은 판단 값.',
   baseline=dict(fri='2025년 10~12월 행사 없는 평일 10일의 중앙값',sat='1월을 뺀 토요일 저녁 공연일 9일에서 공연 차량을 떼어 낸 나머지의 평균: '+', '.join('2025-'+R2['sat'][i]['s'] for i in range(len(R2['sat'])) if not R2['sat'][i]['s'].startswith('01-')),sun='같은 방식, 일요일 7일: '+', '.join('2025-'+R2['sun'][i]['s'] for i in range(len(R2['sun'])) if not R2['sun'][i]['s'].startswith('01-')),january='1월은 평일·주말 모두 평소 수준이 30~40% 낮아 바탕 계산에서 제외'),
   shape=dict(source='공연이 끝난 뒤 두 시간 안에 나간 차의 입차·출차 시각(2025-01-10·11·12 나훈아, 03-07 태연, 12-05 god)',arrival_before_start_min=dict(p25=QA(.25),p50=QA(.5),p75=QA(.75)),late_arrival_share=round(float(SH['p_late']),3),late_arrival_note='공연이 끝나기 전 90분 안에 들어온 차(마중 차량 등)',exit_after_exit_start_min=dict(p25=QD(.25),p50=QD(.5),p75=QD(.75),p90=QD(.9))),
   range='범위는 약 80% 구간: 닮은 날 재현 오차(시각별 RMSE)와 공연 차량 수의 불확실성을 합친 값. 공연 종료 시각이 달라질 가능성은 넣지 않음'),
 method=['1) 입출차 기록에서 동2·남2·북2문으로 들어온 차의 입차·출차 시각으로 10분 단위 주차대수를 복원','2) 공연일마다 퇴장이 가장 가파른 60분의 시작을 찾고, 그 뒤 두 시간 안에 나간 차를 공연 차량으로 떼어 냄(평소 같은 시간대에 나가는 차는 뺌)','3) 공연 차량의 입차·출차 시각을 공연 시작·퇴장 시작에 맞춰 겹쳐 표준 도착·퇴장 곡선을 만듦','4) 예보 = 요일별 바탕 곡선 + 공연마다 (공연 차량 수 × 표준 곡선)','5) 실시간 값 환산: 행사 없는 평일의 실시간 값과 2025년 평일 기준선을 직선으로 맞춤'],
 evidence_reference_days=evidence,
 backtest=dict(note='닮은 날을 같은 방식(그날의 실제 공연 차량 수 사용, 바탕은 그날을 뺀 나머지 날)으로 재현했을 때의 오차',weekday_evening_rmse=r0(rm(BT['EW'])),sat_rmse=r0(rm(WE['ES'])),sun_rmse=r0(rm(WE['EU'])),peak_error_sd=dict(weekday=184,sat=228,sun=295)),
 realtime_conversion=dict(formula='실시간 값 ≈ a + b × 기록 기준 주차대수',a=round(a,1),b=round(b,4),residual_sd=round(fc['rt']['sd'],1),samples_10min=fc['rt']['n'],fit_period='2026-11-25 20:20 ~ '+fc['rt']['last'][:16].replace('T',' '),note='행사 없는 평일 하루치로 맞춘 값. 공연일에도 같은 식이 맞는지는 이번 주말에 확인해야 함. 금요일 오전에 목요일 밤 자료를 넣어 다시 확인 예정'),
 kspo_forecast_snapshot=dict(captured_at='2026-11-26T11:00:00+09:00',capacity=2200,sat='2026-11-28 17:00~21:00 전 구간 112%',sun='2026-11-29 16:00~20:00 전 구간 112%',fri='평일이라 예상 이용률 없음'),
 summary=[],series=[])
assert fc.get('ver','v1')==VER, '먼저 FC_VER=%s 로 forecast.py를 실행하세요'%VER
doc['events'][0]['event_cars']=fc.get('YP',doc['events'][0]['event_cars']); doc['events'][1]['event_cars']=fc.get('DD',doc['events'][1]['event_cars'])
if VER=='v2':
    doc['events'][0].update(audience_assumed=9957,audience_note='KOPIS 공연 시설별 통계: 2026-01-09~11 같은 공연장 조용필 공연 3회 29,871장(회당 9,957장)')
    doc['events'][1].update(audience_assumed=2452,audience_note='올림픽홀 좌석 수(KOPIS 2,452석), 전석 지정석',running_note='KOPIS 공연상세에도 공연 시간이 비어 있어 150분으로 가정')
    doc['inputs']['kopis']='공연예술통합전산망(KOPIS) 오픈API 공연 시설별 통계·공연상세(2026-11-26 조회): 공연장별 티켓 판매 수와 공연 시간. 연계기관 발권분 기준이라 전체 관객 수와 차이가 있을 수 있음'
    doc['assumptions']['cars_per_attendee']='조용필: 판매 100장당 14대(범위 10.5~16.5), 다이나믹 듀오: 100장당 11.5대(범위 6~16). KOPIS 판매 수로 다시 나눈 2025년 금요일 실제 값은 나훈아 15.2, god 13.4(kopis_evidence 참고). 근거가 두 공연뿐인 판단 값. evidence_reference_days의 100명당 값은 연계 데이터 관객 수(좌석 수에 가까움)로 나눈 것이라 이보다 낮게 나옴.'
    doc['kopis_evidence']=[
      dict(period='2025-01-10~12',hall='KSPO DOME',event='나훈아 라스트 콘서트',shows=5,tickets=42127,per_show=8425,link_data_audience=9008,friday_event_cars=1279,cars_per_100_tickets=15.2),
      dict(period='2025-12-05~07',hall='KSPO DOME',event='god ICONIC BOX',shows=3,tickets=41155,per_show=13718,v1_assumed_audience=15000,friday_event_cars=1838,cars_per_100_tickets=13.4),
      dict(period='2025-12-05~07',hall='티켓링크 라이브 아레나(핸드볼경기장)',event='정승환의 안녕, 겨울',shows=3,tickets=8178,per_show=2726,v1_assumed_audience=5004),
      dict(period='2025-12-05~07',hall='올림픽홀',event='손태진 전국투어',shows=2,tickets=3952,per_show=1976,link_data_audience=3000),
      dict(period='2026-01-09~11',hall='KSPO DOME',event='조용필&위대한탄생',shows=3,tickets=29871,per_show=9957),
      dict(note='회당 값은 기간 합계를 상연 횟수로 나눈 평균. 공연 전 날짜(2026-11-27~29)는 조회해도 빈 응답이라 예매 수는 쓰지 못함')]
    doc['changes_from_v1']=['조용필 공연 차량 1,200대(850~1,500) → 1,400대(1,050~1,650): 관객 수를 KOPIS 판매 수로 맞추니 나훈아·god의 100명당 대수가 13~15로 올라감','다이나믹 듀오 300대(150~420) → 280대(150~400): 관객 2,600명 가정을 올림픽홀 좌석 2,452석으로 바꿈','입출차 자료(135쪽), 바탕 곡선, 도착·퇴장 곡선, 공연 시각은 v1과 같음','실시간 환산식은 v2를 만든 시점까지의 실시간 값으로 다시 맞춤']
rows=[]
for d in fc['days']:
    t=np.array(d['t']); mid=np.array(d['mid']); lo=np.array(d['lo']); hi=np.array(d['hi'])
    k=t<=1560
    doc['summary'].append(dict(date=d['date'],peak_time=d['peak']['time'],peak_mid=r0(d['peak']['mid']),peak_lo80=r0(d['peak']['lo']),peak_hi80=r0(d['peak']['hi']),above_2000=d['above2000'],exit_start=d['exit']['start'],at_exit_start=r0(d['exit']['at0']),after_30min=r0(d['exit']['at30']),after_60min=r0(d['exit']['at60']),after_90min=r0(d['exit']['at90']),peak_realtime_equiv=r0(a+b*d['peak']['mid']),peak_realtime_pct_of_2200=r0((a+b*d['peak']['mid'])/22)))
    doc['series'].append(dict(date=d['date'],target_kst=[iso(d['date'],m) for m in t[k]],base=[r0(v) for v in np.array(d['base'])[k]],event=[r0(v) for v in np.array(d['event'])[k]],mid=[r0(v) for v in mid[k]],lo80=[r0(max(v,0)) for v in lo[k]],hi80=[r0(v) for v in hi[k]]))
    for i in np.where(k)[0]:
        rows.append([d['date'],iso(d['date'],t[i]),r0(d['base'][i]),r0(d['event'][i]),r0(mid[i]),r0(max(lo[i],0)),r0(hi[i]),r0(a+b*mid[i]),r0(a+b*max(lo[i],0)),r0(a+b*hi[i]),round((a+b*mid[i])/22,1)])
pj=OUT+'/forecast_2026-11-27_29_%s.json'%VER; pc=OUT+'/forecast_2026-11-27_29_%s.csv'%VER
if os.path.exists(pj) or os.path.exists(pc): sys.exit('이미 있는 예보 파일은 덮어쓰지 않습니다: '+pj+'  (다른 판 이름을 주세요. 예: python3 write_fc.py v2)')
json.dump(doc,open(pj,'w',encoding='utf-8'),ensure_ascii=False,indent=1)
with open(pc,'w',encoding='utf-8',newline='') as fp:
    w=csv.writer(fp); w.writerow(['date','target_kst','base','event','mid','lo80','hi80','rt_mid','rt_lo80','rt_hi80','rt_pct_of_2200']); w.writerows(rows)
for p in (pj,pc): print(os.path.basename(p),os.path.getsize(p),'bytes sha256',hashlib.sha256(open(p,'rb').read()).hexdigest())
print('만든 시각',stamp); print(json.dumps(doc['summary'],ensure_ascii=False))
# 차트용(30분 간격 08:00~24:00)
for d in fc['days']:
    t=np.array(d['t']); k=[i for i,m in enumerate(t) if 480<=m<=1440 and m%30==0]
    print(d['date'],'mid',[r0(d['mid'][i]) for i in k]); print(' lo',[r0(max(d['lo'][i],0)) for i in k]); print(' hi',[r0(d['hi'][i]) for i in k]); print(' base',[r0(d['base'][i]) for i in k])
