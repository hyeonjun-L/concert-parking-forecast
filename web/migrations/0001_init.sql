-- 기관 실시간 주차대수 기록. 크론은 5분마다 한 줄(source='cron'), 확인용 호출은 source='probe'.
-- 시각은 epoch ms와 한국 시각 문자열을 함께 둬요. 실패한 회차도 값 없이 남겨 공백이 보이게 해요.
CREATE TABLE IF NOT EXISTS samples (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  slot_ms INTEGER NOT NULL,
  slot_kst TEXT NOT NULL,
  fetched_at_ms INTEGER NOT NULL,
  fetched_at_kst TEXT NOT NULL,
  source TEXT NOT NULL CHECK (source IN ('cron', 'probe')),
  value INTEGER,
  ok INTEGER NOT NULL,
  http_status INTEGER,
  elapsed_ms INTEGER NOT NULL,
  attempts INTEGER NOT NULL,
  colo TEXT,
  loc TEXT,
  note TEXT
);

CREATE INDEX IF NOT EXISTS samples_source_time ON samples (source, fetched_at_ms);
