import { useId } from 'react';
import { COPY } from '../../copy';
import type { AppData, CoreMetric, ForecastDay, ReferenceMetric, VerdictKind, VerificationFile, VerificationKey } from '../../data/types';
import { formatDateLabel } from '../../lib/format';
import { actualCell, coreTally, coveragePercent, forecastCell, formatFixedAt, formatWindow, scoringDone, versionsLine } from '../../lib/verification';
import { VerdictBadge } from '../VerdictBadge';
import styles from './VerificationRecord.module.css';

const VERDICT_ORDER: VerdictKind[] = ['pending', 'correct', 'split', 'wrong', 'void'];
const TALLY_ORDER = ['correct', 'split', 'wrong', 'void'] as const;

interface Ctx {
  v: VerificationFile;
  days: ForecastDay[];
}

const verdictOf = (v: VerificationFile, key: VerificationKey, date: string) => v.verdicts[key]?.[date] ?? null;
const actualOf = (v: VerificationFile, key: VerificationKey, date: string): unknown =>
  (v.actual as unknown as Record<string, Record<string, unknown>>)[key]?.[date] ?? null;
const actualBOf = (v: VerificationFile, key: VerificationKey, date: string): unknown => v.actual_b?.[key]?.[date] ?? null;

function LockNotice({ v }: { v: VerificationFile }) {
  return (
    <div className={styles.lock}>
      <span className={styles.lockIcon}>
        <svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <rect x="5" y="10.5" width="14" height="10" rx="2" />
          <path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" />
        </svg>
      </span>
      <div className={styles.lockText}>
        <strong>{COPY.verification.lockTitle}</strong>
        <span>{COPY.verification.fixedAt(formatFixedAt(v.lock.fixed_at))}</span>
        <span className={styles.nowrap}>{COPY.verification.hash(v.lock.short_hash)}</span>
        {versionsLine(v.lock) && <span>{versionsLine(v.lock)}</span>}
      </div>
    </div>
  );
}

/** 채점한 날 결과 모음: 핵심 지표 판정 수와 80% 범위 적중률(채점 전이면 그리지 않아요) */
function ResultSummary({ v, days }: Ctx) {
  const dates = days.map((d) => d.date);
  const t = coreTally(v, dates);
  if (t.total === 0) return null;
  const graded =
    v.graded_days?.filter((d) => dates.includes(d)).length ??
    dates.filter((d) => v.metrics.some((m) => { const k = verdictOf(v, m.key, d); return k !== null && k !== 'pending'; })).length;
  const cov = coveragePercent(v.coverage);
  const c = COPY.verification;
  return (
    <div className={styles.summary}>
      <div className={styles.summaryMain}>
        <p className={styles.summaryHead}>
          <strong>{c.summaryTitle(graded)}</strong>
          <span>{c.summaryCore(t.total)}</span>
        </p>
        <ul className={styles.tally}>
          {TALLY_ORDER.filter((k) => k !== 'void' || t.void > 0).map((k) => (
            <li key={k}>
              <VerdictBadge kind={k} label={v.verdict_kinds[k]} size="sm" />
              <strong className={styles.tallyNum}>{t[k]}</strong>
            </li>
          ))}
        </ul>
      </div>
      {cov && (
        <p className={styles.coverage}>
          <span>
            {c.coverageLabel} <span className={styles.coverageScope}>({c.coverageScope})</span>
          </span>
          <strong>{c.coverageValue(cov.a, cov.b)}</strong>
          <span className={styles.coverageNote}>{c.coverageNote}</span>
        </p>
      )}
    </div>
  );
}

function SplitNote({ v, large }: { v: VerificationFile; large?: boolean }) {
  return (
    <p className={`${styles.splitNote} ${large ? styles.splitNoteLarge : ''}`}>
      <strong>{v.verdict_kinds.split}</strong>
      {COPY.verification.splitNote}
    </p>
  );
}

function BadgeLegend({ v }: { v: VerificationFile }) {
  return (
    <div className={styles.legend}>
      {VERDICT_ORDER.map((kind) => (
        <VerdictBadge key={kind} kind={kind} label={v.verdict_kinds[kind]} size="sm" />
      ))}
    </div>
  );
}

function Tolerance({ text }: { text: string }) {
  return (
    <span className={styles.tolerance}>
      {COPY.verification.toleranceLabel} <strong>{text}</strong>
    </span>
  );
}

const coreTolerance = (m: CoreMetric) => (m.key === 'vs_institution' ? COPY.verification.vsTolerance : m.tolerance);

