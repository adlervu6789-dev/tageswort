-- Chủ dự án chốt 2026-12-02:
--  1. Ảnh đại diện: bảng profiles (ai đăng nhập cũng xem được) + kho ảnh riêng tư 'avatars'.
--  2. Mọi phần ôn tập được tính điểm hạng khi bật Xếp hạng: ôn theo lịch ('lich'), Luyện Rank Kho từ ('tu_do'),
--     ôn tập động từ ('dong_tu'). Đặt câu ('cau'), Sổ lỗi, Học nhanh: không tính.
--  3. Cộng nhiều hơn trừ: đúng +4, sai −3. Siêu tập trung: cộng x2, trừ x1.5 (+8/−5).
--  4. Chống cày điểm: mỗi từ/động từ chỉ tính điểm tối đa 3 lượt mỗi ngày (giờ Đức).

create table public.profiles (
  user_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  avatar_path text check (avatar_path is null or length(avatar_path) <= 200),
  updated_at timestamptz not null default now()
);
alter table public.profiles enable row level security;
create policy "profiles_read" on public.profiles for select to authenticated using (true);
create policy "profiles_insert" on public.profiles for insert to authenticated with check (user_id = (select auth.uid()));
create policy "profiles_update" on public.profiles for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', false, 307200, array['image/jpeg','image/webp'])
on conflict (id) do nothing;
create policy "avatars_read" on storage.objects for select to authenticated using (bucket_id = 'avatars');
create policy "avatars_insert" on storage.objects for insert to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "avatars_update" on storage.objects for update to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "avatars_delete" on storage.objects for delete to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- Không xoá gì: hàm rank_apply cũ được thay tại chỗ; động từ dùng hàm mới rank_apply_verb
-- (ghi nguồn 'tu_do', item_key 'v:<mã động từ>').
alter table public.rank_events add column if not exists item_key text check (item_key is null or length(item_key) <= 120);
create index if not exists rank_events_item_day_idx on public.rank_events (user_id, item_key, created_at);

-- Phần chung: cộng/trừ điểm cho một mục (k), có giới hạn 3 lượt/ngày.
create or replace function public.rank_score(uid uuid, p_source text, p_correct boolean, p_word uuid, k text)
returns public.rank_state language plpgsql security definer set search_path = '' as $$
declare r public.rank_state; d int := 0; ev text := null; foc boolean; used int;
begin
  select * into r from public.rank_state where user_id = uid for update;
  select count(*) into used from public.rank_events e
    where e.user_id = uid and e.item_key = k and e.delta <> 0
      and (e.created_at at time zone 'Europe/Berlin')::date = (now() at time zone 'Europe/Berlin')::date;
  if used < 3 then
    d := case when p_correct then 4 else -3 end;
    foc := exists (select 1 from public.settings s where s.user_id = uid and s.learn_mode = 'focus');
    if foc then
      if d > 0 then d := d * 2; else d := -ceil(abs(d) * 1.5)::int; end if;
    end if;
  end if;
  if d > 0 then
    r.points := r.points + d;
    if r.points >= 100 then
      r.tier := r.tier + 1; r.points := least(99, r.points - 100); r.shields := 2; ev := 'len_hang';
    end if;
  elsif d < 0 then
    if r.points > 0 then
      r.points := greatest(0, r.points + d);
    elsif r.tier > 0 then
      if r.shields > 0 then r.shields := r.shields - 1; ev := 'mat_khien';
      else r.tier := r.tier - 1; r.points := 70; r.shields := 2; ev := 'rot_hang';
      end if;
    end if;
  end if;
  r.best_tier := greatest(r.best_tier, r.tier);
  update public.rank_state set tier = r.tier, points = r.points, shields = r.shields, best_tier = r.best_tier, updated_at = now()
    where user_id = uid;
  insert into public.rank_events (user_id, source, word_id, item_key, correct, delta, event, tier_after, points_after)
    values (uid, p_source, p_word, k, p_correct, d, ev, r.tier, r.points);
  return r;
end $$;
revoke execute on function public.rank_score(uuid, text, boolean, uuid, text) from public, anon, authenticated;

-- Từ trong Kho từ: ôn theo lịch ('lich') và Luyện Rank ('tu_do') đều tính điểm; đặt câu ('cau') không tính.
create or replace function public.rank_apply(p_source text, p_correct boolean, p_word uuid)
returns public.rank_state language plpgsql security definer set search_path = '' as $$
declare uid uuid := (select auth.uid()); r public.rank_state;
begin
  if uid is null then raise exception 'not signed in'; end if;
  if p_source not in ('lich','tu_do','cau') then raise exception 'bad source'; end if;
  insert into public.rank_state (user_id) values (uid) on conflict (user_id) do nothing;
  select * into r from public.rank_state where user_id = uid;
  if not r.enabled or p_source = 'cau' then return r; end if;
  if p_word is null or not exists (select 1 from public.words w where w.id = p_word and w.user_id = uid) then
    raise exception 'bad word';
  end if;
  return public.rank_score(uid, p_source, p_correct, p_word, 'w:' || p_word::text);
end $$;

-- Động từ (ôn theo lịch, luyện tự do, Luyện Rank sau Kho từ).
create or replace function public.rank_apply_verb(p_correct boolean, p_verb text)
returns public.rank_state language plpgsql security definer set search_path = '' as $$
declare uid uuid := (select auth.uid()); r public.rank_state; v text := nullif(btrim(p_verb), '');
begin
  if uid is null then raise exception 'not signed in'; end if;
  if v is null or length(v) > 120 then raise exception 'bad verb'; end if;
  insert into public.rank_state (user_id) values (uid) on conflict (user_id) do nothing;
  select * into r from public.rank_state where user_id = uid;
  if not r.enabled then return r; end if;
  return public.rank_score(uid, 'tu_do', p_correct, null, 'v:' || v);
end $$;
revoke execute on function public.rank_apply_verb(boolean, text) from public, anon;
grant execute on function public.rank_apply_verb(boolean, text) to authenticated;
