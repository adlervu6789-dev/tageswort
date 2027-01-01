# Tageswort

Kho từ vựng tiếng Đức cá nhân: chuẩn bị từ vào hàng chờ, học không giới hạn phiên (đặt câu + chấm xong mới vào Kho từ), đồng hồ chỉ tính lúc đang thao tác, chấm câu tự đặt bằng AI bên ngoài, ôn tập lặp lại ngắt quãng (SM-2), sổ lỗi theo tuần.

- Web: https://hoc.tageswort.vn (Cloudflare Pages, trang tĩnh, không cần bước build; https://tageswort.pages.dev vẫn chạy; tageswort.vn dành cho trang giới thiệu)
- Dữ liệu: Supabase (đăng nhập + dữ liệu riêng từng tài khoản)
- Không gọi AI/API trả phí bên trong app.
- Sau khi sửa file trong `js/` , `style.css`, `glass.css` hoặc `themes.css`: chạy `node scripts/stamp.js` để cập nhật mã phiên bản `?v=…` trong `index.html`. Tên miền chính cho trình duyệt giữ file tới 4 giờ, thiếu bước này máy người dùng có thể chạy trang mới với code cũ (kiểm thử: `node tests/stamp.test.js`).
- **Bảo vệ dữ liệu:** người dùng chỉ xoá được dữ liệu do chính họ tạo. Động từ, ngữ pháp, đề nói có sẵn nằm trong file `js/`, không nằm trong database nên không ai xoá được từ app. Bảng nội dung chung sau này (bài đọc, bài nghe, đề thi) phải bật RLS và chỉ cho `is_admin()` thêm, sửa, xoá. Mỗi khi thêm migration: chạy `node tests/protect.test.js`.

## 🔤 Động từ (mục riêng, độc lập với Kho từ)
- Dữ liệu: `data/dong-tu-A1-B2.xlsx` → `python3 scripts/build_verbs.py` → `js/verbs-data.js` (461 động từ, 10 nhóm, A1–B2; đã sửa vài lỗi chia trong file gốc, xem `CORRECTIONS`).
- Lõi chia 6 ngôi Präsens/Präteritum/Perfekt, câu hỏi, chấm + phân loại lỗi: `js/verbcore.js` (kiểm thử: `node tests/verbcore.test.js`).
- Giao diện: `js/verbs.js` (Tổng quan · Học · Ôn tập/Luyện tự do, ghi thời gian học).
- DB: migration `0006_verbs.sql` (verb_progress, verb_reviews, verb_time + hàm add_verb_time).

