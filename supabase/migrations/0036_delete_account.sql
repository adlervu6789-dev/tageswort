-- Nút "Xoá tài khoản" trong Cài đặt: người đang đăng nhập tự xoá tài khoản của chính mình.
-- Chỉ thêm một hàm mới, không đổi và không xoá dữ liệu nào khi chạy migration này.
-- Mọi bảng có user_id đều nối với auth.users bằng "on delete cascade", nên xoá tài khoản là xoá hết dữ liệu của người đó
-- (từ, câu, lượt ôn, bài viết, bình luận, ghi chú, góp ý, huy hiệu…). Ảnh trong kho ảnh do app xoá trước (js/account.js).
create or replace function public.delete_my_account()
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
  v_pw numeric;
begin
  if v_uid is null then raise exception 'Chưa đăng nhập'; end if;
  -- Phải vừa nhập mật khẩu trong 10 phút, để người cầm máy đang mở sẵn không xoá được.
  select max((x ->> 'timestamp')::numeric) into v_pw
    from jsonb_array_elements(coalesce((select auth.jwt()) -> 'amr', '[]'::jsonb)) x where x ->> 'method' = 'password';
  if v_pw is null or v_pw < extract(epoch from now()) - 600 then raise exception 'Hãy nhập lại mật khẩu rồi thử lại.'; end if;
  if exists (select 1 from public.app_admins a where a.user_id = v_uid and a.is_owner) then
    raise exception 'Tài khoản chủ app không xoá được ở đây.';
  end if;
  delete from auth.users where id = v_uid;
end;
$$;
revoke execute on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
