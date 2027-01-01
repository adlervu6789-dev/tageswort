// Bong bóng báo lỗi, góp ý: mỗi màn hình trong index.html đều có tên, và tên máy đọc được.
const assert = require('assert'), fs = require('fs'), path = require('path');
const { SCREENS, device } = require('../js/gop-y.js');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const ids = [...html.matchAll(/<section id="([\w-]+-view)"/g)].map(m => m[1]);
assert(ids.length > 40);
ids.forEach(id => assert(SCREENS[id], 'js/gop-y.js: thiếu tên màn ' + id));
Object.keys(SCREENS).forEach(id => assert(id === 'loading' || ids.includes(id), 'js/gop-y.js: không còn màn ' + id));
const is = (ua, touch, want) => assert.strictEqual(device(ua, touch), want);
is('Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1', 5, 'iPhone, iOS 18.5 · Safari 18.5');
is('Mozilla/5.0 (iPhone; CPU iPhone OS 17_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Zalo iOS/500', 5, 'iPhone, iOS 17.2 · trong app Zalo');
is('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15', 5, 'iPad · Safari 18.1');
is('Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36', 5, 'Android 10 · Chrome 131');
is('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0', 0, 'Windows · Edge 131');
is('may la', 0, 'may la');
console.log('gop-y: OK (' + ids.length + ' màn)');
