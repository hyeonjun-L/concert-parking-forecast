// 1단계 확인용 패널. 파일에서 읽은 값과 개수만 보여 주고, 화면용 값을 만들지 않아요.
// 개발 서버에서는 늘, 배포본에서는 ?debug일 때만 보여요.
import { useEffect, useState } from 'react';
import type { AppData } from '../data/types';
import type { AppDataState } from '../data/useAppData';
import { formatKst } from '../lib/now';
import type { NowState } from '../lib/useNow';
import styles from './DataCheckPanel.module.css';

function countBy<T>(items: T[], key: (item: T) => string): string {
  const counts = new Map<string, number>();
  for (const item of items) counts.set(key(item), (counts.get(key(item)) ?? 0) + 1);
  return [...counts].map(([k, n]) => `${k} ${n}`).join(' · ');
}

function ReadyDetails({ data }: { data: AppData }) {
  const { meta, set, forecast, verification, map, otherLots, actual } = data;
  const verdicts = Object.values(verification.verdicts).flatMap((byDate) => Object.values(byDate));
  return (
    <>
      <dl className={styles.list}>
        <dt>meta</dt>
        <dd>
          {meta.generated_at} · 묶음 {set.id} ({set.dates.join(', ')}) · 공연장 {meta.venues.length}곳(featured{' '}
          {meta.venues.filter((v) => v.featured).length}) · 안내 {meta.notices.length} · 출품작 안내{' '}
          {meta.entry_notice ? '있음' : '없음'} · 자료 {meta.sources.length}
        </dd>
        <dt>공연장(화면용)</dt>
        <dd>
          {meta.venues
            .filter((v) => v.featured)
            .map((v) => `${v.display_name} ${v.zone_label} ${v.gate_order_label.join('→')}`)
            .join(' / ')}
        </dd>
        <dt>verification</dt>
        <dd>
          핵심 {verification.metrics.length}({verification.metrics.map((m) => m.key).join(', ')}) · 참고{' '}
          {verification.reference.length}({verification.reference.map((m) => m.key).join(', ')}) · 고정{' '}
          {verification.lock.fixed_at} · {verification.lock.short_hash} · 채점 {verification.scoring_date} · 판정 칸{' '}
          {countBy(verdicts, (v) => v ?? 'null')}
        </dd>
        <dt>map.geojson</dt>
        <dd>
          {map.features.length}개 · {countBy(map.features, (f) => f.properties.kind)}
        </dd>
        <dt>other-lots</dt>
        <dd>
          {otherLots.lots.map((l) => l.id + (l.featured ? '(featured)' : '')).join(', ')} · copy{' '}
          {Object.keys(otherLots.copy).length}개
        </dd>
        <dt>actual</dt>
        <dd>{actual ? `${set.actual} · ${actual.days.length}일` : '없음(월요일 채점 뒤)'}</dd>
      </dl>
      <table className={styles.table}>
        <caption>forecast {forecast.id} · y_max {forecast.chart.y_max} · 기준 {forecast.chart.busy_threshold}</caption>
        <thead>
          <tr>
            <th>날</th>
            <th>series(mid·lo·hi)</th>
            <th>공연(예보에 더함/전체)</th>
            <th>퇴장 시작 · 두 번째</th>
            <th>붐비는 시간</th>
            <th>최대</th>
            <th>퇴장 창 끝</th>
          </tr>
        </thead>
        <tbody>
          {forecast.days.map((d) => (
            <tr key={d.date}>
              <th>
                {d.label} {d.day_type}
              </th>
              <td>
                {d.series.mid.length}·{d.series.lo.length}·{d.series.hi.length} ({d.series.start}~{d.series.end},{' '}
                {d.series.step_min}분)
              </td>
              <td>
                {d.performances.filter((p) => p.in_forecast).length}/{d.performances.length}
              </td>
              <td>
                {d.summary.exit_start} · {d.summary.second_exit ?? '—'}
              </td>
              <td>{d.summary.busy ? `${d.summary.busy.from}~${d.summary.busy.to}` : '—'}</td>
              <td>
                {d.summary.peak.mid}({d.summary.peak.time})
              </td>
              <td>{d.exit_window_end}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}

interface Props {
  state: AppDataState;
  now: NowState;
}

export function DataCheckPanel({ state, now }: Props) {
  const [api, setApi] = useState('불러오는 중');
  useEffect(() => {
    fetch('/api/now', { cache: 'no-store' })
      .then(async (r) => setApi(`HTTP ${r.status} · ${JSON.stringify(await r.json())}`))
      .catch((e: unknown) => setApi(`실패: ${String(e)}`));
  }, []);

  return (
    <section className={styles.panel} aria-label="데이터 점검(개발용)">
      <h2 className={styles.title}>데이터 점검 (개발용)</h2>
      <dl className={styles.list}>
        <dt>지금</dt>
        <dd>
          {formatKst(now.ms)} KST · {now.fixed ? '?now= 고정' : '실제 시각(1분마다 갱신)'}
          {now.error && <strong className={styles.warn}> · {now.error}</strong>}
        </dd>
        <dt>/api/now</dt>
        <dd>{api}</dd>
      </dl>
      {state.status === 'loading' && <p>데이터 불러오는 중</p>}
      {state.status === 'error' && (
        <p role="alert" className={styles.warn}>
          데이터를 불러오지 못했어요: {state.message}
        </p>
      )}
      {state.status === 'ready' && <ReadyDetails data={state.data} />}
    </section>
  );
}
