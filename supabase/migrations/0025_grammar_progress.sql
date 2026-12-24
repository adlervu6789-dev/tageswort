-- Bản sao dữ liệu Ngữ Pháp trước khi nâng cấp 3.0 (schema backup không mở qua API). Khôi phục: insert … select … on conflict do nothing.
create schema if not exists backup;
revoke all on schema backup from public, anon, authenticated;
create table if not exists backup.grammar_attempts_20261224 as table public.grammar_attempts;
create table if not exists backup.grammar_errors_20261224 as table public.grammar_errors;
create table if not exists backup.grammar_time_20261224 as table public.grammar_time;
alter table backup.grammar_attempts_20261224 enable row level security;
alter table backup.grammar_errors_20261224 enable row level security;
alter table backup.grammar_time_20261224 enable row level security;

-- Ngữ Pháp 3.0: trạng thái từng phần của mỗi ngày học (khởi động, lý thuyết, tự kiểm, bài tập, vận dụng, nói).
-- Chỉ thêm một bảng mới, không sửa hay xoá bảng cũ. Lịch ôn và hồ sơ năng lực được tính từ grammar_attempts, không lưu riêng.
-- sections: { "theory": { "s": "in_progress|submitted|skipped", "at": "…" }, "write": { "s": "submitted", "text": "…" }, … }
create table if not exists public.grammar_progress (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  day smallint not null check (day between 1 and 14),
  sections jsonb not null default '{}'::jsonb,
  confirmed_at timestamptz,                                             -- người học tự xác nhận đã học phần cốt lõi
  content_version text not null default '3.0' check (length(content_version) <= 12),
  first_started_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, day),
  check (jsonb_typeof(sections) = 'object'),
  check (octet_length(sections::text) <= 60000)
);
alter table public.grammar_progress enable row level security;
create policy "grp_own_select" on public.grammar_progress for select to authenticated using (user_id = (select auth.uid()));
create policy "grp_own_insert" on public.grammar_progress for insert to authenticated with check (user_id = (select auth.uid()));
create policy "grp_own_update" on public.grammar_progress for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
