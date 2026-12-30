// Ngữ Pháp: chấm bài, lịch ôn ngắt quãng, hồ sơ năng lực, prompt cho AI và tách kết quả AI. Không đụng giao diện hay mạng.
// Không gọi AI: người dùng copy prompt sang AI bất kỳ rồi dán kết quả về. App tự đếm điểm, không tin số AI cộng.
(function (root) {
  'use strict';
  var node = typeof module !== 'undefined' && module.exports;
  var D = node ? require('./grammar-data.js') : root.TWGrammarData;
  var POOL = node ? require('./grammar-pool.js') : root.TWGrammarPool;
  var ASK = node ? require('./grammar-ask.js') : root.TWGrammarAsk;
  var N = D.DAYS.length, V = D.VERSION, TOPICS = D.TOPICS;
  var PASS = 80, PASS_FINAL = 85, MIN_USES = 6, MIN_GROUPS = 3, MIN_SAMPLE = 5, SET = 10;
  var TYPES = { M: 'Chọn đáp án', L: 'Điền vào chỗ trống', O: 'Xếp thành câu', U: 'Viết lại câu', E: 'Sửa lỗi' };
  // Mã lỗi của các bài chấm trước bản 3.0 (vẫn còn trong Sổ lỗi cũ).
  var CODES = {
    KONJ: 'Chia động từ', ART: 'Mạo từ / giống', KAS: 'Cách (Akk/Dat/Gen)', PRAEP: 'Giới từ', POS: 'Vị trí động từ / trật tự từ',
    ZEIT: 'Thì (Perfekt, trợ động từ)', TRENN: 'Động từ tách', ADJ: 'Đuôi tính từ', KONN: 'Từ nối', ORTH: 'Chính tả / viết hoa', WAHL: 'Chọn từ', ANDERE: 'Khác'
  };
  // Cờ của một câu trả lời: có hỗ trợ (xem lý thuyết / đáp án) · đã gặp câu này trước đó · tự xác nhận đúng · lượt dùng khi viết, nói.
  var HELP = 1, SEEN = 2, SELF = 4, USE = 16;

  function day(n) { return D.DAYS[n - 1] || null; }
  function passOf(n) { return n === N ? PASS_FINAL : PASS; }
  function level(code) { return String(code || '').slice(0, 2); }
  function topic(code) { var t = TOPICS[code]; return t ? { code: code, de: t[0], vi: t[1], day: t[2], sec: t[3], lv: level(code) } : null; }

  // ---------- So đáp án ----------
  function squash(s) { return String(s == null ? '' : s).replace(/[\u00a0\s]+/g, ' ').trim(); }
  // Bỏ dấu câu, ngoặc kép; GIỮ hoa/thường và umlaut.
  function strict(s) { return squash(squash(s).replace(/[.,!?;:„“”"«»]/g, ' ').replace(/[’`´]/g, "'")); }
  // Thêm: không phân biệt hoa/thường, ä = ae, ß = ss (gõ bàn phím không có ký tự Đức).
  function loose(s) { return strict(s).toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss'); }
  // Tìm kiếm: gõ có dấu hay không dấu đều ra ("qua khu" = "quá khứ", "fur" = "fuer" = "für").
  function bare(s) { return s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd'); }
  function findText(s) { var a = bare(loose(s)), b = bare(strict(s).toLowerCase()); return a === b ? a : a + ' | ' + b; }
  function finds(text, q) { var a = bare(loose(q)), b = bare(strict(q).toLowerCase()); return text.indexOf(a) >= 0 || text.indexOf(b) >= 0; }
  var FORMAL = /^(Sie|Ihnen|Ihr(e[mnrs]?)?)$/;
  function commas(s) { return (String(s).match(/,/g) || []).length; }
  // Câu gốc của bài viết lại / sửa lỗi: phần sau dấu hai chấm đầu tiên.
  function source(it) { var m = String(it.q).match(/^[^:]*:\s*(.+)$/); return squash((m ? m[1] : it.q).replace(/\s*\([^)]*\)\s*$/, '')); }
  // → { st: 1 đúng | 0 sai | 2 chờ chấm, ok, note }
  function check(item, ans) {
    var R = function (st, note) { return { st: st, ok: st === 1, note: note || '' }; };
    var a = squash(ans), open = item.t === 'U' || item.t === 'E';
    if (!strict(a)) return R(0);
    if (item.t === 'L') {
      var stem = (item.q.match(/([A-Za-zÄÖÜäöüß]+)_{2,}/) || [])[1] || '';
      if (stem) { a = a.replace(/^-+/, ''); if (loose(a).indexOf(loose(stem)) === 0 && a.length > stem.length) a = a.slice(stem.length); }
    }
    var i = item.a.map(strict).indexOf(strict(a)), hit = i >= 0;
    if (!hit && item.t !== 'M') i = item.a.map(loose).indexOf(loose(a)); // phương án trắc nghiệm có thể chỉ khác nhau hoa/thường: Sie – sie
    if (i < 0) {
      if (!open) return R(0);
      if (strict(a) === strict(source(item))) return R(0, 'Câu này vẫn giống câu gốc.');
      return R(2); // câu mở ngoài danh sách: chưa kết luận, chờ người học hoặc AI xác nhận
    }
    var good = item.a[i];
    if (open && commas(a) < commas(good)) return R(0, 'Đúng từ và trật tự, nhưng thiếu dấu phẩy: ' + good);
    if (hit || item.t === 'O') return R(1);
    if (item.t === 'L' && FORMAL.test(good) && !/(^|[.?!–-]\s*)_{2,}/.test(item.q)) return R(0, 'Dạng lịch sự phải viết hoa: ' + good);
    return R(1, 'Đúng, nhưng chú ý viết hoa hoặc ký tự ä ö ü ß: ' + good);
  }
  function words(s) { return loose(s).split(' ').filter(Boolean); }
  // Câu hoàn chỉnh đã điền đáp án (để hiện và để nghe).
  function full(it) {
    if (it.t !== 'M' && it.t !== 'L') return it.a[0];
    if (!/_{2,}/.test(it.q)) return it.a[0];
    var q = it.q.replace(/^.*→\s*(?=.*_{2,})/, '').replace(/^[^:_]*[ăâđêôơưàảãáạằắặầấậèẻéẹềểếệìỉĩíịòỏõóọồổốộờởớợùủũúụừứựỳỷỹý][^:_]*:\s*/i, '');
    return squash(q.replace(/\s*\((?:[^()]|\([^()]*\))*\)\s*$/, '').replace(/_{2,}/, it.a[0]));
  }

  // ---------- Kho câu ----------
  function fromRow(r, id, n) {
    var it = { id: id, t: r[0], c: r[1], d: n, q: r[2], a: [].concat(r[3]), e: r[5] };
    if (r[0] === 'M') it.o = [r[3]].concat(r[4]);
    if (r[6]) it.i = r[6];
    return it;
  }
  function two(x) { return ('0' + x).slice(-2); }
  function clone(it) { var o = {}; Object.keys(it).forEach(function (k) { o[k] = Array.isArray(it[k]) ? it[k].slice() : it[k]; }); return o; }
  // Dấu vân tay của câu: dạng + đề + đáp án đã chuẩn hoá. Đổi mỗi thứ tự phương án thì vẫn là câu cũ.
  function hash(s) {
    var a = 0xdeadbeef, b = 0x41c6ce57;
    for (var i = 0; i < s.length; i++) { var c = s.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); }
    a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
    b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
    return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
  }
  function key(it) { return it.t + '|' + loose(it.q); }
  function print(it) { return it.t + '|' + loose(it.q) + '|' + loose(it.a[0]); }
  var ITEMS = {}, BYPRINT = {}, MAIN = {}, CHECKS = {}, POOLS = [];
  function reg(it) { ITEMS[it.id] = it; if (!BYPRINT[print(it)]) BYPRINT[print(it)] = it.id; return it; }
  D.DAYS.forEach(function (d) {
    MAIN[d.n] = d.q.map(function (r, i) { return reg(fromRow(r, d.id + '-Q' + two(i + 1), d.n)); });
    CHECKS[d.n] = (d.check || []).map(function (r, i) { return reg(fromRow(r, d.id + '-C' + two(i + 1), d.n)); });
  });
  // Câu trong kho mà bài chính đã có (cùng một câu Đức) thì chỉ giữ để nhận ra bài làm cũ, không đưa ra ôn.
  var SAID = {};
  Object.keys(ITEMS).forEach(function (id) { SAID[loose(full(ITEMS[id]))] = 1; });
  POOL.forEach(function (r, i) { var it = reg(fromRow(r, 'P' + ('00' + (i + 1)).slice(-3), TOPICS[r[1]][2])); if (!SAID[loose(full(it))]) POOLS.push(it); });
  function idOf(it) { return it.id || BYPRINT[print(it)] || 'X' + hash(print(it)); }
  function item(id) { return ITEMS[id] ? clone(ITEMS[id]) : null; }
  function builtin(n) { return MAIN[n].map(clone); }
  function checks(n) { return CHECKS[n].map(clone); }
  function shuffle(a, rnd) {
    rnd = rnd || Math.random; a = a.slice();
    for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(rnd() * (i + 1)), x = a[i]; a[i] = a[j]; a[j] = x; }
    return a;
  }
  // Thẻ từ của câu xếp từ: "ich / gehe / nach Hause ." → { parts, end }
  function chips(q) {
    var m = squash(q).match(/^(.*?)\s*([.?!])?$/);
    return { parts: m[1].split(/\s*\/\s*/).map(function (x) { return x.replace(/,$/, '').trim(); }).filter(Boolean), end: m[2] || '.' };
  }

  // ---------- Trình bày câu hỏi ----------
  // Đề gốc gộp lời dặn, câu Đức và ghi chú vào một dòng. ask() tách ra để người học đọc là hiểu:
  // { do: lời dặn, de: câu tiếng Đức, vi: nghĩa, hint: gợi ý, start: chữ mở đầu câu trả lời }. Không đổi đề gốc và cách chấm.
  var VI = /[ăâđêôơưàảãáạằắẳẵặầấẩẫậèẻẽéẹềếểễệìỉĩíịòỏõóọồốổỗộờớởỡợùủũúụừứửữựỳýỷỹỵ]/i;
  var ART = /^(der|die|das)$/, POSS = /^(ein|kein|mein|dein|unser|euer|ihr|Ihr)$/, PRON = /^(ich|du|er|es|wir|sie)$/;
  var TERM = /^(Präsens|Präteritum|Perfekt|Plusquamperfekt|Futur|Passiv|Konjunktiv|Imperativ|Infinitiv|Partizip|Nominativ|Akkusativ|Dativ|Genitiv|Singular|Plural|Komparativ|Superlativ)$/;
  // Lời dặn mẫu cho câu điền từ: c = mã chủ điểm, w = từ cho sẵn, spec = phần ghi thêm sau dấu phẩy, end = chữ đứng ngay sau chỗ trống.
  function fillText(c, w, spec, stem, end) {
    var k = String(c || '').slice(3), W = '**' + w + '**', is = function (re) { return re.test(k); };
    if (stem) return is(/^ADJ/) ? 'Điền **đuôi** đúng của tính từ.' : 'Điền phần còn thiếu của từ.';
    if (!w) return is(/^RELATIV/) ? 'Điền đại từ quan hệ đúng.' : is(/^KOMPARATION/) ? 'Điền từ còn thiếu trong câu so sánh.' : is(/^REFLEXIV/) ? 'Điền đại từ phản thân đúng.'
      : is(/PRAEP$/) ? 'Điền giới từ đúng.' : is(/^DAWO/) ? 'Điền từ để hỏi về sự việc (**wo(r)- + giới từ**).' : is(/^PLURAL/) ? 'Điền số nhiều của danh từ.' : is(/^DOPPELKONJ/) ? 'Điền phần còn lại của cặp từ nối.'
      : is(/^PASSIV/) ? 'Điền động từ còn thiếu để thành câu bị động.' : is(/^FUTUR/) ? 'Điền động từ còn thiếu để nói về tương lai (**Futur I**).' : 'Điền từ còn thiếu vào chỗ trống.';
    if (w === 'sich') return 'Đổi **sich** cho hợp với chủ ngữ.';
    if (ART.test(w)) return is(/^GENITIV/) ? 'Điền mạo từ ' + W + ' ở Genitiv.' : 'Điền mạo từ ' + W + ' ở dạng đúng. Có thể giữ nguyên hoặc phải đổi.';
    if (POSS.test(w)) return 'Điền ' + W + ' với đuôi đúng. Có thể không cần thêm đuôi.';
    if (PRON.test(w)) return 'Đổi ' + W + ' sang dạng đúng.';
    if (/^[A-ZÄÖÜ]/.test(w.replace(/^(der|die|das) /, ''))) return is(/^PLURAL/) ? 'Điền số nhiều của ' + W + '.' : 'Điền danh từ **' + w.replace(/^(der|die|das) /, '') + '** ở dạng đúng.';
    if (is(/^KOMPARATION/)) return 'Điền dạng so sánh ' + (/^als\b/.test(end) || /\bals\b/.test(end) ? 'hơn' : 'đúng') + ' của ' + W + '.';
    if (is(/^IMP/)) return 'Điền dạng mệnh lệnh của ' + W + (/\bSie\b/.test(spec) ? ', nói lịch sự với **Sie**' : /\bdu\b/.test(spec) ? ', nói với một người thân quen (**du**)' : /\bihr\b/.test(spec) ? ', nói với nhiều người (**ihr**)' : '') + '.';
    if (is(/^PREFIX/) && !/^(be|er|ver|ent|zer|ge|emp|miss)/.test(w)) return 'Động từ là ' + W + '. Điền phần còn thiếu.';
    if (is(/^(INFINITIV|UMZU|OHNE)/)) return 'Điền ' + W + ' ở dạng có **zu**.';
    if (is(/^KONJ2/)) return 'Điền ' + W + ' ở **Konjunktiv II**' + (is(/WUERDE/) ? '.' : ' (điều không có thật).');
    if (/Präteritum/.test(spec) || is(/^PRAETERITUM/)) return 'Chia động từ ' + W + ' ở quá khứ đơn (**Präteritum**).';
    if (is(/^(PARTIZIP2|PERFEKT)/) || (is(/^PASSIV/) && w !== 'werden')) return 'Điền Partizip II của ' + W + '.';
    return /n$/.test(w) ? 'Chia động từ ' + W + ' theo chủ ngữ.' : 'Điền dạng đúng của ' + W + '.';
  }
  function ask(it) {
    var x = ASK[it.id] || ASK[BYPRINT[print(it)]] || null, q = squash(it.q), par = '', pre = '', o = { do: '', de: '', vi: (x && x[0]) || it.v || '', hint: (x && x[2]) || '' }, m;
    if (it.t === 'O') {
      m = String(it.i || '').match(/^Bắt đầu bằng ([^.,]+)/);
      o.do = 'Xếp các từ thành ' + (chips(q).end === '?' ? 'câu hỏi' : 'câu') + ' đúng' + (m ? ', bắt đầu bằng **' + m[1] + '**' : '') + '.' +
        (/trật tự trung tính/.test(it.i) ? ' Theo thứ tự từ thông thường.' : '') + (/phủ định cả câu/.test(it.i) ? ' Phủ định cả câu.' : '') + (it.i && !m && !/^Câu hỏi/.test(it.i) ? ' ' + it.i : '');
    } else {
      if ((m = q.match(/\s*\(((?:[^()]|\([^()]*\))*)\)\s*$/))) { par = m[1]; q = q.slice(0, m.index); }
      if (it.t === 'U' || it.t === 'E') { if ((m = q.match(/^([^:]*):\s*(.+)$/))) { pre = m[1]; q = m[2]; } }
      else if ((m = q.match(/^[^:_]*:\s*/)) && VI.test(m[0])) { pre = m[0].replace(/:\s*$/, ''); q = q.slice(m[0].length); }
      else if (!/_{2,}/.test(q) && VI.test(q)) { pre = q; q = ''; }
      var gapAt = q.match(/([A-Za-zÄÖÜäöüß]*)_{2,}\s*(.*)$/), w = par.split(/,\s*/)[0], given = /^((der|die|das) )?[A-Za-zÄÖÜäöüß]+$/.test(w) && !TERM.test(w);
      if (it.t === 'E') { o.do = 'Câu dưới đây có **1 lỗi**. Hãy sửa lại cho đúng.'; if (!x) o.hint = [pre, par].filter(Boolean).join('. '); }
      else if (it.t === 'U') { o.do = pre || 'Viết lại câu theo yêu cầu.'; if (!x) o.hint = par; }
      else if (it.t === 'M') { o.do = given && (ART.test(w) || POSS.test(w)) ? 'Chọn dạng đúng của **' + w + '**.' : gapAt ? (!x && pre) || 'Chọn từ đúng cho chỗ trống.' : pre || 'Chọn câu đúng.'; if (!x) o.hint = par; }
      else { o.do = (!x && pre) || fillText(it.c, given ? w : '', par.slice(w.length), gapAt && gapAt[1], gapAt ? gapAt[2] : ''); if (!x) o.hint = par; }
      o.de = it.t === 'U' ? q.replace(/\s*(Bắt đầu|Dùng)\s.*$/, '') : q;
    }
    // Câu của các phần khác: AI ghi sẵn lời dặn tiếng Việt. Câu dịch: đề là câu tiếng Việt.
    if (it.do && it.t !== 'E') { o.do = it.do.replace(/([^.?!])$/, '$1.'); if (it.t === 'U' && VI.test(o.de)) { o.vi = o.de; o.de = ''; } }
    else if (it.do) o.hint = it.do;
    if (!x && it.i && it.t !== 'O') o.hint = [it.i, o.hint].filter(Boolean).join('. ');
    if (x && x[1]) o.do = x[1];
    if (x && x.length > 3) o.de = x[3];
    m = (o.do + ' ' + o.hint).match(/[Bb]ắt đầu bằng \**([^*]*…)/); o.start = m ? m[1].trim() : '';
    return o;
  }

  // Chọn câu theo mã: câu mới trước, hết câu mới mới lấy câu cũ (gắn old). Câu bài chính chỉ dùng khi ngày đó đã nộp.
  function pick(codes, o) {
    o = o || {};
    var seen = o.seen || {}, used = {}, out = [], per = o.per || 2, max = o.max || 12, by = {};
    codes.forEach(function (c) {
      var src = shuffle(POOLS.filter(function (x) { return x.c === c; }), o.rnd);
      D.DAYS.forEach(function (d) { if (o.done && o.done[d.n]) src = src.concat(shuffle(MAIN[d.n].filter(function (x) { return x.c === c; }), o.rnd)); });
      if (o.extra) src = src.concat(o.extra.filter(function (x) { return x.c === c; })); // câu AI đã nạp vào kho
      by[c] = src.filter(function (x) { return !seen[x.id]; }).concat(src.filter(function (x) { return seen[x.id]; }));
    });
    for (var r = 0; r < per && out.length < max; r++) codes.forEach(function (c) {
      var x = by[c].shift();
      if (!x || used[x.id] || out.length >= max) return;
      if (o.fresh && seen[x.id]) return;
      used[x.id] = 1; x = clone(x); if (seen[x.id]) x.old = true; out.push(x);
    });
    return out;
  }
  // Đề ngày 14: lần đầu là đề mẫu; đã tiếp xúc thì lấy đề khác theo ma trận 12 A1 / 12 A2 / 16 B1.
  function exam(seen, done, rnd) {
    seen = seen || {};
    if (!MAIN[N].some(function (x) { return seen[x.id]; })) return builtin(N);
    var out = [];
    [['A1', 12], ['A2', 12], ['B1', 16]].forEach(function (g) {
      var cs = shuffle(Object.keys(TOPICS).filter(function (c) { return level(c) === g[0]; }), rnd);
      out = out.concat(pick(cs, { seen: seen, done: done, per: 9, max: g[1], rnd: rnd }));
    });
    return out;
  }

  // Câu có dùng được không? Trả về lý do nếu hỏng (đề AI phải qua bước này).
  function invalid(it) {
    if (!it.q || !it.a.length || !it.a[0]) return 'thiếu câu hỏi hoặc đáp án';
    var gaps = (it.q.match(/_{2,}/g) || []).length;
    if (it.t === 'M') {
      if (gaps > 1) return 'có nhiều hơn 1 chỗ trống';
      if (!it.o || it.o.length < 2) return 'thiếu phương án';
      var s = it.o.map(strict);
      if (s.some(function (x, i) { return !x || s.indexOf(x) !== i; })) return 'phương án trùng nhau hoặc trống';
      if (s.indexOf(strict(it.a[0])) < 0) return 'đáp án không nằm trong các phương án';
    }
    if (it.t === 'L' && gaps !== 1) return 'phải có đúng 1 chỗ trống';
    if (it.t === 'E' && it.a.some(function (x) { return strict(x) === strict(source(it)) && commas(x) === commas(source(it)); })) return 'câu cần sửa không có lỗi';
    if (it.t === 'O') {
      var c = chips(it.q);
      if (c.parts.length < 3) return 'quá ít từ để xếp';
      var bag = c.parts.map(words).reduce(function (a, b) { return a.concat(b); }, []).sort().join(' ');
      it.a = it.a.filter(function (x) { return words(x).sort().join(' ') === bag; });
      if (!it.a.length) return 'từ cho sẵn không khớp với đáp án';
    }
    return '';
  }

  // ---------- Prompt 1: AI soạn bộ bài tập mới ----------
  var KINDS = { mix: 'Trộn 5 dạng', M: 'Trắc nghiệm', L: 'Điền từ', O: 'Xếp câu', U: 'Viết lại câu', E: 'Sửa lỗi' };
  var TYP_NAME = { M: 'MC', L: 'LUECKE', O: 'ORDNEN', U: 'UMFORMEN', E: 'KORRIGIEREN' };
  function codeLine(c) { return '- ' + c + ' = ' + TOPICS[c][0]; }
  // Độ khó dùng chung cho mọi prompt soạn câu (Ngữ Pháp và mục Bài tập thêm).
  var DIFFS = { mix: 'Dễ đến khó', de: 'Dễ', tb: 'Trung bình', kho: 'Khó' };
  var DIFF_DE = {
    de: 'leicht = Hauptsatz mit höchstens 8 sehr häufigen Wörtern, nur eine Regel, klarer Kontext, falsche Optionen deutlich falsch',
    tb: 'mittel = natürlicher Alltagssatz mit 8 bis 14 Wörtern, auch mit Nebensatz, falsche Optionen sind typische Fehler von Lernenden',
    kho: 'schwer = längerer Satz oder zwei Sätze mit Kontext, zwei Regeln treffen zusammen oder eine Ausnahme wird geprüft, falsche Optionen sehr ähnlich, keine zusätzlichen Hinweise'
  };
  function diffLines(k) {
    return k === 'mix' ? ['SCHWIERIGKEIT: ein Drittel leicht, ein Drittel mittel, ein Drittel schwer, in dieser Reihenfolge.', '- ' + DIFF_DE.de, '- ' + DIFF_DE.tb, '- ' + DIFF_DE.kho, 'STUFE = leicht, mittel oder schwer.']
      : DIFF_DE[k] ? ['SCHWIERIGKEIT (alle Aufgaben): ' + DIFF_DE[k] + '. Der Wortschatz bleibt auf dem genannten Niveau.', 'STUFE = ' + DIFF_DE[k].split(' ')[0] + '.'] : [];
  }
  function diffOf(txt, dflt) { return /leicht/i.test(txt) ? 'de' : /schwer/i.test(txt) ? 'kho' : /mittel/i.test(txt) ? 'tb' : DIFF_DE[dflt] ? dflt : 'tb'; }
  var RULES = {
    M: 'MC: FRAGE mit genau einer Lücke ___ ; drei Optionen A, B, C; LOESUNG = nur der Buchstabe. Genau eine Option ist grammatisch und inhaltlich richtig, die anderen zwei sind eindeutig falsch. A, B und C gleichmäßig als Lösung verteilen.',
    L: 'LUECKE: FRAGE mit genau einer Lücke ___ und dem Grundwort oder einem klaren Hinweis in Klammern am Ende, z. B. (arbeiten, Präteritum), damit nur eine Lösung möglich ist; LOESUNG = nur das, was in die Lücke gehört. Bei trennbaren Verben im Hauptsatz nur einen Teil als Lücke.',
    O: 'ORDNEN: FRAGE = Wörter oder Wortgruppen in gemischter Reihenfolge, getrennt mit / , am Ende . oder ? ; keine Kommas. LOESUNG = vollständiger Satz aus genau diesen Wörtern (nichts weglassen, nichts hinzufügen). ALLE richtigen Reihenfolgen angeben, getrennt mit || .',
    U: 'UMFORMEN: FRAGE = kurze Anweisung auf Vietnamesisch, dann Doppelpunkt, dann der deutsche Ausgangssatz. Eindeutig sagen, welche Struktur und welche Zeitform verlangt ist. LOESUNG = vollständiger Satz; ALLE richtigen Varianten angeben, getrennt mit || .',
    E: 'KORRIGIEREN: FRAGE = kurze Anweisung auf Vietnamesisch, welcher Punkt geprüft wird, dann Doppelpunkt, dann ein deutscher Satz mit GENAU EINEM Grammatikfehler zu diesem Punkt. LOESUNG = der ganze Satz richtig; ALLE richtigen Varianten, getrennt mit || .'
  };
  function tidy(lines) { return lines.filter(function (l, i, a) { return !(l === '' && (i === 0 || a[i - 1] === '')); }).join('\n').replace(/\n{3,}/g, '\n\n'); }
  // n = ngày trong lộ trình, hoặc null khi luyện theo chủ điểm (opt.codes, opt.count).
  function promptExercise(n, opt) {
    opt = opt || {};
    var d = n ? day(n) : null, kind = KINDS[opt.kind] ? opt.kind : 'mix', errs = (opt.errors || []).slice(0, 8), known = (opt.known || []).slice(0, 8);
    var codes = opt.codes && opt.codes.length ? opt.codes : d.final ? Object.keys(TOPICS) : d.codes, count = opt.count || d.total;
    var lv = d ? (d.final ? 'B1' : d.lv.slice(-2)) : codes.map(level).sort().pop();
    var use = kind === 'mix' ? ['M', 'L', 'O', 'U', 'E'] : [kind];
    var lines = [
      'Du bist eine erfahrene Lehrerin für Deutsch als Fremdsprache und schreibst Grammatikübungen auf dem Niveau des Goethe-Instituts.',
      'Aufgabe (reine Textaufgabe): Erstelle genau ' + count + ' NEUE Grammatikaufgaben für mich. Ich bin erwachsen, komme aus Vietnam und lerne Deutsch für den Alltag, die Arbeit und Prüfungen. Niveau dieser Übung: ' + lv + '.',
      '',
      d ? 'THEMA (Tag ' + n + ' von ' + N + ' in meinem Lernplan, Niveau ' + (d.final ? 'A1 bis B1 gemischt' : d.lv.replace('→', 'bis')) + '): ' + d.de : 'THEMA: gezielte Übung zu ' + (codes.length === 1 ? 'einer Struktur' : codes.length + ' Strukturen') + ', Niveau bis ' + lv,
      'STRUKTUREN (CODE = Name):'
    ].concat(codes.map(codeLine), [
      d && d.final ? 'Verteilung: 12 Aufgaben mit A1-Codes, 12 mit A2-Codes, 16 mit B1-Codes, möglichst viele verschiedene Codes.' : codes.length > 1 ? 'Teste nur diese Strukturen und verteile sie gleichmäßig.' : 'Teste nur diese Struktur, aber in verschiedenen Formen und Situationen: etwa die Hälfte erkennen, die Hälfte selbst bilden.',
      'Situationen: echter Alltag in Deutschland (Arbeit, Wohnung, Einkaufen, Arzt, Behörde, Freunde, Verkehr). Wortschatz nicht schwerer als Niveau ' + lv + '. Jeder Satz muss so sein, wie Muttersprachler ihn wirklich sagen. Keine Aufgaben aus Prüfungen oder Lehrbüchern kopieren.',
      opt.topic ? 'Gewünschter Themenbereich der Sätze: ' + squash(opt.topic).slice(0, 200) + '.' : ''
    ]);
    if (DIFFS[opt.diff]) lines = lines.concat('', diffLines(opt.diff));
    if (errs.length) {
      lines.push('', 'MEINE LETZTEN FEHLER (baue etwa ein Drittel der Aufgaben so, dass ich genau diese Punkte übe, aber mit anderen Sätzen):');
      errs.forEach(function (e) { lines.push((/^\(bỏ qua\)$/.test(e.wrong) ? '- nicht gewusst: ' : '- ' + squash(e.wrong).slice(0, 160) + ' → richtig: ') + squash(e.correct).slice(0, 160)); });
    }
    if (known.length) lines = lines.concat('', 'DIESE SÄTZE KENNE ICH SCHON (nicht wiederholen, auch nicht nur mit anderen Namen):', known.map(function (x) { return '- ' + squash(x).slice(0, 160); }));
    lines.push('', kind === 'mix' ? 'AUFGABENTYPEN (gemischt, etwa 20 % MC, 25 % LUECKE, 20 % ORDNEN, 20 % UMFORMEN, 15 % KORRIGIEREN):' : 'AUFGABENTYP (nur dieser):');
    use.forEach(function (k) { lines.push('- ' + RULES[k]); });
    lines.push('',
      'SELBSTKONTROLLE (still, nicht ausgeben): Löse jede Aufgabe selbst, ohne auf die Lösung zu schauen. Prüfe Genus, Kasus, Verbform und Wortstellung nach Duden. Wenn mehr als eine Antwort möglich ist, die nicht angegeben ist, schreibe die Aufgabe neu. CODE = genau ein Code aus der Liste oben, der die geprüfte Struktur nennt. Zähle nach: genau ' + count + ' Aufgaben.',
      '',
      'Antworte nur mit dem Block im Format unten, als EIN Markdown-Codeblock, damit ich ihn kopieren kann. Keine Einleitung, kein Fettdruck, keine Lösungen außerhalb des Blocks. BEDEUTUNG = natürliche vietnamesische Übersetzung des richtigen, vollständigen Satzes (bei UMFORMEN: des Ausgangssatzes). ERKLAERUNG immer auf VIETNAMESISCH, ein kurzer, einfacher Satz mit der Regel, ohne Abkürzungen. Zeilen A, B, C nur bei MC.',
      '',
      '###UEBUNG###',
      n ? 'TAG: ' + n : '');
    var tpl = {
      M: ['FRAGE: Satz mit ___', 'A: Option', 'B: Option', 'C: Option', 'LOESUNG: A, B oder C'],
      L: ['FRAGE: Satz mit ___ (Hinweis)', 'LOESUNG: Lösung'],
      O: ['FRAGE: Wort / Wort / Wort .', 'LOESUNG: Satz || anderer richtiger Satz'],
      U: ['FRAGE: Anweisung auf Vietnamesisch: Ausgangssatz', 'LOESUNG: Satz || andere richtige Variante'],
      E: ['FRAGE: Anweisung auf Vietnamesisch: Satz mit einem Fehler', 'LOESUNG: richtiger Satz || andere richtige Variante']
    };
    use.forEach(function (k) { lines.push('###AUFGABE###', 'TYP: ' + TYP_NAME[k], 'CODE: ' + codes[0]); if (DIFFS[opt.diff]) lines.push('STUFE: leicht, mittel oder schwer'); lines = lines.concat(tpl[k], 'BEDEUTUNG: Übersetzung auf Vietnamesisch', 'ERKLAERUNG: Regel auf Vietnamesisch'); });
    lines.push('###ENDE###');
    return tidy(lines);
  }

  // ---------- Prompt 2: AI chấm bài vận dụng (viết / nói) ----------
  // o: { n, codes, task, req: [[de, vi]], speak }
  function promptGrade(o, text) {
    var audio = o.speak && !squash(text), codes = o.codes, ids = (o.req || []).map(function (r, i) { return '- r' + (i + 1) + ' = ' + r[0]; });
    return tidy([
      'Du bist eine erfahrene Lehrerin für Deutsch als Fremdsprache und prüfst nur nach Belegen aus meinem Text.',
      audio ? 'Aufgabe: Ich schicke dir eine Audioaufnahme (Datei im Anhang). Höre sie genau an, schreibe auf, was ich wirklich gesagt habe (Fehler NICHT korrigieren), und prüfe die Grammatik. Bewerte keine Aussprache.'
        : 'Aufgabe (reine Textaufgabe): Prüfe die Grammatik in ' + (o.speak ? 'dem, was ich gesagt habe (von mir aufgeschrieben oder diktiert). Sage nichts über Aussprache oder Dauer.' : 'meinem Text.'),
      'Ich komme aus Vietnam. Sei genau und fair. Alle Erklärungen auf VIETNAMESISCH, einfach und kurz.',
      '',
      'AUFGABENSTELLUNG: ' + o.task,
      ids.length ? 'PFLICHTPUNKTE:' : ''].concat(ids, [
      '',
      'ZIELSTRUKTUREN (topicId = Name):'], codes.map(codeLine), [
      '',
      'SO PRÜFST DU:',
      '1. occurrences: Suche jede Stelle, an der ich eine Zielstruktur benutze oder benutzen müsste, höchstens 40. Pro Stelle genau ein Eintrag mit quote = wörtliches Zitat aus meinem Text (nicht korrigiert, nicht gekürzt), topicId aus der Liste und status: correct = grammatisch richtig, incorrect = falsch, uncertain = du bist nicht sicher. Ein Fehler zählt nur einmal. Ein Satz ohne Zielstruktur ist kein Eintrag.',
      '2. Bei incorrect: correction = richtige Fassung derselben Stelle, reasonVi = kurze Erklärung.',
      '3. requirements: für jeden Pflichtpunkt status met oder missing. Fehlt eine Struktur, ist das missing, nicht incorrect.',
      '4. outsideTargetNotes: andere echte Fehler (Rechtschreibung, Wortwahl, andere Grammatik), höchstens 10, nicht doppelt.',
      '5. Akzeptiere alle richtigen und natürlichen Varianten. Gib keine Punkte, keine Prozente und keine Niveaustufe an, die App zählt selbst.',
      '',
      audio ? '' : (o.speak ? 'WAS ICH GESAGT HABE:' : 'MEIN TEXT:') + '\n' + String(text || '').trim(),
      '',
      'Antworte nur mit gültigem JSON nach diesem Muster, als EIN Markdown-Codeblock, damit ich ihn kopieren kann. Keine Einleitung. Anführungszeichen innerhalb von Texten als \\" schreiben oder weglassen.',
      '',
      '{',
      '  "schema": "tageswort-feedback-v3",',
      audio ? '  "transcript": "was ich gesagt habe, unkorrigiert",' : '',
      ids.length ? '  "requirements": [{"id": "r1", "status": "met"}],' : '',
      '  "occurrences": [{"topicId": "' + codes[0] + '", "quote": "Zitat", "status": "correct", "correction": "", "reasonVi": ""}],',
      '  "outsideTargetNotes": [{"quote": "Zitat", "correction": "richtig", "reasonVi": "Erklärung"}],',
      '  "strengthsVi": "1–2 Sätze",',
      '  "tipsVi": "2–3 konkrete Tipps",',
      '  "improved": "' + (o.speak ? 'meine Antwort' : 'mein Text') + ' in natürlichem, richtigem Deutsch, gleicher Inhalt"',
      '}'
    ]));
  }
  // Nhờ AI chấm các câu đang chờ (viết lại, sửa lỗi) mà app chưa kết luận được.
  function promptCheck(list) {
    return tidy(['Du bist eine erfahrene Lehrerin für Deutsch als Fremdsprache.',
      'Aufgabe (reine Textaufgabe): Prüfe meine Antworten auf Grammatikaufgaben. Es kann mehrere richtige Lösungen geben; die Musterlösung ist nur ein Beispiel. correct = grammatisch richtig UND die Aufgabe ist erfüllt. incorrect = falsch. uncertain = du bist nicht sicher.', ''
    ].concat(list.map(function (x, i) { return (i + 1) + '. Aufgabe: ' + squash(x.q) + '\n   Musterlösung: ' + x.a[0] + '\n   Meine Antwort: ' + squash(x.u); }), ['',
      'Antworte nur mit gültigem JSON nach diesem Muster, als EIN Markdown-Codeblock. reasonVi auf VIETNAMESISCH, kurz.', '',
      '{"schema": "tageswort-check-v3", "answers": [{"nr": 1, "status": "correct", "reasonVi": ""}]}']));
  }

  // ---------- Tách kết quả AI ----------
  function normKey(k) { return String(k).toUpperCase().replace(/Ä/g, 'AE').replace(/Ö/g, 'OE').replace(/Ü/g, 'UE').replace(/[^A-Z]/g, ''); }
  function prep(raw) {
    return String(raw || '').replace(/\r/g, '').replace(/\\([#_|*])/g, '$1').replace(/\*\*/g, '').replace(/\u00a0/g, ' ')
      .replace(/^\s*```.*$/gm, '').replace(/#{2,}\s*(UEBUNG|ÜBUNG|AUFGABE|GRAMMATIK|ENDE)\s*#{2,}/gi, '\n###$1###\n');
  }
  function stripQ(s) { return String(s || '').trim().replace(/^[„"“'»«]+|[“"”'»«]+$/g, '').trim(); }
  function fields(block, keys) {
    var re = new RegExp('^\\s*(?:[-*•]\\s*)?(' + keys.join('|') + ')\\s*[:：]\\s*(.*)$', 'i'), out = [], cur = null;
    block.split('\n').forEach(function (line) {
      var m = line.match(re);
      if (m) { cur = [normKey(m[1]), m[2].trim()]; out.push(cur); return; }
      if (cur && line.trim()) cur[1] += (cur[1] ? '\n' : '') + line.trim();
    });
    return out;
  }
  var TYP = { MC: 'M', LUECKE: 'L', LUECKENTEXT: 'L', ORDNEN: 'O', UMFORMEN: 'U', KORRIGIEREN: 'E', KORREKTUR: 'E' };
  // opt: { codes: mã được phép, known: { id: 1 } câu đã làm }
  // Dán nhầm chính prompt (quên copy câu trả lời của AI): mẫu trong prompt không được thành câu hỏi.
  var PASTED = 'Đây là prompt, chưa phải câu trả lời của AI. Hãy gửi prompt cho AI trước, rồi copy câu trả lời của AI.';
  function isPrompt(raw) { return /^\s*Du bist (eine?|mein|erfahrene)[\s\S]*Antworte nur mit/.test(String(raw || '')); }
  function parseExercise(raw, n, opt) {
    opt = opt || {};
    var out = { items: [], dropped: [], problems: [] }, codes = opt.codes || (n ? (day(n).final ? Object.keys(TOPICS) : day(n).codes) : Object.keys(TOPICS)), known = opt.known || {};
    if (isPrompt(raw)) { out.problems.push(PASTED); return out; }
    var text = prep(raw), s = text.search(/###(UEBUNG|ÜBUNG|AUFGABE)###/i);
    if (s < 0) { out.problems.push('Không thấy dòng ###UEBUNG### hoặc ###AUFGABE### trong kết quả AI.'); return out; }
    text = text.slice(s);
    var closed = /###ENDE###/i.test(text);
    // AI có thể trả bài làm nhiều đoạn (bị ngắt giữa chừng): bỏ các dòng ENDE, đọc hết các câu.
    var parts = text.replace(/###ENDE###/gi, '').split(/###AUFGABE###/i);
    var tag = (parts[0].match(/TAG\s*:\s*(\d+)/i) || [])[1];
    if (tag && n && +tag !== n) out.problems.push('Bộ bài này AI ghi là Ngày ' + tag + ', bạn đang ở Ngày ' + n + '.');
    var seen = {}, nocode = 0;
    parts.slice(1).forEach(function (b, i) {
      var f = {}; fields(b, ['TYP', 'CODE', 'WORT', 'STUFE', 'ANWEISUNG', 'FRAGE', 'A', 'B', 'C', 'D', 'LOESUNG', 'LÖSUNG', 'BEDEUTUNG', 'ERKLAERUNG', 'ERKLÄRUNG']).forEach(function (x) { if (f[x[0]] == null) f[x[0]] = x[1]; });
      // opt.code: bộ mã của phần khác (Kho từ, Động từ, Sổ lỗi), không gắn với 14 ngày.
      var code = opt.code ? opt.code(String(f.CODE || '')) : (String(f.CODE || '').toUpperCase().match(/[AB][12](\.[A-Z0-9]+)+/) || [''])[0];
      if (codes.indexOf(code) < 0) code = codes.length === 1 ? codes[0] : '';
      var it = { t: TYP[normKey(f.TYP || '')] || (f.A && f.B ? 'M' : ''), c: code, d: n || (TOPICS[code] ? TOPICS[code][2] : null), q: squash(f.FRAGE), a: [], e: squash(f.ERKLAERUNG).slice(0, 600) };
      if (squash(f.BEDEUTUNG)) it.v = squash(f.BEDEUTUNG).slice(0, 400);
      if (f.STUFE != null || opt.diff) it.s = diffOf(f.STUFE || '', opt.diff);
      if (opt.code) {
        it.w = squash(f.WORT).slice(0, 200);
        it.do = squash(f.ANWEISUNG).replace(/\s*:\s*/g, ' ').slice(0, 200);
        if (it.t === 'U' || it.t === 'E') {
          var lead = it.q.match(/^([^:]*):\s*(.+)$/);
          if (lead && VI.test(lead[1]) && !VI.test(lead[2])) it.q = lead[2];
          it.q = (it.do || (it.t === 'E' ? 'Sửa lỗi' : 'Viết lại câu')) + ': ' + it.q;
        }
      }
      var sol = squash(f.LOESUNG), why = '';
      if (it.t === 'M') {
        it.o = ['A', 'B', 'C', 'D'].filter(function (k) { return squash(f[k]); }).map(function (k) { return squash(f[k]); });
        var L = (sol.match(/^\(?([A-D])\)?(?![A-Za-zÄÖÜäöüß])/) || [])[1];
        if (L && f[L]) it.a = [squash(f[L])]; else if (sol && it.o.map(strict).indexOf(strict(sol)) >= 0) it.a = [sol];
      } else {
        it.a = sol.split(/\s*\|\|\s*/).map(stripQ).filter(Boolean);
        // Ô trống: AI đôi khi ngăn các đáp án bằng " / "
        if (it.t === 'L') it.a = it.a.map(function (x) { return x.split(/\s+\/\s+/); }).reduce(function (a, b2) { return a.concat(b2); }, []);
      }
      it.q = it.q.slice(0, 600); it.a = it.a.slice(0, 12).map(function (x) { return x.slice(0, 400); });
      if (!it.t) why = 'không rõ dạng câu'; else why = invalid(it);
      if (!why && !it.d && !opt.code) why = 'thiếu mã chủ điểm';
      if (!why) { it.id = idOf(it); if (seen[it.id]) why = 'trùng câu trước'; else if (known[it.id]) why = 'trùng câu bạn đã có'; }
      if (why) { out.dropped.push({ nr: i + 1, why: why }); return; }
      if (!it.c && !opt.code) nocode++;
      seen[it.id] = 1; out.items.push(it);
    });
    out.items = out.items.slice(0, 60);
    if (!closed) out.problems.push('Không thấy dòng ###ENDE###: có thể AI bị ngắt giữa chừng.');
    if (out.dropped.length) out.problems.push('Đã bỏ ' + out.dropped.length + ' câu: ' + out.dropped.slice(0, 4).map(function (x) { return 'câu ' + x.nr + ' (' + x.why + ')'; }).join(', ') + (out.dropped.length > 4 ? '…' : '') + '.');
    if (nocode) out.problems.push(nocode + ' câu không có mã chủ điểm: vẫn tính điểm bài, nhưng không vào Hồ sơ năng lực.');
    if (!out.items.length) out.problems.push('Không tách được câu nào dùng được.');
    return out;
  }
  // JSON từ AI: bỏ khung code, sửa vài lỗi hay gặp, không chạy mã. → { data } hoặc { error }
  function json(raw) {
    var s = String(raw || '').replace(/^\uFEFF/, '').replace(/\u00a0/g, ' ').replace(/^\s*```.*$/gm, ''), a = s.indexOf('{'), b = s.lastIndexOf('}');
    if (a < 0) return { error: 'Không thấy khối JSON { … } trong kết quả AI.' };
    if (b < a) return { error: 'Kết quả AI bị ngắt giữa chừng (thiếu dấu } ở cuối).' };
    s = s.slice(a, b + 1);
    var tries = [function (x) { return x; },
      function (x) { return x.replace(/,\s*([}\]])/g, '$1'); },
      function (x) { return x.indexOf('"') < 0 ? x.replace(/[“”„]/g, '"') : x; },
      function (x) { var q = false, o = ''; for (var i = 0; i < x.length; i++) { var c = x[i]; if (c === '\\') { o += c + (x[++i] || ''); continue; } if (c === '"') q = !q; o += q && c === '\n' ? '\\n' : q && c === '\t' ? ' ' : c; } return o; }];
    for (var i = 0; i < tries.length; i++) {
      s = tries[i](s);
      try { var d = JSON.parse(s); if (d && typeof d === 'object' && !Array.isArray(d)) return { data: d }; } catch (e) { /* thử cách sửa tiếp theo */ }
    }
    return { error: 'Khối JSON của AI bị lỗi định dạng.' };
  }
  function str(v, max) { return typeof v === 'string' ? v.trim().slice(0, max) : ''; }
  function arr(v) { return Array.isArray(v) ? v.filter(function (x) { return x && typeof x === 'object'; }) : []; }
  // Trích dẫn có thật trong bài không? Bỏ qua dấu câu, hoa/thường; cho phép "…" ở giữa.
  function quoted(text, q) {
    var t = ' ' + loose(String(text).replace(/…/g, ' ')) + ' ', ps = String(q).split(/\.{3}|…/).map(loose).filter(Boolean);
    return ps.length > 0 && ps.every(function (p) { return t.indexOf(' ' + p + ' ') >= 0; });
  }
  // o: { text, codes, req }
  function parseGrade(raw, o) {
    var out = { uses: [], pend: [], req: [], outside: [], transcript: '', strengths: '', tips: '', improved: '', problems: [], error: '' };
    var j = json(raw); if (j.error) { out.error = j.error; return out; }
    var d = j.data, seen = {}, lost = 0, odd = 0;
    if (!Array.isArray(d.occurrences)) { out.error = 'JSON không có phần occurrences.'; return out; }
    out.transcript = str(d.transcript, 20000); out.strengths = str(d.strengthsVi, 2000); out.tips = Array.isArray(d.tipsVi) ? d.tipsVi.map(function (x) { return str(x, 600); }).join('\n') : str(d.tipsVi, 2000); out.improved = str(d.improved, 8000);
    var text = o.text || out.transcript;
    arr(d.occurrences).slice(0, 60).forEach(function (x) {
      var q = stripQ(str(x.quote, 300)), c = str(x.topicId, 40).toUpperCase(), st = str(x.status, 20).toLowerCase();
      if (st === 'not_attempted' || !q) return;
      if (o.codes.indexOf(c) < 0 || ['correct', 'incorrect', 'uncertain'].indexOf(st) < 0) { odd++; return; }
      if (!quoted(text, q)) { lost++; return; }
      var k = c + '|' + loose(q); if (seen[k]) return; seen[k] = 1;
      var u = { q: q, c: c, s: TOPICS[c][1] };
      if (str(x.correction, 600) && st !== 'correct') u.fix = str(x.correction, 600);
      if (str(x.reasonVi, 1000)) u.why = str(x.reasonVi, 1000);
      if (st === 'uncertain') out.pend.push(u); else { u.ok = st === 'correct'; out.uses.push(u); }
    });
    var got = {}; arr(d.requirements).forEach(function (r) { got[str(r.id, 10).toLowerCase()] = str(r.status, 20).toLowerCase(); });
    out.req = (o.req || []).map(function (r, i) { var s = got['r' + (i + 1)]; return { t: r[1], ok: s === 'met' ? true : s ? false : null }; });
    arr(d.outsideTargetNotes).slice(0, 15).forEach(function (x) {
      var q = stripQ(str(x.quote, 600)), f = stripQ(str(x.correction, 600));
      if (!q || !f || q === f || !quoted(text, q)) return;
      out.outside.push({ wrong: q, correct: f, note: str(x.reasonVi, 1000) });
    });
    if (lost) out.problems.push('Đã bỏ ' + lost + ' trích dẫn không có trong bài của bạn.');
    if (odd) out.problems.push('Đã bỏ ' + odd + ' mục có mã hoặc trạng thái lạ.');
    if (out.pend.length) out.problems.push(out.pend.length + ' chỗ AI không chắc nên chưa tính điểm.');
    if (out.req.some(function (r) { return r.ok === null; })) out.problems.push('AI chưa nói rõ một số ý bắt buộc.');
    if (!out.uses.length) out.error = 'Không có lượt dùng cấu trúc nào tính được.' + (out.problems.length ? ' ' + out.problems.join(' ') : '');
    return out;
  }
  // → { nr: { st, why } }
  function parseCheck(raw, count) {
    var j = json(raw); if (j.error) return { error: j.error };
    if (!Array.isArray(j.data.answers)) return { error: 'JSON không có phần answers.' };
    var out = {}, n = 0;
    arr(j.data.answers).forEach(function (x) {
      var i = +x.nr, s = str(x.status, 20).toLowerCase(); if (!(i >= 1 && i <= count) || out[i]) return;
      if (s === 'correct' || s === 'incorrect') { out[i] = { st: s === 'correct' ? 1 : 0, why: str(x.reasonVi, 600) }; n++; }
    });
    return n ? { by: out, n: n } : { error: 'AI chưa kết luận được câu nào.' };
  }
  // Đếm từ phần nội dung thư: bỏ lời chào và chữ ký.
  function bodyWords(t) {
    var ls = String(t || '').trim().split('\n').map(function (x) { return x.trim(); }).filter(Boolean);
    if (ls.length > 1 && /^(sehr geehrte|liebe|hallo|guten (tag|morgen|abend))/i.test(ls[0]) && ls[0].split(/\s+/).length <= 8) ls.shift();
    var e = ls.findIndex(function (x) { return /^(mit (freundlichen|besten|herzlichen) grüßen|(viele|beste|liebe|herzliche|freundliche) grüße)/i.test(x); });
    if (e >= 0) ls = ls.slice(0, e);
    var s = ls.join(' ').trim(); return s ? s.split(/\s+/).length : 0;
  }
  function pct(a, b) { return b ? Math.round(a / b * 100) : 0; }

  // ---------- Bằng chứng ----------
  // attempts: { id, day, kind: ueben|schreiben|sprechen|loi, source, correct, total, score, seconds, created_at,
  //   v, mode: check|topic|review|mix|fix|satz (kind loi), tr: [[id câu, mã, 1 đúng | 0 sai | 2 chờ, cờ]], pend, rq: đủ ý bắt buộc }
  function dateKey(d) { d = new Date(d); return d.getFullYear() + '-' + two(d.getMonth() + 1) + '-' + two(d.getDate()); }
  function addDays(k, n) { var p = k.split('-'); return dateKey(new Date(+p[0], +p[1] - 1, +p[2] + n, 12)); }
  function diffDays(a, b) { var x = a.split('-'), y = b.split('-'); return Math.round((Date.UTC(+y[0], +y[1] - 1, +y[2]) - Date.UTC(+x[0], +x[1] - 1, +x[2])) / 864e5); }
  // Bài làm trước bản 3.0 chưa có tr: suy ra từ câu đã lưu, giữ nguyên kết quả đã chấm lúc đó.
  function trace(items, seen) {
    return (items || []).filter(function (x) { return x && x.t && x.a && x.a.length; }).map(function (x) {
      var id = idOf(x), k = ITEMS[id]; return [id, x.c || (k ? k.c : ''), x.ok ? 1 : 0, (x.u ? 0 : HELP) | (seen && seen[id] ? SEEN : 0) | (x.ov ? SELF : 0)];
    });
  }
  function byTime(list) { return (list || []).slice().sort(function (a, b) { return new Date(a.created_at) - new Date(b.created_at); }); }
  function isWork(a) { return (a.kind === 'ueben' || a.kind === 'loi') && a.mode !== 'check' && a.mode !== 'satz'; }
  function isText(a) { return a.kind === 'schreiben' || a.kind === 'sprechen' || a.mode === 'satz'; }
  function seenIds(attempts) { var s = {}; (attempts || []).forEach(function (a) { (a.tr || []).forEach(function (r) { if (r[0]) s[r[0]] = 1; }); }); return s; }
  // Bài tập chỉ tính đã nộp đủ khi bộ bài có ít nhất 80% số câu của ngày (AI trả thiếu câu thì vẫn lưu điểm nhưng không tính).
  function counts(a) {
    var d = day(a.day); if (!d) return false;
    if (a.kind === 'ueben') return a.total >= Math.ceil(d.total * 0.8);
    return a.kind === 'schreiben' || a.kind === 'sprechen';
  }
  function groups(a) { var g = {}; (a.tr || []).forEach(function (r) { if (r[2] !== 2) g[r[1]] = 1; }); return Object.keys(g).length; }
  // Đạt mục tiêu. So bằng tỉ lệ thật, không làm tròn. Bài tập: chỉ câu tự làm (không hỗ trợ, chưa gặp trước đó) mới là bằng chứng.
  function independent(a) { return (a.tr || []).filter(function (r) { return r[2] === 1 && !(r[3] & (HELP | SEEN)); }).length; }
  function reached(a) {
    if (!a.total) return false;
    if (a.kind === 'ueben') {
      if (!counts(a) || a.pend) return false;
      return (a.v ? independent(a) : a.correct) * 100 >= passOf(a.day) * a.total;
    }
    if (a.kind === 'loi' && a.mode !== 'satz') return a.correct * 100 >= PASS * a.total;
    var ok = a.total >= MIN_USES && a.correct * 100 >= PASS * a.total;
    return a.v ? ok && !a.pend && a.rq === true && groups(a) >= MIN_GROUPS : ok;
  }

  // ---------- Lịch ôn và hồ sơ năng lực theo chủ điểm ----------
  var STEPS = [1, 3, 7, 14], KEEP = 30; // sau mốc +14: nhắc lại mỗi 30 ngày
  var TSTATE = { none: 'Chưa kiểm chứng', few: 'Chưa đủ mẫu', weak: 'Cần củng cố', up: 'Đang tiến bộ', master: 'Đã thành thạo' };
  function topics(attempts, now) {
    var today = dateKey(now || new Date()), out = {};
    Object.keys(TOPICS).forEach(function (c) { out[c] = { code: c, ok: 0, all: 0, hOk: 0, hAll: 0, useOk: 0, useAll: 0, first: null, last: null, lastRes: null, lastError: null, phase: 0, due: null, recent: [], sets: [], state: 'none', byDate: {} }; });
    byTime(attempts).forEach(function (a) {
      var k = dateKey(a.created_at), here = {};
      (a.tr || []).forEach(function (r) {
        var t = out[r[1]]; if (!t || r[2] === 2) return;
        var ok = r[2] === 1, help = !!(r[3] & HELP), old = !!(r[3] & SEEN);
        t.first = t.first || k; t.last = k; if (!ok) t.lastError = k;
        var b = t.byDate[k] = t.byDate[k] || { ok: 0, bad: 0 }; if (ok && !help) b.ok++; else b.bad++;
        if (a.mode === 'check') return; // tự kiểm chỉ tạo lịch ôn, không phải bằng chứng
        if (isText(a)) { t.useAll++; if (ok) t.useOk++; return; }
        if (help || old) { t.hAll++; if (ok) t.hOk++; return; }
        t.all++; if (ok) t.ok++; t.recent.push(ok ? 1 : 0);
        var h = here[r[1]] = here[r[1]] || { at: k, ok: 0, all: 0 }; h.all++; if (ok) h.ok++;
      });
      Object.keys(here).forEach(function (c) { out[c].lastRes = here[c]; if (here[c].all >= SET) out[c].sets.push(here[c]); });
    });
    Object.keys(out).forEach(function (c) {
      var t = out[c]; if (!t.first) return;
      // Mốc +1/+3/+7/+14 tính từ ngày đầu. Đúng độc lập vào hoặc sau hạn thì tiến một mốc; sai thì ôn lại hôm sau, giữ nguyên mốc.
      Object.keys(t.byDate).sort().forEach(function (k) {
        var b = t.byDate[k];
        if (k === t.first) { t.due = addDays(k, 1); return; }
        if (b.bad) { t.due = addDays(k, 1); return; }
        if (k < t.due) return;
        t.phase++; t.due = addDays(k, t.phase < STEPS.length ? STEPS[t.phase] - STEPS[t.phase - 1] : KEEP);
      });
      delete t.byDate;
      t.late = diffDays(t.due, today); // ≥ 0: đến hạn
      var rec = t.recent.slice(-10), rOk = rec.reduce(function (x, y) { return x + y; }, 0);
      var good = t.sets.filter(function (x) { return x.ok * 100 >= PASS * x.all; }), first = good[0], lastSet = t.sets[t.sets.length - 1];
      var spaced = good.some(function (x) { return diffDays(first.at, x.at) >= 7; }) && lastSet.ok * 100 >= PASS * lastSet.all;
      t.sample = t.all >= MIN_SAMPLE;
      if (t.all + t.hAll + t.useAll === 0) t.state = 'none';
      else if (!t.sample) t.state = 'few';
      else if (rOk * 100 < PASS * rec.length) t.state = 'weak';
      else if (spaced && t.useOk >= 3 && t.useOk * 100 >= PASS * t.useAll) t.state = 'master';
      else t.state = 'up';
    });
    return out;
  }
  function due(tp) {
    return Object.keys(tp).filter(function (c) { return tp[c].due && tp[c].late >= 0; }).sort(function (a, b) {
      var x = tp[a], y = tp[b], ex = x.lastError && x.lastError === x.last ? 1 : 0, ey = y.lastError && y.lastError === y.last ? 1 : 0;
      return ey - ex || y.late - x.late || (x.sample ? 1 : 0) - (y.sample ? 1 : 0) || (a < b ? -1 : 1);
    });
  }
  // Thứ tự ưu tiên khi luyện cá nhân: yếu → đến hạn → chưa đủ mẫu → còn lại (chỉ các chủ điểm đã học).
  function focus(tp) {
    var rank = { weak: 0, few: 2, up: 3, master: 4, none: 9 };
    return Object.keys(tp).filter(function (c) { return tp[c].first; }).sort(function (a, b) {
      var r = function (c) { return tp[c].state !== 'weak' && tp[c].late >= 0 ? 1 : rank[tp[c].state]; };
      return r(a) - r(b) || tp[b].late - tp[a].late || (a < b ? -1 : 1);
    });
  }

  // ---------- Thống kê theo ngày ----------
  function stats(attempts, times, now, progress) {
    now = now ? new Date(now) : new Date();
    var days = {}, byDate = {}, prog = progress || {}, list = byTime(attempts);
    D.DAYS.forEach(function (d) { days[d.n] = { n: d.n, tries: 0, first: null, best: null, last: null, exSub: false, wrSub: false, spSub: false, ex: false, wr: false, sp: false, bestWr: null, bestSp: null, pend: 0, sec: 0, old: { ex: false, wr: false, sp: false } }; });
    var ok = 0, all = 0, wOk = 0, wAll = 0;
    list.forEach(function (a) {
      var k = dateKey(a.created_at), b = byDate[k] = byDate[k] || { ok: 0, all: 0, sec: 0, n: 0 }, graded = a.total - (a.pend || 0);
      b.n++;
      if (isWork(a)) { b.ok += a.correct; b.all += graded; ok += a.correct; all += graded; } else if (isText(a)) { wOk += a.correct; wAll += graded; }
      var s = days[a.day], good = reached(a); if (!s) return;
      if (a.kind === 'ueben') {
        s.tries++; s.last = a.score; if (s.first == null) s.first = a.score; if (s.best == null || a.score > s.best) s.best = a.score;
        s.pend = a.pend || 0; if (counts(a)) s.exSub = true; if (good) { s.ex = true; if (!a.v) s.old.ex = true; }
      } else if (a.kind === 'schreiben') { s.wrSub = true; if (s.bestWr == null || a.score > s.bestWr) s.bestWr = a.score; if (good) { s.wr = true; if (!a.v) s.old.wr = true; } }
      else if (a.kind === 'sprechen') { s.spSub = true; if (s.bestSp == null || a.score > s.bestSp) s.bestSp = a.score; if (good) { s.sp = true; if (!a.v) s.old.sp = true; } }
    });
    var sec = 0;
    (times || []).forEach(function (t) {
      sec += t.seconds; if (days[t.lesson]) days[t.lesson].sec += t.seconds;
      var b = byDate[t.day] = byDate[t.day] || { ok: 0, all: 0, sec: 0, n: 0 }; b.sec += t.seconds;
    });
    var learned = 0, target = 0, next = 0;
    D.DAYS.forEach(function (d) {
      var s = days[d.n], p = prog[d.n] || {}, sc = p.sections || {}, sub = function (k) { return !!(sc[k] && sc[k].s === 'submitted'); };
      s.confirmed = !!p.confirmed_at; s.sections = sc;
      if (sub('write')) s.wrSub = true; if (sub('speak')) s.spSub = true; // đã nộp bài, chưa chấm
      s.kept = s.old.ex && s.old.wr && (!d.final || s.old.sp); // đã hoàn thành ở phiên bản trước: giữ nguyên
      s.learned = s.kept || (s.confirmed && s.exSub && s.wrSub && (!d.final || s.spSub));
      s.target = s.ex && s.wr && (!d.final || s.sp);
      s.state = s.target && s.learned ? 'target' : s.learned ? 'learned' : (s.tries || s.wrSub || s.spSub || s.confirmed || s.sec > 60 || Object.keys(sc).length) ? 'going' : 'new';
      if (s.learned) learned++; else if (!next) next = d.n;
      if (s.target) target++;
    });
    var streak = 0, c = new Date(now), active = function (x) { var b = byDate[dateKey(x)]; return b && (b.n || b.sec >= 60); };
    if (!active(c)) c.setDate(c.getDate() - 1);
    while (active(c)) { streak++; c.setDate(c.getDate() - 1); }
    var series = [], wk = [0, 0], pw = [0, 0];
    for (var i = 13; i >= 0; i--) {
      var t = new Date(now); t.setDate(t.getDate() - i);
      var b2 = byDate[dateKey(t)] || { ok: 0, all: 0, sec: 0, n: 0 };
      series.push({ day: dateKey(t), acc: b2.all ? pct(b2.ok, b2.all) : null, all: b2.all, sec: b2.sec, n: b2.n });
      var tgt = i < 7 ? wk : pw; tgt[0] += b2.ok; tgt[1] += b2.all;
    }
    return { days: days, learned: learned, target: target, next: next, acc: all ? pct(ok, all) : null, answered: all, useAcc: wAll ? pct(wOk, wAll) : null, uses: wAll, seconds: sec, streak: streak, series: series,
      week: wk[1] ? pct(wk[0], wk[1]) : null, prevWeek: pw[1] ? pct(pw[0], pw[1]) : null, total: list.length };
  }
  var STATE = { target: 'Đạt mục tiêu', learned: 'Đã học', going: 'Đang học', 'new': 'Chưa học' };
  // Điểm từng nhóm trình độ của đề ngày 14.
  function byLevel(tr) {
    var o = { A1: [0, 0], A2: [0, 0], B1: [0, 0] };
    (tr || []).forEach(function (r) { var m = String(r[0]).match(/^D14-Q(\d\d)$/), l = m ? (+m[1] <= 12 ? 'A1' : +m[1] <= 24 ? 'A2' : 'B1') : level(r[1]); if (o[l] && r[2] !== 2) { o[l][1]++; if (r[2] === 1) o[l][0]++; } });
    return o;
  }
  // Báo cáo CSV (mở bằng Excel). Chặn ô bắt đầu bằng = + - @ để Excel không hiểu là công thức.
  function csv(st, tp) {
    var q = function (v) { v = v == null ? '' : String(v); if (/^[=+\-@]/.test(v)) v = "'" + v; return '"' + v.replace(/"/g, '""') + '"'; }, yn = function (v) { return v ? 'có' : 'chưa'; };
    var rows = [['Ngày', 'Trình độ', 'Chủ đề', 'Đã học', 'Đạt mục tiêu', 'Số lần làm bài tập', 'Bài tập: lần đầu (%)', 'Bài tập: cao nhất (%)', 'Bài tập: gần nhất (%)', 'Viết: cao nhất (%)', 'Nói: cao nhất (%)', 'Thời gian học (phút)']];
    D.DAYS.forEach(function (d) { var s = st.days[d.n]; rows.push([d.n, d.lv, d.vi, yn(s.learned), yn(s.target), s.tries, s.first, s.best, s.last, s.bestWr, s.bestSp, Math.round(s.sec / 60)]); });
    if (tp) {
      rows.push([]); rows.push(['Mã chủ điểm', 'Tên', 'Trạng thái', 'Tự làm: đúng', 'Tự làm: tổng', 'Có hỗ trợ hoặc câu cũ: đúng', 'Có hỗ trợ hoặc câu cũ: tổng', 'Viết, nói: đúng', 'Viết, nói: tổng', 'Lần gần nhất', 'Ôn tiếp']);
      Object.keys(tp).forEach(function (c) { var t = tp[c]; rows.push([c, TOPICS[c][1], TSTATE[t.state], t.ok, t.all, t.hOk, t.hAll, t.useOk, t.useAll, t.last, t.due]); });
    }
    rows.push([]); rows.push(['14 ngày gần nhất']); rows.push(['Ngày', 'Số câu đã làm', 'Đúng (%)', 'Thời gian (phút)']);
    st.series.forEach(function (x) { rows.push([x.day, x.all, x.acc, Math.round(x.sec / 60)]); });
    return '\uFEFF' + rows.map(function (r) { return r.map(q).join(','); }).join('\r\n');
  }

  var api = { VERSION: V, DAYS: D.DAYS, PHASES: D.PHASES, SOURCES: D.SOURCES, TOPICS: TOPICS, N: N, PASS: PASS, PASS_FINAL: PASS_FINAL, MIN_USES: MIN_USES, MIN_GROUPS: MIN_GROUPS, MIN_SAMPLE: MIN_SAMPLE, SET: SET,
    HELP: HELP, SEEN: SEEN, SELF: SELF, USE: USE, TYPES: TYPES, KINDS: KINDS, CODES: CODES, STATE: STATE, TSTATE: TSTATE,
    day: day, topic: topic, level: level, passOf: passOf, check: check, full: full, source: source, builtin: builtin, checks: checks, item: item, idOf: idOf, pick: pick, exam: exam, shuffle: shuffle, chips: chips, ask: ask, key: key, invalid: invalid, findText: findText, finds: finds, loose: loose, strict: strict,
    DIFFS: DIFFS, diffLines: diffLines, diffOf: diffOf, RULES: RULES, TYP_NAME: TYP_NAME, tidy: tidy, squash: squash, hash: hash, prep: prep, isPrompt: isPrompt, PASTED: PASTED, fields: fields, VI: VI,
    promptExercise: promptExercise, promptGrade: promptGrade, promptCheck: promptCheck, parseExercise: parseExercise, parseGrade: parseGrade, parseCheck: parseCheck, json: json, quoted: quoted, bodyWords: bodyWords,
    pct: pct, trace: trace, seenIds: seenIds, counts: counts, groups: groups, independent: independent, reached: reached, isWork: isWork, isText: isText, topics: topics, due: due, focus: focus, stats: stats, byLevel: byLevel, dateKey: dateKey, addDays: addDays, diffDays: diffDays, csv: csv };
  if (node) module.exports = api;
  else root.TWGrammar = api;
})(typeof window !== 'undefined' ? window : globalThis);
