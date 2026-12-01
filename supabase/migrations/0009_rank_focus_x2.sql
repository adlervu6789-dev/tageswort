-- Siêu tập trung (settings.learn_mode = 'focus'): điểm hạng cộng x2. Điểm trừ, chuỗi, khiên giữ nguyên.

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
    elsif p_source <> 'cau' then
      r.in_series := false; r.series := 0; r.points := 90; ev := 'mat_chuoi';
    end if;
  else
    d := case
      when p_source = 'lich'  then case when p_correct then 5 else -4 end
      when p_source = 'tu_do' then case when p_correct then 3 else -4 end
      else case when p_correct then 10 else 0 end end;
    -- Siêu tập trung: điểm cộng x2 (điểm trừ giữ nguyên).
    if d > 0 and exists (select 1 from public.settings s where s.user_id = uid and s.learn_mode = 'focus') then
      d := d * 2;
    end if;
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

