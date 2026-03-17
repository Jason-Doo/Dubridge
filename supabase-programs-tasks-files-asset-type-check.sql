-- programs_tasks_files.asset_type 체크 제약에 'audio' 추가
-- 에러: new row violates check constraint "messages_assets_asset_type_check"
-- Supabase 대시보드 > SQL Editor에서 실행

-- 1. 기존 체크 제약 제거 (이름이 messages_assets_asset_type_check 인 경우)
ALTER TABLE programs_tasks_files
  DROP CONSTRAINT IF EXISTS messages_assets_asset_type_check;

-- 2. asset_type 허용 값: screenshot, pdf, csv, json, image, audio
ALTER TABLE programs_tasks_files
  ADD CONSTRAINT programs_tasks_files_asset_type_check
  CHECK (asset_type IS NULL OR asset_type IN (
    'screenshot', 'pdf', 'csv', 'json', 'image', 'audio'
  ));
