import { useCallback, useEffect, useState } from 'react';

/** HANDOFF '/api/now 응답' 형식 */
export interface NowResponse {
  at: string | null;
  raw: number | null;
  value: number | null;
  offset: number | null;
  offset_date: string | null;
  offset_source: 'today' | 'previous' | null;
  status: 'ok' | 'stale' | 'error';
}

/** ok: value는 환산 A, raw는 기관 실시간 값(어긋남 안내의 환산 B에 써요) */
export type RealtimeState = { status: 'loading' } | { status: 'ok'; value: number; raw: number | null } | { status: 'error' };

const TIMEOUT_MS = 8_000;
/** 수집이 5분 간격이라 화면도 5분마다 새로 불러와요(보이는 동안만). */
const POLL_MS = 5 * 60_000;

/**
 * /api/now를 읽어요. 실패·시간 초과·준비 안 됨·stale(15분 넘게 새 값 없음)은 모두 실패 줄로 보여요(사용자 결정).
 * atMs가 있으면(?now= 고정) 그 시각까지의 마지막 기록 값을 한 번만 읽어요(캡처용).
 */
export function useRealtime(enabled: boolean, atMs: number | null): { state: RealtimeState; retry: () => void } {
  const [state, setState] = useState<RealtimeState>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    const url = atMs === null ? '/api/now' : `/api/now?at=${encodeURIComponent(new Date(atMs).toISOString())}`;
    const load = () =>
      fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(TIMEOUT_MS) })
        .then((res) => (res.ok ? (res.json() as Promise<NowResponse>) : Promise.reject(new Error(`HTTP ${res.status}`))))
        .then((body) => {
          if (!alive) return;
          if (body.status === 'ok' && typeof body.value === 'number')
            setState({ status: 'ok', value: body.value, raw: typeof body.raw === 'number' ? body.raw : null });
          else setState({ status: 'error' });
        })
        .catch((e: unknown) => {
          console.warn('[realtime]', e);
          if (alive) setState({ status: 'error' });
        });

    setState({ status: 'loading' });
    void load();
    if (atMs !== null) {
      return () => {
        alive = false;
      };
    }
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') void load();
    }, POLL_MS);
    const onVisible = () => {
      if (document.visibilityState === 'visible') void load();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      alive = false;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [enabled, atMs, attempt]);

  const retry = useCallback(() => setAttempt((n) => n + 1), []);
  return { state, retry };
}
