// Chạy: node tests/verbcore.test.js
const assert = require('assert');
const V = require('../js/verbs-data.js');
const C = require('../js/verbcore.js');
const get = (name) => { const v = V.find((x) => x.v === name); assert.ok(v, 'thiếu ' + name); return v; };

// Dữ liệu
assert.strictEqual(V.length, 461);
assert.ok(V.every((v) => v.p.length === 6 && v.pt && v.pf && v.m && v.lv));
assert.strictEqual(new Set(V.map((v) => v.id)).size, V.length);
assert.strictEqual(get('schließen').p[1], 'schließt');           // sửa từ file gốc
assert.strictEqual(get('überweisen').pt, 'überwies');
assert.deepStrictEqual(get('glauben').g, ['thuong', 'dativ']);    // gộp 2 nhóm

// Präteritum đủ 6 ngôi
assert.deepStrictEqual(C.info(get('fahren')).praet.map((a) => a[0]), ['fuhr', 'fuhrst', 'fuhr', 'fuhren', 'fuhrt', 'fuhren']);
assert.deepStrictEqual(C.info(get('arbeiten')).praet.map((a) => a[0]), ['arbeitete', 'arbeitetest', 'arbeitete', 'arbeiteten', 'arbeitetet', 'arbeiteten']);
assert.deepStrictEqual(C.info(get('finden')).praet.map((a) => a[0]), ['fand', 'fandest', 'fand', 'fanden', 'fandet', 'fanden']);
assert.deepStrictEqual(C.info(get('sein')).praet.map((a) => a[0]), ['war', 'warst', 'war', 'waren', 'wart', 'waren']);
assert.strictEqual(C.info(get('ab|fahren')).praet[3][0], 'fuhren ... ab');
assert.strictEqual(C.info(get('sich an|ziehen')).praet[1][0], 'zogst dich an');
assert.strictEqual(C.info(get('essen')).praet[1][0], 'aßest');

// Perfekt đủ 6 ngôi, đúng trợ động từ + đại từ phản thân
assert.deepStrictEqual(C.info(get('kommen')).perf.map((a) => a[0]), ['bin gekommen', 'bist gekommen', 'ist gekommen', 'sind gekommen', 'seid gekommen', 'sind gekommen']);
assert.strictEqual(C.info(get('sich an|ziehen')).perf[0][0], 'habe mich angezogen');
assert.strictEqual(C.info(get('sich aus|suchen')).perf[0][0], 'habe mir ausgesucht');
assert.strictEqual(C.info(get('kommen')).aux, 'sein');
assert.strictEqual(C.info(get('fahren')).aux, 'ca_hai');
assert.deepStrictEqual(C.info(get('senden')).perf[2], ['hat gesandt', 'hat gesendet']);

// Dạng chia đều + tô màu ngôi bất quy tắc
assert.strictEqual(C.regularForm(get('fahren'), 1), 'fahrst');
assert.ok(C.irregular(get('fahren'), 1) && !C.irregular(get('fahren'), 0) && !C.irregular(get('fahren'), 4));
assert.ok(!C.irregular(get('machen'), 1) && !C.irregular(get('arbeiten'), 2) && !C.irregular(get('wandern'), 3));
assert.ok(!C.irregular(get('sammeln'), 0) && !C.irregular(get('regnen'), 2) && !C.irregular(get('tanzen'), 1));
// Không còn động từ thường nào bị báo bất quy tắc
V.filter((v) => v.g.includes('thuong') && !v.g.includes('manh')).forEach((v) => {
  [0, 1, 2, 3, 4, 5].forEach((i) => assert.ok(!C.irregular(v, i), v.v + ' ngôi ' + i));
});

