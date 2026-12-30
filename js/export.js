// Xuất dữ liệu ra Excel (bước 7). Thư viện SheetJS chỉ tải khi bấm nút.
(function () {
  'use strict';
  var A = window.TWApp;
  var $ = function (id) { return document.getElementById(id); };
  var XLSX_URL = 'https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js';
  var STATUS = { moi: 'túi hạt giống (chưa đặt câu)', dang_hoc: 'đang học', da_thuoc: 'đã thuộc' };
  var KIND = { mao_tu: 'chọn mạo từ', nghe_nghia: 'nghe → nghĩa', trac_nghiem: 'trắc nghiệm', go_tu: 'gõ từ',
               dien_cau: 'điền vào câu', gioi_tu: 'giới từ + Kasus', tra_cuu: 'tra cứu lại' };
  var RESULT = { dung: 'đúng', sai: 'sai', chua_cham: 'chưa chấm' };
  var SESSION = { chuan_bi: 'chờ học', dang_hoc: 'đang học', xong: 'xong', huy: 'huỷ' };

  function loadLib() {
    if (window.XLSX) return Promise.resolve();
    return new Promise(function (ok, fail) {
      var s = document.createElement('script');
      s.src = XLSX_URL;
      s.onload = ok;
      s.onerror = function () { fail(new Error('Không tải được thư viện Excel. Kiểm tra mạng rồi thử lại.')); };
      document.head.appendChild(s);
    });
  }

  // Supabase trả tối đa 1000 dòng mỗi lần → lấy theo từng trang.
  async function fetchAll(table, cols, orderCol) {
    var out = [], size = 1000;
    for (var from = 0; ; from += size) {
      var r = await A.db().from(table).select(cols).order(orderCol, { ascending: true }).range(from, from + size - 1);
      if (r.error) throw r.error;
      out = out.concat(r.data);
      if (r.data.length < size) return out;
    }
  }

  function t(iso) {
    if (!iso) return '';
    var d = new Date(iso);
    return window.TWSrs.localDate(0, d) + ' ' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
  }

  function build(words, sents, revs, sess) {
    var byId = {};
    words.forEach(function (w) { byId[w.id] = w; });
    var wname = function (id) { return byId[id] ? byId[id].word : ''; };
    var rv = {};
    revs.forEach(function (r) {
      var o = rv[r.word_id] || (rv[r.word_id] = { n: 0, ok: 0, look: 0, last: '' });
      if (r.question_type === 'tra_cuu') o.look++; else { o.n++; if (r.correct) o.ok++; }
      if (r.reviewed_at > o.last) o.last = r.reviewed_at;
    });
    var own = {};
    sents.forEach(function (s) { if (s.context === 'nap') own[s.word_id] = s; }); // câu tự đặt gần nhất khi nạp

    var wRows = words.map(function (w) {
      var o = rv[w.id] || { n: 0, ok: 0, look: 0, last: '' }, s = own[w.id];
      return {
        'Loại từ': w.word_type || '', 'Từ': w.word, 'IPA': w.ipa || '', 'Nghĩa': w.meaning,
        'Giới từ + Kasus': w.prep_kasus || '', 'Câu mẫu': w.example || '', 'Nghĩa câu mẫu': w.example_vi || '', 'Câu gợi ý': (w.suggest_vi || '').replace(/\n/g, ' ; '),
        'Câu tự đặt': s ? s.sentence : '', 'Kết quả câu': s ? RESULT[s.result] || s.result : '',
        'Câu đã sửa': s && s.result === 'sai' ? s.corrected || '' : '',
        'Trạng thái': STATUS[w.status] || w.status, 'Số lần ôn': o.n, 'Số lần đúng': o.ok,
        'Tỉ lệ đúng (%)': o.n ? Math.round(o.ok * 100 / o.n) : '', 'Số lần quên': w.lapses || 0, 'Số lần tra lại': o.look,
        'Khoảng cách ôn (ngày)': w.interval_days || 0, 'Ngày ôn tiếp': w.status === 'moi' ? '' : w.due_date || '',
        'Ôn gần nhất': t(o.last), 'Độ dễ (ease)': w.ease, 'Ngày nạp': t(w.created_at),
        'Thời gian nạp (phút)': w.learn_seconds == null ? '' : Math.round(w.learn_seconds / 6) / 10
      };
    });
    var sRows = sents.map(function (s) {
      return {
        'Thời gian': t(s.created_at), 'Từ': wname(s.word_id), 'Loại': s.context === 'luyen_loi' ? 'luyện lỗi' : 'phiên học',
        'Mã luyện': s.target_code || '', 'Câu đã viết': s.sentence, 'Kết quả': RESULT[s.result] || s.result,
        'Câu đã sửa': s.corrected || '', 'Mã lỗi': (s.error_codes || []).join(', '), 'Giải thích': s.explanation || ''
      };
    });
    var rRows = revs.map(function (r) {
      return {
        'Thời gian': t(r.reviewed_at), 'Từ': wname(r.word_id), 'Dạng': KIND[r.question_type] || r.question_type,
        'Trả lời': r.answer || '', 'Đúng/Sai': r.question_type === 'tra_cuu' ? '' : r.correct ? 'đúng' : 'sai',
        'Khoảng cách trước': r.interval_before, 'Khoảng cách sau': r.interval_after
      };
    });
    var cnt = {};
    words.forEach(function (w) { if (w.session_id) cnt[w.session_id] = (cnt[w.session_id] || 0) + 1; });
    var pRows = sess.map(function (p) {
      return { 'Tạo lúc': t(p.created_at), 'Bắt đầu': t(p.started_at), 'Kết thúc': t(p.ended_at),
               'Trạng thái': SESSION[p.status] || p.status, 'Số từ': cnt[p.id] || 0,
               'Kiểu đồng hồ': p.timer_mode === 'bam_gio' ? 'bấm giờ chủ động' : 'đếm ngược 5 phút',
               'Tổng thời gian học (phút)': p.total_seconds == null ? '' : Math.round(p.total_seconds / 6) / 10 };
    });
    // Tổng hợp lỗi theo mã: câu sai khi nạp/luyện.
    var now = Date.now(), errs = {};
    window.TWPrompts.ERROR_CODES.forEach(function (c) { errs[c.code || c] = { all: 0, d30: 0 }; });
    sents.forEach(function (s) {
      (s.error_codes || []).forEach(function (c) {
        var e = errs[c] || (errs[c] = { all: 0, d30: 0 });
        e.all++;
        if (now - new Date(s.created_at).getTime() <= 30 * 864e5) e.d30++;
      });
    });
    var eRows = Object.keys(errs).map(function (c) { return { 'Mã lỗi': c, 'Tổng số lần': errs[c].all, '30 ngày gần nhất': errs[c].d30 }; });
    return { 'Kho từ': wRows, 'Câu đã đặt': sRows, 'Lịch sử ôn': rRows, 'Phiên học': pRows, 'Tổng hợp lỗi': eRows };
  }

  $('export-btn').onclick = async function () {
    var btn = this;
    btn.disabled = true;
    A.say('export-msg', 'Đang lấy dữ liệu…', true);
    try {
      await loadLib();
      var r = await Promise.all([
        fetchAll('words', '*', 'created_at'),
        fetchAll('sentences', 'word_id, context, sentence, result, corrected, explanation, error_codes, target_code, created_at', 'created_at'),
        fetchAll('reviews', 'word_id, question_type, answer, correct, interval_before, interval_after, reviewed_at', 'reviewed_at'),
        fetchAll('learn_sessions', 'id, created_at, started_at, ended_at, status, timer_mode, total_seconds', 'created_at')
      ]);
      var sheets = build(r[0], r[1], r[2], r[3]);
      var wb = XLSX.utils.book_new();
      Object.keys(sheets).forEach(function (name) {
        var rows = sheets[name];
        var ws = rows.length ? XLSX.utils.json_to_sheet(rows) : XLSX.utils.aoa_to_sheet([['(chưa có dữ liệu)']]);
        if (rows.length) ws['!cols'] = Object.keys(rows[0]).map(function (k) {
          var w = Math.max(k.length, ...rows.slice(0, 200).map(function (x) { return String(x[k] == null ? '' : x[k]).length; }));
          return { wch: Math.min(60, Math.max(8, w + 2)) };
        });
        XLSX.utils.book_append_sheet(wb, ws, name);
      });
      var file = 'Tageswort_' + window.TWSrs.localDate(0) + '.xlsx';
      XLSX.writeFile(wb, file);
      A.say('export-msg', 'Đã tải ' + file + ': ' + r[0].length + ' từ, ' + r[1].length + ' câu, ' + r[2].length + ' lượt ôn.', true);
    } catch (e) {
      A.say('export-msg', e && e.message && !e.code ? e.message : A.err(e));
    } finally { btn.disabled = false; }
  };

  window.TWExport = { build: build, lib: loadLib };
})();
