-- Thời gian học ở từng giới trong chín giới (1 Midgard … 9 Asgard), cộng theo ngày.
-- Nguồn cho "Tổng thời gian trên hành trình chinh phục cửu giới", sau này là điều kiện nhận huy hiệu.
-- Chỉ thêm một bảng và một hàm mới, không đụng tới bảng cũ.
create table if not exists public.realm_time (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  day date not null,                                                    -- ngày theo giờ máy người học
  realm smallint not null check (realm between 1 and 9),
  seconds int not null default 0 check (seconds between 0 and 86400),
  updated_at timestamptz not null default now(),
  primary key (user_id, day, realm)
);
alter table public.realm_time enable row level security;
-- Người học chỉ đọc được giờ của mình. Không ai ghi thẳng vào bảng: mọi lần cộng giờ đi qua add_realm_time.
create policy "rlt_own_select" on public.realm_time for select to authenticated using (user_id = (select auth.uid()));

-- p_rows: [{"day":"2026-12-26","realm":1,"seconds":60}, …]
-- Chống gian lận: tổng số giây cộng thêm không vượt quá thời gian thật đã trôi qua từ lần cộng trước (đo bằng giờ máy chủ),
-- nên mở nhiều máy cùng lúc, chỉnh đồng hồ hay gửi lặp lại đều không được thêm giờ.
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
end;
$$;
revoke execute on function public.add_realm_time(jsonb) from public, anon;
grant execute on function public.add_realm_time(jsonb) to authenticated;