/** 날·예보·실제·판정 표(모바일 지표 블록) */
function DayTable({ v, days, metricKey, forecast }: Ctx & { metricKey: VerificationKey; forecast: (CoreMetric | ReferenceMetric)['forecast'] }) {
  const c = COPY.verification.columns;
  return (
    <table className={styles.mTable}>
      <thead>
        <tr>
          <th scope="col">{c.day}</th>
          <th scope="col">{c.forecast}</th>
          <th scope="col">{c.actual}</th>
          <th scope="col" className={styles.right}>
            {c.verdict}
          </th>
        </tr>
      </thead>
      <tbody>
        {days.map((d) => {
          const verdict = verdictOf(v, metricKey, d.date);
          const fc = verdict === null ? null : forecastCell(metricKey, forecast[d.date]);
          const actual = actualCell(metricKey, verdict, actualOf(v, metricKey, d.date), actualBOf(v, metricKey, d.date));
          return (
            <tr key={d.date}>
              <th scope="row">{d.dow}</th>
              {fc ? (
                <td>
                  <strong className={styles.forecast}>{fc.main}</strong>
                  {fc.sub && <span className={styles.sub}>{fc.sub}</span>}
                </td>
              ) : (
                <td className={styles.none}>{COPY.empty}</td>
              )}
              {actual.kind === 'none' ? (
                <td className={styles.none}>{COPY.empty}</td>
              ) : (
                <td className={actual.kind === 'pending' ? styles.pending : styles.actual}>{actual.text}</td>
              )}
              <td className={styles.right}>
                {verdict && <VerdictBadge kind={verdict} label={v.verdict_kinds[verdict]} size="sm" />}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

/** 기관 예보 비교(③): 표 대신 해당 있는 날만 줄로(MobileFull·MobileEnded) */
function VsList({ v, days, metric }: Ctx & { metric: CoreMetric }) {
  return (
    <ul className={styles.vsList}>
      {days.map((d) => {
        const verdict = verdictOf(v, metric.key, d.date);
        if (verdict === null) return null;
        const actual = actualCell(metric.key, verdict, actualOf(v, metric.key, d.date));
        const window = metric.forecast[d.date];
        return (
          <li key={d.date}>
            <div className={styles.vsRow}>
              <span className={styles.vsDay}>
                <strong>{d.dow}</strong> <span>{typeof window === 'string' ? formatWindow(window) : ''}</span>
              </span>
              <VerdictBadge kind={verdict} label={v.verdict_kinds[verdict]} size="sm" />
            </div>
            <span className={actual.kind === 'pending' ? styles.vsPending : styles.vsResult}>
              {actual.kind === 'none' ? COPY.empty : actual.text}
            </span>
            {actual.kind === 'value' && actual.sub && <span className={styles.subSmall}>{actual.sub}</span>}
          </li>
        );
      })}
    </ul>
  );
}

function MobileBody({ v, days }: Ctx) {
  return (
    <>
      <LockNotice v={v} />
      <ResultSummary v={v} days={days} />
      <h3 className={styles.groupTitle}>{COPY.verification.coreHeading}</h3>
      {v.metrics.map((m, i) => {
        const copy = COPY.verification.core[m.key];
        return (
          <article key={m.key} className={`${styles.block} ${i > 0 ? styles.blockDivided : ''}`}>
            <div className={styles.blockHead}>
              <span className={styles.tag}>{copy.group}</span>
              <h3 className={styles.metricName}>{copy.name}</h3>
              <Tolerance text={coreTolerance(m)} />
            </div>
            {m.key === 'vs_institution' ? (
              <>
                <p className={styles.vsDesc}>{COPY.verification.vsDesc}</p>
                <VsList v={v} days={days} metric={m} />
              </>
            ) : (
              <DayTable v={v} days={days} metricKey={m.key} forecast={m.forecast} />
            )}
          </article>
        );
      })}
      <h3 className={`${styles.groupTitle} ${styles.groupTitleRef}`}>{COPY.verification.referenceHeading}</h3>
      {v.reference.map((r, i) => (
        <article key={r.key} className={`${styles.block} ${styles.refBlock} ${i > 0 ? styles.refDivided : ''}`}>
          <div className={styles.blockHead}>
            <h4 className={styles.refName}>{r.name}</h4>
            <Tolerance text={r.tolerance} />
          </div>
          <DayTable v={v} days={days} metricKey={r.key} forecast={r.forecast} />
        </article>
      ))}
      <SplitNote v={v} />
      <BadgeLegend v={v} />
    </>
  );
}

/** 데스크톱 표의 날짜 칸: 예보(굵게)·범위·실제·판정 */
function DayCell({ v, metricKey, date, forecast }: { v: VerificationFile; metricKey: VerificationKey; date: string; forecast: (CoreMetric | ReferenceMetric)['forecast'] }) {
  const verdict = verdictOf(v, metricKey, date);
  if (verdict === null) return <td className={styles.none}>{COPY.empty}</td>;
  const fc = forecastCell(metricKey, forecast[date]);
  const actual = actualCell(metricKey, verdict, actualOf(v, metricKey, date), actualBOf(v, metricKey, date));
  return (
    <td>
      <div className={styles.cell}>
        {fc && <strong className={styles.forecast}>{fc.main}</strong>}
        {fc?.sub && <span className={styles.subSmall}>{fc.sub}</span>}
        <span className={actual.kind === 'pending' ? styles.cellPending : styles.cellActual}>
          {actual.kind === 'none' ? COPY.empty : actual.text}
        </span>
        {actual.kind === 'value' && actual.sub && <span className={styles.subSmall}>{actual.sub}</span>}
        <VerdictBadge kind={verdict} label={v.verdict_kinds[verdict]} size="sm" />
      </div>
    </td>
  );
}

function DesktopBody({ v, days }: Ctx) {
  const dc = COPY.verification.desktopColumns;
  const vsWindows = (m: CoreMetric) =>
    days
      .filter((d) => verdictOf(v, m.key, d.date) !== null)
      .map((d) => {
        const w = m.forecast[d.date];
        return `${d.dow} ${typeof w === 'string' ? formatWindow(w) : ''}`;
      })
      .join(', ');
  return (
    <>
      <div className={styles.topGrid}>
        <LockNotice v={v} />
        <SplitNote v={v} large />
      </div>
      <ResultSummary v={v} days={days} />
      <div className={styles.tableWrap}>
        <table className={styles.dTable}>
          {/* 날짜 칸은 같은 폭(채점 뒤 긴 문장이 들어와도 칸이 들쭉날쭉하지 않게) */}
          <colgroup>
            <col className={styles.colGroup} />
            <col className={styles.colMetric} />
            <col className={styles.colTolerance} />
            {days.map((d) => (
              <col key={d.date} />
            ))}
          </colgroup>
          <thead>
            <tr>
              <th scope="col">{dc.group}</th>
              <th scope="col">{dc.metric}</th>
              <th scope="col">{dc.tolerance}</th>
              {days.map((d) => (
                <th key={d.date} scope="col">
                  {d.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {v.metrics.map((m) => {
              const copy = COPY.verification.core[m.key];
              return (
                <tr key={m.key}>
                  <td className={styles.dGroup}>{copy.group}</td>
                  <td className={styles.dMetric}>
                    {copy.name}
                    {m.key === 'vs_institution' && (
                      <>
                        <br />
                        <span className={styles.dMetricSub}>{COPY.verification.vsDesktopSub(vsWindows(m))}</span>
                      </>
                    )}
                  </td>
                  <td>{coreTolerance(m)}</td>
                  {days.map((d) => (
                    <DayCell key={d.date} v={v} metricKey={m.key} date={d.date} forecast={m.forecast} />
                  ))}
                </tr>
              );
            })}
            <tr>
              <th scope="colgroup" colSpan={3 + days.length} className={styles.dRefHead}>
                {COPY.verification.referenceHeading}
              </th>
            </tr>
            {v.reference.map((r) => (
              <tr key={r.key}>
                <td colSpan={2} className={styles.dMetric}>
                  {r.name}
                </td>
                <td>{r.tolerance}</td>
                {days.map((d) => (
                  <DayCell key={d.date} v={v} metricKey={r.key} date={d.date} forecast={r.forecast} />
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <BadgeLegend v={v} />
    </>
  );
}

/** 검증 기록(메모 3·11절): 고정 표시 → 핵심 결과 → 참고 지표 → 설명·배지 범례 */
export function VerificationRecord({ data, desktop }: { data: AppData; desktop: boolean }) {
  const titleId = useId();
  const v = data.verification;
  const days = data.forecast.days.filter((d) => data.set.dates.includes(d.date));
  const chip = scoringDone(v.verdicts)
    ? COPY.verification.scoredChip
    : COPY.verification.scoringChip(formatDateLabel(v.scoring_date));
  return (
    <section className={styles.card} aria-labelledby={titleId}>
      <div className={styles.head}>
        <div className={styles.titleBlock}>
          <h2 id={titleId} className={styles.title}>
            {COPY.verification.title}
          </h2>
          {/* 묶음이 여럿이면 어느 묶음의 기록인지 적어요 */}
          {data.sets.length > 1 && <p className={styles.setLabel}>{COPY.verification.setLabel(data.set.label)}</p>}
        </div>
        <span className={styles.chip}>{chip}</span>
      </div>
      {desktop ? <DesktopBody v={v} days={days} /> : <MobileBody v={v} days={days} />}
    </section>
  );
}
