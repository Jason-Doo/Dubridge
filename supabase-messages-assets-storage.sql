-- messages_assets RLS 정책 및 Storage 버킷 설정
-- Supabase 대시보드에서 실행

-- 1. messages_assets RLS (message_id로 messages와 연결된 에셋만 허용)
-- messages 테이블의 chat_id가 DEFAULT_CHAT_ID인 경우만 허용
DROP POLICY IF EXISTS "Allow anon read messages_assets" ON messages_assets;
DROP POLICY IF EXISTS "Allow anon insert messages_assets" ON messages_assets;

CREATE POLICY "Allow anon read messages_assets"
  ON messages_assets FOR SELECT TO anon
  USING (
    message_id IN (
      SELECT id FROM messages WHERE chat_id = 'f47ac10b-58cc-4372-a567-0e02b2c3d479'
    )
  );

CREATE POLICY "Allow anon insert messages_assets"
  ON messages_assets FOR INSERT TO anon
  WITH CHECK (
    message_id IN (
      SELECT id FROM messages WHERE chat_id = 'f47ac10b-58cc-4372-a567-0e02b2c3d479'
    )
  );

-- 2. Storage 버킷 'PersonalData' 생성
-- Supabase 대시보드 > Storage > New bucket > PersonalData (Public 또는 Private)
-- 클라이언트 업로드 허용을 위해 RLS 정책 필요
