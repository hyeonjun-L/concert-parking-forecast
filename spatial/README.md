# 공간 자료 (공연일 주차 예보)

| 파일 | 내용 | 출처 |
|---|---|---|
| `gate_flows_2025.json` | 2025년 공연일 107일의 문별(동2·남2·북2) 출구·입구 비중, 입구→출구 흐름, 문별 빠지는 시간, 날짜별 표 | 입출차정보(전체구역) 2025, 연계 데이터. `analysis/gateflow.py` |
| `gate_forecast_2026-11-27_29.json` | 이번 주말 문별 퇴장 예보(예보 v2의 퇴장 물결 크기 기준) | 위 결과 + `forecast/forecast_2026-11-27_29_v2.csv` |
| `gate_venue_2025.json` | 공연일에 KOPIS 공연장별 판매 수를 붙인 결과: 남2문 비중 모형, 이번 주말과 닮은 날, 판매 100장당 퇴장 물결 | `kopis/olympicpark_daily.csv`. `analysis/gate_venue.py` |
| `places.geojson` (2판) | 출입문 11곳, 주차 구역 8곳, 공연장·경기장 9곳, 광장 2곳, 지하철 출입구 4곳(WGS84) | © OpenStreetMap contributors(ODbL), 올림픽공원 안내도(www.ksponco.or.kr/map), 누리집 주차 안내 |
| `parking_by_venue.csv` | 공연장별 가장 가까운 주차 구역, 걷는 시간, 면수, 가까운 출입문 순서 | 올림픽공원 누리집 주차 안내(2026-11-26 확인) |
| `basemap_osm_raw.json` | 지도 배경용 OpenStreetMap 원본(Overpass 응답 그대로, 2026-11-27 04:27 UTC 기준): 건물, 공원·녹지, 물, 도로·산책로, 주차장 | © OpenStreetMap contributors(ODbL). `analysis/build_basemap.py` |
| `basemap_osm_query.overpassql` | 위 원본을 받은 Overpass 쿼리 | `analysis/build_basemap.py` |
| `analog_days_2025.json` | 같은 가수의 2025년 공연일(DAY6 2025-05 6회, 다비치 2025-01 2회): 퇴장 시작(공연 시작 뒤 분), 공연 차량, KOPIS 판매 100장당 대수. 12월 예보 입력의 근거 | 입출차정보 2025 + `kopis/olympicpark_daily.csv` + 연계 데이터(`analysis/analog_days.py`) |
| `other_lots_2025.json` | 다른 주차장 4곳(남3문·남4문·서2문·서1문)의 2025년 공연일 기록: 도착 무렵·공연 중 대수, 공연이 끝날 때 나간 차, 붐비는 날 대수, 주말 낮에 찬 날, 공연장까지 거리·걷는 시간 | 입출차정보(전체구역) 2025, `spatial/gate_flows_2025.json`, OSM 주차장 면 위치, 누리집 주차 안내. `analysis/other_lots.py` |

## places.geojson의 위치 정확도 (`confidence`)

- **높음:** OpenStreetMap에 같은 이름으로 있는 점(북1·북2·남4문, 공연장·경기장).
- **중간:** 근처 지물로 대신한 점. 남2문은 바로 앞 버스정류장(올림픽공원남2문), 지하철 출입구는 OSM 출입구 번호로 찾고 역 이름은 위치로 판단.
- **개략(약 100m):** 올림픽공원 안내도의 화면 좌표(data-x, data-y)를 OSM 건물 11곳에 1차 변환으로 맞춘 점. 기준점 잔차 32~71m, OSM 위치를 아는 문 4곳으로 확인한 오차 52~121m. 동1·동2·동3·남1·남3·서1·서2문, 주차 구역 P1·P1A·P1B·P2·P4·P5·P6·P7, K-아트홀, 만남의 광장이 여기에 해당.
- 안내도 목록에 없는 P11(올림픽테니스경기장 옆, 190면)은 넣지 않았습니다.

## 주의

- 문별 예보는 실시간 값이 세 문 합계만 있어 이번 주말에 문별로 검증할 수 없습니다.
- KOPIS 판매 수는 연계기관 발권분 기준이라 실제 관객 수와 차이가 있을 수 있습니다. 화면이나 문서에 쓸 때 이 안내를 함께 표시합니다.
- OpenStreetMap 자료를 쓸 때는 "© OpenStreetMap contributors"를 표시합니다. 배경 지도(`web/public/data/basemap.geojson`)도 OSM에서 만든 자료라 ODbL을 따릅니다.
- 다른 주차장은 실시간 값이 없고 면수도 기관 안내에 없습니다. `other_lots_2025.json`의 기록 최대·붐비는 날 대수는 면수가 아니며, 화면에는 "작년 공연 날 기록"으로만 씁니다.
