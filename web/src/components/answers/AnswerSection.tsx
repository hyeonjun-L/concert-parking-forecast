import { COPY } from '../../copy';
import type { ForecastDay } from '../../data/types';
import { busyIsOver, drainBars, leaveNowValues } from '../../lib/answers';
import type { Deviation } from '../../lib/deviation';
import { formatClock } from '../../lib/clock';
import { formatCount } from '../../lib/format';
import { GATE_COLOR } from '../../lib/gateColors';
import styles from './AnswerSection.module.css';

interface Props {
  day: ForecastDay;
  mode: 'pre' | 'exit';
  /** 오늘이면 그 날짜 00:00부터의 분, 아니면 null('지금 … 기준' 칩을 숨겨요) */
  nowMinutes: number | null;
  /** 붐비는 기준(forecast.chart.busy_threshold) */
  threshold: number;
  /** 실시간 값이 예보 범위를 벗어났을 때의 안내(없으면 null) */
  deviation?: Deviation | null;
}

function Head({ question, chip }: { question: string; chip: string | null }) {
  return (
    <div className={styles.head}>
      <h3 className={styles.question}>{question}</h3>
      {chip && <span className={styles.chip}>{chip}</span>}
    </div>
  );
}

/** 큰 카드 맨 아래 한 줄: 실시간 값이 예보 범위를 벗어났다는 안내(HANDOFF '실시간 어긋남 안내') */
function DeviationNote({ deviation }: { deviation: Deviation }) {
  return (
    <div className={styles.deviation} role="note" aria-label={COPY.answers.deviationLabel}>
      <svg aria-hidden="true" className={styles.deviationIcon} width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
        <circle cx="12" cy="12" r="9" />
        <path d="M12 11v6" />
        <path d="M12 7.5v.01" />
      </svg>
      <p className={styles.deviationText}>
        {deviation.text}
        <span className={styles.deviationSub}>
          {deviation.detail} · {deviation.fixed}
        </span>
      </p>
    </div>
  );
}

function PreHero({ day, chip, threshold, deviation }: { day: ForecastDay; chip: string | null; threshold: number; deviation: Deviation | null }) {
  const { busy, peak } = day.summary;
  return (
    <article className={styles.hero}>
      <Head question={COPY.answers.preQuestion} chip={chip} />
      {busy ? (
        <>
          <p className={styles.heroMain}>
            <span className={styles.display}>{busy.from}</span>
            <span className={styles.suffix}>{COPY.answers.preSuffix}</span>
          </p>
          <p className={styles.heroLine}>
            {COPY.answers.preLine(busy.to, formatCount(threshold), formatCount(peak.mid), peak.time)}
          </p>
        </>
      ) : (
        // 붐비는 기준을 넘지 않는 날(예: 12/24): 빈 카드 대신 가장 많은 대수를 보여요
        <>
          <p className={styles.heroMain}>
            <span className={styles.display}>{formatCount(peak.mid)}</span>
            <span className={styles.suffix}>{COPY.answers.preCalmSuffix}</span>
          </p>
          <p className={styles.heroLine}>{COPY.answers.preCalmLine(formatCount(threshold), peak.time)}</p>
        </>
      )}
      {deviation && <DeviationNote deviation={deviation} />}
    </article>
  );
}

function ExitHero({ day, chip, nowMinutes, deviation }: { day: ForecastDay; chip: string | null; nowMinutes: number; deviation: Deviation | null }) {
  const values = leaveNowValues(day, nowMinutes);
  return (
    <article className={styles.hero}>
      <Head question={COPY.answers.exitQuestion} chip={chip} />
      {values && (
        <div className={styles.leaveGrid}>
          {values.map((v, i) => (
            <div key={v.time} className={i === 0 ? styles.leaveCol : `${styles.leaveCol} ${styles.leaveColDivided}`}>
              <span className={styles.leaveLabel}>
                {v.time} <span className={styles.leaveAfter}>{COPY.answers.exitAfter(v.after)}</span>
              </span>
              <span className={styles.leaveValue}>
                {formatCount(v.cars)}
                <span className={styles.leaveUnit}>{COPY.unitCars}</span>
              </span>
            </div>
          ))}
        </div>
      )}
      <p className={styles.exitLine}>{COPY.answers.exitLine(day.summary.exit_start)}</p>
      {deviation && <DeviationNote deviation={deviation} />}
    </article>
  );
}

