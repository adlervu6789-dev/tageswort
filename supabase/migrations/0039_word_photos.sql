-- Ảnh đồ vật gắn với từ vựng. Ảnh nằm trong kho riêng "word-photos", đường dẫn <user_id>/<tên>.jpg, chỉ chủ tài khoản xem được.
alter table public.words add column if not exists photo_path text
  check (photo_path is null or (char_length(photo_path) <= 200 and split_part(photo_path, '/', 1) = user_id::text));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('word-photos', 'word-photos', false, 1048576, array['image/jpeg'])
on conflict (id) do nothing;

create policy "word_photos_read" on storage.objects for select to authenticated
  using (bucket_id = 'word-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "word_photos_insert" on storage.objects for insert to authenticated
  with check (bucket_id = 'word-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "word_photos_delete" on storage.objects for delete to authenticated
  using (bucket_id = 'word-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
