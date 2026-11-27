import { COPY } from '../copy';
import styles from './FailedLine.module.css';

interface Props {
  text: string;
  onRetry: () => void;
  /** 카드 안 한 줄이면 'status', 화면이 이것뿐이면 'alert'(바로 읽어 줘요) */
  role?: 'status' | 'alert';
}

/** 실패 줄: 알림 아이콘 · 문구 · '다시 시도' (StateLiveError 아트보드) */
export function FailedLine({ text, onRetry, role = 'status' }: Props) {
  return (
    <div role={role} className={styles.failed}>
      <svg
        aria-hidden="true"
        className={styles.alertIcon}
        width="16"
        height="16"
        viewBox="0 0 24 24"
        fill="none"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <circle cx="12" cy="12" r="9" />
        <path d="M12 7.5v5.5M12 16.5v.5" />
      </svg>
      <span className={styles.failedText}>{text}</span>
      <button type="button" className={styles.retry} onClick={onRetry}>
        <svg
          aria-hidden="true"
          width="13"
          height="13"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M19 12a7 7 0 1 1-2.05-4.95" />
          <path d="M19 5v4.5h-4.5" />
        </svg>
        {COPY.retry}
      </button>
    </div>
  );
}
