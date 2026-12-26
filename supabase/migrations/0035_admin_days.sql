-- Thêm số người học của từng ngày trong 7 ngày qua cho bảng số liệu ở Trang chủ của chủ app. Phần còn lại giữ như 0034.
create or replace function public.admin_overview()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v jsonb;
begin
  if not public.is_app_owner() then raise exception 'Chỉ chủ app xem được phần này.'; end if;
  with learner as (
    select u.id, u.created_at from auth.users u
    where not exists (select 1 from public.app_admins a where a.user_id = u.id and a.is_owner and not a.revoked)
  ), rt as (select t.* from public.realm_time t join learner l on l.id = t.user_id)
  select jsonb_build_object(
    'users', (select count(*) from learner),
    'new_7d', (select count(*) from learner where created_at > now() - interval '7 days'),
    'active_today', (select count(distinct user_id) from rt where day >= (now() at time zone 'Europe/Berlin')::date),
    'active_7d', (select count(distinct user_id) from rt where day > (now() at time zone 'Europe/Berlin')::date - 7),
    'seconds_7d', (select coalesce(sum(seconds), 0) from rt where day > (now() at time zone 'Europe/Berlin')::date - 7),
    'realms_7d', (select coalesce(jsonb_object_agg(realm, s), '{}'::jsonb) from (select realm, sum(seconds) s from rt where day > (now() at time zone 'Europe/Berlin')::date - 7 group by realm) x),
    'days_7d', (select jsonb_agg(jsonb_build_object('day', d.day, 'users', (select count(distinct rt.user_id) from rt where rt.day = d.day)) order by d.day)
                from (select (now() at time zone 'Europe/Berlin')::date - g as day from generate_series(0, 6) g) d),
    'feedback_new', (select count(*) from public.feedback where status = 'moi'),
    'reports', (select count(*) from public.community_reports),
    'posts', (select count(*) from public.community_posts where not hidden)
  ) into v;
  return v;
end;
$$;
