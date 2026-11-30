-- Cài đặt cách học, đổi lúc nào cũng được (áp dụng khi bắt đầu / học tiếp phiên).
alter table public.settings
  add column timer_mode text not null default 'dem_nguoc' check (timer_mode in ('dem_nguoc','bam_gio')),
  add column learn_mode text not null default 'flex' check (learn_mode in ('flex','focus'));
