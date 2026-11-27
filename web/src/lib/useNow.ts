import { useEffect, useState } from 'react';
import { parseNowParam } from './now';

export interface NowState {
  ms: number;
  /** ?now=로 고정한 시각이면 true (검수·캡처용, 갱신하지 않아요) */
  fixed: boolean;
  /** ?now= 형식이 틀렸을 때의 안내. 이때는 실제 시각을 써요 */
  error: string | null;
}

function readParam() {
  return parseNowParam(new URLSearchParams(window.location.search).get('now'));
}

export function useNow(): NowState {
  const [param] = useState(readParam);
  const fixedMs = param && 'ms' in param ? param.ms : null;
  const error = param && 'error' in param ? param.error : null;
  const [ms, setMs] = useState(() => fixedMs ?? Date.now());

  useEffect(() => {
    if (error) console.warn('[now]', error);
  }, [error]);

  useEffect(() => {
    if (fixedMs !== null) return;
    let timer = 0;
    // 분이 바뀌는 순간에 맞춰 갱신해요. 탭이 잠들었다 돌아오면 바로 다시 맞춰요.
    const schedule = () => {
      timer = window.setTimeout(tick, 60_000 - (Date.now() % 60_000) + 50);
    };
    const tick = () => {
      setMs(Date.now());
      schedule();
    };
    const onVisible = () => {
      if (document.visibilityState !== 'visible') return;
      window.clearTimeout(timer);
      tick();
    };
    schedule();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [fixedMs]);

  return { ms, fixed: fixedMs !== null, error };
}
