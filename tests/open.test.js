// Khoá giới: chỉ các giới trong js/open.js mở được, và mọi lối vào phần học đều hỏi ở đó.
const assert = require('assert'), fs = require('fs'), path = require('path');
const O = require('../js/open.js');
assert.deepStrictEqual(O.OPEN, [1, 2, 3, 4], 'bản ra mắt chỉ mở 4 giới nền tảng');
Date.now = () => Date.parse("2027-01-01T11:11:00+07:00"); // giờ ra mắt
assert(O.is(1) && !O.is(5) && O.any([4, 5]) && !O.any([5, 9]));
const src = f => fs.readFileSync(path.join(__dirname, '..', 'js', f), 'utf8');
[['app.js', /function openRealm\(n\) \{\n\s*if \(!window\.TWOpen\.guard\(n\)\) return;/],
 ['lesen.js', /async function open\(raw, mode\) \{[\s\S]{0,200}TWOpen\.guard/],
 ['sprechen.js', /async function open\(\) \{\n\s*if \(!window\.TWOpen\.guard\(8\)\) return;/],
 ['sprechen.js', /async function openTask\(n, id\) \{\n.*TWOpen\.guard/],
 ['nap.js', /ar === 'noi' && !window\.TWOpen\.guard\(8\)/]].forEach(x => assert(x[1].test(src(x[0])), x[0] + ' thiếu kiểm tra khoá'));
// Lịch: đúng thứ tự, 9:00 giờ Việt Nam, cách nhau 5 ngày; tới giờ thì mở, trừ giới chưa có bài học.
assert.deepStrictEqual(O.PLAN.map(p => p.n), [7, 5, 8, 6, 9]);
O.PLAN.forEach((p, i) => { assert(/T09:00:00\+07:00$/.test(p.at)); if (i) assert.strictEqual(Date.parse(p.at) - Date.parse(O.PLAN[i - 1].at), 5 * 864e5); });
O.PLAN.forEach(p => {
  const t = Date.parse(p.at);
  assert(!O.pub(p.n, t - 1) && O.when(p.n, t - 1)); assert.strictEqual(O.pub(p.n, t), p.ready);
  assert.strictEqual(O.when(p.n, t), null); if (!p.ready) assert.strictEqual(O.label(p.n, t), 'Sắp mở');
});
assert.strictEqual(O.when(7, Date.parse('2027-01-01')).full, '9:00 ngày 5/1/2027');
// Chín giới hiện theo trình tự ra mắt, ô ở Trang chủ xếp đúng như vậy.
assert.deepStrictEqual(O.ORDER, [1, 2, 3, 4, 7, 5, 8, 6, 9]);
assert.deepStrictEqual([...fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8').matchAll(/class="htile" data-realm="(\d)"/g)].map(m => +m[1]), O.ORDER);
// Tài khoản chủ app quản lý được cả chín giới, người học thì không vào được giới đang khoá.
globalThis.TWApp = { isOwner: () => true }; assert(O.is(5) && O.is(9));
globalThis.TWApp = { isOwner: () => false }; assert(!O.is(5));
delete globalThis.TWApp;
// Trình độ chung và việc nên luyện bỏ qua kỹ năng đang khoá.
const N = require('../js/nap-core.js');
assert(!N.profile({ skip: ['doc', 'noi'] }).steps.some(s => s.k === 'doc' || s.k === 'noi'));
console.log('open: OK');
