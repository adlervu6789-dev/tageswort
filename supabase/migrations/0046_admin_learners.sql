-- Mục "Người học" trong Quản trị. CHỈ áp dụng khi chủ app đồng ý bằng lời.
-- admin_learners(): danh sách người học và số liệu của từng người. Chỉ trả về con số và ngày giờ, không có từ, câu hay ghi chú của họ.
-- admin_learners_seen(): nhớ lần xem danh sách gần nhất, để đếm người mới giống nhau trên mọi máy của chủ app.
-- Cả hai chỉ chủ app gọi được.
alter table public.app_admins add column if not exists learners_seen_at timestamptz;

create or replace function public.admin_learners()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v jsonb;
begin
  if not public.is_app_owner() then raise exception 'Chỉ chủ app xem được phần này.'; end if;
  with learner as (
    select u.id, u.email, u.created_at, u.email_confirmed_at from auth.users u
    where not exists (select 1 from public.app_admins a where a.user_id = u.id and a.is_owner and not a.revoked)
  ), rt as (
    select t.user_id, t.day, t.realm, t.seconds, t.updated_at from public.realm_time t where t.seconds > 0
  ), tot as (
    select user_id, sum(seconds) as seconds, count(distinct day) as days, max(updated_at) as last_at from rt group by user_id
  ), rl as (
    select user_id, jsonb_object_agg(realm, s) as realms from (select user_id, realm, sum(seconds) as s from rt group by user_id, realm) x group by user_id
  ), d as (
    select distinct user_id, day from rt
  ), g as ( -- chuỗi ngày: cùng cách đếm với admin_streaks() (0043)
    select user_id, day, day - (row_number() over (partition by user_id order by day))::int as grp from d
  ), s as (
    select user_id, count(*) as n from g group by user_id, grp having max(day) >= (now() at time zone 'Europe/Berlin')::date - 1
  ), st as (
    select user_id, max(n) as n from s group by user_id
  ), w as (
    select user_id, count(*) as n from public.words where status <> 'moi' group by user_id
  ), c as ( -- câu người học tự đặt; 'luyen_loi' là làm lại câu sai ở Sổ lỗi
    select user_id, count(*) as n from public.sentences where context <> 'luyen_loi' group by user_id
  )
  select jsonb_build_object(
    'at', now(),
    'seen', (select a.learners_seen_at from public.app_admins a where a.user_id = (select auth.uid())),
    'list', coalesce(jsonb_agg(jsonb_build_object(
      'id', l.id, 'name', p.nickname, 'email', l.email, 'created_at', l.created_at, 'confirmed_at', l.email_confirmed_at,
      'last_at', tot.last_at, 'seconds', coalesce(tot.seconds, 0), 'days', coalesce(tot.days, 0), 'streak', coalesce(st.n, 0),
      'words', coalesce(w.n, 0), 'sentences', coalesce(c.n, 0), 'realms', coalesce(rl.realms, '{}'::jsonb)
    ) order by l.created_at desc), '[]'::jsonb)
  ) into v
  from learner l
  left join public.profiles p on p.user_id = l.id
  left join tot on tot.user_id = l.id
  left join rl on rl.user_id = l.id
  left join st on st.user_id = l.id
  left join w on w.user_id = l.id
  left join c on c.user_id = l.id;
  return v;
end;
$$;
revoke execute on function public.admin_learners() from public, anon;
grant execute on function public.admin_learners() to authenticated;

-- p_at là giờ máy chủ lúc tải danh sách, để người đăng ký ngay sau đó vẫn được tính là mới.
create or replace function public.admin_learners_seen(p_at timestamptz)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_app_owner() then raise exception 'Chỉ chủ app xem được phần này.'; end if;
  update public.app_admins set learners_seen_at = greatest(learners_seen_at, least(p_at, now())) where user_id = (select auth.uid());
end;
$$;
revoke execute on function public.admin_learners_seen(timestamptz) from public, anon;
grant execute on function public.admin_learners_seen(timestamptz) to authenticated;
