-- programs_tasks_files RLS 정책
-- Supabase 대시보드 > SQL Editor에서 실행 (401 Unauthorized 해결)

-- 1. RLS 활성화 (이미 되어 있으면 무시)
ALTER TABLE programs_tasks_files ENABLE ROW LEVEL SECURITY;

-- 2. 기존 정책 제거 후 재생성 (이미 있으면)
DROP POLICY IF EXISTS "Allow anon insert programs_tasks_files" ON programs_tasks_files;
DROP POLICY IF EXISTS "Allow anon read programs_tasks_files" ON programs_tasks_files;

-- 3. anon 역할: INSERT 허용 (캡처/음성 업로드 시 클라이언트가 사용)
CREATE POLICY "Allow anon insert programs_tasks_files"
  ON programs_tasks_files FOR INSERT TO anon
  WITH CHECK (true);

-- 4. anon 역할: SELECT 허용 (같은 앱에서 목록/조회 시 필요 시 사용)
CREATE POLICY "Allow anon read programs_tasks_files"
  ON programs_tasks_files FOR SELECT TO anon
  USING (true);
