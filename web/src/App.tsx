import { useId, useState } from 'react';
import styles from './App.module.css';
import { AnswerSection } from './components/answers/AnswerSection';
import { AppHeader } from './components/AppHeader';
import { ChartCard } from './components/chart/ChartCard';
import { DateTabs, tabId } from './components/DateTabs';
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
import { DESKTOP_QUERY, useMediaQuery } from './lib/useMediaQuery';
import { useNow, type NowState } from './lib/useNow';

// 개발 서버에서는 늘, 배포본에서는 ?debug가 있을 때만 점검 패널을 보여요.
const showDataCheck = import.meta.env.DEV || new URLSearchParams(window.location.search).has('debug');

function Main({ data, now }: { data: AppData; now: NowState }) {
  const desktop = useMediaQuery(DESKTOP_QUERY);
  const panelId = useId();
  const today = serviceDate(now.ms);
  const days = data.forecast.days.filter((d) => data.set.dates.includes(d.date));

  // 사용자가 탭을 고르기 전에는 기본 선택(오늘 → 가장 가까운 예정일 → 마지막 날)을 따라가요.
  const [picked, setPicked] = useState<IsoDate | null>(null);
  const selected = picked && data.set.dates.includes(picked) ? picked : defaultDate(data.set.dates, today);
  const day = days.find((d) => d.date === selected) ?? null;
  const mode = day ? dayPhase(day, now.ms) : null;
  const isToday = selected === today;
  const nowMinutes = day && isToday ? minutesInDay(day.date, now.ms) : null;
  // ?now=로 고정했으면 그 시각의 기록 값을 보여요(캡처용).
  const realtime = useRealtime(isToday && mode !== null && mode !== 'ended', now.fixed ? now.ms : null);

  return (
    <>
      <div className={styles.topRow}>
        <AppHeader title={data.meta.service} description={data.meta.description} />
        <DateTabs days={days} today={today} selected={selected} onSelect={setPicked} panelId={panelId} />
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
                />
              )}
              <ChartCard data={data} day={day} mode={mode} nowMinutes={nowMinutes} desktop={desktop} realtime={realtime} />
            </div>
            <div className={styles.colSide}>
              <GateSection data={data} day={day} desktop={desktop} isToday={isToday} />
            </div>
          </div>
          {/* 모바일: 문별 퇴장 다음, 데스크톱: 검증 기록 위 전체 폭(메모 10절) */}
          <OtherLotsSection data={data.otherLots} day={day} />
        </div>
      )}
      {/* 날짜와 상관없는 섹션: 검증 기록(사흘 전체), 자료와 한계 */}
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
