-- Mục 🔤 Động từ: học + ôn + thời gian học, ĐỘC LẬP với Kho từ.
-- Danh sách 461 động từ A1–B2 nằm trong js/verbs-data.js (dữ liệu chung, chỉ đọc), nên DB chỉ lưu tiến độ riêng từng người.

-- Tiến độ từng động từ (SM-2 riêng của phần Động từ). verb_id = mã trong js/verbs-data.js.
create table public.verb_progress (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  verb_id text not null check (length(verb_id) between 1 and 120),
  status text not null default 'dang_hoc' check (status in ('dang_hoc','da_thuoc')),
  ease real not null default 2.5,
  interval_days int not null default 0,
  reps int not null default 0,
  lapses int not null default 0,
  due_date date,
  correct_count int not null default 0,
  wrong_count int not null default 0,
  learned_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, verb_id)
);

-- Mỗi lượt trả lời câu hỏi động từ (ôn theo lịch hoặc luyện tự do).
create table public.verb_reviews (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  verb_id text not null,
  mode text not null default 'lich' check (mode in ('lich','tu_do','lam_lai')),
  question_type text not null check (question_type in ('ngoi_tn','ngoi_go','thi_tro','thi_praet','thi_perfekt','dien_cau')),
  tense text check (tense in ('praesens','praeteritum','perfekt')),
  person smallint check (person between 0 and 5),
  correct boolean not null,
  answer text,
  expected text,
  error_code text check (error_code in ('NGOI','NGUYEN_AM','TACH','PHAN_THAN','TRO_DT','PII','PRAET','NHAM_THI','KHONG_NHO')),
  seconds real,
  interval_before int,
  interval_after int,
  reviewed_at timestamptz not null default now()
);

-- Thời gian học phần Động từ, cộng dồn theo ngày: hoc = xem/học, on = ôn tập + luyện.
create table public.verb_time (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  day date not null,
  kind text not null check (kind in ('hoc','on')),
  seconds int not null default 0 check (seconds >= 0),
  primary key (user_id, day, kind)
);

create index verb_progress_due_idx on public.verb_progress (user_id, due_date);
create index verb_reviews_user_time_idx on public.verb_reviews (user_id, reviewed_at);
create index verb_reviews_verb_idx on public.verb_reviews (user_id, verb_id);

alter table public.verb_progress enable row level security;
alter table public.verb_reviews enable row level security;
alter table public.verb_time enable row level security;

create policy "own_verb_progress" on public.verb_progress for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "own_verb_reviews" on public.verb_reviews for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "own_verb_time" on public.verb_time for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create trigger verb_progress_touch before update on public.verb_progress
  for each row execute function public.touch_updated_at();

-- Cộng thêm giây học vào ngày (chạy với quyền người gọi, RLS vẫn áp dụng).
create or replace function public.add_verb_time(p_day date, p_kind text, p_seconds int)
returns void language sql security invoker set search_path = '' as $$
  insert into public.verb_time (user_id, day, kind, seconds)
  values ((select auth.uid()), p_day, p_kind, greatest(0, least(p_seconds, 3600)))
  on conflict (user_id, day, kind) do update set seconds = public.verb_time.seconds + excluded.seconds;
$$;
revoke execute on function public.add_verb_time(date, text, int) from public, anon;
grant execute on function public.add_verb_time(date, text, int) to authenticated;
