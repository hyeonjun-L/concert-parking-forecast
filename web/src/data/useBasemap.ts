import { useEffect, useState } from 'react';
import { loadBasemap, type BasemapFile } from './basemap';

export type BasemapState = { status: 'idle' | 'loading' } | { status: 'ready'; data: BasemapFile } | { status: 'error' };

// 한 번만 받아요(날짜를 바꿔도 다시 받지 않아요).
let cache: Promise<BasemapFile> | null = null;

/** enabled가 true가 되면 basemap.geojson(약 290KB)을 받아요. 못 받으면 배경 없이 표시만 보여요. */
export function useBasemap(enabled: boolean): BasemapState {
  const [state, setState] = useState<BasemapState>({ status: 'idle' });
  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    setState((s) => (s.status === 'ready' ? s : { status: 'loading' }));
    cache ??= loadBasemap();
    cache
      .then((data) => alive && setState({ status: 'ready', data }))
      .catch((e: unknown) => {
        console.warn('[basemap]', e);
        cache = null;
        if (alive) setState({ status: 'error' });
      });
    return () => {
      alive = false;
    };
  }, [enabled]);
  return state;
}
