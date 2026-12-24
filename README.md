# Tageswort

Kho từ vựng tiếng Đức cá nhân: chuẩn bị từ vào hàng chờ, học không giới hạn phiên (đặt câu + chấm xong mới vào Kho từ), đồng hồ chỉ tính lúc đang thao tác, chấm câu tự đặt bằng AI bên ngoài, ôn tập lặp lại ngắt quãng (SM-2), sổ lỗi theo tuần.

- Web: Cloudflare Pages (trang tĩnh, không cần bước build)
- Dữ liệu: Supabase (đăng nhập + dữ liệu riêng từng tài khoản)
- Không gọi AI/API trả phí bên trong app.

## 🔤 Động từ (mục riêng, độc lập với Kho từ)
- Dữ liệu: `data/dong-tu-A1-B2.xlsx` → `python3 scripts/build_verbs.py` → `js/verbs-data.js` (461 động từ, 10 nhóm, A1–B2; đã sửa vài lỗi chia trong file gốc, xem `CORRECTIONS`).
- Lõi chia 6 ngôi Präsens/Präteritum/Perfekt, câu hỏi, chấm + phân loại lỗi: `js/verbcore.js` (kiểm thử: `node tests/verbcore.test.js`).
- Giao diện: `js/verbs.js` (Tổng quan · Học · Ôn tập/Luyện tự do, ghi thời gian học).
- DB: migration `0006_verbs.sql` (verb_progress, verb_reviews, verb_time + hàm add_verb_time).

## Ngữ Pháp (mục riêng, không tính xếp hạng)
- Nội dung 14 ngày + 190 câu bài tập: `js/grammar-data.js`. Chấm, prompt AI, tách kết quả, thống kê: `js/grammar-core.js` (kiểm thử: `node tests/grammar.test.js`). Giao diện: `js/grammar.js`.
- DB: migration `0024_grammar.sql` (grammar_attempts, grammar_errors, grammar_time + hàm add_grammar_time).
