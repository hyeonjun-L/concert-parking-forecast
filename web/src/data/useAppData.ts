import { useCallback, useEffect, useState } from 'react';
import { loadAll } from './load';
import type { AppData } from './types';

export type AppDataState =
  | { status: 'loading' }
  | { status: 'ready'; data: AppData }
  | { status: 'error'; message: string };

/** 화면 데이터 한 벌을 읽어요. 실패하면 retry()로 처음부터 다시 읽어요. */
export function useAppData(): { state: AppDataState; retry: () => void } {
  const [state, setState] = useState<AppDataState>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let alive = true;
    loadAll()
      .then((data) => alive && setState({ status: 'ready', data }))
      .catch((e: unknown) => {
        console.error('[data]', e);
        if (alive) setState({ status: 'error', message: e instanceof Error ? e.message : String(e) });
      });
    return () => {
      alive = false;
    };
  }, [attempt]);
  const retry = useCallback(() => {
    setState({ status: 'loading' });
    setAttempt((n) => n + 1);
  }, []);
  return { state, retry };
}
