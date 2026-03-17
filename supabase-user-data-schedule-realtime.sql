-- user_data_schedule 테이블 Realtime 구독 활성화
-- INSERT/UPDATE/DELETE 시 클라이언트 알림 및 카드 새로고침을 위해 필요
-- Supabase 대시보드 > SQL Editor에서 실행

-- 1. publication에 테이블 추가
ALTER PUBLICATION supabase_realtime ADD TABLE user_data_schedule;

-- 2. DELETE 이벤트 수신을 위해 REPLICA IDENTITY FULL 필요
ALTER TABLE user_data_schedule REPLICA IDENTITY FULL;

-- 확인
SELECT * FROM pg_publication_tables WHERE pubname = 'supabase_realtime';
