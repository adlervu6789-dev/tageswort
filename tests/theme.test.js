// Chạy: node tests/theme.test.js
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const code = fs.readFileSync(path.join(root, 'js/theme.js'), 'utf8');
const css = fs.readFileSync(path.join(root, 'themes.css'), 'utf8');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');

function boot(store) {
  const attrs = {}, events = [];
  const el = { getAttribute: k => (k in attrs ? attrs[k] : null), setAttribute: (k, v) => { attrs[k] = v; }, removeAttribute: k => { delete attrs[k]; }, classList: { add() {}, remove() {} } };
  const document = { documentElement: el, querySelector: () => null, addEventListener() {}, dispatchEvent: e => events.push(e.type) };
  const localStorage = { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = v; } };
  const window = {};
  new Function('window', 'document', 'localStorage', 'setInterval', 'setTimeout', 'Event', code)(window, document, localStorage, () => {}, () => {}, function (t) { this.type = t; });
  return { T: window.TWTheme, attrs, events };
}

// Chưa chọn: Rừng thiêng là chủ đề chính; ai từng để nền Sáng thì dùng Bình minh.
let a = boot({});
assert.deepStrictEqual([a.attrs['data-theme'], a.attrs['data-skin']], ['dark', 'rung-thieng']);
assert.strictEqual(boot({ tw_theme: 'dark' }).attrs['data-skin'], 'rung-thieng');
assert.strictEqual(boot({ tw_theme: 'light' }).attrs['data-skin'], 'binh-minh');
// Chọn chủ đề: nền sáng/tối đi theo chủ đề, lưu lại, báo cho hình cây đổi.
a.T.setSkin('cuc-quang');
assert.deepStrictEqual([a.attrs['data-theme'], a.attrs['data-skin'], a.T.choice(), a.events.length], ['dark', 'cuc-quang', 'cuc-quang', 2]);
a.T.setSkin('binh-minh');
assert.deepStrictEqual([a.attrs['data-theme'], a.attrs['data-skin']], ['light', 'binh-minh']);
// Tự động: ngày Bình minh, tối Rừng thiêng, theo giờ người dùng đặt.
const now = new Date(), hh = n => String((now.getHours() + n + 24) % 24).padStart(2, '0') + ':00';
assert.strictEqual(boot({ tw_skin: 'auto', tw_theme_light: hh(-2), tw_theme_dark: hh(3) }).attrs['data-skin'], 'binh-minh');
assert.strictEqual(boot({ tw_skin: 'auto', tw_theme_light: hh(3), tw_theme_dark: hh(-2) }).attrs['data-skin'], 'rung-thieng');
// Giá trị lạ hoặc lựa chọn Cổ điển cũ trong bộ nhớ máy: về mặc định.
['constructor', ''].forEach(v => assert.strictEqual(boot({ tw_skin: v }).T.skin(), 'rung-thieng'));

// Màu gốc của bộ nhận diện 1.0 và các tệp logo.
const KIT = { 'rung-thieng': ['#0B1F1C', '#F5EBD3', '#86DDB0', '#9CEAC2', '#F4C75E', '#CBDFD4'], 'cuc-quang': ['#111631', '#F7F5FF', '#C3ACFF', '#D3C1FF', '#FFD986', '#DAD6F3'], 'binh-minh': ['#FAF7EE', '#0B3026', '#0B4935', '#15643F', '#D08B0B', '#315E50'] };
Object.keys(KIT).forEach(k => {
  const at = css.indexOf('html[data-skin="' + k + '"], html'), block = css.slice(at, css.indexOf('\n}', at));
  ['bg', 'text', 'accent', 'leaf', 'amber', 'muted'].forEach((t, i) => assert.ok(block.includes('--' + t + ': ' + KIT[k][i]), k + ' ' + t));
  ['logo-', 'bieu-tuong-'].forEach(f => assert.ok(fs.existsSync(path.join(root, 'img/brand', f + k + '.svg'))));
});

// Mỗi chủ đề có màu, có nút chọn và đủ hình cây.
['rung-thieng', 'binh-minh', 'cuc-quang'].forEach(k => {
  assert.ok(css.includes('html[data-skin="' + k + '"]'), k);
  assert.ok(html.includes('data-skin-pick="' + k + '"'), k);
});
[1, 2, 3, 4].forEach(n => ['binh-minh', 'cuc-quang'].forEach(k => [480, 768, 1536].forEach(w =>
  assert.ok(fs.existsSync(path.join(root, 'img/rank/v1/CAY-' + n + '-' + k + '-' + w + '.webp'))))));
console.log('theme ok');
