// Lần đầu vào Cửu Giới: tên gợi ý, tên trùng, so câu đầu tiên và mở lại đúng bước.
const assert = require('assert'), fs = require('fs'), path = require('path');
const F = require('../js/first.js');
const low = F.NAMES.map(n => n[0].toLowerCase());
assert.strictEqual(new Set(low).size, low.length, 'tên bị lặp');
const DER = 'Fuchs Rabe Hase Igel Bär Marder Dachs Luchs Specht Hirsch Biber Fischotter Elch Waschbär Schwan Fink Schmetterling'.split(' ');
const DIE = 'Eule Taube Amsel Biene Meise Waldmaus Wildkatze'.split(' '), DAS = 'Eichhörnchen Reh Wiesel Frettchen Rotkehlchen Wildschwein'.split(' ');
let animals = 0;
F.NAMES.forEach(([n, vi]) => {
  assert(n.length >= 2 && n.length <= 22 && !/\d/.test(n) && n === F.clean(n) && vi, n);
  const [a, b] = n.split(' '), end = DER.includes(b) ? 'er' : DIE.includes(b) ? 'e' : DAS.includes(b) ? 'es' : '';
  if (end) { animals++; assert(a.endsWith(end) && !(end === 'e' && /e[rs]$/.test(a)), 'sai đuôi tính từ: ' + n); }
});
assert.strictEqual(animals, 30);
// Trùng tên: thêm số nhỏ nhất còn trống, không phân biệt hoa thường, không quá 24 ký tự.
let s = F.suggest('Minh Anh', ['minh anh', 'Minh Anh 2']);
assert.strictEqual(s[0], 'Minh Anh 3'); assert.strictEqual(new Set(s).size, 3);
assert.strictEqual(F.suggest('Minh Anh 2', ['Minh Anh 2'])[0], 'Minh Anh 3');
F.suggest('A'.repeat(24), ['A'.repeat(24)]).forEach(x => assert(x.length <= 24));
const full = []; for (let i = 2; i < 100; i++) full.push('Lan ' + i);
s = F.suggest('Lan', ['Lan'].concat(full)); assert.strictEqual(s[0], 'Lan 100'); assert.strictEqual(new Set(s).size, 3);
F.NAMES.forEach(([n]) => assert.strictEqual(F.suggest(n, [n])[0], n + ' 2'));
// So câu
F.WORDS.forEach(w => { w.ok.forEach(o => assert(F.judge(w, o).ok && !F.judge(w, o).caps)); assert(!F.judge(w, w.ex).ok); });
assert(F.judge(F.WORDS[0], 'meine  reise beginnt heute').caps);
assert.strictEqual(F.judge(F.WORDS[0], 'Mein Reise beginnt heute.').best, 'Meine Reise beginnt heute.');
// Mở phần đầu hay không
assert.strictEqual(F.entry({}, ''), 'name'); assert.strictEqual(F.entry({}, 'Lan'), ''); assert.strictEqual(F.entry({ end: 1, at: 'gate' }, 'Lan'), '');
assert.strictEqual(F.entry({ at: 'write' }, 'Lan'), 'pick'); assert.strictEqual(F.entry({ at: 'gate' }, 'Lan'), 'cover'); assert.strictEqual(F.entry({ at: 'ai' }, 'Lan'), 'ai');
assert.strictEqual(F.ANIMALS.length, 30); assert.strictEqual(F.COLORS.length, 8);
assert(/MIT License/i.test(fs.readFileSync(path.join(__dirname, '../img/cuu-gioi/con-vat-LICENSE.txt'), 'utf8')), 'phải giữ giấy phép của bộ hình');
// Các cách thu thập trong phần làm quen khớp với các nút ở đầu Midgard, và nút nào cũng có việc để làm.
const html = fs.readFileSync(path.join(__dirname, '../index.html'), 'utf8'), src = f => fs.readFileSync(path.join(__dirname, '../js', f), 'utf8');
const ways = html.split('class="mg-ways"')[1].split('</section>')[0], names = [...ways.matchAll(/<\/span><b>([^<]+)</g)].map(m => m[1]);
assert.deepStrictEqual([...src('first.js').matchAll(/\{ name: '([^']+)', icon/g)].map(m => m[1]), names); assert.strictEqual(names.length, 6);
[...ways.matchAll(/data-way="(\w+)"/g)].forEach(m => assert(new RegExp('\\b' + m[1] + ': function').test(src('garden.js').split('var WAY = {')[1].split('};')[0]), m[1]));
assert(/box\.addEventListener\('click', function \(e\) \{\s*e\.stopPropagation\(\)/.test(src('first.js')), 'cú bấm trong phần làm quen không được lọt xuống app bên dưới');
// Bước tập với AI phải dùng đúng tên bước và tên nút của màn Chuẩn bị hạt giống.
const prep = src('../index.html').split('id="prep-view"')[1].split('</section>')[0], guide = src('first.js').split('function sim()')[1];
['Từ đang chuẩn bị', 'Copy prompt, dán vào AI', 'Dán câu trả lời của AI', 'Copy Prompt 1', 'Dán kết quả'].forEach(x => assert(prep.includes(x) && guide.includes(x), 'lệch với màn thật: ' + x));
console.log('first ok');
