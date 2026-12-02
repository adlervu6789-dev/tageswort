-- Cộng đồng: bảng tin đơn giản. Chỉ người đã đăng nhập xem/đăng. Chữ + tối đa 4 ảnh, thích, bình luận, báo cáo.
-- Tên hiển thị lấy từ rank_state.nickname (đặt trong Cài đặt), không lộ email.

create or replace function public.community_name() returns text
language sql stable security definer set search_path = '' as $$
  select coalesce((select nickname from public.rank_state where user_id = (select auth.uid())),
                  'Người học ' || upper(left((select auth.uid())::text, 4)));
$$;
revoke execute on function public.community_name() from public, anon;
grant execute on function public.community_name() to authenticated;

create table public.community_posts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  author_name text not null default '',
  body text not null default '' check (length(body) <= 2000),
  images text[] not null default '{}' check (cardinality(images) <= 4),
  like_count int not null default 0,
  comment_count int not null default 0,
  created_at timestamptz not null default now(),
  check (length(btrim(body)) > 0 or cardinality(images) > 0)
);
create index community_posts_time_idx on public.community_posts (created_at desc);

create table public.community_likes (
  post_id uuid not null references public.community_posts(id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);
create index community_likes_user_idx on public.community_likes (user_id);

create table public.community_comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.community_posts(id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  author_name text not null default '',
  body text not null check (length(btrim(body)) between 1 and 500),
  created_at timestamptz not null default now()
);
create index community_comments_post_idx on public.community_comments (post_id, created_at);
create index community_comments_user_idx on public.community_comments (user_id);

create table public.community_reports (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.community_posts(id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  reason text check (reason is null or length(reason) <= 300),
  created_at timestamptz not null default now(),
  unique (post_id, user_id)
);
create index community_reports_user_idx on public.community_reports (user_id);

-- Điền tên + chặn spam (tối đa 20 bài, 100 bình luận mỗi ngày) + đếm thích/bình luận.
create or replace function public.community_before_insert() returns trigger
language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  new.user_id := (select auth.uid());
  new.author_name := public.community_name();
  new.created_at := now();
  if tg_table_name = 'community_posts' then
    new.like_count := 0; new.comment_count := 0;
    select count(*) into n from public.community_posts where user_id = new.user_id and created_at > now() - interval '1 day';
    if n >= 20 then raise exception 'Bạn đã đăng 20 bài trong 24 giờ. Thử lại sau nhé.'; end if;
  else
    select count(*) into n from public.community_comments where user_id = new.user_id and created_at > now() - interval '1 day';
    if n >= 100 then raise exception 'Bạn đã bình luận 100 lần trong 24 giờ. Thử lại sau nhé.'; end if;
  end if;
  return new;
end $$;
create trigger community_posts_bi before insert on public.community_posts for each row execute function public.community_before_insert();
create trigger community_comments_bi before insert on public.community_comments for each row execute function public.community_before_insert();

create or replace function public.community_counts() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_table_name = 'community_likes' then
    update public.community_posts set like_count = (select count(*) from public.community_likes where post_id = coalesce(new.post_id, old.post_id))
      where id = coalesce(new.post_id, old.post_id);
  else
    update public.community_posts set comment_count = (select count(*) from public.community_comments where post_id = coalesce(new.post_id, old.post_id))
      where id = coalesce(new.post_id, old.post_id);
  end if;
  return null;
end $$;
create trigger community_likes_cnt after insert or delete on public.community_likes for each row execute function public.community_counts();
create trigger community_comments_cnt after insert or delete on public.community_comments for each row execute function public.community_counts();
revoke execute on function public.community_before_insert() from public, anon, authenticated;
revoke execute on function public.community_counts() from public, anon, authenticated;

alter table public.community_posts enable row level security;
alter table public.community_likes enable row level security;
alter table public.community_comments enable row level security;
alter table public.community_reports enable row level security;

create policy "cp_read" on public.community_posts for select to authenticated using (true);
create policy "cp_insert" on public.community_posts for insert to authenticated with check (user_id = (select auth.uid()));
create policy "cp_delete" on public.community_posts for delete to authenticated
  using (user_id = (select auth.uid()) or (select public.is_admin()));

create policy "cl_read" on public.community_likes for select to authenticated using (true);
create policy "cl_insert" on public.community_likes for insert to authenticated with check (user_id = (select auth.uid()));
create policy "cl_delete" on public.community_likes for delete to authenticated using (user_id = (select auth.uid()));

create policy "cc_read" on public.community_comments for select to authenticated using (true);
create policy "cc_insert" on public.community_comments for insert to authenticated with check (user_id = (select auth.uid()));
create policy "cc_delete" on public.community_comments for delete to authenticated
  using (user_id = (select auth.uid()) or (select public.is_admin()));

create policy "cr_read" on public.community_reports for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_admin()));
create policy "cr_insert" on public.community_reports for insert to authenticated with check (user_id = (select auth.uid()));
create policy "cr_delete" on public.community_reports for delete to authenticated
  using (user_id = (select auth.uid()) or (select public.is_admin()));

-- Kho ảnh riêng tư (chỉ người đăng nhập xem qua link ký tạm). Mỗi ảnh ≤ 1 MB, JPEG/WebP. Đường dẫn: <user_id>/<tên>.jpg
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('community', 'community', false, 1048576, array['image/jpeg','image/webp'])
on conflict (id) do nothing;

create policy "community_img_read" on storage.objects for select to authenticated
  using (bucket_id = 'community');
create policy "community_img_insert" on storage.objects for insert to authenticated
  with check (bucket_id = 'community' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "community_img_delete" on storage.objects for delete to authenticated
  using (bucket_id = 'community' and ((storage.foldername(name))[1] = (select auth.uid())::text or (select public.is_admin())));
