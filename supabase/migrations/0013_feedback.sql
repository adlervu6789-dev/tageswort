-- Góp ý: người dùng gửi lỗi/ý tưởng; chỉ người gửi và quản trị viên (chủ app) đọc được.
create table public.app_admins (
  user_id uuid primary key references auth.users(id) on delete cascade
);
alter table public.app_admins enable row level security;
-- Không ai đọc/ghi trực tiếp; chỉ dùng qua hàm is_admin().
-- Tài khoản quản trị (chủ app) được thêm riêng bằng SQL, không ghi vào repo:
--   insert into public.app_admins (user_id) values ('<uuid>');

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.app_admins where user_id = (select auth.uid()));
$$;
revoke execute on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated;

create table public.feedback (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  kind text not null default 'y_tuong' check (kind in ('loi','y_tuong','khac')),
  body text not null check (length(btrim(body)) between 3 and 2000),
  page text check (page is null or length(page) <= 60),
  status text not null default 'moi' check (status in ('moi','da_xem','xong')),
  created_at timestamptz not null default now()
);
create index feedback_time_idx on public.feedback (created_at desc);
create index feedback_user_idx on public.feedback (user_id);

alter table public.feedback enable row level security;
create policy "feedback_read" on public.feedback for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_admin()));
create policy "feedback_insert" on public.feedback for insert to authenticated
  with check (user_id = (select auth.uid()) and status = 'moi');
create policy "feedback_admin_update" on public.feedback for update to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));
create policy "feedback_delete" on public.feedback for delete to authenticated
  using (user_id = (select auth.uid()) or (select public.is_admin()));
