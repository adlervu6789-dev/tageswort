// Tra từ, phần không cần trình duyệt: gom một từ về cùng dạng, chấm độ khớp và xếp thứ tự. Kiểm thử: node tests/tra.test.js
(function (root) {
  'use strict';
  function low(s) { return String(s || '').normalize('NFC').toLowerCase().replace(/\|/g, '').replace(/\s+/g, ' ').trim(); }
  function fold(s) { return low(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/ß/g, 'ss'); }
  // Chữ cần tìm: bỏ mạo từ, "sich" và phần sau dấu phẩy ("der Tisch, -e" → "tisch").
  function query(q) { return low(String(q || '').split(',')[0].replace(/\(.*?\)|\[.*?\]/g, ' ')).replace(/^(der|die|das|sich)\s+(?=\S)/, '').replace(/[.;:!?]+$/, ''); }
  function parts(s) { return low(s).replace(/\(.*?\)/g, ' ').split(/[,;/]+/).map(function (x) { return x.replace(/\s+/g, ' ').trim(); }).filter(Boolean); }
  // head: từ gốc · forms: các dạng chia, số nhiều · vi: nghĩa. Tính sẵn cả bản bỏ dấu để tìm nhanh.
  function index(x) {
    var head = low(String(x.head).split(',')[0].replace(/\(.*?\)|\[.*?\]/g, ' ')).replace(/^(der|die|das|sich)\s+(?=\S)/, '');
    var forms = (x.forms || []).join(',').split(',').map(function (f) { return low(f).replace(/^(der|die|das)\s+/, ''); }).filter(Boolean), vi = [];
    (x.vi || []).forEach(function (m) { vi = vi.concat(parts(m)); });
    x.ix = { s: [head, forms, vi], f: [fold(head), forms.map(fold), vi.map(fold)] };
    return x;
  }
  function word(list, q) { return list.some(function (v) { return (' ' + v + ' ').indexOf(' ' + q + ' ') >= 0; }); }
  // Số càng nhỏ càng khớp; -1 là không khớp.
  function rank(ix, q) {
    var h = ix[0];
    if (h === q) return 0;
    if (ix[1].some(function (f) { return f === q || f.split(' ').pop() === q && q.length > 2; })) return 1;
    if (ix[2].indexOf(q) >= 0) return 2;
    if (h.indexOf(q) === 0) return 3;
    if (word(ix[2], q)) return 4;
    if (q.length < 3) return -1;
    if (h.indexOf(q) > 0) return 5;
    if (ix[1].some(function (f) { return f.indexOf(q) === 0; })) return 6;
    return ix[2].some(function (v) { return v.indexOf(q) === 0 || v.indexOf(' ' + q) >= 0; }) ? 7 : -1;
  }
  // Gõ có dấu thì từ đúng dấu thắng ("bạn" không lẫn "bàn"); không dấu thì tìm cả hai.
  function find(list, text, max) {
    var q = query(text), f = fold(q), out = [];
    if (q.length < 2) return [];
    list.forEach(function (x) {
      var a = rank(x.ix.s, q), b = a === 0 ? -1 : rank(x.ix.f, f);
      if (a >= 0 && (b < 0 || a <= b)) out.push({ x: x, r: a, ok: true }); else if (b >= 0) out.push({ x: x, r: b + 0.5, ok: a >= 0 });
    });
    if (q !== f && out.some(function (o) { return o.ok; })) out = out.filter(function (o) { return o.ok; });
    out.sort(function (a, b) { return a.r - b.r || a.x.ix.s[0].length - b.x.ix.s[0].length || (a.x.ix.s[0] < b.x.ix.s[0] ? -1 : 1); });
    return out.slice(0, max || 20).map(function (o) { return o.x; });
  }
  var api = { fold: fold, query: query, index: index, find: find };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.TWTraCore = api;
})(this);
