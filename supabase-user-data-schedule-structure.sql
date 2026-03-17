-- user_data_schedule 테이블 구조 확인
-- Supabase 대시보드 > SQL Editor에서 실행 후 결과를 참고하여 schedules.ts 매핑 조정

SELECT column_name, data_type, is_nullable
FROM information_schema.columns
WHERE table_schema = 'public'
  AND table_name = 'user_data_schedule'
ORDER BY ordinal_position;
