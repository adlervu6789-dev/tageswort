-- Nạp câu hỏi bằng AI: kho câu hỏi đã nạp + kết quả làm bài. KHÔNG liên quan tới xếp hạng.
-- Mỗi người chỉ thấy dữ liệu của mình. Chỉ thêm mới, không đụng bảng cũ.
create table if not exists public.ai_questions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  area text not null check (area in ('gram', 'vocab', 'verb', 'loi', 'noi')),
  topic text not null check (length(topic) between 1 and 40),          -- mã chủ điểm; phần nói: số phần 1–21
  ref text check (ref is null or length(ref) <= 200),                   -- từ hoặc động từ được hỏi
  level text check (level is null or level in ('A1', 'A2', 'B1', 'B2')),
  diff text not null default 'tb' check (diff in ('de', 'tb', 'kho')),
  qtype text not null check (qtype in ('M', 'L', 'O', 'U', 'E', 'DE')), -- DE = đề nói
  data jsonb not null check (octet_length(data::text) <= 16000),
  hash text not null check (length(hash) between 1 and 60),             -- dấu vân tay, chống nạp trùng
  tries int not null default 0 check (tries >= 0),
  rights int not null default 0 check (rights >= 0),
  streak smallint not null default 0 check (streak >= 0),
  last_ok boolean,
  last_at timestamptz,
  due_date date,
  hidden boolean not null default false,                                -- người dùng báo câu sai / khó hiểu
  created_at timestamptz not null default now(),
  unique (user_id, area, hash)
);
create index if not exists ai_questions_user_area on public.ai_questions (user_id, area, created_at desc);
alter table public.ai_questions enable row level security;
create policy "aiq_own_select" on public.ai_questions for select to authenticated using (user_id = (select auth.uid()));
create policy "aiq_own_insert" on public.ai_questions for insert to authenticated with check (user_id = (select auth.uid()));
create policy "aiq_own_update" on public.ai_questions for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "aiq_own_delete" on public.ai_questions for delete to authenticated using (user_id = (select auth.uid()));

create table if not exists public.ai_answers (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  question_id uuid references public.ai_questions(id) on delete set null,
  run_id uuid not null,                                                 -- một lượt làm bài; gửi lại không bị ghi đôi
  area text not null check (area in ('gram', 'vocab', 'verb', 'loi', 'noi')),
  topic text not null check (length(topic) between 1 and 40),
  ref text check (ref is null or length(ref) <= 200),
  level text,
  diff text,
  qtype text,
  correct boolean not null,
  helped boolean not null default false,                                -- đã xem gợi ý hoặc đáp án
  first boolean not null default true,                                  -- lần đầu gặp câu này
  answer text check (answer is null or length(answer) <= 500),
  created_at timestamptz not null default now(),
  unique (run_id, question_id)
);
create index if not exists ai_answers_user_time on public.ai_answers (user_id, created_at desc);
create index if not exists ai_answers_question on public.ai_answers (question_id);
alter table public.ai_answers enable row level security;
create policy "aia_own_select" on public.ai_answers for select to authenticated using (user_id = (select auth.uid()));
create policy "aia_own_insert" on public.ai_answers for insert to authenticated with check (user_id = (select auth.uid()));

-- Ghi một lượt làm bài: thêm câu trả lời và cập nhật lịch ôn của từng câu trong cùng một lần.
-- p_rows: [{ "id": uuid, "ok": bool, "h": bool, "u": text }]. Đúng liên tiếp: ôn sau 3, 7, 14, 30 ngày; sai: hôm sau.
create or replace function public.ai_save_run(p_run uuid, p_today date, p_rows jsonb)
returns int
language plpgsql
security invoker
set search_path = ''
as $$
declare
  r record;
  q public.ai_questions%rowtype;
  n int := 0;
  s int;
begin
  if jsonb_typeof(p_rows) is distinct from 'array' or jsonb_array_length(p_rows) > 100 then
    raise exception 'invalid rows';
  end if;
  if p_today < current_date - 1 or p_today > current_date + 1 then
    raise exception 'invalid day';
  end if;
  for r in select (e->>'id')::uuid as id, (e->>'ok')::boolean as ok, coalesce((e->>'h')::boolean, false) as h, left(e->>'u', 500) as u
           from jsonb_array_elements(p_rows) e loop
    select * into q from public.ai_questions where id = r.id and user_id = (select auth.uid()) for update;
    if not found then continue; end if;
    insert into public.ai_answers (question_id, run_id, area, topic, ref, level, diff, qtype, correct, helped, first, answer)
      values (q.id, p_run, q.area, q.topic, q.ref, q.level, q.diff, q.qtype, r.ok, r.h, q.tries = 0, r.u)
      on conflict (run_id, question_id) do nothing;
    if not found then continue; end if;
    s := case when r.ok and not r.h then q.streak + 1 else 0 end;
    update public.ai_questions set tries = q.tries + 1, rights = q.rights + (case when r.ok then 1 else 0 end), streak = s,
      last_ok = r.ok, last_at = now(),
      due_date = p_today + (case when s = 0 then 1 when s = 1 then 3 when s = 2 then 7 when s = 3 then 14 else 30 end)
      where id = q.id;
    n := n + 1;
  end loop;
  return n;
end;
$$;
revoke all on function public.ai_save_run(uuid, date, jsonb) from public, anon;
grant execute on function public.ai_save_run(uuid, date, jsonb) to authenticated;
