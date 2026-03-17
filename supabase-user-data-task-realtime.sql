-- user_data_task 테이블 Realtime 구독 활성화
-- INSERT/UPDATE/DELETE 시 클라이언트 알림 및 카드 새로고침을 위해 필요
-- Supabase 대시보드 > SQL Editor에서 실행

-- 0. 현재 publication 테이블 확인 (user_data_task가 있는지 확인)
SELECT * FROM pg_publication_tables WHERE pubname = 'supabase_realtime';

-- 1. publication에 테이블 추가 (이미 있으면 에러 → 이미 등록됨)
ALTER PUBLICATION supabase_realtime ADD TABLE user_data_task;

-- 2. DELETE 이벤트 수신을 위해 REPLICA IDENTITY FULL 필요
ALTER TABLE user_data_task REPLICA IDENTITY FULL;

-- 3. 확인
SELECT * FROM pg_publication_tables WHERE pubname = 'supabase_realtime';
