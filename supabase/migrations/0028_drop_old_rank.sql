-- Xoá hẳn cơ chế rank cũ: điểm, hạng, khiên, lịch sử điểm. KHÔNG hoàn tác được.
-- Chạy sau 0027 (đã chuyển tên hiển thị) và sau khi bản app không còn gọi rank đã lên website.
-- Không dùng cascade: nếu còn thứ gì phụ thuộc thì lệnh dừng lại, không xoá lan.
drop function if exists public.rank_apply(text, boolean, uuid);
drop function if exists public.rank_apply_verb(boolean, text);
drop function if exists public.rank_score(uuid, text, boolean, uuid, text);
drop function if exists public.rank_settings(boolean, text);
drop table if exists public.rank_events;
drop table if exists public.rank_state;
