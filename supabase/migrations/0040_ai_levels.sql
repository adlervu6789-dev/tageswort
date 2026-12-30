-- Bài tập thêm: cho phép lưu câu ở trình độ C1 và C2 (app chưa mở hai mức này). Không đụng dữ liệu đang có.
alter table public.ai_questions
  drop constraint if exists ai_questions_level_check,
  add constraint ai_questions_level_check check (level is null or level in ('A1', 'A2', 'B1', 'B2', 'C1', 'C2'));
