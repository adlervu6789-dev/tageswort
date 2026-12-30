// node tests/stamp.test.js — mã phiên bản js/css trong index.html phải khớp nội dung file (scripts/stamp.js)
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { stamp, REF, PAGES } = require('../scripts/stamp.js');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const refs = [...html.matchAll(REF)].map(m => m[2]);
const local = [...html.matchAll(/<script\b[^>]*\bsrc="([^"]+)"|<link\b[^>]*\bhref="([^"]+\.css[^"]*)"/g)]
  .map(m => m[1] || m[2]).filter(u => !/^https?:/.test(u)).map(u => u.split('?')[0]);

// Không sót file nào, kể cả khi ai đó viết thẻ theo kiểu khác.
assert.deepStrictEqual(refs, local, 'có file js/css không được gắn mã phiên bản');
assert.ok(refs.includes('js/app.js') && refs.includes('style.css'));
assert.strictEqual(stamp(html), html, 'mã phiên bản đã cũ: chạy node scripts/stamp.js rồi commit lại index.html');
PAGES.forEach(name => {
  const page = fs.readFileSync(path.join(__dirname, '..', name), 'utf8');
  assert.strictEqual(stamp(page), page, name + ': mã phiên bản đã cũ, chạy node scripts/stamp.js');
});
console.log('stamp: OK (' + refs.length + ' file)');
