-- Đấu xếp hạng (tuỳ chọn bật/tắt) + phân biệt lượt ôn theo lịch / luyện tự do.
-- Luật hạng nằm trong hàm rank_apply (chạy trên máy chủ) để client không tự sửa được điểm.

alter table public.reviews
  add column mode text not null default 'lich' check (mode in ('lich','tu_do'));
create index reviews_user_mode_time_idx on public.reviews (user_id, mode, reviewed_at);

-- tier: 0 = Đồng II, 1 = Đồng I, ... 13 = Thách Đấu I, 14+ = Thách Đấu (tier-13) sao.
create table public.rank_state (
  user_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  enabled boolean not null default false,
  nickname text check (nickname is null or length(nickname) between 2 and 24),
  tier int not null default 0 check (tier >= 0),
  points int not null default 0 check (points between 0 and 100),
  in_series boolean not null default false,
  series int not null default 0 check (series between 0 and 10),
  shields int not null default 2 check (shields between 0 and 2),
  best_tier int not null default 0,
  updated_at timestamptz not null default now()
);

create table public.rank_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  source text not null check (source in ('lich','tu_do','cau')),
  word_id uuid references public.words(id) on delete set null,
  correct boolean not null,
  delta int not null,
  event text check (event in ('vao_chuoi','len_hang','mat_chuoi','mat_khien','rot_hang')),
  tier_after int not null,
  points_after int not null,
  created_at timestamptz not null default now()
);
create index rank_events_user_time_idx on public.rank_events (user_id, created_at);

alter table public.rank_state enable row level security;
alter table public.rank_events enable row level security;
-- Bảng xếp hạng: ai đăng nhập cũng xem được người đang bật xếp hạng (chỉ tên hiển thị + hạng, không có email).
create policy "rank_read" on public.rank_state for select to authenticated
  using (enabled or user_id = (select auth.uid()));
create policy "rank_events_own" on public.rank_events for select to authenticated
  using (user_id = (select auth.uid()));
-- Không có quyền ghi trực tiếp: mọi thay đổi đi qua 2 hàm dưới.

create or replace function public.rank_settings(p_enabled boolean, p_nickname text)
returns public.rank_state language plpgsql security definer set search_path = '' as $$
declare uid uuid := (select auth.uid()); r public.rank_state;
begin
  if uid is null then raise exception 'not signed in'; end if;
  insert into public.rank_state (user_id) values (uid) on conflict (user_id) do nothing;
  update public.rank_state set
    enabled = coalesce(p_enabled, enabled),
    nickname = case when p_nickname is null then nickname else nullif(btrim(p_nickname), '') end,
    updated_at = now()
  where user_id = uid returning * into r;
  return r;
end $$;

create or replace function public.rank_apply(p_source text, p_correct boolean, p_word uuid)
returns public.rank_state language plpgsql security definer set search_path = '' as $$
declare uid uuid := (select auth.uid()); r public.rank_state; d int := 0; ev text := null;
begin
  if uid is null then raise exception 'not signed in'; end if;
  if p_source not in ('lich','tu_do','cau') then raise exception 'bad source'; end if;
  insert into public.rank_state (user_id) values (uid) on conflict (user_id) do nothing;
  select * into r from public.rank_state where user_id = uid for update;
  if not r.enabled then return r; end if;
  if p_word is not null and not exists (select 1 from public.words w where w.id = p_word and w.user_id = uid) then
    raise exception 'bad word';
  end if;

  if r.in_series then
    if p_correct then
      r.series := r.series + 1;
      if r.series >= 10 then
        r.tier := r.tier + 1; r.points := 0; r.in_series := false; r.series := 0; r.shields := 2; ev := 'len_hang';
      end if;
    elsif p_source <> 'cau' then   -- câu đặt sai trong phiên học không làm mất chuỗi
      r.in_series := false; r.series := 0; r.points := 90; ev := 'mat_chuoi';
    end if;
  else
    d := case
      when p_source = 'lich'  then case when p_correct then 5 else -4 end
      when p_source = 'tu_do' then case when p_correct then 3 else -4 end
      else case when p_correct then 10 else 0 end end;
    if d > 0 then
      r.points := least(100, r.points + d);
      if r.points >= 100 then r.in_series := true; r.series := 0; ev := 'vao_chuoi'; end if;
    elsif d < 0 then
      if r.points > 0 then
        r.points := greatest(0, r.points + d);
      elsif r.tier > 0 then
        if r.shields > 0 then r.shields := r.shields - 1; ev := 'mat_khien';
        else r.tier := r.tier - 1; r.points := 70; r.shields := 2; ev := 'rot_hang';
        end if;
      end if;
    end if;
  end if;

  r.best_tier := greatest(r.best_tier, r.tier);
  update public.rank_state set tier = r.tier, points = r.points, in_series = r.in_series, series = r.series,
    shields = r.shields, best_tier = r.best_tier, updated_at = now() where user_id = uid;
  insert into public.rank_events (user_id, source, word_id, correct, delta, event, tier_after, points_after)
    values (uid, p_source, p_word, p_correct, d, ev, r.tier, r.points);
  return r;
end $$;

revoke execute on function public.rank_settings(boolean, text) from public, anon;
revoke execute on function public.rank_apply(text, boolean, uuid) from public, anon;
grant execute on function public.rank_settings(boolean, text) to authenticated;
grant execute on function public.rank_apply(text, boolean, uuid) to authenticated;