## Xếp hạng (đang làm lại)
- Cơ chế rank cũ (điểm, khiên, 7 hạng, bảng xếp hạng, chương truyện, lá từ vựng) đã gỡ ngày 25/12/2026, gồm cả bảng dữ liệu (migration 0028). Cơ chế mới theo từng giới sẽ xây riêng.
- **Cửu Giới (trang chủ)** chỉ có bức tranh tổng thể (tổng thời gian, việc cần làm hôm nay) và lối vào chín giới, Walhalla, Hồ sơ năng lực. Số liệu và chức năng riêng của một phần học nằm trong menu con của giới đó (`realm-view`). Dải tranh cây Yggdrasil ở đầu trang: `.home-art` (themes.css), mỗi giao diện một bản dọc và một bản ngang, tạo bằng `scripts/cuu_gioi_images.py --cay`.
- **Thời gian theo giới:** `js/realm-time.js` đếm, gửi qua `add_realm_time` vào bảng `realm_time` (migration 0030). Nghỉ tay quá 30 phút thì bỏ cả khoảng. `js/timeboard.js` cộng với các nguồn cũ (kiểm thử: `node tests/timeboard.test.js`).
- **Midgard, khu vườn:** `js/garden-core.js` (bậc của cây, thứ tự hỏi, tỉ lệ chủ động/bị động; kiểm thử: `node tests/garden.test.js`), `js/garden.js` (màn chính, Vườn của bạn, chọn cách ôn), `js/review.js` (lượt chăm cây). Bậc tính từ bảng `reviews`: nảy mầm 10 lần, ra hoa 25 lần, đúng 90% trong 20 lần gần nhất, không tụt bậc. Lịch SM-2 vẫn chạy ngầm: từ đến hạn được hỏi trước. Kết trái và quả: `js/fruit.js` (phản xạ 3 giây + 3 giây, kiểm tra và hái quả), bảng `reflex_answers`, `fruits` và các hàm `garden_green`, `garden_ripen`, `garden_pick` (migration 0037, 0038); điều kiện kết trái có ở cả `garden-core.js` và `garden_green`, sửa thì phải sửa cả hai. Mục chưa xong có `data-soon`. Hình cây là hình tạm trong `js/garden.js`.
- **Chụp ảnh thêm hạt giống:** `js/photo-core.js` (dọn chữ đọc được, ghép từ, ghép ảnh với kết quả AI; kiểm thử: `node tests/photo.test.js`), `js/photo.js` (màn chụp). Đọc chữ bằng tesseract.js 7 + dữ liệu tessdata_best (đều Apache 2.0, trong `js/vendor/tesseract`), chạy trong trình duyệt, chỉ tải khi dùng tới. Ảnh đồ vật nằm trong kho riêng `word-photos`, đường dẫn ở `words.photo_path` (migration 0039). Khi xoá tài khoản phải xoá cả thư mục ảnh này.
- **Svartalfheim, Jötunheim, Hel:** ô "Nên làm ngay" ở `js/realm.js` (hàm `suggest`). Viết lại câu sai: lịch 1, 3, 7 ngày ở `js/errors-core.js`; mỗi lần viết lại là một dòng `sentences` với `context = 'luyen_loi'`, `target_code` trống, `ai_raw = 'lai:<id câu sai>'`, nên không cần migration (kiểm thử: `node tests/realm.test.js`).
- **Đăng nhập:** `js/auth.js`. App tự đọc link trong email (`detectSessionInUrl: false`) để link cũ không xoá phiên đang lưu. Nút Đăng xuất chỉ đăng xuất máy đang dùng.
- **Dấu đã xem huy hiệu:** lưu trên máy (`tw_journey_<id>`) và trong tài khoản (`user_metadata.tw_journey`), gộp bằng `merge` trong `js/journey.js`.
- **Huy hiệu, Ấn, danh hiệu, Walhalla:** migration 0031, `js/journey.js`. Máy chủ tự trao sau mỗi lần cộng giờ (`journey_refresh`). Điều kiện giờ của huy hiệu là bí mật: chỉ nằm trong bảng `realm_rules`, không ghi vào repo và không hiện trong app (kiểm thử: `node tests/journey.test.js`). Màn Walhalla theo thiết kế của ChatGPT; ảnh màn này và 9 tranh của cửu giới tạo từ ảnh gốc bằng `scripts/cuu_gioi_images.py`. Tranh huy hiệu làm theo từng giới: `scripts/cuu_gioi_images.py --huy-hieu`, rồi thêm số giới vào `ART` trong `js/journey.js`.
- **Hồ sơ năng lực > Hành trình** (`paintHoso` trong `js/journey.js`): mức hiện tại trên 7, điều kiện lên mức kế tiếp, chín giới kèm huy hiệu và nút đi đến giới nên luyện (`pick`). Bảng `NEEDS` phải khớp hàm `journey_needs` (có kiểm thử). Khi mở phần Nghe, Viết thì bỏ số giới khỏi `SOON`.
- **Hồ sơ năng lực > Valkyrie:** giới thiệu bốn hạng Valkyrie (`#hs-vk` trong `index.html`), chưa có ghi danh và xét hạng. Hình: `scripts/cuu_gioi_images.py --valkyrie`.
- **Câu chuyện mở khóa:** 45 truyện huy hiệu và 9 truyện Ấn ở `js/stories.js`, màn hiện truyện và bảng chúc mừng ở `js/tale.js`. Món mới nằm trong hàng chờ trên máy (`q` trong `tw_journey_<uid>`) và chỉ mở khi người học ở Cửu Giới, trong một giới hoặc Hồ sơ. Tranh đầu truyện: `scripts/cuu_gioi_images.py --truyen`. Tài khoản chủ app chạm vào huy hiệu bất kỳ để xem thử.
- Thanh điều hướng có 4 mục: Cửu Giới, Valkyrie (bảng tin, trước đây là Cộng đồng, mã vẫn là `community`), Hướng dẫn, Cài đặt. Sổ tay mở từ Cửu Giới, nhóm Ứng dụng.
- Tên hiển thị nằm ở `profiles.nickname` (migration 0027), dùng cho Cửu Giới, Valkyrie, danh sách quản trị.
- **Tài khoản chủ app** (`app_admins.is_owner`) (migration 0032–0034): dùng thử được mọi chức năng như người học, thêm mục Quản trị ở Cửu Giới (`js/admin.js`) và nhãn Admin cạnh ảnh đại diện (`accountType` trong `js/profile.js`, chỗ này sau hiện Premium, Trial). Bảng đầu Cửu Giới là số liệu người dùng (migration 0035). Không tính giờ, nên không nhận huy hiệu và không lên Walhalla. Cài đặt có mục Vai trò (chỉ chủ app thấy): **Admin** hiện mọi huy hiệu, Ấn, câu chuyện đã mở khóa và mục Quản trị; **Người dùng** hiện app như một người học mới. Vai trò lưu trên máy (`tw_role_<id>`), không đổi quyền trên máy chủ.
- Ảnh huy hiệu, chương truyện, cây ở `img/rank/` được giữ lại để dùng cho cơ chế mới; tạo bằng `scripts/rank_images.py`.

