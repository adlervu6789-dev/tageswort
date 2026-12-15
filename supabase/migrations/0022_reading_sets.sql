-- Luyện đọc: bài đọc + đề đã tách + kết quả làm bài, lưu theo tài khoản để mở được trên mọi thiết bị.
-- Chỉ chủ bài đọc/sửa/xoá được. Không đụng tới bảng khác.
create table if not exists public.reading_sets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  client_id text,                                   -- mã bài cũ lưu trên máy (để chuyển lên 1 lần, không trùng)
  title text not null default '' check (length(title) <= 200),
  mode text not null default 'exam' check (mode in ('exam', 'free')),
  meta jsonb not null default '{}'::jsonb,          -- kỳ thi, trình độ, phần, thời gian chuẩn
  data jsonb not null,                              -- bài đọc + câu hỏi đã tách
  best smallint check (best between 0 and 100),     -- điểm cao nhất (%)
  tries integer not null default 0 check (tries >= 0),
  last jsonb,                                       -- lần làm gần nhất: điểm, số câu, giây, chế độ
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (octet_length(data::text) <= 300000)
);
create unique index if not exists reading_sets_user_client_idx on public.reading_sets (user_id, client_id) where client_id is not null;
create index if not exists reading_sets_user_created_idx on public.reading_sets (user_id, created_at desc);

alter table public.reading_sets enable row level security;
create policy "reading_own_select" on public.reading_sets for select to authenticated using (user_id = (select auth.uid()));
create policy "reading_own_insert" on public.reading_sets for insert to authenticated with check (user_id = (select auth.uid()));
create policy "reading_own_update" on public.reading_sets for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "reading_own_delete" on public.reading_sets for delete to authenticated using (user_id = (select auth.uid()));
