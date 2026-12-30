-- Số người đang học liên tục từ 3, 7, 14, 30 ngày trở lên, cho màn Quản trị. Chỉ đọc, chỉ chủ app gọi được.
-- Ngày học là ngày có thời gian học bất kỳ, giống số "học hôm nay". Chuỗi còn tính khi buổi gần nhất là hôm nay hoặc hôm qua.
create or replace function public.admin_streaks()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v jsonb;
begin
  if not public.is_app_owner() then raise exception 'Chỉ chủ app xem được phần này.'; end if;
  with d as (
    select distinct t.user_id, t.day from public.realm_time t
    where t.seconds > 0 and not exists (select 1 from public.app_admins a where a.user_id = t.user_id and a.is_owner and not a.revoked)
  ), g as (
    select user_id, day, day - (row_number() over (partition by user_id order by day))::int as grp from d
  ), s as (
    select user_id, count(*) as n from g group by user_id, grp having max(day) >= (now() at time zone 'Europe/Berlin')::date - 1
  ), u as (select user_id, max(n) as n from s group by user_id)
  select jsonb_build_object('d3', count(*) filter (where n >= 3), 'd7', count(*) filter (where n >= 7), 'd14', count(*) filter (where n >= 14), 'd30', count(*) filter (where n >= 30)) into v from u;
  return v;
end;
$$;
revoke execute on function public.admin_streaks() from public, anon;
grant execute on function public.admin_streaks() to authenticated;
