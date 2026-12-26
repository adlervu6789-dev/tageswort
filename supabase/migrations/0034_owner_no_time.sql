-- Chủ app dùng thử mọi chức năng như người học nhưng không tính giờ, nên không nhận huy hiệu và không lên Walhalla.
-- Đưa hai hàm về bản của 0032: không cộng giờ cho chủ app, số liệu chung không gồm chủ app.
create or replace function public.add_realm_time(p_rows jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
  v_last timestamptz;
  v_left int;
  v_sec int;
  r record;
begin
  if v_uid is null then raise exception 'Chưa đăng nhập'; end if;
  if public.is_app_owner() then return; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('realm_time:' || v_uid::text, 0));
  select max(t.updated_at) into v_last from public.realm_time t where t.user_id = v_uid;
  v_left := case when v_last is null then 3600
                 else least(86400, greatest(0, ceil(extract(epoch from clock_timestamp() - v_last))))::int end;
  for r in select x.day, x.realm, x.seconds from jsonb_to_recordset(p_rows) as x(day date, realm int, seconds int) limit 100 loop
    exit when v_left <= 0;
    continue when r.day is null or r.realm is null or r.realm not between 1 and 9 or r.day > current_date + 1;
    v_sec := least(greatest(coalesce(r.seconds, 0), 0), v_left);
    continue when v_sec = 0;
    insert into public.realm_time as t (user_id, day, realm, seconds, updated_at)
    values (v_uid, r.day, r.realm, v_sec, clock_timestamp())
    on conflict (user_id, day, realm) do update
      set seconds = least(86400, t.seconds + excluded.seconds), updated_at = excluded.updated_at;
    v_left := v_left - v_sec;
  end loop;
  perform public.journey_refresh(v_uid);
end;
$$;

-- Số liệu chung cho màn quản trị: chỉ là tổng, không có tên hay nội dung của từng người. Chỉ chủ app gọi được.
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
    'feedback_new', (select count(*) from public.feedback where status = 'moi'),
    'reports', (select count(*) from public.community_reports),
    'posts', (select count(*) from public.community_posts where not hidden)
  ) into v;
  return v;
end;
$$;
