-- Kho Tageswort: từ có sẵn cho mọi người học chọn làm hạt giống. Chỉ thêm bảng mới, không đụng dữ liệu đang có.
create table if not exists public.seed_words (
  id bigint generated always as identity primary key,
  word text not null check (length(word) between 1 and 120),
  word_type text not null check (word_type in ('Nomen', 'Verb', 'Adjektiv', 'Adverb', 'Präposition', 'Konjunktion', 'Andere')),
  article text not null default '' check (article in ('', 'der', 'die', 'das', 'der/die', 'der/das', 'die/der', 'die/das', 'das/der', 'das/die')),
  plural text, verb_forms text, prep_kasus text, ipa text,
  level text not null check (level in ('A1', 'A2', 'B1', 'B2', 'C1', 'C2')),
  meaning text not null check (length(meaning) between 1 and 300),
  meanings text[] not null default '{}',
  example text not null, example_vi text not null, topic text, source text, note text,
  updated_at timestamptz not null default now(),
  unique (word, word_type, article)
);
create index if not exists seed_words_level on public.seed_words (level, id);
alter table public.seed_words enable row level security;
grant select, insert, update on public.seed_words to authenticated;
-- Ai đăng nhập cũng đọc được; chỉ quản trị viên nạp và sửa.
create policy "seed_read" on public.seed_words for select to authenticated using (true);
create policy "seed_admin_insert" on public.seed_words for insert to authenticated with check ((select public.is_admin()));
create policy "seed_admin_update" on public.seed_words for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
