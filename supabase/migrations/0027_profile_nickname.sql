-- Chuyển tên hiển thị từ rank_state sang profiles, để bỏ được bảng rank cũ mà không mất tên.
-- Chỉ thêm, không xoá gì. Bản app cũ vẫn chạy bình thường sau khi áp dụng.
alter table public.profiles add column if not exists nickname text
  check (nickname is null or length(nickname) between 2 and 24);

insert into public.profiles (user_id, nickname)
select r.user_id, btrim(r.nickname) from public.rank_state r
where length(btrim(r.nickname)) between 2 and 24
on conflict (user_id) do update set nickname = excluded.nickname;

create or replace function public.community_name() returns text
language sql stable security definer set search_path = '' as $$
  select coalesce((select nullif(nickname, '') from public.profiles where user_id = (select auth.uid())),
                  'Người học ' || upper(left((select auth.uid())::text, 4)));
$$;

create or replace function public.admin_list()
returns table (user_id uuid, email text, name text, is_owner boolean, granted_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'Chỉ quản trị viên mới xem được danh sách này.'; end if;
  return query
    select a.user_id, u.email::text,
           coalesce(nullif(p.nickname, ''), 'Người học ' || upper(left(a.user_id::text, 4))),
           a.is_owner, a.granted_at
    from public.app_admins a
    join auth.users u on u.id = a.user_id
    left join public.profiles p on p.user_id = a.user_id
    where not a.revoked
    order by a.is_owner desc, a.granted_at;
end $$;
