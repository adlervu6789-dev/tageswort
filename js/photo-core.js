// Chụp ảnh thêm hạt giống, phần không cần trình duyệt: dọn chữ máy đọc được, ghép từ đã chọn, ghép ảnh với kết quả AI. Kiểm thử: node tests/photo.test.js
(function (root) {
  'use strict';
  var VI = /[ăđơưắằẳẵặấầẩẫậếềểễệốồổỗộớờởỡợứừửữựạảẹẻẽịỉĩọỏụủũỳỵỷỹ]/i;

  function norm(s) { return String(s || '').toLowerCase().normalize('NFC').replace(/[.,;:!?"„“”()]/g, ' ').replace(/\s+/g, ' ').trim(); }
  // Bỏ dấu câu quanh từ; chuỗi không có chữ, một chữ cái, hoặc máy không chắc thì bỏ.
  function clean(text, conf) {
    var t = String(text || '').normalize('NFC').replace(/^[^\p{L}]+|[^\p{L}]+$/gu, '');
    return t.length < 2 || conf < 35 || /\d/.test(t) ? '' : t;
  }
  // Kết quả tesseract → các dòng, mỗi dòng là các từ { t, box: [trái, trên, rộng, cao] theo phần trăm ảnh }.
  function lines(blocks, w, h) {
    var out = [];
    (blocks || []).forEach(function (b) { (b.paragraphs || []).forEach(function (p) { (p.lines || []).forEach(function (l) {
      var ws = (l.words || []).map(function (x) {
        var t = clean(x.text, x.confidence), k = x.bbox;
        return t && { t: t, box: [k.x0 / w * 100, k.y0 / h * 100, (k.x1 - k.x0) / w * 100, (k.y1 - k.y0) / h * 100] };
      }).filter(Boolean);
      if (ws.length) out.push(ws);
    }); }); });
    return out;
  }
  // Ảnh tiếng Việt thì một từ hay gồm nhiều tiếng ("cái bàn"), nên mặc định ghép các chữ liền nhau.
  function isVi(ls) {
    var n = 0, vi = 0;
    ls.forEach(function (l) { l.forEach(function (x) { n += 1; if (VI.test(x.t)) vi += 1; }); });
    return n > 0 && vi / n >= 0.2;
  }
  // on: { "dòng.vị trí": 1 } → [{ key, text }]
  function groups(ls, on, join) {
    var out = [];
    ls.forEach(function (l, i) {
      var last = null;
      l.forEach(function (x, j) {
        if (!on[i + '.' + j]) { last = null; return; }
        if (join && last) { last.text += ' ' + x.t; last.key += '+' + j; }
        else { last = { key: i + '.' + j, text: x.t }; out.push(last); }
      });
    });
    return out;
  }
  // Ảnh thuộc từ nào trong kết quả AI: so với chữ AI chép lại (VORLAGE), không có thì so với nghĩa.
  function match(photos, words) {
    var used = {};
    photos.forEach(function (p) {
      var n = norm(p.name), find = function (k) { return words.findIndex(function (w, i) { return !used[i] && norm(w[k]) === n; }); };
      var i = find('source'); if (i < 0) i = find('meaning');
      if (i >= 0) { used[i] = 1; words[i].photo = p.id; }
    });
    return words;
  }

  var api = { norm: norm, clean: clean, lines: lines, isVi: isVi, groups: groups, match: match };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.TWPhotoCore = api;
})(this);
