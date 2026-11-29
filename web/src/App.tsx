import { useId, useState } from 'react';
import styles from './App.module.css';
import { AnswerSection } from './components/answers/AnswerSection';
import { AppHeader } from './components/AppHeader';
import { ChartCard } from './components/chart/ChartCard';
import { DateTabs, tabId } from './components/DateTabs';
import { SetTabs } from './components/SetTabs';
import { FailedLine } from './components/FailedLine';
import { GateSection } from './components/gates/GateSection';
import { OtherLotsSection } from './components/otherLots/OtherLotsSection';
import { PerformanceList } from './components/PerformanceList';
import { SourcesLimits } from './components/SourcesLimits';
import { VerificationRecord } from './components/verification/VerificationRecord';
import { COPY } from './copy';
import type { AppData, IsoDate } from './data/types';
import { useAppData } from './data/useAppData';
import { useRealtime } from './data/useRealtime';
import { DataCheckPanel } from './dev/DataCheckPanel';
import { minutesInDay } from './lib/clock';
import { dayPhase, defaultDate, serviceDate } from './lib/dayState';
import { deviationFor } from './lib/deviation';
import { defaultSetId } from './lib/sets';
import { DESKTOP_QUERY, useMediaQuery } from './lib/useMediaQuery';
import { useNow, type NowState } from './lib/useNow';

// 개발 서버에서는 늘, 배포본에서는 ?debug가 있을 때만 점검 패널을 보여요.
const showDataCheck = import.meta.env.DEV || new URLSearchParams(window.location.search).has('debug');

function Main({ data: all, now }: { data: AppData; now: NowState }) {
  const desktop = useMediaQuery(DESKTOP_QUERY);
  const panelId = useId();
  const today = serviceDate(now.ms);

  // 예보 묶음: 사용자가 고르기 전에는 오늘이 든 묶음 → 가장 가까운 예정 묶음 → 마지막 묶음(meta.default_set과 같은 규칙)
  const [pickedSet, setPickedSet] = useState<string | null>(null);
  const setIds = all.sets.map((s) => s.set.id);
  const setId = pickedSet && setIds.includes(pickedSet) ? pickedSet : defaultSetId(all.sets.map((s) => s.set), today);
  const current = all.sets.find((s) => s.set.id === setId) ?? all.sets[all.sets.length - 1]!;
  // 아래 섹션들은 고른 묶음의 예보·검증·실제 값을 data.forecast 등으로 읽어요.
  const data: AppData = { ...all, ...current };
  const days = data.forecast.days.filter((d) => data.set.dates.includes(d.date));

  // 사용자가 탭을 고르기 전에는 기본 선택(오늘 → 가장 가까운 예정일 → 마지막 날)을 따라가요. 묶음을 바꾸면 그 묶음의 기본 날로 가요.
  const [picked, setPicked] = useState<IsoDate | null>(null);
  const selected = picked && data.set.dates.includes(picked) ? picked : defaultDate(data.set.dates, today);
  const day = days.find((d) => d.date === selected) ?? null;
  const mode = day ? dayPhase(day, now.ms) : null;
  const isToday = selected === today;
  const nowMinutes = day && isToday ? minutesInDay(day.date, now.ms) : null;
  // ?now=로 미래 시각을 고정하면 아직 실시간 값이 없어요. 그때는 지금 값 상자를 숨겨요(실패 줄 대신).
  const futureFixed = now.fixed && now.ms > Date.now() + 60_000;
  const live = isToday && mode !== null && mode !== 'ended' && !futureFixed;
  // ?now=로 고정했으면 그 시각의 기록 값을 보여요(캡처용).
  const realtime = useRealtime(live, now.fixed ? now.ms : null);
  // 실시간 어긋남 안내: 오늘·공연 전/퇴장 중·실시간 ok일 때만. 환산 B는 고른 묶음 것이 있으면 그것을 써요.
  const deviationCopy = data.meta.realtime.deviation?.copy;
  const deviation =
    live && day && (mode === 'pre' || mode === 'exit') && nowMinutes !== null && realtime.state.status === 'ok' && deviationCopy
      ? deviationFor({
          day,
          mode,
          nowMinutes,
          value: realtime.state.value,
          raw: realtime.state.raw,
          conversion: data.set.conversion_b ?? data.meta.realtime.conversion_b,
          copy: deviationCopy,
        })
      : null;

  return (
    <>
      <div className={styles.topRow}>
        <AppHeader title={data.meta.service} description={data.meta.description} />
        <div className={styles.nav}>
          <SetTabs sets={all.sets.map((s) => s.set)} today={today} selected={data.set.id} onSelect={setPickedSet} />
          <DateTabs days={days} today={today} selected={selected} onSelect={setPicked} panelId={panelId} />
        </div>
      </div>
      {day && mode && (
        <div role="tabpanel" id={panelId} aria-labelledby={tabId(day.date)} className={styles.panel}>
          <PerformanceList day={day} />
          <div className={styles.columns}>
            <div className={styles.colMain}>
              {/* 끝난 날에는 답 카드를 숨기고 그래프부터 보여요(사용자 결정) */}
              {mode !== 'ended' && (
                <AnswerSection
                  day={day}
                  mode={mode}
                  nowMinutes={nowMinutes}
                  threshold={data.forecast.chart.busy_threshold}
                  deviation={deviation}
                />
              )}
              <ChartCard
                data={data}
                day={day}
                mode={mode}
                nowMinutes={nowMinutes}
                desktop={desktop}
                realtime={realtime}
                showNowNote={!futureFixed}
              />
            </div>
            <div className={styles.colSide}>
              <GateSection data={data} day={day} desktop={desktop} isToday={isToday} />
            </div>
          </div>
          {/* 모바일: 문별 퇴장 다음, 데스크톱: 검증 기록 위 전체 폭(메모 10절) */}
          <OtherLotsSection data={data.otherLots} day={day} />
        </div>
      )}
      {/* 날짜와 상관없는 섹션: 검증 기록(고른 묶음 전체), 자료와 한계 */}
      <VerificationRecord data={data} desktop={desktop} />
      <SourcesLimits meta={data.meta} />
    </>
  );
}

export default function App() {
  const { state, retry } = useAppData();
  const now = useNow();

  return (
    <div className={styles.page}>
      <div className={styles.inner}>
        {state.status === 'ready' && <Main data={state.data} now={now} />}
        {/* 데이터를 못 읽으면 다른 내용 없이 실패 카드 하나만(StateLiveError 모양) */}
        {state.status === 'error' && (
          <div className={styles.failCard}>
            <FailedLine role="alert" text={COPY.dataLoad.failed} onRetry={retry} />
          </div>
        )}
        {showDataCheck && <DataCheckPanel state={state} now={now} />}
      </div>
    </div>
  );
}
