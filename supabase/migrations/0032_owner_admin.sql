-- Tài khoản chủ app là tài khoản quản trị: không học, không tính giờ, không lên bảng xếp hạng.
-- Chỉ thay hàm và thêm hàm mới, không đụng dữ liệu. Quản trị viên khác (không phải chủ app) vẫn học bình thường.

-- Bản của 0031, thêm một dòng: chủ app thì không cộng giờ.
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

-- Bản của 0031, thêm một điều kiện: bỏ chủ app khỏi mọi bảng xếp hạng.
create or replace function public.walhalla(p_realm int default null)
returns table (pos bigint, user_id uuid, name text, title int, seals int, badges int, me boolean)
language sql stable security definer set search_path = '' as $$
  with b as (
    select x.user_id, count(*)::int badges, max(x.earned_at) last_at from public.realm_badges x
    where (p_realm is null or x.realm = p_realm)
      and not exists (select 1 from public.app_admins a where a.user_id = x.user_id and a.is_owner and not a.revoked)
    group by x.user_id
  ), sl as (
    select y.user_id, count(*)::int seals from (select z.user_id, z.realm from public.realm_badges z group by z.user_id, z.realm having count(*) = 5) y group by y.user_id
  ), tt as (
    select j.user_id, max(j.title)::int title from public.journey_titles j group by j.user_id
  ), r as (
    select row_number() over (order by case when p_realm is null then coalesce(tt.title, 1) end desc, case when p_realm is null then coalesce(sl.seals, 0) end desc,
                              b.badges desc, b.last_at, b.user_id) pos,
           b.user_id, b.badges, coalesce(sl.seals, 0) seals, coalesce(tt.title, 1) title
    from b left join sl on sl.user_id = b.user_id left join tt on tt.user_id = b.user_id
  )
  select r.pos, r.user_id, coalesce(nullif(p.nickname, ''), 'Người học ' || upper(left(r.user_id::text, 4))), r.title, r.seals, r.badges,
         r.user_id = (select auth.uid())
  from r left join public.profiles p on p.user_id = r.user_id
  where (select auth.uid()) is not null and (r.pos <= 20 or r.user_id = (select auth.uid()))
  order by r.pos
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
revoke execute on function public.admin_overview() from public, anon;
grant execute on function public.admin_overview() to authenticated;
