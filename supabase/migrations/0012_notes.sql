-- Sổ tay: ghi chú tự do của riêng từng người (chỉ chủ ghi chú đọc/sửa được).
create table public.notes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title text not null default '' check (length(title) <= 120),
  body text not null default '' check (length(body) <= 20000),
  pinned boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index notes_user_updated_idx on public.notes (user_id, pinned desc, updated_at desc);

alter table public.notes enable row level security;
create policy "notes_own_select" on public.notes for select to authenticated using (user_id = (select auth.uid()));
create policy "notes_own_insert" on public.notes for insert to authenticated with check (user_id = (select auth.uid()));
create policy "notes_own_update" on public.notes for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "notes_own_delete" on public.notes for delete to authenticated using (user_id = (select auth.uid()));
