// 실제 값(actual-*.json)에서 그날 값을 골라요. 채점을 마친 날(complete, summary 있음)만 돌려줘요.
// 퇴장 창이 끝났어도 채점 파일이 그날을 아직 채우지 않았으면(complete: false, summary: null) 채점 전으로 봐요.
import type { ActualDay, ActualDaySummary, ActualFile, IsoDate } from '../data/types';

export type FinishedActualDay = ActualDay & { summary: ActualDaySummary };

export function finishedActualDay(actual: ActualFile | null | undefined, date: IsoDate): FinishedActualDay | null {
  const d = actual?.days.find((x) => x.date === date);
  if (!d || d.complete === false || !d.summary) return null;
  return { ...d, summary: d.summary };
}
