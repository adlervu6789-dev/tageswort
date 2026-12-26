-- Hành trình cửu giới: 45 huy hiệu (5 mỗi giới), 9 Ấn (đủ 5 huy hiệu của một giới), 7 danh hiệu, bảng Walhalla.
-- Chỉ thêm mới, không đụng dữ liệu cũ. Máy chủ tự tính và tự ghi; người học không ghi thẳng được vào bảng nào.

-- Điều kiện của từng huy hiệu (số giây ở giới đó). Người học không được biết, nên bảng không có quyền đọc
-- và con số KHÔNG nằm trong repo: chủ app nạp riêng bằng SQL.
create table if not exists public.realm_rules (
  realm smallint not null check (realm between 1 and 9),
  n smallint not null check (n between 1 and 5),
  seconds int not null check (seconds > 0),
  primary key (realm, n)
);
alter table public.realm_rules enable row level security;
revoke all on public.realm_rules from anon, authenticated;

create table if not exists public.realm_badges (
  user_id uuid not null references auth.users(id) on delete cascade,
  realm smallint not null check (realm between 1 and 9),
  n smallint not null check (n between 1 and 5),
  earned_at timestamptz not null default now(),
  primary key (user_id, realm, n)
);
alter table public.realm_badges enable row level security;
create policy "rlb_own_select" on public.realm_badges for select to authenticated using (user_id = (select auth.uid()));

-- 1 Lữ Khách, 2 Người Chăm Cây, 3 Học Giả, 4 Sứ Giả, 5 Kỵ Sĩ, 6 Người Giữ Cầu, 7 Huyền Thoại. Đã nhận thì giữ mãi.
create table if not exists public.journey_titles (
  user_id uuid not null references auth.users(id) on delete cascade,
  title smallint not null check (title between 1 and 7),
  earned_at timestamptz not null default now(),
  primary key (user_id, title)
);
alter table public.journey_titles enable row level security;
create policy "jt_own_select" on public.journey_titles for select to authenticated using (user_id = (select auth.uid()));

-- Điều kiện 7 danh hiệu: số huy hiệu nền tảng (giới 1–4), kỹ năng (5–8), luyện thi (9), số tuần liền nhau học đủ 5 ngày,
-- và trận cuối Ragnarök (chưa có đề nên chưa ai đạt được; mở bằng một migration sau).
create or replace function public.journey_needs()
returns table (title int, f int, s int, e int, weeks int, final boolean)
language sql immutable set search_path = '' as $$
  values (1, 0, 0, 0, 0, false), (2, 4, 0, 0, 0, false), (3, 8, 4, 0, 0, false), (4, 12, 8, 0, 0, false),
         (5, 16, 12, 2, 1, false), (6, 20, 16, 4, 4, false), (7, 20, 20, 5, 4, true)
$$;

-- Số huy hiệu theo nhóm và chuỗi tuần dài nhất của một người. Ngày học = ngày có từ 10 phút trở lên.
create or replace function public.journey_stats(p_uid uuid)
returns table (f int, s int, e int, seals int, weeks int)
language sql stable set search_path = '' as $$
  with b as (
    select count(*) filter (where realm <= 4)::int f, count(*) filter (where realm between 5 and 8)::int s, count(*) filter (where realm = 9)::int e
    from public.realm_badges where user_id = p_uid
  ), sl as (
    select count(*)::int seals from (select 1 from public.realm_badges where user_id = p_uid group by realm having count(*) = 5) x
  ), d as (
    select day from public.realm_time where user_id = p_uid group by day having sum(seconds) >= 600
  ), w as (
    select date_trunc('week', day)::date wk, count(*)::int days from d group by 1
  ), run as (
    select count(*)::int n from (select wk - (7 * row_number() over (order by wk))::int g from w where days >= 5) y group by g
  )
  select b.f, b.s, b.e, sl.seals, coalesce((select max(n) from run), 0) from b, sl
$$;

-- Trao huy hiệu và danh hiệu vừa đủ điều kiện.
create or replace function public.journey_refresh(p_uid uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  insert into public.realm_badges (user_id, realm, n)
  select p_uid, r.realm, r.n from public.realm_rules r
  join (select realm, sum(seconds) total from public.realm_time where user_id = p_uid group by realm) t on t.realm = r.realm
  where t.total >= r.seconds
  on conflict do nothing;
  insert into public.journey_titles (user_id, title)
  select p_uid, x.title from public.journey_needs() x, public.journey_stats(p_uid) st
  where st.f >= x.f and st.s >= x.s and st.e >= x.e and st.weeks >= x.weeks and not x.final
  on conflict do nothing;
end;
$$;

-- Bản của 0030, thêm dòng cuối: cộng giờ xong thì xét huy hiệu.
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

-- Hành trình của chính người gọi: huy hiệu đã có, danh hiệu, và còn thiếu gì để lên danh hiệu kế tiếp.
create or replace function public.my_journey()
returns jsonb language sql stable security definer set search_path = '' as $$
  with u as (select (select auth.uid()) id),
  t as (select coalesce(max(j.title), 1)::int title from public.journey_titles j, u where j.user_id = u.id),
  st as (select x.* from u, public.journey_stats(u.id) x)
  select jsonb_build_object(
    'title', t.title, 'seals', st.seals,
    'badges', coalesce((select jsonb_agg(jsonb_build_object('realm', b.realm, 'n', b.n, 'at', b.earned_at) order by b.realm, b.n)
                        from public.realm_badges b, u where b.user_id = u.id), '[]'::jsonb),
    'next', (select jsonb_build_object('title', n.title, 'f', greatest(0, n.f - st.f), 's', greatest(0, n.s - st.s), 'e', greatest(0, n.e - st.e),
                                       'weeks', n.weeks, 'weeks_done', least(st.weeks, n.weeks), 'final', n.final)
             from public.journey_needs() n where n.title = t.title + 1))
  from t, st
$$;

-- Walhalla (p_realm null): danh hiệu, rồi số Ấn, số huy hiệu, ai đạt trước. Bảng của một giới: số huy hiệu trong giới, ai đạt trước.
-- Trả về 20 người đầu, thêm dòng của chính người gọi nếu ở ngoài top 20. Chỉ có người đã có huy hiệu.
create or replace function public.walhalla(p_realm int default null)
returns table (pos bigint, user_id uuid, name text, title int, seals int, badges int, me boolean)
language sql stable security definer set search_path = '' as $$
  with b as (
    select x.user_id, count(*)::int badges, max(x.earned_at) last_at from public.realm_badges x
    where p_realm is null or x.realm = p_realm group by x.user_id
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

revoke execute on function public.journey_needs(), public.journey_stats(uuid), public.journey_refresh(uuid) from public, anon, authenticated;
revoke execute on function public.my_journey(), public.walhalla(int) from public, anon;
grant execute on function public.my_journey(), public.walhalla(int) to authenticated;
