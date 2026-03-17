-- user_data_email 테이블: anon INSERT/UPDATE/SELECT 권한 + Realtime 구독
-- Supabase 대시보드 > SQL Editor에서 실행

-- 1. RLS 활성화
ALTER TABLE user_data_email ENABLE ROW LEVEL SECURITY;

-- 2. 기존 정책 제거
DROP POLICY IF EXISTS "Allow anon insert user_data_email" ON user_data_email;
DROP POLICY IF EXISTS "Allow anon update user_data_email" ON user_data_email;
DROP POLICY IF EXISTS "Allow anon select user_data_email" ON user_data_email;

-- 3. anon: INSERT
CREATE POLICY "Allow anon insert user_data_email"
  ON user_data_email FOR INSERT TO anon
  WITH CHECK (true);

-- 4. anon: UPDATE
CREATE POLICY "Allow anon update user_data_email"
  ON user_data_email FOR UPDATE TO anon
  USING (true)
  WITH CHECK (true);

-- 5. anon: SELECT
CREATE POLICY "Allow anon select user_data_email"
  ON user_data_email FOR SELECT TO anon
  USING (true);

-- 6. Realtime 구독 활성화 (INSERT/UPDATE/DELETE 이벤트 수신)
ALTER PUBLICATION supabase_realtime ADD TABLE user_data_email;

-- 7. DELETE 이벤트 시 전체 행 수신을 위해 (선택)
ALTER TABLE user_data_email REPLICA IDENTITY FULL;

-- 확인: publication에 포함된 테이블 목록
-- SELECT * FROM pg_publication_tables WHERE pubname = 'supabase_realtime';
