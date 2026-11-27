import type { ReactNode } from 'react';
import type { VerdictKind } from '../data/types';
import styles from './VerdictBadge.module.css';

// 판정 배지 5종(StateBadges 아트보드): 색만으로 나누지 않고 아이콘과 글자를 함께 써요.
const ICONS: Record<VerdictKind, ReactNode> = {
  pending: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 2" />
    </>
  ),
  correct: <path d="M5 12.5l4.5 4.5L19 7.5" />,
  split: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 3a9 9 0 0 1 0 18z" fill="currentColor" stroke="none" />
    </>
  ),
  wrong: <path d="M6.5 6.5l11 11M17.5 6.5l-11 11" />,
  void: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M5.6 18.4L18.4 5.6" />
    </>
  ),
};

interface Props {
  kind: VerdictKind;
  /** verification.verdict_kinds의 글자 */
  label: string;
  /** md 13px(그래프 카드), sm 12px(검증 표·범례) */
  size?: 'sm' | 'md';
}

export function VerdictBadge({ kind, label, size = 'md' }: Props) {
  const icon = size === 'sm' ? 13 : 15;
  return (
    <span className={`${styles.badge} ${size === 'sm' ? styles.sm : ''} ${styles[kind] ?? ''}`}>
      <svg
        aria-hidden="true"
        className={styles.icon}
        width={icon}
        height={icon}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        {ICONS[kind]}
      </svg>
      {label}
    </span>
  );
}
