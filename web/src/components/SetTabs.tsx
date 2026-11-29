import { useLayoutEffect, useRef, type KeyboardEvent } from 'react';
import { COPY } from '../copy';
import type { IsoDate, SetRef } from '../data/types';
import { setChipLabel, setStatus } from '../lib/sets';
import styles from './SetTabs.module.css';

interface Props {
  sets: SetRef[];
  today: IsoDate;
  selected: string;
  onSelect: (id: string) => void;
}

/**
 * 예보 묶음 고르기(날짜 탭 위 한 줄): 묶음마다 날짜 범위와 상태(진행 중·예정·끝남).
 * 묶음이 하나뿐이면 그리지 않아요. 고르면 그 묶음의 날짜 탭과 검증 기록으로 바뀌어요.
 */
export function SetTabs({ sets, today, selected, onSelect }: Props) {
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);
  const row = useRef<HTMLDivElement | null>(null);
  const index = sets.findIndex((s) => s.id === selected);

  // 모바일에서 고른 묶음이 줄 밖에 있으면 가로로만 밀어 보여요(페이지는 움직이지 않게 scrollLeft만 바꿔요).
  useLayoutEffect(() => {
    const box = row.current;
    const chip = buttons.current[index];
    if (!box || !chip) return;
    const left = chip.offsetLeft - box.offsetLeft;
    const right = left + chip.offsetWidth;
    if (left < box.scrollLeft) box.scrollLeft = left;
    else if (right > box.scrollLeft + box.clientWidth) box.scrollLeft = right - box.clientWidth;
  }, [index]);

  if (sets.length < 2) return null;

  const move = (e: KeyboardEvent, index: number) => {
    const last = sets.length - 1;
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

  return (
    <div ref={row} role="group" aria-label={COPY.sets.navLabel} className={styles.sets}>
      {sets.map((set, i) => {
        const isSelected = set.id === selected;
        const status = COPY.sets.status[setStatus(set.dates, today)];
        return (
          <button
            key={set.id}
            ref={(el) => {
              buttons.current[i] = el;
            }}
            type="button"
            aria-pressed={isSelected}
            aria-label={`${set.label} · ${status}`}
            className={`${styles.chip} ${isSelected ? styles.selected : ''}`}
            onClick={() => onSelect(set.id)}
            onKeyDown={(e) => move(e, i)}
          >
            <span className={styles.range}>{setChipLabel(set.dates)}</span>
            <span className={styles.status}>{status}</span>
          </button>
        );
      })}
    </div>
  );
}
