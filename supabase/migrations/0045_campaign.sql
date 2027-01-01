-- Trang tiến độ chiến dịch ra mắt (tageswort.vn/chiendichramat). CHỈ áp dụng khi chủ trang đồng ý bằng lời.
-- Ai cũng đọc được. Chỉ chủ app (is_app_owner) thêm, sửa, xoá được; máy chủ chặn, không chỉ ẩn nút trên trang.
-- metrics: [{"name":"...","goal":"...","result":"..."}]

create table public.campaign_page (
  id smallint primary key default 1 check (id = 1),
  title text not null check (char_length(title) between 1 and 120),
  intro text not null default '' check (char_length(intro) <= 600),
  updated_at timestamptz not null default now()
);

create table public.campaign_milestones (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 1 and 160),
  note text not null default '' check (char_length(note) <= 2000),
  at timestamptz not null,
  has_time boolean not null default true,
  is_main boolean not null default false,
  status text not null default 'chua' check (status in ('chua', 'dang', 'xong')),
  metrics jsonb not null default '[]'::jsonb check (jsonb_typeof(metrics) = 'array' and jsonb_array_length(metrics) <= 20 and length(metrics::text) <= 10000),
  updated_at timestamptz not null default now()
);

alter table public.campaign_page enable row level security;
alter table public.campaign_milestones enable row level security;
revoke all on public.campaign_page, public.campaign_milestones from anon, authenticated;
grant select on public.campaign_page, public.campaign_milestones to anon, authenticated;
grant update on public.campaign_page to authenticated;
grant insert, update, delete on public.campaign_milestones to authenticated;

create policy campaign_page_read on public.campaign_page for select to anon, authenticated using (true);
create policy campaign_page_edit on public.campaign_page for update to authenticated
  using ((select public.is_app_owner())) with check ((select public.is_app_owner()));
create policy campaign_ms_read on public.campaign_milestones for select to anon, authenticated using (true);
create policy campaign_ms_add on public.campaign_milestones for insert to authenticated with check ((select public.is_app_owner()));
create policy campaign_ms_edit on public.campaign_milestones for update to authenticated
  using ((select public.is_app_owner())) with check ((select public.is_app_owner()));
create policy campaign_ms_remove on public.campaign_milestones for delete to authenticated using ((select public.is_app_owner()));

insert into public.campaign_page (title, intro) values
  ('Chiến dịch ra mắt Tageswort', 'Tageswort mở cửa lúc 11:11 ngày 1/1/2027. Đây là những cột mốc của 30 ngày đầu tiên.');

insert into public.campaign_milestones (title, at, is_main, status) values
  ('Ra mắt Tageswort', '2027-01-01 11:11+07', true, 'xong'),
  ('Đo lường 7 ngày đầu', '2027-01-08 11:11+07', true, 'chua'),
  ('Đo lường 14 ngày', '2027-01-15 11:11+07', true, 'chua'),
  ('Đo lường 30 ngày', '2027-01-31 11:11+07', true, 'chua'),
  ('Mở Vanaheim: luyện viết', '2027-01-05 09:00+07', false, 'chua'),
  ('Mở Alfheim: luyện đọc', '2027-01-10 09:00+07', false, 'chua'),
  ('Mở Muspelheim: luyện nói', '2027-01-15 09:00+07', false, 'chua'),
  ('Mở Niflheim: luyện nghe', '2027-01-20 09:00+07', false, 'chua'),
  ('Mở Asgard: luyện thi', '2027-01-25 09:00+07', false, 'chua');
