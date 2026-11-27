import { Fragment, useId } from 'react';
import { COPY } from '../../copy';
import type { AppData, ForecastDay } from '../../data/types';
import { formatCount } from '../../lib/format';
import { GATE_COLOR } from '../../lib/gateColors';
import { GateMap } from './GateMap';
import styles from './GateSection.module.css';
import { gatePercent } from './mapMarks';
import { gateKeysOf, orderVenues } from './venueList';

interface Props {
  data: AppData;
  day: ForecastDay;
  desktop: boolean;
  /** 고른 날이 오늘인지. 아니면 '오늘 공연' 대신 '그날 공연'으로 적어요(사용자 결정). */
  isToday: boolean;
}

function Legend({ isToday }: { isToday: boolean }) {
  return (
    <ul className={styles.legend}>
      <li>
        <span aria-hidden="true" className={styles.legendGate} />
        {COPY.gates.legend.gate}
      </li>
      <li>
        <span aria-hidden="true" className={`${styles.legendDiamond} ${styles.legendDiamondToday}`} />
        {isToday ? COPY.gates.legend.venueToday : COPY.gates.legend.venueDay}
      </li>
      <li>
        <span aria-hidden="true" className={styles.legendDiamond} />
        {COPY.gates.legend.venueNone}
      </li>
      <li>
        <span aria-hidden="true" className={styles.legendZone}>
          P
        </span>
        {COPY.gates.legend.zone}
      </li>
      <li>
        <svg aria-hidden="true" className={styles.legendLot} width="16" height="16" viewBox="0 0 20 20">
          <circle cx="10" cy="10" r="8.5" />
          <text x="10" y="14" textAnchor="middle">
            {COPY.gates.lotGlyph}
          </text>
        </svg>
        {COPY.gates.legend.otherLot}
      </li>
    </ul>
  );
}

function GateTable({ day }: { day: ForecastDay }) {
  const t = COPY.gates.table;
  return (
    <table className={styles.table}>
      <thead>
        <tr>
          <th scope="col">{t.gate}</th>
          <th scope="col">{t.share}</th>
          <th scope="col">{t.cars}</th>
          <th scope="col">{t.half}</th>
          <th scope="col">{t.p90}</th>
        </tr>
      </thead>
      <tbody>
        {day.gates.map((g) => (
          <tr key={g.key}>
            <th scope="row">
              <span className={styles.gateName}>
                <span aria-hidden="true" className={styles.dot} style={{ background: GATE_COLOR[g.key] }} />
                {g.name}
              </span>
            </th>
            <td>{COPY.gates.percent(gatePercent(g.share))}</td>
            <td className={styles.cars}>
              {formatCount(g.cars)}
              {COPY.unitCars}
            </td>
            <td>{COPY.gates.minutes(g.half_min)}</td>
            <td className={styles.p90}>{COPY.gates.minutes(g.p90_min)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function VenueList({ data, day, isToday }: { data: AppData; day: ForecastDay; isToday: boolean }) {
  return (
    <ul className={styles.venues}>
      {orderVenues(data.meta.venues, day).map(({ venue, today }) => {
        const keys = gateKeysOf(venue.gate_order, data.map);
        return (
          <li key={venue.key} className={styles.venue}>
            <div className={styles.venueHead}>
              <strong className={styles.venueName}>{venue.display_name}</strong>
              {today && <span className={styles.chip}>{isToday ? COPY.gates.todayChip : COPY.gates.dayChip}</span>}
            </div>
            <span className={styles.venueZone}>
              <strong>{venue.zone_label}</strong> · {COPY.gates.spaces(formatCount(venue.spaces))} ·{' '}
              {COPY.gates.walk(venue.walk)}
            </span>
            <span className={styles.venueGates}>
              <span className={styles.nearLabel}>{COPY.gates.nearGates}</span>
              {venue.gate_order_label.map((label, i) => {
                const key = keys[i];
                return (
                  <Fragment key={label}>
                    {i > 0 && (
                      <span aria-hidden="true" className={styles.arrow}>
                        →
                      </span>
                    )}
                    <span className={styles.gateChip}>
                      <span
                        aria-hidden="true"
                        className={styles.dotSmall}
                        style={key ? { background: GATE_COLOR[key] } : undefined}
                      />
                      {label}
                    </span>
                  </Fragment>
                );
              })}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

/** 문별 퇴장 섹션(메모 3·5절): 지도 → 범례 → 문 표 → 안내 → 공연장별 가까운 주차 구역 */
export function GateSection({ data, day, desktop, isToday }: Props) {
  const titleId = useId();
  return (
    <section className={styles.card} aria-labelledby={titleId}>
      <div className={styles.head}>
        <h2 id={titleId} className={styles.title}>
          {COPY.gates.title}
        </h2>
        <span className={styles.chip}>{day.label}</span>
      </div>
      <p className={styles.desc}>{COPY.gates.desc}</p>
      <div className={styles.mapWrap}>
        <GateMap data={data} day={day} desktop={desktop} />
      </div>
      <Legend isToday={isToday} />
      <GateTable day={day} />
      <p className={styles.note}>{COPY.gates.note}</p>
      <h3 className={styles.venuesTitle}>{COPY.gates.venuesTitle}</h3>
      <VenueList data={data} day={day} isToday={isToday} />
    </section>
  );
}
