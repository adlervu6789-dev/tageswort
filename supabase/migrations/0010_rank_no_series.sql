-- Bỏ chuỗi thăng hạng 10 câu (chủ dự án chốt 2026-12-01): đủ 100 điểm là lên bậc ngay,
-- điểm dư giữ lại, hồi đủ 2 khiên. Sai vẫn trừ điểm; ở 0 điểm mất khiên, hết khiên rớt bậc (70 điểm).
-- Ai đang trong chuỗi: lên bậc luôn. Cột in_series/series giữ lại nhưng không dùng nữa.

update public.rank_state
   set tier = tier + 1, points = 0, in_series = false, series = 0, shields = 2,
       best_tier = greatest(best_tier, tier + 1), updated_at = now()
 where in_series;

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

  d := case
    when p_source = 'lich'  then case when p_correct then 5 else -4 end
    when p_source = 'tu_do' then case when p_correct then 3 else -4 end
    else case when p_correct then 10 else 0 end end;
  -- Siêu tập trung: điểm cộng x2 (điểm trừ giữ nguyên).
  if d > 0 and exists (select 1 from public.settings s where s.user_id = uid and s.learn_mode = 'focus') then
    d := d * 2;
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

