import { useRef, type KeyboardEvent } from 'react';
import { COPY } from '../copy';
import type { ForecastDay, IsoDate } from '../data/types';
import { dateStatus } from '../lib/dayState';
import { formatTabDate } from '../lib/format';
import styles from './DateTabs.module.css';

interface Props {
  days: ForecastDay[];
  today: IsoDate;
  selected: IsoDate | null;
  onSelect: (date: IsoDate) => void;
  /** 탭이 가리키는 본문 id */
  panelId: string;
}

export const tabId = (date: IsoDate) => `date-tab-${date}`;

/** 날짜 탭(메모 3·7절): tablist·tab·aria-selected, ←/→로 이동하고 Enter/Space로 골라요. */
export function DateTabs({ days, today, selected, onSelect, panelId }: Props) {
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);

  const move = (e: KeyboardEvent, index: number) => {
    const last = days.length - 1;
    const next =
      e.key === 'ArrowRight' ? (index === last ? 0 : index + 1)
      : e.key === 'ArrowLeft' ? (index === 0 ? last : index - 1)
      : e.key === 'Home' ? 0
      : e.key === 'End' ? last
      : null;
    if (next === null) return;
    e.preventDefault();
    buttons.current[next]?.focus();
  };

  const focusable = selected ?? days[0]?.date;
  return (
    <div role="tablist" aria-label={COPY.dates.navLabel} className={styles.tabs}>
      {days.map((day, i) => {
        const isSelected = day.date === selected;
        return (
          <button
            key={day.date}
            ref={(el) => {
              buttons.current[i] = el;
            }}
            type="button"
            role="tab"
            id={tabId(day.date)}
            aria-selected={isSelected}
            aria-controls={panelId}
            tabIndex={day.date === focusable ? 0 : -1}
            className={`${styles.tab} ${isSelected ? styles.selected : ''}`}
            onClick={() => onSelect(day.date)}
            onKeyDown={(e) => move(e, i)}
          >
            <span className={styles.date}>{formatTabDate(day.date, day.dow)}</span>
            <span className={styles.status}>{COPY.dates.status[dateStatus(day.date, today)]}</span>
          </button>
        );
      })}
    </div>
  );
}
