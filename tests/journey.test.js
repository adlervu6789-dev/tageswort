// Huy hiệu, Ấn, danh hiệu: lời nhắc còn thiếu gì và thông báo vừa nhận gì.
const assert = require('assert'), fs = require('fs'), path = require('path');
const J = require('../js/journey.js'), O = require('../js/open.js');
Date.now = () => Date.parse('2027-01-01T11:11:00+07:00'); // giờ ra mắt, để test không đổi kết quả khi tới lịch mở
assert.strictEqual(J.REALMS.length, 9); assert.strictEqual(J.TITLES.length, 7);
J.REALMS.forEach(function (r) { assert.strictEqual(r.b.length, 5); assert(r.seal); });
assert.strictEqual(new Set([].concat.apply([], J.REALMS.map(function (r) { return r.b; }))).size, 45);

const next = function (o) { return Object.assign({ title: 3, f: 0, s: 0, e: 0, weeks: 0, weeks_done: 0, final: false }, o); };
assert.strictEqual(J.missing(null), '');
assert.strictEqual(J.missing(next({ title: 2, f: 4 })), 'Để vượt qua Lữ Khách và mở khóa Người Gieo Mầm, bạn còn cần 4 huy hiệu nền tảng.');
assert.strictEqual(J.missing(next({ f: 2, s: 1 })), 'Để vượt qua Người Gieo Mầm và mở khóa Học Giả, bạn còn cần 2 huy hiệu nền tảng và 1 huy hiệu kỹ năng (sắp mở).');
assert.strictEqual(J.missing(next({ title: 5, f: 1, e: 2, weeks: 1 })), 'Để vượt qua Sứ Giả và mở khóa Loki, bạn còn cần 1 huy hiệu nền tảng, 2 huy hiệu luyện thi (sắp mở) và một tuần học đủ 5 ngày.');
assert.strictEqual(J.missing(next({ title: 6, weeks: 4, weeks_done: 2 })), 'Để vượt qua Loki và mở khóa Bifröst, bạn còn cần 4 tuần liền học đủ 5 ngày (đang có 2).');
assert.strictEqual(J.missing(next({ title: 7, weeks: 4, weeks_done: 4, final: true })), 'Để vượt qua Bifröst và mở khóa Yggdrasil, bạn còn cần trận cuối (sắp mở).');

const have = function (list, title) { return { title: title, badges: list.map(function (k) { return { realm: +k[0], n: +k[2] }; }) }; };
assert.deepStrictEqual(J.news(null, have(['1-1'], 1)), []);
assert.deepStrictEqual(J.news({ b: ['1-1'], t: 1 }, have(['1-1'], 1)), []);
assert.deepStrictEqual(J.news({ b: ['2-1', '2-2', '2-3', '2-4'], t: 1 }, have(['2-1', '2-2', '2-3', '2-4', '2-5'], 2)), ['2-5', '2-an', 't-1', 'm-2']);
assert.deepStrictEqual(J.news({ b: [], t: 1 }, have(['3-2', '3-1', '1-1'], 1)), ['1-1', '3-1', '3-2']);

// Vượt qua một mức: chúc mừng mức đó, rồi mở khóa mức kế tiếp. Không bao giờ nhắc tới mức xa hơn.
assert.deepStrictEqual(J.news({ b: [], t: 3 }, have([], 4)), ['t-3', 'm-4']);
assert.deepStrictEqual(J.news({ b: [], t: 5 }, have([], 6)), ['t-5', 'm-6']);
assert.deepStrictEqual(J.news({ b: [], t: 6 }, have([], 7)), ['t-6', 'm-7', 't-7']);
// Người mới chỉ gặp Lữ Khách; người học từ bản cũ đọc truyện của mức đang ở đúng một lần.
assert.deepStrictEqual(J.openings(null, have([], 1)), ['m-1']);
assert.deepStrictEqual(J.openings(null, have(['1-1'], 1)), []);
assert.deepStrictEqual(J.openings({ b: [], t: 3 }, have([], 3)), ['m-3']);
assert.deepStrictEqual(J.openings({ b: [], t: 3, v: 2 }, have([], 3)), []);
assert.deepStrictEqual(J.openings({ b: [], t: 3 }, have([], 4)), []);
assert.deepStrictEqual(J.keep({ q: ['1-2', 't-3', 'm-4'] }, have([], 3)), ['1-2']);
assert.deepStrictEqual(J.keep({ v: 2, q: ['1-2', 't-3', 'm-4'] }, have([], 5)), ['1-2', 't-3']);
assert.deepStrictEqual(J.keep({ v: 2, q: ['t-3', 'm-4'] }, have([], 4)), ['t-3', 'm-4']);
// Dấu đã xem gộp từ máy và tài khoản: xem ở một nơi là đủ, món chưa xem ở cả hai nơi vẫn còn chờ.
const M = function (b, t, q) { return { b: b, t: t, v: 2, q: q || [] }; };
assert.strictEqual(J.merge(null, null), null);
assert.deepStrictEqual(J.merge(null, M(['1-1'], 1)), M(['1-1'], 1));
assert.deepStrictEqual(J.merge(M(['1-1'], 1, ['1-1']), M(['1-1'], 1)).q, []);
assert.deepStrictEqual(J.merge(M(['1-1'], 1, ['1-1']), M([], 1)).q, ['1-1']);
assert.deepStrictEqual(J.merge(M(['1-1'], 1, ['1-1']), M(['1-1'], 1, ['1-1'])).q, ['1-1']);
assert.deepStrictEqual(J.merge(M(['1-1'], 2, ['t-1', 'm-2']), M(['2-1'], 1)), M(['1-1', '2-1'], 2, ['t-1', 'm-2']));
assert.deepStrictEqual(J.merge(M([], 2, ['t-1', 'm-2']), M([], 2)).q, []);
J.TITLES.forEach(function (x, i) { assert.strictEqual(J.start(i + 1).length, 2); assert(/\?$/.test(J.start(i + 1)[1])); assert(J.reached(i + 1).length > 40); });

