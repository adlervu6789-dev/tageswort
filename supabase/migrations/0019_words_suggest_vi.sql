-- Câu gợi ý tiếng Việt (từ Prompt 1, trường VORSCHLAG) để người học dịch sang tiếng Đức khi đặt câu.
alter table public.words add column if not exists suggest_vi text check (suggest_vi is null or length(suggest_vi) <= 400);
