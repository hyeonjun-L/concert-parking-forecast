import { useEffect, useState } from 'react';

// 그래프 라벨 자리를 정하려고 글자 폭을 재요. 화면과 같은 글꼴로 재요.
const FONT_FAMILY = "'Noto Sans KR Variable', 'Noto Sans KR', 'Apple SD Gothic Neo', 'Malgun Gothic', sans-serif";

let context: CanvasRenderingContext2D | null | undefined;

export function measureText(text: string, font: { size: number; weight: number }): number {
  if (context === undefined) context = document.createElement('canvas').getContext('2d');
  if (!context) return text.length * font.size * 0.6;
  context.font = `${font.weight} ${font.size}px ${FONT_FAMILY}`;
  return context.measureText(text).width;
}

/** 글꼴 조각이 새로 내려올 때마다 바뀌는 값. 라벨 폭을 다시 재는 데 써요. */
export function useFontsVersion(): number {
  const [version, setVersion] = useState(0);
  useEffect(() => {
    const fonts = document.fonts;
    if (!fonts) return;
    const bump = () => setVersion((v) => v + 1);
    fonts.addEventListener('loadingdone', bump);
    void fonts.ready.then(bump);
    return () => fonts.removeEventListener('loadingdone', bump);
  }, []);
  return version;
}
