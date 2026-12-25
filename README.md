# Tageswort

Kho từ vựng tiếng Đức cá nhân: chuẩn bị từ vào hàng chờ, học không giới hạn phiên (đặt câu + chấm xong mới vào Kho từ), đồng hồ chỉ tính lúc đang thao tác, chấm câu tự đặt bằng AI bên ngoài, ôn tập lặp lại ngắt quãng (SM-2), sổ lỗi theo tuần.

- Web: https://tageswort.adlervu.id.vn (Cloudflare Pages, trang tĩnh, không cần bước build; địa chỉ cũ https://tageswort.pages.dev vẫn chạy)
- Dữ liệu: Supabase (đăng nhập + dữ liệu riêng từng tài khoản)
- Không gọi AI/API trả phí bên trong app.
- Sau khi sửa file trong `js/` , `style.css`, `glass.css`, `rank.css` hoặc `themes.css`: chạy `node scripts/stamp.js` để cập nhật mã phiên bản `?v=…` trong `index.html`. Tên miền chính cho trình duyệt giữ file tới 4 giờ, thiếu bước này máy người dùng có thể chạy trang mới với code cũ (kiểm thử: `node tests/stamp.test.js`).

## 🔤 Động từ (mục riêng, độc lập với Kho từ)
- Dữ liệu: `data/dong-tu-A1-B2.xlsx` → `python3 scripts/build_verbs.py` → `js/verbs-data.js` (461 động từ, 10 nhóm, A1–B2; đã sửa vài lỗi chia trong file gốc, xem `CORRECTIONS`).
- Lõi chia 6 ngôi Präsens/Präteritum/Perfekt, câu hỏi, chấm + phân loại lỗi: `js/verbcore.js` (kiểm thử: `node tests/verbcore.test.js`).
- Giao diện: `js/verbs.js` (Tổng quan · Học · Ôn tập/Luyện tự do, ghi thời gian học).
- DB: migration `0006_verbs.sql` (verb_progress, verb_reviews, verb_time + hàm add_verb_time).

## Xếp hạng "Hạt giống cuối cùng"

- Điểm, bậc, khiên, giới hạn 3 lượt/ngày: chỉ tính ở máy chủ (`rank_score`, `rank_apply`, `rank_apply_verb`). Giao diện không tính điểm.
- `js/rank.js`: tên 7 hạng (bảng `RANKS`), thẻ Trang chủ, dải hạng trong phiên ôn, bảng xếp hạng. `js/rank-story.js`: 7 chương, cây, lá từ vựng, thẻ Khoe. `rank.css`: giao diện.
- Không có bảng dữ liệu riêng cho phần truyện: chương và cây suy từ `rank_state.best_tier`, lá và ngày tưới suy từ `rank_events`. Riêng dấu "chương mới" lưu trên từng máy (localStorage).
- Ảnh ở `img/rank/v1/`, tạo bằng `python3 scripts/rank_images.py <thư mục 22 ảnh gốc>`.

## Chủ đề giao diện

- Màu, chữ, logo theo Bộ nhận diện Tageswort 1.0 (tệp gốc trong `img/brand`, màu trong `themes.css`). Lora cho tiêu đề, từ cần học, tên hạng; Inter cho phần còn lại.
- Cài đặt → Giao diện: Rừng thiêng (mặc định), Bình minh, Cực quang, Tự động (ngày Bình minh, tối Rừng thiêng). Lưu trên từng máy (`tw_skin`).
- `js/theme.js` đặt `html[data-skin]`; màu nằm trong `themes.css`, mỗi chủ đề một khối token.
- Hình cây của Bình minh và Cực quang tạo từ 4 ảnh cây gốc bằng `python3 scripts/rank_theme_trees.py <thư mục 04-Cay-Yggdrasil>`, riêng dáng Tán vàng (`CAY-4`) cắt từ `07-Minh-hoa/<chủ đề>/Yggdrasil.png` của bộ nhận diện. Chữ Lora theo giấy phép OFL (`fonts/LICENSE-Lora.txt`).

## Nạp câu hỏi bằng AI và Hồ sơ năng lực (không tính xếp hạng)

- App không gọi AI: soạn prompt theo tuỳ chỉnh, người học copy sang AI, dán câu trả lời về, app kiểm tra rồi cất vào kho.
- `js/nap-core.js`: prompt, tách kết quả, chọn câu trong kho, cách tính Hồ sơ năng lực (chỉ logic). `js/nap.js`: màn Nạp câu hỏi. `js/hoso.js`: màn Hồ sơ năng lực. Màn làm bài dùng chung với Ngữ Pháp (`js/grammar.js`, `play`).
- DB: migration `0026_ai_questions.sql` (ai_questions: câu đã nạp và lịch ôn; ai_answers: từng câu trả lời; hàm ai_save_run ghi cả lượt, gọi lại không ghi trùng).
- Hồ sơ: tỉ lệ đúng của 40 câu gần nhất trong 120 ngày, dưới 10 câu ghi "Chưa đủ mẫu". Câu cũ, câu có xem gợi ý không tính.
- Kiểm thử: `node tests/nap.test.js`.

## Ngữ Pháp (mục riêng, không tính xếp hạng)
- Nguồn nội dung và đặc tả: tài liệu "Tageswort 14 ngày Ngữ pháp A1–B1 v3.0".
- Lý thuyết 14 ngày, 190 câu bài chính, 52 câu tự kiểm, đề ngày 14, 62 mã chủ điểm: `js/grammar-data.js`. Kho câu ôn tập (chỉ thêm vào cuối, mã câu tính theo vị trí): `js/grammar-pool.js`. Lời dặn, nghĩa tiếng Việt và gợi ý hiện cho người học (theo mã câu, không đổi đề và đáp án): `js/grammar-ask.js`.
- Chấm, lịch ôn 1/3/7/14 ngày, hồ sơ năng lực, prompt AI, tách kết quả, thống kê: `js/grammar-core.js` (kiểm thử: `node tests/grammar.test.js`). Giao diện: `js/grammar.js`.
- DB: migration `0024_grammar.sql` (grammar_attempts, grammar_errors, grammar_time + hàm add_grammar_time), `0025_grammar_progress.sql` (grammar_progress: trạng thái từng phần của mỗi ngày; bản sao dữ liệu trước 3.0 nằm ở schema `backup`).
