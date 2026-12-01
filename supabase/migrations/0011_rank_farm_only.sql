-- Chủ dự án chốt 2026-12-01:
--  1. Siêu tập trung: điểm cộng x2, điểm trừ x1.5 (−4 → −6).
--  2. Chỉ Luyện Rank (luyện Kho từ, source 'tu_do') được tính điểm hạng. Đặt câu ('cau') và
--     ôn theo lịch ('lich') không cộng/trừ nữa (chặn ở máy chủ để không lách được từ app).
-- Các nguồn cũ vẫn được nhận (không báo lỗi cho bản app cũ) nhưng không đổi gì.

create or replace function public.rank_apply(p_source text, p_correct boolean, p_word uuid)
returns public.rank_state language plpgsql security definer set search_path = '' as $$
declare uid uuid := (select auth.uid()); r public.rank_state; d int := 0; ev text := null; foc boolean;
begin
  if uid is null then raise exception 'not signed in'; end if;
  if p_source not in ('lich','tu_do','cau') then raise exception 'bad source'; end if;
  insert into public.rank_state (user_id) values (uid) on conflict (user_id) do nothing;
  select * into r from public.rank_state where user_id = uid for update;
  if not r.enabled then return r; end if;
  if p_source <> 'tu_do' then return r; end if;
  if p_word is not null and not exists (select 1 from public.words w where w.id = p_word and w.user_id = uid) then
    raise exception 'bad word';
  end if;

  d := case when p_correct then 3 else -4 end;
  foc := exists (select 1 from public.settings s where s.user_id = uid and s.learn_mode = 'focus');
  if foc then
    -- Siêu tập trung: cộng x2, trừ x1.5 (làm tròn lên).
    if d > 0 then d := d * 2; else d := -ceil(abs(d) * 1.5)::int; end if;
  end if;
  if d > 0 then
    r.points := r.points + d;
    -- Đủ 100 điểm: lên bậc ngay, điểm dư được giữ, hồi đủ 2 khiên.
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
  update public.rank_state set tier = r.tier, points = r.points, in_series = r.in_series, series = r.series,
    shields = r.shields, best_tier = r.best_tier, updated_at = now() where user_id = uid;
  insert into public.rank_events (user_id, source, word_id, correct, delta, event, tier_after, points_after)
    values (uid, p_source, p_word, p_correct, d, ev, r.tier, r.points);
  return r;
end $$;
