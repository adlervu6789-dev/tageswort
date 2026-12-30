// Kho Tageswort: đọc file từ (15 cột) và đổi một từ trong kho thành một hạt giống của người học.
// Không phụ thuộc trình duyệt để kiểm thử được bằng Node.
(function (root) {
  'use strict';
  var COLS = ['tu', 'loai_tu', 'mao_tu', 'so_nhieu', 'dang_dong_tu', 'gioi_tu_cach', 'ipa', 'trinh_do', 'nghia_vi', 'nghia_khac', 'vi_du_de', 'vi_du_vi', 'chu_de', 'nguon', 'ghi_chu'];
  var TYPES = ['Nomen', 'Verb', 'Adjektiv', 'Adverb', 'Präposition', 'Konjunktion', 'Andere'];
  var LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];
  function clean(x) { return String(x == null ? '' : x).normalize('NFC').replace(/\s+/g, ' ').trim(); }
  function dash(x) { return /^[-–—]$/.test(x) ? '' : x; }

  // sheets: [{ name, rows: [[ô, …], …] }], dòng đầu mỗi trang là tên cột.
  // Trả về { words: dòng sẵn sàng nạp, bad: [{ at, word, why }] }. Dòng có lỗi không được nạp.
  function read(sheets) {
    var words = [], bad = [], seen = {}, head0 = function (sh) { return (sh.rows[0] || []).map(function (x) { return clean(x).toLowerCase(); }); };
    var main = sheets.filter(function (sh) { return head0(sh).indexOf('tu') >= 0; }); // trang báo cáo, nguồn… đi kèm file thì bỏ qua
    if (!main.length) return { words: [], bad: [{ at: 'File', word: '', why: 'không có trang nào có cột tu' }] };
    main.forEach(function (sh) {
      var rows = sh.rows, head = head0(sh), miss = COLS.filter(function (c) { return head.indexOf(c) < 0; });
      if (miss.length) { bad.push({ at: sh.name, word: '', why: 'thiếu cột ' + miss.join(', ') + ', cả trang này chưa được nạp' }); return; }
      rows.slice(1).forEach(function (r, i) {
        var d = {}; COLS.forEach(function (c) { d[c] = clean(r[head.indexOf(c)]); });
        if (!COLS.some(function (c) { return d[c]; })) return;
        var art = d.mao_tu.toLowerCase().replace(/\s*\/\s*/g, '/'), why = [], pl = dash(d.so_nhieu), noun = d.loai_tu === 'Nomen';
        art = dash(art);
        if (!d.tu) why.push('thiếu từ');
        if (!d.nghia_vi) why.push('thiếu nghĩa');
        if (d.nghia_vi.length > 300 || d.tu.length > 120) why.push('từ hoặc nghĩa quá dài');
        if (!d.vi_du_de || !d.vi_du_vi) why.push('thiếu câu ví dụ hoặc bản dịch');
        if (LEVELS.indexOf(d.trinh_do) < 0) why.push('trình độ lạ: ' + (d.trinh_do || 'trống'));
        if (TYPES.indexOf(d.loai_tu) < 0) why.push('loại từ lạ: ' + (d.loai_tu || 'trống'));
        if (/^-|-$/.test(d.tu)) why.push('thành tố ghép từ, không đặt câu riêng được');
        if (/^(der|die|das)\s/.test(d.tu)) why.push('cột tu còn kèm mạo từ');
        if (noun && !(art ? /^(der|die|das)(\/(?!\1)(der|die|das))?$/.test(art) : pl.replace(/^die\s+/, '') === d.tu)) why.push('danh từ thiếu hoặc sai mạo từ');
        if (/KIỂM TRA|Cần xác minh/.test(d.ghi_chu)) why.push('còn ghi chú ' + d.ghi_chu);
        if (!noun) art = '';
        var key = [d.tu, d.loai_tu, art].join('|'), at = sh.name + ', dòng ' + (i + 2);
        if (!why.length && seen[key]) why.push('trùng với ' + seen[key]);
        if (why.length) { bad.push({ at: at, word: d.tu, why: why.join('; ') }); return; }
        seen[key] = at;
        words.push({ word: d.tu, word_type: d.loai_tu, article: art, plural: d.so_nhieu || null, verb_forms: dash(d.dang_dong_tu) || null, prep_kasus: dash(d.gioi_tu_cach) || null,
          ipa: dash(d.ipa) || null, level: d.trinh_do, meaning: d.nghia_vi, meanings: d.nghia_khac.split(';').map(clean).filter(Boolean),
          example: d.vi_du_de, example_vi: d.vi_du_vi, topic: d.chu_de || null, source: d.nguon || null, note: d.ghi_chu || null });
      });
    });
    return { words: words, bad: bad };
  }

  function flat(s) { return s.replace(/[ÄÖÜäöü]/g, function (c) { return { 'Ä': 'A', 'Ö': 'O', 'Ü': 'U', 'ä': 'a', 'ö': 'o', 'ü': 'u' }[c]; }); }
  // Số nhiều viết gọn như thẻ từ trong app: "Termin" + "die Termine" → "-e", "Arzt" + "die Ärzte" → "-¨e".
  function pluralEnd(word, plural) {
    var p = dash(clean(plural)).replace(/^die\s+/, '');
    if (!p) return '';
    if (word.indexOf(' ') > 0) return p;
    if (p.indexOf(word) === 0) return '-' + p.slice(word.length);
    return flat(p).indexOf(flat(word)) === 0 ? '-¨' + p.slice(word.length) : p;
  }
  // Dạng từ như trong túi hạt giống: "der Termin, -e", "an|rufen" (động từ tách, suy từ cột dạng động từ: "ruft an, …").
  function show(s) {
    if (s.word_type === 'Nomen') {
      if (!s.article) return 'die ' + s.word + ', (Pl.)';
      var e = pluralEnd(s.word, s.plural);
      return s.article.split('/')[0] + ' ' + s.word + (e ? ', ' + e : '');
    }
    if (s.word_type === 'Verb') {
      var refl = /^sich /.test(s.word) ? 'sich ' : '', w = s.word.slice(refl.length), t = String(s.verb_forms || '').split(',')[0].trim().split(' '), pre = t.length > 1 ? t[t.length - 1] : '';
      if (pre && pre !== 'sich' && w.indexOf(' ') < 0 && w.indexOf(pre) === 0 && w.length > pre.length + 2) return refl + pre + '|' + w.slice(pre.length);
    }
    return s.word;
  }
  // Một dòng của bảng words. Trạng thái mặc định là "moi": hạt nằm trong túi, chỉ vào Kho từ khi người học tự đặt câu.
  function toRow(s) {
    return { word_type: s.word_type, word: show(s), ipa: s.ipa ? '[' + s.ipa.replace(/^[[/]|[\]/]$/g, '') + ']' : null, meaning: s.meaning, prep_kasus: s.prep_kasus || null, example: s.example, example_vi: s.example_vi };
  }
  function fold(s) { return String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/ß/g, 'ss').replace(/\|/g, ''); }
  // q: chữ cần tìm (không dấu cũng được) · topic: chủ đề · fresh: chỉ từ chưa có
  function filter(list, o) {
    var q = fold(clean(o.q).replace(/^(der|die|das)\s+/i, ''));
    return list.filter(function (s) {
      return (!o.topic || s.topic === o.topic) && (!o.type || s.word_type === o.type) && (!o.fresh || !s.has) && (!q || fold([s.word, s.meaning].concat(s.meanings || []).join(' ')).indexOf(q) >= 0);
    });
  }

  // ---------- So một từ của người học với kho (kho là chuẩn chung) ----------
  function base(w) { return clean(String(w || '').split(',')[0]).replace(/\|/g, '').replace(/\[.*?\]|\(.*?\)/g, '').replace(/^(der|die|das)\s+/i, '').replace(/^sich\s+/i, '').replace(/\s+/g, ' ').trim(); }
  // Các cách viết cần tra trong kho cho một từ.
  function spellings(w) {
    var b = base(w); if (!b) return [];
    return [b, b.charAt(0).toUpperCase() + b.slice(1), b.toLowerCase(), 'sich ' + b.toLowerCase()].filter(function (x, i, a) { return a.indexOf(x) === i; });
  }
  function senses(s) {
    return clean(s).toLowerCase().split(/[,;/()]+/).map(function (x) {
      x = clean(x.replace(/[.!?"“”…]/g, ' ')); return x.replace(/^((sự|cái|chiếc|con|việc|cuộc)\s+)+(?=\S)/, '');
    }).filter(Boolean);
  }
  // Hai cách dịch được coi là khớp khi một nghĩa nằm trọn trong nghĩa kia hoặc chung ít nhất nửa số tiếng.
  function near(a, b) {
    if ((' ' + a + ' ').indexOf(' ' + b + ' ') >= 0 || (' ' + b + ' ').indexOf(' ' + a + ' ') >= 0) return true;
    var x = a.split(' '), y = b.split(' '), n = x.filter(function (t) { return y.indexOf(t) >= 0; }).length;
    return n * 2 >= Math.min(x.length, y.length) && n > 0;
  }
  function plur(w) { var m = /,\s*([^,(]*)/.exec(String(w || '')); return m ? m[1].replace(/^die\s+/, '').replace(/[^a-zäöüß]/gi, '').toLowerCase() : ''; }
  // Trả về { state: 'ok' | 'diff' | 'none', why: [câu], hit: từ trong kho }.
  function verdict(w, seeds) {
    var b = base(w.word).toLowerCase(), art = (/^(der|die|das)\s/i.exec(clean(w.word)) || [])[1], noun = !!art || w.word_type === 'Nomen';
    var same = seeds.filter(function (s) { return base(s.word).toLowerCase() === b && (s.word_type === 'Nomen') === noun; });
    if (!b || !same.length) return { state: 'none', why: [], hit: null };
    var arts = function (s) { return s.article ? s.article.split('/') : ['die']; };
    var byArt = noun ? same.filter(function (s) { return art && arts(s).indexOf(art.toLowerCase()) >= 0; }) : same;
    if (!byArt.length) return { state: 'diff', why: ['Mạo từ: kho ghi ' + same.map(function (s) { return arts(s).join('/') + ' ' + s.word; }).join(', ')], hit: same[0] };
    var mine = senses(w.meaning), hit = byArt.filter(function (s) {
      var std = senses([s.meaning].concat(s.meanings || []).join(';'));
      return mine.some(function (m) { return std.some(function (t) { return near(m, t); }); });
    })[0], why = [];
    if (!hit) why.push('Nghĩa: kho ghi ' + byArt.map(function (s) { return '"' + s.meaning + '"'; }).join(', '));
    var s0 = hit || byArt[0], p = plur(w.word), q = plur(show(s0));
    if (noun && s0.article && p && p !== 'pl' && q && p.slice(-q.length) !== q && q.slice(-p.length) !== p) why.push('Số nhiều: kho ghi ' + s0.plural);
    if (noun && base(w.word).charAt(0) !== s0.word.charAt(0)) why.push('Chính tả: kho ghi ' + s0.word);
    return { state: why.length ? 'diff' : 'ok', why: why, hit: s0 };
  }

  // ---------- File gợi ý đặt câu: mỗi từ một dòng, tối đa 3 gợi ý ----------
  var MAX = { A1: 9, A2: 13, B1: 18 }; // số từ tối đa của câu mẫu tiếng Đức
  // Dấu hiệu ngữ pháp cao hơn trình độ của từ. Chỉ bắt những thứ nhận ra chắc bằng máy; phần còn lại nằm trong prompt.
  var OVER = {
    A1: [/(^|[^a-zäöüß])(weil|dass|wenn|obwohl|deshalb|deswegen|trotzdem|nachdem|bevor|während|wegen|trotz|falls|sodass|seitdem|wurden?|würden?|würdest|hätten?|wären?)(?![a-zäöüß])/i, /, (ob|als|damit|um) /, /, (der|die|das|den|dem|denen|dessen|deren) (?![A-ZÄÖÜ])/],
    A2: [/(^|[^a-zäöüß])(obwohl|nachdem|bevor|während|trotz|falls|sodass|seitdem|indem|wurden?|worden)(?![a-zäöüß])/i, /, (damit|um) /, /, (denen|dessen|deren) /],
    B1: [/(^|[^a-zäöüß])(sofern|infolge|hinsichtlich|angesichts|mittels|zwecks|demzufolge|wobei|wodurch)(?![a-zäöüß])/i]
  };
  function tooHard(level, de, word) {
    var n = de.split(' ').length, hit = '';
    if (MAX[level] && n > MAX[level]) return 'câu mẫu dài ' + n + ' từ, ' + level + ' tối đa ' + MAX[level];
    (OVER[level] || []).some(function (re) { var m = re.exec(de); hit = m ? clean(m[0].replace(/[^a-zäöüß ]/gi, '')) : ''; return hit && hit.toLowerCase() !== word.toLowerCase(); });
    return hit && hit.toLowerCase() !== word.toLowerCase() ? 'câu mẫu dùng "' + hit + '", vượt trình độ ' + level : '';
  }
  function seedKey(w) { return [w.word, w.word_type, w.article || ''].join('|'); }
  // stored: các từ đang có trong kho. Trả về { words: [{ key, suggests }], bad: [{ at, word, why }] }.
  // Gợi ý hỏng thì bỏ riêng gợi ý đó, các gợi ý khác của từ vẫn dùng được.
  function readSuggests(sheets, stored) {
    var by = {}, words = [], bad = [], seen = {}, found = false; stored.forEach(function (w) { by[seedKey(w)] = w; });
    sheets.forEach(function (sh) {
      var head = (sh.rows[0] || []).map(function (x) { return clean(x).toLowerCase(); });
      if (head.indexOf('tu') < 0 || head.indexOf('goi_y_1') < 0) return;
      found = true;
      sh.rows.slice(1).forEach(function (r, i) {
        var g = function (c) { var k = head.indexOf(c); return k < 0 ? '' : clean(r[k]); }, tu = g('tu'), at = sh.name + ', dòng ' + (i + 2), out = [];
        if (!tu) return;
        var type = g('loai_tu'), art = type === 'Nomen' ? dash(g('mao_tu').toLowerCase().replace(/\s*\/\s*/g, '/')) : '', key = [tu, type, art].join('|'), w = by[key];
        var no = function (why) { bad.push({ at: at, word: tu, why: why }); };
        if (!w) return no('kho không có từ này (so cả loại từ và mạo từ)');
        if (seen[key]) return no('trùng với ' + seen[key]);
        [1, 2, 3].forEach(function (n) {
          var vi = g('goi_y_' + n), de = g('cau_mau_' + n).split('|').map(clean).filter(Boolean), raw = g('tu_goi_y_' + n), why = [];
          if (!vi && !de.length && !raw) return;
          var hints = raw.split(';').map(clean).filter(Boolean).map(function (h) { var p = h.split('=').map(clean); return p.length === 2 && p[0] && p[1] ? p.join(' = ') : ''; });
          if (!vi) why.push('thiếu câu tiếng Việt'); if (!de.length) why.push('thiếu câu mẫu');
          if (vi.length > 200 || de.some(function (d) { return d.length > 200; }) || de.length > 5) why.push('câu quá dài hoặc quá 5 cách viết');
          if (!hints.length || hints.length > 5 || hints.indexOf('') >= 0) why.push('từ gợi ý phải có 1 đến 5 cặp dạng "này = dieser", ngăn bằng ;');
          if (vi && (same(vi, w.example_vi) || de.some(function (d) { return same(d, w.example); }))) why.push('trùng câu ví dụ của từ');
          if (out.some(function (o) { return same(o.vi, vi); })) why.push('trùng gợi ý khác của từ');
          if (type === 'Nomen' && de.some(function (d) { return flat(d).toLowerCase().indexOf(flat(tu).toLowerCase().slice(0, 3)) < 0; })) why.push('câu mẫu không chứa từ này');
          var hard = de.map(function (d) { return tooHard(w.level, d, tu); }).filter(Boolean)[0]; if (hard) why.push(hard);
          if (why.length) no('gợi ý ' + n + ': ' + why.join('; ')); else out.push({ vi: vi, hints: hints, de: de });
        });
        if (out.length) { seen[key] = at; words.push({ key: key, suggests: out }); }
      });
    });
    if (!found) bad.push({ at: 'File', word: '', why: 'không có trang nào có cột tu và goi_y_1' });
    return { words: words, bad: bad };
  }
  function same(a, b) { var f = function (s) { return clean(s).toLowerCase().replace(/[.,!?"„“”]/g, ''); }; return f(a) === f(b); }

  var api = { readSuggests: readSuggests, seedKey: seedKey, spellings: spellings, verdict: verdict, TYPES: TYPES, COLS: COLS, LEVELS: LEVELS, read: read, show: show, toRow: toRow, filter: filter, pluralEnd: pluralEnd };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.TWSeedCore = api;
})(typeof window !== 'undefined' ? window : this);
