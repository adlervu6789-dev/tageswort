-- Bong bóng "Báo lỗi / Góp ý": gửi ngay tại màn đang dùng, kể cả khi chưa đăng nhập, kèm tối đa một ảnh.
-- Chỉ thêm mới, không đổi bảng feedback: bản web đang chạy không biết góp ý của khách (user_id trống) nên phải để bảng riêng.
-- Không ai ghi thẳng vào bảng. Mọi tin đi qua gop_y_gui(), nơi máy chủ kiểm tra số lần gửi, độ dài, cỡ và loại ảnh.
-- Ảnh nằm trong cơ sở dữ liệu, không nằm ở kho ảnh, vì kho ảnh sẽ phải mở cho người lạ tải lên. Chỉ quản trị viên xem được ảnh.

create table public.gop_y (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade, -- trống: gửi khi chưa đăng nhập
  kind text not null check (kind in ('loi', 'y_tuong')),
  body text not null check (char_length(btrim(body)) between 3 and 2000),
  page text check (char_length(page) <= 60),      -- 'gioi-2' khi gửi trong một giới, giống bảng feedback
  screen text check (char_length(screen) <= 160), -- tên màn hình
  device text check (char_length(device) <= 300), -- loại máy, trình duyệt, cỡ màn hình
  has_image boolean not null default false,
  status text not null default 'moi' check (status in ('moi', 'da_xem', 'xong')),
  created_at timestamptz not null default now()
);
create index gop_y_time_idx on public.gop_y (created_at desc);
create index gop_y_user_idx on public.gop_y (user_id);

create table public.gop_y_anh (
  id uuid primary key references public.gop_y(id) on delete cascade,
  jpg bytea not null check (octet_length(jpg) <= 420000),
  bytes integer not null
);

-- Đếm số lần gửi. Chỉ lưu số ô rút gọn, không lưu địa chỉ mạng hay mã tài khoản (khách: 1 trong 65.536 ô).
create table public.gop_y_dem (
  slot text primary key,
  since timestamptz not null,
  n integer not null
);

alter table public.gop_y enable row level security;
alter table public.gop_y_anh enable row level security;
alter table public.gop_y_dem enable row level security;
revoke all on public.gop_y, public.gop_y_anh, public.gop_y_dem from anon, authenticated;
grant select, delete on public.gop_y to authenticated;
grant update (status) on public.gop_y to authenticated;
create policy gop_y_read on public.gop_y for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_admin()));
create policy gop_y_admin_edit on public.gop_y for update to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));
create policy gop_y_admin_remove on public.gop_y for delete to authenticated using ((select public.is_admin()));

-- Cộng một lượt vào ô; quá giới hạn trong khoảng thời gian thì báo lỗi.
create or replace function public.gop_y_luot(p_slot text, p_max integer, p_span interval) returns void
language plpgsql security definer set search_path = '' as $$
declare v_n integer;
begin
  insert into public.gop_y_dem as d (slot, since, n) values (p_slot, now(), 1)
  on conflict (slot) do update set
    n = case when d.since < now() - p_span then 1 else d.n + 1 end,
    since = case when d.since < now() - p_span then now() else d.since end
  returning d.n into v_n;
  if v_n > p_max then raise exception 'gop_y_qua_nhieu'; end if;
end $$;
revoke execute on function public.gop_y_luot(text, integer, interval) from public, anon, authenticated;

-- Trả về { id, image }: image = false khi có gửi ảnh mà kho ảnh đã đầy (chữ vẫn được lưu).
create or replace function public.gop_y_gui(p_kind text, p_body text, p_page text default null, p_screen text default null,
  p_device text default null, p_image text default null) returns json
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
  v_head json := nullif(current_setting('request.headers', true), '')::json;
  v_ip text;
  v_net text;
  v_jpg bytea;
  v_id uuid;
begin
  if v_uid is not null then
    perform public.gop_y_luot('u' || left(md5(v_uid::text), 6), 20, interval '1 hour');
  else
    v_ip := btrim(coalesce(v_head ->> 'cf-connecting-ip', split_part(v_head ->> 'x-forwarded-for', ',', 1), ''));
    begin
      -- IPv6: một nhà mạng cấp cho mỗi người cả dải /64, nên tính theo dải.
      v_net := host(network(set_masklen(v_ip::inet, case when family(v_ip::inet) = 6 then 64 else 32 end)));
    exception when others then v_net := 'khong-ro';
    end;
    perform public.gop_y_luot('k' || left(md5(v_net), 4), 10, interval '1 hour');
    perform public.gop_y_luot('khach', 200, interval '1 day');
  end if;

  if p_image is not null then
    if length(p_image) > 570000 then raise exception 'gop_y_anh_lon'; end if;
    begin v_jpg := decode(p_image, 'base64');
    exception when others then raise exception 'gop_y_anh_hong';
    end;
    if octet_length(v_jpg) > 420000 then raise exception 'gop_y_anh_lon'; end if;
    if octet_length(v_jpg) < 100 or substring(v_jpg from 1 for 3) <> '\xffd8ff'::bytea then raise exception 'gop_y_anh_hong'; end if;
    -- Gói miễn phí có 500 MB cho toàn bộ dữ liệu; ảnh góp ý dùng nhiều nhất 150 MB.
    if (select coalesce(sum(a.bytes), 0) from public.gop_y_anh a) + octet_length(v_jpg) > 150000000 then v_jpg := null; end if;
  end if;

  insert into public.gop_y (user_id, kind, body, page, screen, device, has_image)
  values (v_uid, p_kind, btrim(p_body), left(p_page, 60), left(p_screen, 160), left(p_device, 300), v_jpg is not null)
  returning id into v_id;
  if v_jpg is not null then
    insert into public.gop_y_anh (id, jpg, bytes) values (v_id, v_jpg, octet_length(v_jpg));
  end if;
  return json_build_object('id', v_id, 'image', p_image is null or v_jpg is not null);
end $$;
revoke execute on function public.gop_y_gui(text, text, text, text, text, text) from public;
grant execute on function public.gop_y_gui(text, text, text, text, text, text) to anon, authenticated;

-- Ảnh của một tin, chỉ quản trị viên.
create or replace function public.gop_y_xem_anh(p_id uuid) returns text
language sql stable security definer set search_path = '' as $$
  select translate(encode(a.jpg, 'base64'), E'\n', '') from public.gop_y_anh a where a.id = p_id and public.is_admin();
$$;
revoke execute on function public.gop_y_xem_anh(uuid) from public, anon;
grant execute on function public.gop_y_xem_anh(uuid) to authenticated;
