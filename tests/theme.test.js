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

// Chưa chọn chủ đề: giữ giao diện Cổ điển với lựa chọn Sáng/Tối cũ.
let a = boot({ tw_theme: 'light' });
assert.strictEqual(a.attrs['data-theme'], 'light');
assert.ok(!('data-skin' in a.attrs));
// Chọn chủ đề: nền sáng/tối đi theo chủ đề, lưu lại, báo cho hình cây đổi.
a.T.setSkin('cuc-quang');
assert.deepStrictEqual([a.attrs['data-theme'], a.attrs['data-skin'], a.events.length], ['dark', 'cuc-quang', 1]);
a.T.setSkin('binh-minh');
assert.deepStrictEqual([a.attrs['data-theme'], a.attrs['data-skin']], ['light', 'binh-minh']);
// Về Cổ điển: lựa chọn Sáng cũ còn nguyên.
a.T.setSkin('');
assert.strictEqual(a.attrs['data-theme'], 'light');
assert.ok(!('data-skin' in a.attrs));
// Giá trị lạ trong bộ nhớ máy bị bỏ qua.
assert.strictEqual(boot({ tw_skin: 'constructor' }).T.skin(), '');

// Mỗi chủ đề có màu, có nút chọn và đủ hình cây.
['rung-thieng', 'binh-minh', 'cuc-quang'].forEach(k => {
  assert.ok(css.includes('html[data-skin="' + k + '"]'), k);
  assert.ok(html.includes('data-skin-pick="' + k + '"'), k);
});
[1, 2, 3, 4].forEach(n => ['binh-minh', 'cuc-quang'].forEach(k => [480, 768, 1536].forEach(w =>
  assert.ok(fs.existsSync(path.join(root, 'img/rank/v1/CAY-' + n + '-' + k + '-' + w + '.webp'))))));
console.log('theme ok');
