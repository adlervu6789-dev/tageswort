-- Luyện nói (Sprechen): lượt chấm và sổ lỗi nói, tách riêng với phần học từ/đọc. Mỗi người chỉ thấy dữ liệu của mình.
create table if not exists public.sprechen_attempts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  part smallint not null check (part between 1 and 21),
  support text not null default 'khung' check (support in ('khung', 'tukhoa', 'thi')),
  input text not null default 'audio' check (input in ('audio', 'text')),
  seconds int check (seconds is null or seconds between 0 and 7200),
  score smallint not null check (score between 0 and 100),
  grade text check (grade is null or grade in ('A', 'B', 'C', 'D', 'E')),
  criteria jsonb not null default '[]'::jsonb,
  transcript text check (transcript is null or length(transcript) <= 20000),
  feedback jsonb not null default '{}'::jsonb,
  error_count smallint not null default 0 check (error_count between 0 and 500),
  created_at timestamptz not null default now(),
  check (octet_length(criteria::text) <= 20000),
  check (octet_length(feedback::text) <= 60000)
);
create index if not exists sprechen_attempts_user_part on public.sprechen_attempts (user_id, part, created_at desc);
create index if not exists sprechen_attempts_user_time on public.sprechen_attempts (user_id, created_at desc);
alter table public.sprechen_attempts enable row level security;
create policy "spa_own_select" on public.sprechen_attempts for select to authenticated using (user_id = (select auth.uid()));
create policy "spa_own_insert" on public.sprechen_attempts for insert to authenticated with check (user_id = (select auth.uid()));
create policy "spa_own_update" on public.sprechen_attempts for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "spa_own_delete" on public.sprechen_attempts for delete to authenticated using (user_id = (select auth.uid()));

create table if not exists public.sprechen_errors (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  attempt_id uuid references public.sprechen_attempts(id) on delete cascade,
  part smallint not null check (part between 1 and 21),
  code text not null check (length(code) <= 12),
  wrong text not null check (length(wrong) <= 600),
  correct text check (correct is null or length(correct) <= 600),
  note text check (note is null or length(note) <= 1000),
  fixed boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists sprechen_errors_user on public.sprechen_errors (user_id, created_at desc);
create index if not exists sprechen_errors_attempt on public.sprechen_errors (attempt_id);
alter table public.sprechen_errors enable row level security;
create policy "spe_own_select" on public.sprechen_errors for select to authenticated using (user_id = (select auth.uid()));
create policy "spe_own_insert" on public.sprechen_errors for insert to authenticated with check (user_id = (select auth.uid()));
create policy "spe_own_update" on public.sprechen_errors for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "spe_own_delete" on public.sprechen_errors for delete to authenticated using (user_id = (select auth.uid()));
