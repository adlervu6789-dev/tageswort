-- Bước 3: ghi lịch sử "tra cứu lại" (tra_cuu) và dạng giới từ + Kasus (gioi_tu) riêng.
alter table public.reviews drop constraint if exists reviews_question_type_check;
alter table public.reviews add constraint reviews_question_type_check
  check (question_type in ('mao_tu','nghe_nghia','trac_nghiem','go_tu','dien_cau','gioi_tu','tra_cuu'));
