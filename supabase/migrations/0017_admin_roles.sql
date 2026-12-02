-- Phân quyền quản trị: chủ app thêm/gỡ quản trị viên bằng email.
-- Gỡ quyền = đánh dấu revoked (không xoá dòng). Chủ app (is_owner) không gỡ được.
-- Chủ app được đánh dấu riêng bằng SQL, không ghi vào repo:
--   update public.app_admins set is_owner = true where user_id = '<uuid>';

alter table public.app_admins add column if not exists is_owner boolean not null default false;
alter table public.app_admins add column if not exists revoked boolean not null default false;
alter table public.app_admins add column if not exists granted_by uuid;
alter table public.app_admins add column if not exists granted_at timestamptz not null default now();

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.app_admins where user_id = (select auth.uid()) and not revoked);
$$;

create or replace function public.is_app_owner() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.app_admins where user_id = (select auth.uid()) and is_owner and not revoked);
$$;

-- Danh sách quản trị viên (chỉ quản trị viên xem được).
create or replace function public.admin_list()
returns table (user_id uuid, email text, name text, is_owner boolean, granted_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'Chỉ quản trị viên mới xem được danh sách này.'; end if;
  return query
    select a.user_id, u.email::text,
           coalesce(nullif(r.nickname, ''), 'Người học ' || upper(left(a.user_id::text, 4))),
           a.is_owner, a.granted_at
    from public.app_admins a
    join auth.users u on u.id = a.user_id
    left join public.rank_state r on r.user_id = a.user_id
    where not a.revoked
    order by a.is_owner desc, a.granted_at;
end $$;

-- Thêm quản trị viên theo email tài khoản Tageswort (chỉ chủ app).
create or replace function public.admin_grant(p_email text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v uuid;
begin
  if not public.is_app_owner() then raise exception 'Chỉ chủ app mới thêm được quản trị viên.'; end if;
  select id into v from auth.users where lower(email) = lower(btrim(p_email)) limit 1;
  if v is null then raise exception 'Không tìm thấy tài khoản Tageswort với email này.'; end if;
  insert into public.app_admins (user_id, granted_by, granted_at, revoked)
  values (v, (select auth.uid()), now(), false)
  on conflict (user_id) do update set revoked = false, granted_by = excluded.granted_by, granted_at = now();
  return v;
end $$;

-- Gỡ quyền (chỉ chủ app; không gỡ được chủ app).
create or replace function public.admin_revoke(p_user uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_app_owner() then raise exception 'Chỉ chủ app mới gỡ được quyền quản trị.'; end if;
  update public.app_admins set revoked = true where user_id = p_user and not is_owner;
end $$;

revoke execute on function public.is_app_owner() from public, anon;
revoke execute on function public.admin_list() from public, anon;
revoke execute on function public.admin_grant(text) from public, anon;
revoke execute on function public.admin_revoke(uuid) from public, anon;
grant execute on function public.is_app_owner() to authenticated;
grant execute on function public.admin_list() to authenticated;
grant execute on function public.admin_grant(text) to authenticated;
grant execute on function public.admin_revoke(uuid) to authenticated;
