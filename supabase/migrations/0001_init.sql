-- Tageswort: bảng dữ liệu ban đầu (bước 1)
-- Mỗi dòng gắn với 1 tài khoản; RLS đảm bảo mỗi người chỉ đọc/ghi dữ liệu của mình.

create table public.settings (
  user_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  words_per_session int not null default 12 check (words_per_session between 1 and 50),
  seconds_per_word int not null default 300 check (seconds_per_word between 30 and 1800),
  max_reviews_per_day int not null default 100 check (max_reviews_per_day between 1 and 1000),
  trend_threshold real not null default 0.2,
  created_at timestamptz not null default now()
);

create table public.learn_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  started_at timestamptz,
  ended_at timestamptz,
  status text not null default 'chuan_bi' check (status in ('chuan_bi','dang_hoc','xong','huy')),
  created_at timestamptz not null default now()
);

create table public.words (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  session_id uuid references public.learn_sessions(id) on delete set null,
  word_type text,
  word text not null check (length(word) between 1 and 200),
  ipa text,
  meaning text not null check (length(meaning) between 1 and 300),
  prep_kasus text,
  example text,
  example_vi text,
  -- SM-2
  ease real not null default 2.5,
  interval_days int not null default 0,
  reps int not null default 0,
  lapses int not null default 0,
  due_date date,
  status text not null default 'moi' check (status in ('moi','dang_hoc','da_thuoc')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.sentences (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  word_id uuid not null references public.words(id) on delete cascade,
  context text not null default 'nap' check (context in ('nap','luyen_loi')),
  sentence text not null,
  result text not null default 'chua_cham' check (result in ('dung','sai','chua_cham')),
  corrected text,
  explanation text,
  error_codes text[] not null default '{}'
    check (error_codes <@ array['ART','KAS','PRAEP','POS','KONJ','TRENN','WAHL','RECHT','ANDERE']::text[]),
  ai_raw text,
  created_at timestamptz not null default now()
);

create table public.reviews (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  word_id uuid not null references public.words(id) on delete cascade,
  question_type text not null check (question_type in ('mao_tu','nghe_nghia','trac_nghiem','go_tu','dien_cau')),
  answer text,
  correct boolean not null,
  interval_before int,
  interval_after int,
  reviewed_at timestamptz not null default now()
);

create index words_user_due_idx on public.words (user_id, due_date);
create index words_session_idx on public.words (session_id);
create index sentences_user_created_idx on public.sentences (user_id, created_at);
create index sentences_word_idx on public.sentences (word_id);
create index reviews_user_time_idx on public.reviews (user_id, reviewed_at);
create index reviews_word_idx on public.reviews (word_id);
create index learn_sessions_user_idx on public.learn_sessions (user_id, created_at);

alter table public.settings enable row level security;
alter table public.learn_sessions enable row level security;
alter table public.words enable row level security;
alter table public.sentences enable row level security;
alter table public.reviews enable row level security;

create policy "own_settings" on public.settings for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "own_sessions" on public.learn_sessions for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "own_words" on public.words for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "own_sentences" on public.sentences for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "own_reviews" on public.reviews for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- updated_at tự cập nhật
create or replace function public.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin new.updated_at = now(); return new; end $$;
create trigger words_touch before update on public.words
  for each row execute function public.touch_updated_at();
