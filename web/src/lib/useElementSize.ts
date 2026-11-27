import { useLayoutEffect, useState, type RefObject } from 'react';

/** 요소의 안쪽 크기(px, 내림) */
export function useElementSize(ref: RefObject<HTMLElement | null>): { width: number; height: number } {
  const [size, setSize] = useState({ width: 0, height: 0 });
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const read = (w: number, h: number) =>
      setSize((s) => {
        const next = { width: Math.floor(w), height: Math.floor(h) };
        return s.width === next.width && s.height === next.height ? s : next;
      });
    const rect = el.getBoundingClientRect();
    read(rect.width, rect.height);
    const observer = new ResizeObserver(([entry]) => {
      if (entry) read(entry.contentRect.width, entry.contentRect.height);
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [ref]);
  return size;
}
