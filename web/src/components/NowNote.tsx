import { COPY } from '../copy';
import type { RealtimeState } from '../data/useRealtime';
import { formatCount } from '../lib/format';
import { FailedLine } from './FailedLine';
import styles from './NowNote.module.css';

interface Props {
  state: RealtimeState;
  /** 'HH:MM' */
  nowText: string;
  /** meta.realtime.explain: 기관 숫자와 다른 이유 */
  explain: string;
  onRetry: () => void;
}

/** 그래프 카드 안 '지금 값' 상자. 불러오는 중 / 값 / 실패(다시 시도) (구현 메모 3·6절, StateLiveError 아트보드) */
export function NowNote({ state, nowText, explain, onRetry }: Props) {
  if (state.status === 'error') {
    return <FailedLine text={COPY.nowNote.failed} onRetry={onRetry} />;
  }

  if (state.status === 'loading') {
    return (
      <div className={styles.box} aria-busy="true">
        <p className={styles.loading}>{COPY.nowNote.loading}</p>
      </div>
    );
  }

  return (
    <div className={styles.box}>
      <p className={styles.line}>
        {COPY.chart.now} {nowText} · <span className={styles.value}>
          {formatCount(state.value)}
          {COPY.unitCars}
        </span>{' '}
        {COPY.nowNote.parked}
      </p>
      <p className={styles.explain}>{explain}</p>
    </div>
  );
}
