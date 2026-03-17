-- messages 테이블 스키마, RLS, Realtime 설정
-- Supabase 대시보드 > SQL Editor에서 실행

-- 0. Realtime 활성화 (INSERT 이벤트 구독용)
ALTER PUBLICATION supabase_realtime ADD TABLE messages;

-- 1. status 컬럼 없으면 추가 (400 Bad Request 방지)
ALTER TABLE messages ADD COLUMN IF NOT EXISTS status text;

-- 2. receiver_worker_id가 있다면 receiver_id로 변경 (이미 receiver_id 있으면 스킵)
-- ALTER TABLE messages RENAME COLUMN receiver_worker_id TO receiver_id;  -- 필요시 주석 해제

-- 3. RLS 정책
DROP POLICY IF EXISTS "Allow anon read messages" ON messages;
DROP POLICY IF EXISTS "Allow anon insert messages" ON messages;

CREATE POLICY "Allow anon read messages"
  ON messages FOR SELECT TO anon USING (true);

CREATE POLICY "Allow anon insert messages"
  ON messages FOR INSERT TO anon WITH CHECK (true);
