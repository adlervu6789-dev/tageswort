-- Cộng đồng (chủ dự án chốt 2026-12-02): trả lời bình luận (1 tầng), thả cảm xúc ở bài và bình luận
-- (chỉ 8 biểu tượng: 😍 🤣 😂 👌 👍 🤝 🇩🇪 🇻🇳), thông báo kiểu Facebook. Không xoá gì.

-- Cảm xúc ở bài: dùng lại bảng community_likes, thêm cột emoji (lượt thích cũ = 👍). Mỗi người 1 cảm xúc/bài, đổi được.
alter table public.community_likes add column if not exists emoji text not null default '👍'
  check (emoji in ('😍','🤣','😂','👌','👍','🤝','🇩🇪','🇻🇳'));
create policy "cl_update" on public.community_likes for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- Trả lời bình luận: parent_id luôn trỏ về bình luận gốc (1 tầng).
alter table public.community_comments add column if not exists parent_id uuid references public.community_comments(id) on delete cascade;
create index if not exists community_comments_parent_idx on public.community_comments (parent_id);

create or replace function public.community_comment_parent() returns trigger
language plpgsql security definer set search_path = '' as $$
declare top uuid; pp uuid;
begin
  if new.parent_id is not null then
    select parent_id, post_id into top, pp from public.community_comments where id = new.parent_id;
    if pp is null or pp <> new.post_id then raise exception 'bad parent'; end if;
    if top is not null then new.parent_id := top; end if;
  end if;
  return new;
end $$;
revoke execute on function public.community_comment_parent() from public, anon, authenticated;
create trigger community_comments_parent before insert on public.community_comments
  for each row execute function public.community_comment_parent();

-- Cảm xúc ở bình luận.
create table if not exists public.community_comment_reactions (
  comment_id uuid not null references public.community_comments(id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  emoji text not null check (emoji in ('😍','🤣','😂','👌','👍','🤝','🇩🇪','🇻🇳')),
  created_at timestamptz not null default now(),
  primary key (comment_id, user_id)
);
create index if not exists ccr_user_idx on public.community_comment_reactions (user_id);
alter table public.community_comment_reactions enable row level security;
create policy "ccr_read" on public.community_comment_reactions for select to authenticated using (true);
create policy "ccr_insert" on public.community_comment_reactions for insert to authenticated with check (user_id = (select auth.uid()));
create policy "ccr_update" on public.community_comment_reactions for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "ccr_delete" on public.community_comment_reactions for delete to authenticated using (user_id = (select auth.uid()));

-- Thông báo (app chỉ hiện 60 ngày gần nhất): máy chủ tự tạo, mỗi người chỉ đọc/sửa (đã đọc)/xoá thông báo của mình.
create table if not exists public.community_notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  actor_id uuid not null references auth.users(id) on delete cascade,
  actor_name text not null default '',
  kind text not null check (kind in ('react_post','comment_post','reply_comment','react_comment')),
  post_id uuid not null references public.community_posts(id) on delete cascade,
  comment_id uuid references public.community_comments(id) on delete cascade,
  emoji text,
  read boolean not null default false,
  gone boolean not null default false, -- người đó đã bỏ cảm xúc: ẩn thông báo

  created_at timestamptz not null default now()
);
create index if not exists cn_user_time_idx on public.community_notifications (user_id, created_at desc);
create index if not exists cn_actor_idx on public.community_notifications (actor_id);
create index if not exists cn_post_idx on public.community_notifications (post_id);
create index if not exists cn_comment_idx on public.community_notifications (comment_id);
alter table public.community_notifications enable row level security;
create policy "cn_read" on public.community_notifications for select to authenticated using (user_id = (select auth.uid()));
create policy "cn_update" on public.community_notifications for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "cn_delete" on public.community_notifications for delete to authenticated using (user_id = (select auth.uid()));

create or replace function public.community_notify(p_to uuid, p_kind text, p_post uuid, p_comment uuid, p_emoji text)
returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid());
begin
  if p_to is null or me is null or p_to = me then return; end if;
  -- Thả lại cảm xúc sau khi đã bỏ: hiện lại thông báo cũ thay vì tạo thêm.
  if p_kind in ('react_post','react_comment') then
    update public.community_notifications set gone = false, emoji = p_emoji, read = false, created_at = now()
      where user_id = p_to and actor_id = me and kind = p_kind and post_id = p_post and comment_id is not distinct from p_comment;
    if found then return; end if;
  end if;
  insert into public.community_notifications (user_id, actor_id, actor_name, kind, post_id, comment_id, emoji)
    values (p_to, me, public.community_name(), p_kind, p_post, p_comment, p_emoji);
end $$;
revoke execute on function public.community_notify(uuid, text, uuid, uuid, text) from public, anon, authenticated;

create or replace function public.community_notify_trg() returns trigger
language plpgsql security definer set search_path = '' as $$
declare owner uuid; powner uuid; me uuid := (select auth.uid());
begin
  if tg_table_name = 'community_likes' then
    if tg_op = 'INSERT' then
      select user_id into owner from public.community_posts where id = new.post_id;
      perform public.community_notify(owner, 'react_post', new.post_id, null, new.emoji);
    elsif tg_op = 'UPDATE' then
      update public.community_notifications set emoji = new.emoji
        where kind = 'react_post' and actor_id = new.user_id and post_id = new.post_id;
    else
      update public.community_notifications set gone = true where kind = 'react_post' and actor_id = old.user_id and post_id = old.post_id;
    end if;
  elsif tg_table_name = 'community_comment_reactions' then
    if tg_op = 'INSERT' then
      select user_id, post_id into owner, powner from public.community_comments where id = new.comment_id;
      perform public.community_notify(owner, 'react_comment', powner, new.comment_id, new.emoji);
    elsif tg_op = 'UPDATE' then
      update public.community_notifications set emoji = new.emoji
        where kind = 'react_comment' and actor_id = new.user_id and comment_id = new.comment_id;
    else
      update public.community_notifications set gone = true where kind = 'react_comment' and actor_id = old.user_id and comment_id = old.comment_id;
    end if;
  else -- community_comments (chỉ INSERT)
    select user_id into powner from public.community_posts where id = new.post_id;
    if new.parent_id is not null then
      select user_id into owner from public.community_comments where id = new.parent_id;
      perform public.community_notify(owner, 'reply_comment', new.post_id, new.id, null);
    end if;
    if powner is distinct from owner or new.parent_id is null then
      perform public.community_notify(powner, 'comment_post', new.post_id, new.id, null);
    end if;
  end if;
  return null;
end $$;
revoke execute on function public.community_notify_trg() from public, anon, authenticated;
create trigger community_likes_notify after insert or update of emoji or delete on public.community_likes
  for each row execute function public.community_notify_trg();
create trigger ccr_notify after insert or update of emoji or delete on public.community_comment_reactions
  for each row execute function public.community_notify_trg();
create trigger community_comments_notify after insert on public.community_comments
  for each row execute function public.community_notify_trg();
