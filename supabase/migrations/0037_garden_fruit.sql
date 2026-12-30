-- Midgard đợt 2: luyện phản xạ và quả. Chỉ thêm mới, không sửa hay xoá gì đang có.
-- reflex_answers: mỗi lượt phản xạ của một từ (3 giây nhớ, 3 giây chọn). ms = thời gian từ lúc hiện đáp án tới lúc bấm.
create table if not exists public.reflex_answers (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  word_id uuid not null references public.words(id) on delete cascade,
  correct boolean not null,
  ms int check (ms between 0 and 3000),
  created_at timestamptz not null default now(),
  check (ms is not null or not correct)
);
create index if not exists reflex_answers_word_idx on public.reflex_answers (word_id, created_at);
create index if not exists reflex_answers_user_idx on public.reflex_answers (user_id, created_at);
alter table public.reflex_answers enable row level security;
create policy "own_reflex_read" on public.reflex_answers for select to authenticated using (user_id = (select auth.uid()));
create policy "own_reflex_add" on public.reflex_answers for insert to authenticated
  with check (user_id = (select auth.uid()) and exists (select 1 from public.words w where w.id = word_id and w.user_id = (select auth.uid())));

-- fruits: từ đã kết trái. step = số nấc đã chín (0-5), due_date = ngày kiểm tra nấc tiếp theo, picked_at = đã hái.
-- Người dùng chỉ đọc; mọi thay đổi đi qua ba hàm bên dưới để không ai tự ghi quả cho mình.
create table if not exists public.fruits (
  word_id uuid primary key references public.words(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  green_at timestamptz not null default now(),
  step smallint not null default 0 check (step between 0 and 5),
  due_date date,
  picked_at timestamptz,
  check ((step = 5) = (due_date is null)),
  check (picked_at is null or step = 5)
);
create index if not exists fruits_user_idx on public.fruits (user_id, due_date);
alter table public.fruits enable row level security;
create policy "own_fruits_read" on public.fruits for select to authenticated using (user_id = (select auth.uid()));

-- Ngày trên máy người dùng, chỉ được lệch tối đa một ngày so với giờ quốc tế.
create or replace function public.garden_day(p_today date)
returns date language sql stable set search_path = '' as $$
  select least(greatest(coalesce(p_today, (now() at time zone 'utc')::date), (now() at time zone 'utc')::date - 1), (now() at time zone 'utc')::date + 1);
$$;

-- Hoa kết trái: gặp từ 40 lần, đúng 90% trong 20 lần gặp gần nhất, và có 5 lượt phản xạ liền nhau đúng ít nhất 4.
-- Từng đạt là được, sau đó có sai cũng không mất.
create or replace function public.garden_green(p_words uuid[], p_today date)
returns setof public.fruits language plpgsql security definer set search_path = '' as $$
declare v_user uuid := auth.uid();
begin
  if v_user is null then raise exception 'Cần đăng nhập.'; end if;
  return query
  insert into public.fruits (word_id, user_id, due_date)
  select w.id, v_user, public.garden_day(p_today) + 15
  from public.words w
  where w.id = any(p_words[1:500]) and w.user_id = v_user and w.status <> 'moi'
    and exists (
      select 1 from (
        select row_number() over (order by r.reviewed_at, r.id) n,
               count(*) filter (where r.correct) over (order by r.reviewed_at, r.id rows between 19 preceding and current row) ok
        from public.reviews r where r.word_id = w.id and r.user_id = v_user and r.question_type <> 'tra_cuu') x
      where x.n >= 40 and x.ok >= 18)
    and exists (
      select 1 from (
        select row_number() over (order by a.created_at, a.id) n,
               count(*) filter (where a.correct) over (order by a.created_at, a.id rows between 4 preceding and current row) ok
        from public.reflex_answers a where a.word_id = w.id and a.user_id = v_user) y
      where y.n >= 5 and y.ok >= 4)
  on conflict (word_id) do nothing
  returning *;
end;
$$;

-- Kiểm tra một quả xanh đã đến ngày. Đúng: thêm một nấc, lần sau hỏi lại sau 20, 30, 40, 60 ngày. Sai: mai thử lại nấc này.
create or replace function public.garden_ripen(p_word uuid, p_ok boolean, p_answer text, p_today date)
returns public.fruits language plpgsql security definer set search_path = '' as $$
declare v_user uuid := auth.uid(); v_day date := public.garden_day(p_today); f public.fruits; v_gap int[] := array[15, 20, 30, 40, 60];
begin
  if v_user is null then raise exception 'Cần đăng nhập.'; end if;
  if p_ok is null then raise exception 'Thiếu kết quả.'; end if;
  select * into f from public.fruits where word_id = p_word and user_id = v_user for update;
  if not found or f.step = 5 or f.due_date > v_day then raise exception 'Quả này chưa đến ngày kiểm tra.'; end if;
  insert into public.reviews (user_id, word_id, question_type, answer, correct, mode) values (v_user, p_word, 'go_tu', left(p_answer, 200), p_ok, 'tu_do');
  update public.fruits set
    step = case when p_ok then f.step + 1 else f.step end,
    due_date = case when not p_ok then v_day + 1 when f.step = 4 then null else v_day + v_gap[f.step + 2] end
  where word_id = p_word returning * into f;
  return f;
end;
$$;

-- Hái quả đã chín đủ 5 nấc.
create or replace function public.garden_pick(p_word uuid)
returns public.fruits language plpgsql security definer set search_path = '' as $$
declare f public.fruits;
begin
  update public.fruits set picked_at = coalesce(picked_at, now()) where word_id = p_word and user_id = auth.uid() and step = 5 returning * into f;
  if not found then raise exception 'Quả này chưa chín.'; end if;
  return f;
end;
$$;

revoke all on function public.garden_green(uuid[], date), public.garden_ripen(uuid, boolean, text, date), public.garden_pick(uuid) from public, anon;
grant execute on function public.garden_green(uuid[], date), public.garden_ripen(uuid, boolean, text, date), public.garden_pick(uuid) to authenticated;
revoke insert, update, delete, truncate on public.fruits from anon, authenticated;
revoke update, delete, truncate on public.reflex_answers from anon, authenticated;