// Chấm
const q = (name, type, person, tense) => {
  const v = get(name); const I = C.info(v);
  const list = tense === 'praesens' ? I.praes : tense === 'praeteritum' ? I.praet : I.perf;
  return [v, { type, person, tense, accept: list[person], answer: list[person][0] }];
};
let [v, qq] = q('fahren', 'ngoi_go', 1, 'praesens');
assert.ok(C.check(v, qq, 'fährst').ok);
assert.ok(C.check(v, qq, 'du fährst').ok);           // gõ kèm đại từ vẫn đúng
assert.ok(C.check(v, qq, 'faehrst').ok);             // bàn phím không có umlaut
assert.strictEqual(C.check(v, qq, 'fahrst').code, 'NGUYEN_AM');
assert.strictEqual(C.check(v, qq, 'fährt').code, 'NGOI');
assert.strictEqual(C.check(v, qq, 'fuhrst').code, 'NHAM_THI');
assert.strictEqual(C.check(v, qq, '').code, 'KHONG_NHO');
[v, qq] = q('ab|fahren', 'ngoi_go', 2, 'praesens');
assert.ok(C.check(v, qq, 'fährt ab').ok);
assert.ok(C.check(v, qq, 'fährt ... ab').ok);
assert.strictEqual(C.check(v, qq, 'abfährt').code, 'TACH');
assert.strictEqual(C.check(v, qq, 'fährt').code, 'TACH');
[v, qq] = q('sich freuen', 'ngoi_go', 1, 'praesens');
assert.strictEqual(C.check(v, qq, 'freust sich').code, 'PHAN_THAN');
[v, qq] = q('kommen', 'thi_perfekt', 0, 'perfekt');
assert.ok(C.check(v, qq, 'bin gekommen').ok);
assert.strictEqual(C.check(v, qq, 'habe gekommen').code, 'TRO_DT');
assert.strictEqual(C.check(v, qq, 'bin gekommt').code, 'PII');
assert.strictEqual(C.check(v, qq, 'ist gekommen').code, 'NGOI');
[v, qq] = q('gehen', 'thi_praet', 0, 'praeteritum');
assert.ok(C.check(v, qq, 'ging').ok);
assert.strictEqual(C.check(v, qq, 'gehte').code, 'PRAET');
assert.strictEqual(C.check(v, qq, 'gehe').code, 'NHAM_THI');

// Câu hỏi sinh được cho mọi động từ, đáp án luôn tự chấm đúng
V.forEach((vb) => [1, 2, 3].forEach((st) => C.typesFor(vb, st).forEach((t) => {
  for (let k = 0; k < 4; k++) {
    const qu = C.build(vb, t, st);
    assert.ok(qu.answer && C.check(vb, qu, qu.answer).ok, vb.v + ' ' + t);
    if (qu.options) assert.ok(qu.options.length >= 2 && qu.options.includes(qu.answer), vb.v + ' options');
  }
})));
// Mức 1 chỉ trắc nghiệm; mức 3 có điền câu khi tìm được
assert.ok(C.typesFor(get('fahren'), 1).every((t) => t === 'ngoi_tn' || t === 'thi_tro'));
assert.ok(C.typesFor(get('essen'), 3).includes('dien_cau'));
const cz = C.findCloze(get('essen'));
assert.strictEqual(cz.answer, 'esse');

console.log('verbcore: OK');

// Tra cứu động từ (ô 🔍 dùng chung cả ứng dụng)
const names = (q) => C.search(V, q).map((v) => v.v);
assert.strictEqual(names('fahren')[0], 'fahren');                  // trùng nguyên mẫu đứng đầu
assert.ok(names('abfahren').includes('ab|fahren'));                // gõ liền, không cần dấu |
assert.ok(names('fährt').includes('fahren'));                      // tìm theo dạng chia
assert.ok(names('faehrt').includes('fahren'));                     // ä = ae
assert.ok(names('fuhr').includes('fahren'));                       // Präteritum
assert.ok(names('anziehen').some((n) => n.includes('an|ziehen'))); // bỏ "sich"
assert.ok(names('khởi hành').includes('ab|fahren'));               // theo nghĩa tiếng Việt
assert.deepStrictEqual(C.search(V, 'a'), []);                      // dưới 2 ký tự: không tìm
assert.ok(C.search(V, 'en').length <= 20);
console.log('verbcore search: OK');

assert.ok(names('khoi hanh').includes('ab|fahren'));                // nghĩa gõ không dấu

// Lời nhắc không bao giờ chứa đáp án; hỏi lại sau khi sai thì giữ nguyên ngôi và thì
const nm = (s) => String(s).toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss').trim();
V.forEach((vb) => [1, 2, 3].forEach((st) => C.typesFor(vb, st).forEach((t) => {
  for (let p = 0; p < 6; p++) {
    const qu = C.build(vb, t, st, null, t === 'dien_cau' ? undefined : p);
    C.tips(vb, qu).forEach((x) => (x.match(/"([^"]+)"/g) || []).forEach((e) => {
      const ex = nm(e.replace(/"/g, ''));
      assert.ok(qu.accept.concat(qu.answer).every((a) => nm(a) !== ex), vb.v + ': lời nhắc trùng đáp án ' + ex);
    }));
    const q2 = C.again(vb, qu);
    assert.strictEqual(q2.person, qu.person, vb.v); assert.strictEqual(q2.tense, qu.tense, vb.v); assert.strictEqual(q2.answer, qu.answer, vb.v);
  }
})));
assert.ok(/wir\/sie \+en/.test(C.praetNote(get('gehen'))), C.praetNote(get('gehen')));
assert.ok(/wir\/sie \+n/.test(C.praetNote(get('machen'))), C.praetNote(get('machen')));
console.log('verbcore tips: OK');
