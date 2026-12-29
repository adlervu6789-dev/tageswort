// Lõi của Hel: lịch viết lại câu sai và cách so câu. Không đụng tới màn hình, kiểm thử được bằng Node.
// Không cần bảng riêng: mỗi lần viết lại là một dòng trong bảng sentences với context 'luyen_loi',
// target_code để trống và ai_raw = 'lai:<id câu sai>'. Lịch được tính lại từ các dòng đó.
(function (root) {
  'use strict';
  var STEPS = [1, 3, 7]; // số ngày chờ sau 0, 1, 2 lần viết đúng liên tiếp; đúng lần thứ 3 thì xong
  var MARK = 'lai:';

  function dateOf(t) { var d = new Date(t); d.setHours(0, 0, 0, 0); return d; }
  function addDays(d, n) { var x = new Date(d); x.setDate(x.getDate() + n); return x; }

  // wrong: các câu sai có câu sửa. tries: các lần viết lại { ai_raw, result, created_at }.
  // Trả về { due, wait, done }: đến hạn (trễ nhất trước), còn chờ (gần nhất trước), đã nhớ.
  function schedule(wrong, tries, now) {
    var by = {}, today = dateOf(now || Date.now()), out = { due: [], wait: [], done: [] };
    tries.forEach(function (t) {
      if (String(t.ai_raw || '').indexOf(MARK) !== 0) return;
      var id = t.ai_raw.slice(MARK.length); (by[id] = by[id] || []).push(t);
    });
    wrong.forEach(function (w) {
      if (!w.corrected || squash(w.corrected) === squash(w.sentence)) return;
      var l = (by[w.id] || []).slice().sort(function (a, b) { return new Date(a.created_at) - new Date(b.created_at); }), streak = 0;
      for (var i = l.length - 1; i >= 0 && l[i].result === 'dung'; i--) streak++;
      var x = { s: w, streak: streak, tries: l.length, due: null };
      if (streak >= STEPS.length) return out.done.push(x);
      x.due = addDays(dateOf(l.length ? l[l.length - 1].created_at : w.created_at), STEPS[streak]);
      x.late = Math.round((today - x.due) / 864e5);
      (x.late >= 0 ? out.due : out.wait).push(x);
    });
    out.due.sort(function (a, b) { return b.late - a.late; });
    out.wait.sort(function (a, b) { return b.late - a.late; });
    return out;
  }

  // Bỏ dấu câu và khoảng trắng thừa; ae/oe/ue/ss được coi như ä/ö/ü/ß.
  function squash(s) {
    return String(s || '').replace(/[.,!?;:"„“”‚‘’'()–—-]+/g, ' ').replace(/\s+/g, ' ').trim()
      .replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/Ä/g, 'Ae').replace(/Ö/g, 'Oe').replace(/Ü/g, 'Ue').replace(/ß/g, 'ss');
  }
  function first(s) { return s.charAt(0).toLowerCase() + s.slice(1); }
  // So câu viết lại với câu đúng. Sai chữ hoa chỉ bị tính khi lỗi gốc là lỗi chính tả.
  function compare(typed, target, codes) {
    var a = first(squash(typed)), b = first(squash(target));
    if (a === b) return { ok: true, note: '' };
    if (a.toLowerCase() === b.toLowerCase()) {
      return (codes || []).indexOf('RECHT') >= 0 ? { ok: false, note: 'Chú ý viết hoa: danh từ tiếng Đức luôn viết hoa chữ đầu.' }
        : { ok: true, note: 'Chú ý chữ viết hoa, so lại với câu đúng.' };
    }
    return { ok: false, note: '' };
  }

  // Luyện lỗi chỉ tính câu mới: khác câu mẫu (câu đã sửa) và khác mọi câu đã luyện trước đó.
  function plain(s) { return squash(s).toLowerCase(); }
  function isCopy(sentence, others) {
    var k = plain(sentence);
    return !!k && others.some(function (o) { return o && plain(o) === k; });
  }
  // Tách câu sai thành từng từ, đánh dấu từ nào khác với câu đúng: [{ t, bad }].
  function diff(wrong, right) {
    var a = String(wrong || '').split(/\s+/).filter(Boolean), b = String(right || '').split(/\s+/).filter(Boolean);
    var k = function (s) { return s.replace(/[.,!?;:"„“”()]/g, '') || s; }, x = a.map(k), y = b.map(k), t = [], i, j, out = [];
    for (i = x.length; i >= 0; i--) { t[i] = []; for (j = y.length; j >= 0; j--) t[i][j] = i === x.length || j === y.length ? 0 : x[i] === y[j] ? t[i + 1][j + 1] + 1 : Math.max(t[i + 1][j], t[i][j + 1]); }
    for (i = 0, j = 0; i < a.length; i++) {
      while (j < y.length && x[i] !== y[j] && t[i][j + 1] === t[i][j]) j++;
      if (j < y.length && x[i] === y[j] && t[i][j] === t[i + 1][j + 1] + 1) { out.push({ t: a[i], bad: false }); j++; }
      else out.push({ t: a[i], bad: true });
    }
    return out;
  }

  // Câu sai dưới dạng HTML, chỉ gạch những từ khác câu đúng.
  function mark(esc, wrong, right) {
    if (!right) return esc(wrong);
    return diff(wrong, right).map(function (x) { return x.bad ? '<s>' + esc(x.t) + '</s>' : esc(x.t); }).join(' ');
  }
  // Các lần luyện được tính vào chuỗi đúng: bỏ câu đúng nhưng chỉ chép lại câu mẫu hoặc câu đã luyện trước đó.
  // Trả về { mã lỗi: [{ t, ok }] } theo thứ tự thời gian.
  function practice(list) {
    var known = {}, out = {};
    list.slice().sort(function (a, b) { return new Date(a.created_at) - new Date(b.created_at); }).forEach(function (r) {
      var k = plain(r.sentence), mine = r.context === 'luyen_loi', ok = r.result === 'dung';
      if (mine && r.target_code && !(ok && k && known[k])) (out[r.target_code] = out[r.target_code] || []).push({ t: +new Date(r.created_at), ok: ok });
      if (mine && k) known[k] = 1;
      if (r.corrected) known[plain(r.corrected)] = 1;
    });
    return out;
  }

  var api = { mark: mark, practice: practice,  isCopy: isCopy, plain: plain, diff: diff, STEPS: STEPS, MARK: MARK, schedule: schedule, compare: compare };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.TWErrCore = api;
})(this);
