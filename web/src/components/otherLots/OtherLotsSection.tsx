import { useId, useState } from 'react';
import { COPY } from '../../copy';
import type { ForecastDay, OtherLot, OtherLotsFile } from '../../data/types';
import { formatCount } from '../../lib/format';
import styles from './OtherLotsSection.module.css';
import { fill, lotShortName, walkText } from './otherLotsText';

/** 본 주차장 밖 주차장 표시: #4A4F57 'P' 원(본 주차장 구역 칩과 모양·색이 달라요) */
function LotMark({ size }: { size: number }) {
  return (
    <svg aria-hidden="true" className={styles.lotMark} width={size} height={size} viewBox="0 0 20 20">
      <circle cx="10" cy="10" r="8.5" />
      <text x="10" y="14" textAnchor="middle">
        P
      </text>
    </svg>
  );
}

/** 대중교통 한 줄: copy.transit에서 마지막 ' · ' 뒤(역 이름)만 굵게 */
function TransitNote({ text }: { text: string }) {
  const i = text.lastIndexOf(' · ');
  return (
    <p className={styles.transit}>
      <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <rect x="6" y="3.5" width="12" height="13" rx="3" />
        <path d="M6 10h12M9.5 13.5h.01M14.5 13.5h.01M9 16.5l-2 4M15 16.5l2 4" />
      </svg>
      {i < 0 ? (
        <span>{text}</span>
      ) : (
        <span>
          {text.slice(0, i + 3)}
          <strong>{text.slice(i + 3)}</strong>
        </span>
      )}
    </p>
  );
}

function FeaturedLotCard({ lot, data, day }: { lot: OtherLot; data: OtherLotsFile; day: ForecastDay }) {
  const walk = walkText(lot, day, 'card');
  return (
    <article className={styles.featured}>
      <div className={styles.featuredHead}>
        <LotMark size={26} />
        <div className={styles.featuredName}>
          <h3>{lot.name}</h3>
          {lot.sub && <span>{lot.sub}</span>}
        </div>
      </div>
      {walk && (
        <p className={styles.walk}>
          <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="13.5" cy="4.5" r="1.8" />
            <path d="M9 21l2.5-7 3 3v4M8 12l1.8-4.2 3.7 1.2 2 3.2M11.5 14l1-4.8" />
          </svg>
          {walk}
        </p>
      )}
      <div className={styles.compare}>
        <span className={styles.compareLabel}>{data.copy.exit_label}</span>
        <div className={styles.compareGrid}>
          <div className={styles.compareCol}>
            <span className={styles.compareName}>{lotShortName(lot.name)}</span>
            <span className={`${styles.compareValue} ${styles.compareLot}`}>
              {formatCount(lot.exit_out_median)}
              <span className={styles.compareUnit}>{COPY.unitCars}</span>
            </span>
          </div>
          <div className={`${styles.compareCol} ${styles.compareDivided}`}>
            <span className={styles.compareName}>{COPY.otherLots.mainLabel}</span>
            <span className={`${styles.compareValue} ${styles.compareMain}`}>
              {formatCount(data.main.exit_out_median)}
              <span className={styles.compareUnit}>{COPY.unitCars}</span>
            </span>
          </div>
        </div>
      </div>
      <p className={styles.showLine}>
        {fill(data.copy.show_line, { show: formatCount(lot.show_median), busy: formatCount(lot.busy_day) })}
      </p>
      <p className={styles.notice}>
        <svg aria-hidden="true" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="12" r="9" />
          <path d="M12 11v5.5M12 7.6v.4" />
        </svg>
        <span>{data.copy.walk_notice}</span>
      </p>
    </article>
  );
}

function LotRow({ lot, day }: { lot: OtherLot; day: ForecastDay }) {
  const walk = walkText(lot, day, 'row');
  const show = COPY.otherLots.rowShow(formatCount(lot.show_median));
  return (
    <li className={styles.row}>
      <div className={styles.rowHead}>
        <LotMark size={18} />
        <strong>
          {lot.name}
          {lot.sub && <span className={styles.rowSub}>({lot.sub})</span>}
        </strong>
      </div>
      <span className={styles.rowText}>{walk ? `${walk}${COPY.otherLots.partJoin}${show}` : show}</span>
      {lot.caution && (
        <span>
          <span className={styles.caution}>
            <svg aria-hidden="true" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="12" r="9" />
              <path d="M12 7.5v5.5M12 16.5v.5" />
            </svg>
            {lot.caution}
          </span>
        </span>
      )}
    </li>
  );
}

/** 다른 주차장(메모 10절): 2025년 기록. 남3문 카드 + '3곳 더 보기'(기본 접힘) + 본 주차장 비교 + 작은 글씨 */
export function OtherLotsSection({ data, day }: { data: OtherLotsFile; day: ForecastDay }) {
  const titleId = useId();
  const listId = useId();
  const [expanded, setExpanded] = useState(false);
  const featured = data.lots.find((l) => l.featured);
  const rest = data.lots.filter((l) => !l.featured);
  const [p90Lo, p90Hi] = data.main.p90_clear_min;

  return (
    <section className={styles.card} aria-labelledby={titleId}>
      <div className={styles.head}>
        <h2 id={titleId} className={styles.title}>
          {data.copy.title}
        </h2>
        <span className={styles.chip}>{data.copy.chip}</span>
      </div>
      <TransitNote text={data.copy.transit} />
      <div className={styles.grid}>
        {featured && <FeaturedLotCard lot={featured} data={data} day={day} />}
        <div className={styles.side}>
          <button
            type="button"
            className={styles.toggle}
            aria-expanded={expanded}
            aria-controls={listId}
            onClick={() => setExpanded((v) => !v)}
          >
            {expanded ? data.copy.less : data.copy.more}
            <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d={expanded ? 'M6 14.5l6-6 6 6' : 'M6 9.5l6 6 6-6'} />
            </svg>
          </button>
          <ul id={listId} className={styles.list} hidden={!expanded}>
            {rest.map((lot) => (
              <LotRow key={lot.id} lot={lot} day={day} />
            ))}
          </ul>
          <p className={styles.mainCompare}>
            {fill(data.copy.main_compare, { p90_lo: formatCount(p90Lo), p90_hi: formatCount(p90Hi) })}
          </p>
          <p className={styles.caption}>{data.copy.caption}</p>
        </div>
      </div>
    </section>
  );
}
