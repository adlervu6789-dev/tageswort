-- Bước 6: câu luyện lỗi có mục tiêu ghi lại mã lỗi đang luyện.
alter table public.sentences add column target_code text
  check (target_code is null or target_code in ('ART','KAS','PRAEP','POS','KONJ','TRENN','WAHL','RECHT','ANDERE'));
create index sentences_user_target_idx on public.sentences (user_id, target_code, created_at) where target_code is not null;
