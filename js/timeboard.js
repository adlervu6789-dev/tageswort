// Bảng thời gian ở Trang chủ: tổng thời gian trên hành trình chinh phục cửu giới, hôm nay, chuỗi ngày học, 7 ngày qua.
// Từ 26/12/2026 mọi giới được đếm chung ở bảng realm_time (js/realm-time.js). Thời gian học trước đó lấy từ các nguồn cũ:
//  - Phiên học: learn_sessions.total_seconds, tính vào ngày bắt đầu phiên. Phiên cũ chưa có tổng thì cộng words.learn_seconds.
//  - Ôn tập: reviews.seconds. Các lượt cũ chưa có số giây thì ƯỚC TÍNH từ khoảng cách giữa hai lần trả lời liên tiếp
//    (tối đa 3 phút; câu đầu mỗi lượt tính 20 giây).
//  - Động từ: verb_time. Ngữ pháp: grammar_time.
// Các nguồn cũ vẫn ghi song song, nên mỗi ngày lấy số lớn hơn giữa nguồn cũ và realm_time, không cộng hai lần.
(function (root) {
  'use strict';
  var GAP_MAX = 180, FIRST = 20;
  function dayKey(d) {
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }

  // Số giây ôn tập theo ngày. rows: [{reviewed_at, seconds}] hoặc chuỗi ISO.
  // Có seconds thì dùng luôn; không có thì ước tính từ khoảng cách với lần trả lời trước.
  function reviewSeconds(rows) {
    var t = rows.map(function (x) {
      return typeof x === 'string' ? { t: new Date(x).getTime(), s: null } : { t: new Date(x.reviewed_at).getTime(), s: x.seconds == null ? null : +x.seconds };
    }).filter(function (x) { return !isNaN(x.t); }).sort(function (a, b) { return a.t - b.t; });
    var per = {};
    for (var i = 0; i < t.length; i++) {
      var s = t[i].s;
      if (s == null) {
        var gap = i ? (t[i].t - t[i - 1].t) / 1000 : Infinity;
        s = gap <= GAP_MAX ? gap : FIRST;
      }
      var k = dayKey(new Date(t[i].t));
      per[k] = (per[k] || 0) + s;
    }
    return per;
  }

  // Gộp các nguồn thành số giây theo ngày: { '2026-12-26': 1800, … }.
  function perDay(learnRows, reviewRows, dayRows, realmRows) {
    var old = reviewSeconds(reviewRows || []), now = {}, out = {};
    function add(o, k, s) { if (s) o[k] = (o[k] || 0) + s; }
    (learnRows || []).forEach(function (ls) {
      var s = ls.total_seconds != null ? ls.total_seconds :
        (ls.words || []).reduce(function (a, w) { return a + (w.learn_seconds || 0); }, 0);
      add(old, dayKey(new Date(ls.started_at || ls.ended_at || ls.created_at)), s);
    });
    (dayRows || []).forEach(function (v) { add(old, v.day, v.seconds); });
    (realmRows || []).forEach(function (v) { add(now, v.day, v.seconds); });
    Object.keys(old).concat(Object.keys(now)).forEach(function (k) { out[k] = Math.round(Math.max(old[k] || 0, now[k] || 0)); });
    return out;
  }
  // Tổng, hôm nay, chuỗi ngày học liên tiếp (hôm nay chưa học thì tính tới hôm qua) và 7 ngày gần nhất.
  function summary(per, now) {
    var d = new Date(now || Date.now()), week = [], streak = 0;
    for (var i = 6; i >= 0; i--) { var x = new Date(d); x.setDate(x.getDate() - i); week.push({ d: x, s: per[dayKey(x)] || 0 }); }
    var c = new Date(d); if (!per[dayKey(c)]) c.setDate(c.getDate() - 1);
    while (per[dayKey(c)]) { streak++; c.setDate(c.getDate() - 1); }
    return { total: Object.keys(per).reduce(function (a, k) { return a + per[k]; }, 0), today: per[dayKey(d)] || 0, streak: streak, week: week };
  }

  function fmt(sec) {
    var m = Math.round(sec / 60);
    if (m < 60) return m + ' phút';
    var h = Math.floor(m / 60), r = m % 60;
    return h + ' giờ' + (r ? ' ' + r + ' phút' : '');
  }
  var DAYS = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
  function render(el, x) {
    var max = Math.max.apply(null, x.week.map(function (w) { return w.s; })) || 1;
    el.innerHTML =
      '<div class="jt-top"><small>Tổng thời gian trên hành trình chinh phục cửu giới</small><b>' + fmt(x.total) + '</b></div>' +
      '<div class="jt-row"><span><b>' + fmt(x.today) + '</b><small>Hôm nay</small></span><span><b>' + x.streak + ' ngày</b><small>Chuỗi ngày học</small></span></div>' +
      '<div class="bars">' + x.week.map(function (w, i) {
        return '<i class="' + (i === 6 ? 'now' : '') + '" style="height:' + Math.max(4, Math.round(w.s / max * 100)) + '%" title="' + fmt(w.s) + '"></i>';
      }).join('') + '</div>' +
      '<div class="bar-days">' + x.week.map(function (w, i) { return '<span class="' + (i === 6 ? 'now' : '') + '">' + DAYS[w.d.getDay()] + '</span>'; }).join('') + '</div>';
  }

  // Lấy hết các dòng (Supabase trả tối đa 1000 dòng/lần).
  async function all(q) {
    var out = [];
    for (var from = 0; ; from += 1000) {
      var r = await q().range(from, from + 999);
      if (r.error) throw r.error;
      out = out.concat(r.data || []);
      if (!r.data || r.data.length < 1000) return out;
    }
  }

  // off: tài khoản quản trị, không tính giờ. Vẫn hiện bảng (toàn số 0) để xem được giao diện của người học.
  async function load(db, el, off) {
    if (off) { render(el, summary({})); el.insertAdjacentHTML('beforeend', '<p class="muted small jt-off">Tài khoản quản trị không tính giờ học.</p>'); return; }
    if (root.TWRealmTime) await root.TWRealmTime.flush(); // gửi nốt số giây đang giữ trên máy rồi mới đọc
    var r = await Promise.all([
      all(function () { return db.from('learn_sessions').select('total_seconds, started_at, ended_at, created_at, words(learn_seconds)').order('created_at'); }),
      all(function () { return db.from('reviews').select('reviewed_at, seconds').neq('question_type', 'tra_cuu').order('reviewed_at'); }),
      all(function () { return db.from('verb_time').select('day, seconds').order('day').order('kind'); }),
      all(function () { return db.from('grammar_time').select('day, seconds').order('day').order('lesson'); }),
      all(function () { return db.from('realm_time').select('day, seconds').order('day').order('realm'); })
    ]);
    render(el, summary(perDay(r[0], r[1], r[2].concat(r[3]), r[4])));
  }

  var api = { perDay: perDay, summary: summary, reviewSeconds: reviewSeconds, fmt: fmt, load: load, render: render };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.TWTime = api;
})(typeof window !== 'undefined' ? window : globalThis);
