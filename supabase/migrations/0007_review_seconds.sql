-- Thời gian thật của mỗi lượt ôn (giây): từ lần trả lời trước (gồm đọc phản hồi) đến lần trả lời này;
-- câu đầu mỗi lượt hoặc sau khi nghỉ lâu thì chỉ tính thời gian trả lời. Dòng cũ để trống (app ước tính).
alter table public.reviews
  add column seconds real check (seconds >= 0 and seconds <= 3600);
