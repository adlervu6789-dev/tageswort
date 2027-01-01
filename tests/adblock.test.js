// Bộ chặn quảng cáo ẩn mọi khung có id hoặc class kiểu "ad-…" (EasyList có .ad-grid, .ad-a, .ad-note), làm trang Quản trị trắng trơn.
// Vì vậy không đặt tên bắt đầu bằng "ad-", "ads-", "banner-ad", "sponsor"; màn Quản trị dùng "qt-".
const assert = require('assert'), fs = require('fs'), path = require('path'), root = path.join(__dirname, '..');
const files = ['index.html'].concat(fs.readdirSync(root).filter(f => /\.css$/.test(f)), fs.readdirSync(path.join(root, 'js')).filter(f => /\.js$/.test(f)).map(f => 'js/' + f));
files.forEach(f => {
  const m = fs.readFileSync(path.join(root, f), 'utf8').match(/(?:["'\s.#])(ads?-[a-z][\w-]*|banner-ad[\w-]*|sponsor[\w-]*)/);
  assert(!m, f + ': tên "' + (m && m[1]) + '" dễ bị bộ chặn quảng cáo ẩn');
});
console.log('adblock: OK (' + files.length + ' file)');
