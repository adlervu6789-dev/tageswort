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

  var api = { COLS: COLS, LEVELS: LEVELS, read: read, show: show, toRow: toRow, filter: filter, pluralEnd: pluralEnd };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.TWSeedCore = api;
})(typeof window !== 'undefined' ? window : this);
