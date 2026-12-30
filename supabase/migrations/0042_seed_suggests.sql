-- Kho Tageswort: thêm 1 cột chứa tối đa 3 gợi ý đặt câu cho mỗi từ. Dữ liệu đang có giữ nguyên; quyền như cũ (ai cũng đọc, chỉ quản trị viên ghi).
-- Mỗi gợi ý: { "vi": câu tiếng Việt, "hints": ["này = dieser", …], "de": [các cách viết tiếng Đức được chấp nhận] }.
alter table public.seed_words add column if not exists suggests jsonb not null default '[]'::jsonb
  check (jsonb_typeof(suggests) = 'array' and jsonb_array_length(suggests) <= 3);
