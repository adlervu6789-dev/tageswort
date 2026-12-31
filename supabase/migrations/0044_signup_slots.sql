-- Đợt đăng ký đầu tiên: 100 suất. CHỈ áp dụng khi chủ trang đồng ý bằng lời.
-- 1) signup_slots(): số suất còn lại, tính từ tài khoản đã xác nhận email. Ai cũng gọi được, chỉ trả về hai con số.
-- 2) Đủ suất thì máy chủ không nhận tài khoản mới.
-- 3) join_waitlist(): để lại email chờ đợt sau. Người ngoài chỉ gửi vào được, không đọc được.

create table public.signup_round (
  id smallint primary key default 1 check (id = 1),
  total integer not null check (total >= 0),
  starts_at timestamptz not null,
  waitlist_per_hour integer not null default 300
);
alter table public.signup_round enable row level security;
revoke all on public.signup_round from anon, authenticated;
insert into public.signup_round (id, total, starts_at) values (1, 100, '2027-01-01 00:00:00+07');

create or replace function public.signup_slots_left() returns integer
language sql stable security definer set search_path = '' as $$
  select greatest(0, r.total - (
    select count(*)::int from auth.users u
    where u.email_confirmed_at is not null and u.created_at >= r.starts_at
      and not exists (select 1 from public.app_admins a where a.user_id = u.id)))
  from public.signup_round r where r.id = 1;
$$;
revoke execute on function public.signup_slots_left() from public, anon, authenticated;

create or replace function public.signup_slots() returns json
language sql stable security definer set search_path = '' as $$
  select json_build_object('total', r.total, 'left', public.signup_slots_left()) from public.signup_round r where r.id = 1;
$$;
revoke execute on function public.signup_slots() from public;
grant execute on function public.signup_slots() to anon, authenticated;

create or replace function public.guard_signup_round() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if public.signup_slots_left() = 0 then
    raise exception 'signup_round_full';
  end if;
  return new;
end $$;
revoke execute on function public.guard_signup_round() from public, anon, authenticated;
create trigger guard_signup_round before insert on auth.users
  for each row execute function public.guard_signup_round();

create table public.waitlist (
  email text primary key check (char_length(email) between 5 and 254 and email ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'),
  created_at timestamptz not null default now()
);
alter table public.waitlist enable row level security;
revoke all on public.waitlist from anon, authenticated;
grant select, delete on public.waitlist to authenticated;
create policy waitlist_admin_read on public.waitlist for select to authenticated using (public.is_admin());
create policy waitlist_admin_delete on public.waitlist for delete to authenticated using (public.is_admin());

create or replace function public.join_waitlist(p_email text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.waitlist where created_at > now() - interval '1 hour')
     >= (select waitlist_per_hour from public.signup_round where id = 1) then
    raise exception 'too_many_requests';
  end if;
  insert into public.waitlist (email) values (lower(btrim(p_email))) on conflict (email) do nothing;
end $$;
revoke execute on function public.join_waitlist(text) from public;
grant execute on function public.join_waitlist(text) to anon, authenticated;
