-- Ghi nhận thời gian học khi nạp từ + chọn kiểu đồng hồ cho từng phiên.
-- dem_nguoc: 5 phút/từ, hết giờ tự chuyển. bam_gio: đồng hồ đếm lên, tự bấm sang từ sau.
alter table public.learn_sessions
  add column timer_mode text not null default 'dem_nguoc' check (timer_mode in ('dem_nguoc','bam_gio')),
  add column total_seconds int check (total_seconds >= 0);

-- Số giây thực sự học từ này trong phiên nạp (không tính lúc tạm dừng).
alter table public.words
  add column learn_seconds int check (learn_seconds >= 0);
