import { COPY } from '../copy';
import type { ForecastDay } from '../data/types';
import { performanceScale } from '../lib/performance';
import styles from './PerformanceList.module.css';

/** 그날 공연(최대 3): 모바일은 150px 가로 스크롤, 데스크톱은 그리드 (메모 2·3절) */
export function PerformanceList({ day }: { day: ForecastDay }) {
  return (
    <ul aria-label={COPY.performances.listLabel(day.label)} className={styles.list}>
      {day.performances.map((p) => (
        <li key={`${p.venue}-${p.name}`} className={styles.item}>
          <span className={styles.time}>{p.start.join(COPY.performances.timeJoin)}</span>
          <span className={styles.text}>
            <strong className={styles.venue}>{p.venue}</strong>
            <span className={styles.name}>{p.name}</span>
            <span className={styles.scale} title={p.scale_note ?? p.note ?? undefined}>
              {performanceScale(p)}
            </span>
          </span>
        </li>
      ))}
    </ul>
  );
}
