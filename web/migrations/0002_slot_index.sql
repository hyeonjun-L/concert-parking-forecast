-- /api/now가 새벽(03~05시) 칸 값을 찾을 때 쓰는 색인
CREATE INDEX IF NOT EXISTS samples_source_slot ON samples (source, slot_ms);