## Tài khoản, quyền riêng tư
- `quyen-rieng-tu.html`: trang Quyền riêng tư và Điều khoản (mở được khi chưa đăng nhập). Thêm chỗ lưu dữ liệu mới hoặc dịch vụ mới thì sửa trang này và ngày cập nhật.
- Xoá tài khoản: `js/account.js` (hỏi lại mật khẩu, xoá ảnh, gọi `delete_my_account`), migration `0036_delete_account.sql`. Bảng mới có `user_id` phải `references auth.users(id) on delete cascade` (có kiểm thử trong `tests/protect.test.js`).
- Màn đăng nhập (`js/auth.js`): gửi lại email xác nhận, báo khi link trong email hết hạn.
- Tra từ trong bong bóng và ở kính lúp: `js/tra.js` (tải kho, hiện kết quả, thêm từ), `js/tra-core.js` (xếp hạng kết quả, `node tests/tra.test.js`).
- Bong bóng Báo lỗi / Góp ý ở mọi màn: `js/gop-y.js`, bảng `gop_y` và hàm `gop_y_gui` (migration `0047_bubble_reports.sql`, máy chủ giới hạn số lần gửi và ảnh). Quản trị đọc ở màn Góp ý (`js/feedback.js`) chung với bảng `feedback`. Thêm màn mới vào `index.html` thì thêm tên màn vào `SCREENS`.

## Chủ đề giao diện

- Màu, chữ, logo theo Bộ nhận diện Tageswort 1.0 (tệp gốc trong `img/brand`, màu trong `themes.css`). Lora cho tiêu đề, từ cần học; Inter cho phần còn lại.
- Cài đặt → Giao diện: Rừng thiêng (mặc định), Bình minh, Cực quang, Tự động (ngày Bình minh, tối Rừng thiêng). Lưu trên từng máy (`tw_skin`).
- `js/theme.js` đặt `html[data-skin]`; màu nằm trong `themes.css`, mỗi chủ đề một khối token.
- Hình cây của Bình minh và Cực quang ở `img/rank/v2/`, tạo bằng `python3 scripts/rank_images.py --trees <thư mục 8 ảnh gốc>`. Chữ Lora theo giấy phép OFL (`fonts/LICENSE-Lora.txt`).

## Bài tập thêm (AI soạn) và Hồ sơ năng lực

- App không gọi AI: soạn prompt theo tuỳ chỉnh, người học copy sang AI, dán câu trả lời về, app kiểm tra rồi cất vào kho.
- `js/nap-core.js`: prompt, tách kết quả, chọn câu trong kho, cách tính Hồ sơ năng lực (chỉ logic). `js/nap.js`: màn Bài tập thêm. `js/hoso.js`: màn Hồ sơ năng lực. Màn làm bài dùng chung với Ngữ Pháp (`js/grammar.js`, `play`).
- DB: migration `0026_ai_questions.sql` (ai_questions: câu đã nạp và lịch ôn; ai_answers: từng câu trả lời; hàm ai_save_run ghi cả lượt, gọi lại không ghi trùng).
- Hồ sơ, trình độ (`skillLevel`, `profile`): mỗi kỹ năng đo riêng ở từng mức bằng 60 câu mới nhất trong 120 ngày, cần 20 câu trong 3 ngày (Nói: 3 lượt chấm trong 2 ngày), vững từ 80%. Trình độ chung = kỹ năng thấp nhất trong các kỹ năng đã đo, cần ít nhất 3 kỹ năng. `RULES.top` là mức cao nhất app có đủ bài để đo; thêm bài ở mức mới thì sửa ở đây. Thời gian và huy hiệu không ảnh hưởng trình độ. Bài đọc chỉ tính lần làm đầu (`last.first`), câu có xem gợi ý không tính.
- Hồ sơ, nhóm ngữ pháp (`measure`): tỉ lệ đúng của 40 câu gần nhất, dưới 10 câu ghi "Chưa đủ mẫu".
- Kiểm thử: `node tests/nap.test.js`.

## Ngữ Pháp (mục riêng)
- Nguồn nội dung và đặc tả: tài liệu "Tageswort 14 ngày Ngữ pháp A1–B1 v3.0".
- Lý thuyết 14 ngày, 190 câu bài chính, 52 câu tự kiểm, đề ngày 14, 62 mã chủ điểm: `js/grammar-data.js`. Kho câu ôn tập (chỉ thêm vào cuối, mã câu tính theo vị trí): `js/grammar-pool.js`. Lời dặn, nghĩa tiếng Việt và gợi ý hiện cho người học (theo mã câu, không đổi đề và đáp án): `js/grammar-ask.js`.
- Chấm, lịch ôn 1/3/7/14 ngày, hồ sơ năng lực, prompt AI, tách kết quả, thống kê: `js/grammar-core.js` (kiểm thử: `node tests/grammar.test.js`). Giao diện: `js/grammar.js`.
- DB: migration `0024_grammar.sql` (grammar_attempts, grammar_errors, grammar_time + hàm add_grammar_time), `0025_grammar_progress.sql` (grammar_progress: trạng thái từng phần của mỗi ngày; bản sao dữ liệu trước 3.0 nằm ở schema `backup`).
