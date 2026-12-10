-- Ghi chú Công khai / Riêng tư (kiểu Facebook). Công khai = 1 bài loại 'note' trên Cộng đồng, nội dung tự đồng bộ khi chủ sửa.
-- Chuyển Riêng tư = ẩn bài (hidden), giữ cảm xúc/bình luận/lượt lưu; chỉ chủ (và quản trị viên) thấy.
-- Mọi người thả cảm xúc, bình luận và lưu (⭐) bản sao vào Sổ tay của mình (rpc community_save_note, mỗi người 1 lần).

alter table public.community_posts add column if not exists kind text not null default 'post' check (kind in ('post','note'));
alter table public.community_posts add column if not exists note_title text not null default '' check (length(note_title) <= 120);
alter table public.community_posts add column if not exists note_id uuid references public.notes(id) on delete set null;
alter table public.community_posts add column if not exists save_count int not null default 0;
alter table public.community_posts add column if not exists updated_at timestamptz;
alter table public.community_posts add column if not exists hidden boolean not null default false;
create index if not exists community_posts_note_rank_idx on public.community_posts (save_count desc, like_count desc) where kind = 'note' and not hidden;

-- Bài ẩn (ghi chú chuyển Riêng tư) chỉ chủ và quản trị viên đọc được.
drop policy if exists "cp_read" on public.community_posts;
create policy "cp_read" on public.community_posts for select to authenticated
  using (not hidden or user_id = (select auth.uid()) or (select public.is_admin()));
create unique index if not exists community_posts_note_uq on public.community_posts (note_id) where note_id is not null;

-- Bài ghi chú dài tối đa 20000 ký tự như ghi chú; bài thường vẫn 2000.
alter table public.community_posts drop constraint if exists community_posts_body_check;
alter table public.community_posts add constraint community_posts_body_check
  check (length(body) <= case when kind = 'note' then 20000 else 2000 end);

-- Chỉ chia sẻ được ghi chú của chính mình.
create or replace function public.community_note_check() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.kind = 'note' then
    if new.note_id is null or not exists (select 1 from public.notes where id = new.note_id and user_id = (select auth.uid())) then
      raise exception 'Chỉ chia sẻ được ghi chú của bạn.';
    end if;
    new.save_count := 0;
  else
    new.hidden := false;
    new.note_id := null; new.note_title := '';
  end if;
  return new;
end $$;
revoke execute on function public.community_note_check() from public, anon, authenticated;
create trigger community_posts_note_bi before insert on public.community_posts for each row execute function public.community_note_check();

-- Chủ bài được sửa (cập nhật bản ghi chú). Chỉ đổi được nội dung; số đếm, tác giả, loại bài giữ nguyên.
-- Chạy với quyền người gọi (không security definer): current_user = 'authenticated' chỉ khi app sửa trực tiếp;
-- các trigger đếm/rpc chạy dưới quyền chủ hàm nên không bị chặn.
create or replace function public.community_post_bu() returns trigger
language plpgsql set search_path = '' as $$
begin
  if current_user = 'authenticated' then
    new.id := old.id; new.user_id := old.user_id; new.author_name := old.author_name; new.kind := old.kind;
    new.note_id := old.note_id; new.like_count := old.like_count; new.comment_count := old.comment_count;
    new.save_count := old.save_count; new.created_at := old.created_at; new.images := old.images;
    new.updated_at := now();
  end if;
  return new;
end $$;
revoke execute on function public.community_post_bu() from public, anon, authenticated;
create trigger community_posts_bu before update on public.community_posts for each row execute function public.community_post_bu();
create policy "cp_update" on public.community_posts for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- Ai đã lưu ghi chú nào (đếm 1 lần mỗi người).
create table if not exists public.community_note_saves (
  post_id uuid not null references public.community_posts(id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);
alter table public.community_note_saves enable row level security;
create policy "cns_read_own" on public.community_note_saves for select to authenticated using (user_id = (select auth.uid()));

-- Thông báo: thêm loại 'save_note'.
alter table public.community_notifications drop constraint if exists community_notifications_kind_check;
alter table public.community_notifications add constraint community_notifications_kind_check
  check (kind in ('react_post','comment_post','reply_comment','react_comment','save_note'));

-- Lưu bản sao ghi chú vào Sổ tay của người bấm. Trả về id ghi chú mới.
create or replace function public.community_save_note(p_post uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); p record; nid uuid;
begin
  if me is null then raise exception 'Bạn cần đăng nhập.'; end if;
  select * into p from public.community_posts where id = p_post and kind = 'note' and not hidden;
  if not found then raise exception 'Ghi chú này không còn công khai.'; end if;
  if p.user_id = me then raise exception 'Đây là ghi chú của bạn.'; end if;
  if exists (select 1 from public.community_note_saves where post_id = p_post and user_id = me) then
    raise exception 'Bạn đã lưu ghi chú này vào Sổ tay rồi.';
  end if;
  if (select count(*) from public.notes where user_id = me) >= 2000 then raise exception 'Sổ tay đã đủ 2000 ghi chú.'; end if;
  insert into public.notes (user_id, title, body)
    values (me, left(p.note_title, 120),
            left(p.body || E'\n\n— Lưu từ ghi chú của ' || p.author_name || ' trên Cộng đồng Tageswort', 20000))
    returning id into nid;
  insert into public.community_note_saves (post_id, user_id) values (p_post, me);
  update public.community_posts set save_count = (select count(*) from public.community_note_saves where post_id = p_post) where id = p_post;
  perform public.community_notify(p.user_id, 'save_note', p_post, null, null);
  return nid;
end $$;
revoke execute on function public.community_save_note(uuid) from public, anon;
grant execute on function public.community_save_note(uuid) to authenticated;

-- Bảng tin "Nổi bật": bài (và ghi chú công khai) càng được yêu thích càng nổi lên, bài mới vẫn có cơ hội (giảm dần theo tuổi bài).
-- Điểm = (cảm xúc + 2×bình luận + 3×lượt lưu + 1) / (số giờ + 2)^1.5. Chạy với quyền người gọi nên RLS vẫn áp dụng.
create or replace function public.community_feed(p_kind text, p_from int, p_limit int)
returns setof public.community_posts language sql stable set search_path = '' as $$
  select * from public.community_posts
  where not hidden and (p_kind is null or kind = p_kind)
  order by (like_count + 2 * comment_count + 3 * save_count + 1)
           / power(extract(epoch from (now() - created_at)) / 3600.0 + 2, 1.5) desc, created_at desc
  offset greatest(p_from, 0) limit least(greatest(p_limit, 1), 50);
$$;
revoke execute on function public.community_feed(text, int, int) from public, anon;
grant execute on function public.community_feed(text, int, int) to authenticated;
