// node scripts/stamp.js — gắn mã phiên bản (?v=…) vào mọi file js/css trong các trang html.
// Tên miền tageswort.adlervu.id.vn cho trình duyệt giữ file js/css tới 4 giờ, nên nếu địa chỉ file
// không đổi thì máy người dùng có thể chạy trang mới với code cũ. Mã tính từ nội dung file:
// file đổi thì mã đổi, trình duyệt tải lại đúng file đó. Chạy lại mỗi khi sửa js/ hoặc style.css.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ROOT = path.join(__dirname, '..');
const PAGES = ['index.html', 'quyen-rieng-tu.html'];
const REF = /(<script src="|<link rel="stylesheet" href=")(?!https?:)([^"?]+)(?:\?v=[^"]*)?(")/g;

function version(file) {
  const text = fs.readFileSync(path.join(ROOT, file), 'utf8').replace(/\r\n/g, '\n');
  return crypto.createHash('sha256').update(text).digest('hex').slice(0, 10);
}

function stamp(html) {
  return html.replace(REF, (all, before, file, after) => before + file + '?v=' + version(file) + after);
}

module.exports = { stamp, REF, PAGES };

if (require.main === module) {
  PAGES.forEach(name => {
    const page = path.join(ROOT, name);
    const old = fs.readFileSync(page, 'utf8');
    const next = stamp(old);
    if (next !== old) fs.writeFileSync(page, next);
    console.log(name + ': ' + (next === old ? 'mã phiên bản đã đúng.' : 'đã cập nhật mã phiên bản.'));
  });
}
