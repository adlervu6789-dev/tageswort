// Quản trị > Người học: nhãn trạng thái, đếm người mới, và máy chủ chỉ trả lời chủ app.
const assert = require('assert'), fs = require('fs'), path = require('path');
const T = require('../js/learners.js');
const now = new Date(2027, 0, 10, 8, 0).getTime(), at = (d, h) => new Date(2027, 0, d, h, 5).toISOString();
const st = (c, l) => T.status({ confirmed_at: c, last_at: l }, now)[0];
assert.strictEqual(st(null, null), 'Chưa xác nhận email');
assert.strictEqual(st(at(1, 9), null), 'Chưa bắt đầu');
assert.strictEqual(st(at(1, 9), at(10, 7)), 'Đang học');
assert.strictEqual(st(at(1, 9), at(8, 1)), 'Đang học', 'vắng 2 ngày chưa báo');
assert.strictEqual(st(at(1, 9), at(7, 23)), 'Vắng 3 ngày', 'đếm theo ngày trên lịch');
assert(T.isNew({ created_at: at(2, 9) }, null) && T.isNew({ created_at: at(2, 9) }, at(1, 9)) && !T.isNew({ created_at: at(1, 9) }, at(1, 9)));
assert.strictEqual(T.when(at(10, 7), now), '7:05 hôm nay');
assert.strictEqual(T.when(at(9, 23), now), '23:05 hôm qua');
assert.strictEqual(T.when(at(1, 12), now), '12:05 ngày 1/1/2027');
const sql = fs.readFileSync(path.join(__dirname, '../supabase/migrations/0046_admin_learners.sql'), 'utf8');
assert.strictEqual(sql.match(/if not public\.is_app_owner\(\) then raise exception/g).length, 2);
assert.strictEqual(sql.match(/from public, anon;/g).length, 2);
console.log('learners ok');
