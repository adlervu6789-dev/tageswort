-- Ngữ Pháp: kết quả bài tập, sổ lỗi ngữ pháp, thời gian học. Tách riêng, KHÔNG liên quan tới xếp hạng.
-- Mỗi người chỉ thấy dữ liệu của mình. Chỉ thêm mới, không đụng bảng cũ.
create table if not exists public.grammar_attempts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  day smallint check (day is null or day between 1 and 14),            -- null = luyện lại lỗi của nhiều ngày
  kind text not null check (kind in ('ueben', 'schreiben', 'sprechen', 'loi')),
  source text not null default 'app' check (source in ('app', 'ai')),
  correct smallint not null check (correct >= 0),
  total smallint not null check (total between 1 and 200),
  score smallint not null check (score between 0 and 100),
  seconds int check (seconds is null or seconds between 0 and 86400),
  items jsonb not null default '[]'::jsonb,                             -- câu hỏi + câu trả lời
  body text check (body is null or length(body) <= 20000),              -- bài viết / lời nói
  feedback jsonb not null default '{}'::jsonb,
  error_count smallint not null default 0 check (error_count between 0 and 500),
  created_at timestamptz not null default now(),
  check (correct <= total),
  check (kind = 'loi' or day is not null),
  check (octet_length(items::text) <= 200000),
  check (octet_length(feedback::text) <= 60000)
);
create index if not exists grammar_attempts_user_time on public.grammar_attempts (user_id, created_at desc);
alter table public.grammar_attempts enable row level security;
create policy "gra_own_select" on public.grammar_attempts for select to authenticated using (user_id = (select auth.uid()));
create policy "gra_own_insert" on public.grammar_attempts for insert to authenticated with check (user_id = (select auth.uid()));
create policy "gra_own_update" on public.grammar_attempts for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "gra_own_delete" on public.grammar_attempts for delete to authenticated using (user_id = (select auth.uid()));

create table if not exists public.grammar_errors (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  attempt_id uuid references public.grammar_attempts(id) on delete cascade,
  day smallint not null check (day between 1 and 14),
  code text check (code is null or length(code) <= 12),                 -- mã lỗi khi AI chấm bài viết/nói
  item jsonb,                                                           -- câu bài tập để làm lại
  wrong text not null check (length(wrong) <= 600),
  correct text check (correct is null or length(correct) <= 600),
  note text check (note is null or length(note) <= 1000),
  fixed boolean not null default false,
  created_at timestamptz not null default now(),
  check (item is null or octet_length(item::text) <= 12000)
);
create index if not exists grammar_errors_user on public.grammar_errors (user_id, created_at desc);
create index if not exists grammar_errors_attempt on public.grammar_errors (attempt_id);
alter table public.grammar_errors enable row level security;
create policy "gre_own_select" on public.grammar_errors for select to authenticated using (user_id = (select auth.uid()));
create policy "gre_own_insert" on public.grammar_errors for insert to authenticated with check (user_id = (select auth.uid()));
create policy "gre_own_update" on public.grammar_errors for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "gre_own_delete" on public.grammar_errors for delete to authenticated using (user_id = (select auth.uid()));

create table if not exists public.grammar_time (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  day date not null,                                                    -- ngày trên lịch
  lesson smallint not null check (lesson between 0 and 14),             -- ngày học trong lộ trình, 0 = màn chung
  seconds int not null default 0 check (seconds >= 0),
  primary key (user_id, day, lesson)
);
alter table public.grammar_time enable row level security;
create policy "grt_own_select" on public.grammar_time for select to authenticated using (user_id = (select auth.uid()));
create policy "grt_own_insert" on public.grammar_time for insert to authenticated with check (user_id = (select auth.uid()));
create policy "grt_own_update" on public.grammar_time for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create or replace function public.add_grammar_time(p_day date, p_lesson int, p_seconds int)
returns void language sql security invoker set search_path = '' as $$
  insert into public.grammar_time (user_id, day, lesson, seconds)
  values ((select auth.uid()), p_day, p_lesson::smallint, greatest(0, least(p_seconds, 3600)))
  on conflict (user_id, day, lesson) do update set seconds = public.grammar_time.seconds + excluded.seconds;
$$;
revoke execute on function public.add_grammar_time(date, int, int) from public, anon;
grant execute on function public.add_grammar_time(date, int, int) to authenticated;