// Mỗi huy hiệu và mỗi Ấn có đúng một câu chuyện ngắn kèm một câu tiếng Đức có nghĩa.
const T = require('../js/stories.js');
assert.deepStrictEqual(T.keysDe, T.keys);
assert.strictEqual(T.keys.length, 54);
J.REALMS.forEach(function (r, i) {
  [1, 2, 3, 4, 5, 'an'].forEach(function (n) {
    const s = T.get(i + 1, n); assert(s, 'thiếu truyện ' + (i + 1) + '-' + n);
    const words = s.text.join(' ').split(/\s+/).length;
    assert(words >= 45 && words <= 95, i + 1 + '-' + n + ' dài ' + words + ' chữ'); assert(s.de && s.vi);
    assert(/\b[Bb]ạn(?![\p{L}])/u.test(s.text.join(' ')), i + 1 + '-' + n + ' chưa có người học trong truyện');
    // Bản tiếng Đức: đủ, cũng có người học, không sót chữ Việt, dài gần bằng để khung không nhảy khi đổi tiếng.
    const de = s.textDe.join(' '), id = i + 1 + '-' + n;
    assert(s.nameDe && s.textDe.length === s.text.length, id + ' thiếu bản tiếng Đức');
    assert(/\b([Dd]u|[Dd]ich|[Dd]ir|[Dd]eine?[nmr]?|[Ii]hr)\b/.test(de), id + ' bản Đức chưa có người học');
    assert(!/[ăđơưạảấầậắằặẹẻẽếềểễệịỉọỏốồổộớờởợụủứừửữựỳỵỷỹ]/i.test(de + s.nameDe), id + ' bản Đức còn chữ Việt');
    assert(de.length < s.text.join(' ').length * 1.35, id + ' bản Đức quá dài');
  });
});

// Bản đồ danh hiệu trong app phải khớp điều kiện trên máy chủ.
const sql = fs.readFileSync(path.join(__dirname, '..', 'supabase', 'migrations', fs.readdirSync(path.join(__dirname, '..', 'supabase', 'migrations')).filter(function (f) { return /^0031/.test(f); })[0]), 'utf8');
const rows = sql.split('function public.journey_needs()')[1].split('$$')[1].match(/\([^)]*\)/g).map(function (r) { return JSON.parse('[' + r.slice(1, -1) + ']'); });
assert.deepStrictEqual(J.NEEDS.map(function (x, i) { return [i + 1, x.f, x.s, x.e, x.weeks, x.final]; }), rows);
// Nút gợi ý: giới đang dở trong nhóm còn thiếu, bỏ qua giới còn khoá (js/open.js).
const at = function (list, n) { return J.pick(Object.assign(have(list, n.title - 1), { next: n })); };
assert.strictEqual(at([], next({ title: 2, f: 4 })), 1);
assert.strictEqual(at(['1-1', '3-1', '3-2'], next({ title: 2, f: 1 })), 3);
assert.strictEqual(at(['1-1', '5-1', '6-1', '6-2'], next({ s: 2 })), 1, 'mọi giới kỹ năng còn khoá: về nền tảng');
O.OPEN.push(5); // mở thêm Alfheim: gợi ý và lời nhắc tự đổi theo
assert.strictEqual(at(['1-1', '6-1', '6-2'], next({ s: 2 })), 5);
assert.strictEqual(J.missing(next({ s: 1 })), 'Để vượt qua Người Gieo Mầm và mở khóa Học Giả, bạn còn cần 1 huy hiệu kỹ năng.');
O.OPEN.pop();
assert.strictEqual(at(['1-1'], next({ title: 5, weeks: 1 })), 1);

// Điều kiện giờ là bí mật: migration không được ghi giá trị nào vào realm_rules.
const dir = path.join(__dirname, '..', 'supabase', 'migrations');
fs.readdirSync(dir).forEach(function (f) { assert(!/insert into public\.realm_rules|update public\.realm_rules/i.test(fs.readFileSync(path.join(dir, f), 'utf8')), f + ' làm lộ điều kiện huy hiệu'); });
console.log('journey: OK');