function DrainCard({ day }: { day: ForecastDay }) {
  const bars = drainBars(day);
  const exitStart = day.summary.exit_start;
  return (
    <article className={styles.small}>
      <h3 className={styles.question}>{COPY.answers.drainQuestion}</h3>
      <p className={styles.smallMain}>
        <span className={styles.numberM}>{exitStart}</span>
        <span className={styles.smallSuffix}>{COPY.answers.drainSuffix}</span>
      </p>
      <div
        role="img"
        aria-label={COPY.answers.drainAria(
          exitStart,
          bars.map((b) => ({ after: b.after, cars: formatCount(b.cars) })),
        )}
        className={styles.bars}
      >
        {bars.map((b) => (
          <div key={b.after} className={styles.barCol}>
            <span className={styles.barValue}>{formatCount(b.cars)}</span>
            <span aria-hidden="true" className={styles.bar} style={{ height: b.height }} />
            <span className={styles.barLabel}>
              {b.after === 0 ? COPY.answers.drainStart : COPY.answers.drainAfter(b.after)}
            </span>
          </div>
        ))}
      </div>
    </article>
  );
}

function GateCard({ day }: { day: ForecastDay }) {
  const [first] = day.gates;
  return (
    <article className={styles.small}>
      <h3 className={styles.question}>{COPY.answers.gateQuestion}</h3>
      {first && <p className={styles.gateTop}>{first.name}</p>}
      <ul className={styles.gateList}>
        {day.gates.map((g, i) => (
          <li key={g.key} className={`${styles.gateItem} ${i === 0 ? styles.gateFirst : ''}`}>
            <span className={styles.gateName}>
              <span aria-hidden="true" className={styles.dot} style={{ background: GATE_COLOR[g.key] }} />
              {g.name}
            </span>
            <span className={styles.gateValue}>{COPY.answers.gateMinutes(g.p90_min)}</span>
          </li>
        ))}
      </ul>
      <p className={styles.foot}>{COPY.answers.gateFoot}</p>
    </article>
  );
}

function BusyPastCard({ day, nowMinutes }: { day: ForecastDay; nowMinutes: number }) {
  const { busy, peak } = day.summary;
  return (
    <article className={styles.small}>
      <h3 className={styles.question}>{COPY.answers.busyPastQuestion}</h3>
      <p className={styles.busyRange}>{busy ? `${busy.from}~${busy.to}` : COPY.empty}</p>
      <p className={styles.busyNote}>
        {busyIsOver(day, nowMinutes) && (
          <>
            {COPY.answers.busyPastOver}
            <br />
          </>
        )}
        {COPY.answers.peakLine(formatCount(peak.mid), peak.time)}
      </p>
    </article>
  );
}

/** 답 카드: 큰 카드 1장 + 작은 카드 2열. 공연 전은 퇴장·문, 퇴장 중은 문·붐볐던 시간 (메모 3·6절) */
export function AnswerSection({ day, mode, nowMinutes, threshold, deviation = null }: Props) {
  const chip = nowMinutes === null ? null : COPY.answers.nowChip(formatClock(nowMinutes));
  const exiting = mode === 'exit' && nowMinutes !== null;
  return (
    <section aria-label={COPY.answers.sectionLabel} className={styles.section}>
      {exiting ? (
        <ExitHero day={day} chip={chip} nowMinutes={nowMinutes} deviation={deviation} />
      ) : (
        <PreHero day={day} chip={chip} threshold={threshold} deviation={deviation} />
      )}
      <div className={styles.smallGrid}>
        {exiting ? (
          <>
            <GateCard day={day} />
            <BusyPastCard day={day} nowMinutes={nowMinutes} />
          </>
        ) : (
          <>
            <DrainCard day={day} />
            <GateCard day={day} />
          </>
        )}
      </div>
    </section>
  );
}
