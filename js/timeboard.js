// Thời gian học trên Hôm nay: vòng 24 giờ (hôm nay) + vòng tổng, chia theo 3 phần:
// Học từ mới (phiên đặt câu), Ôn tập Kho từ, Động từ. Chỉ tính lúc đang thao tác.
// Nguồn dữ liệu:
//  - Phiên học: learn_sessions.total_seconds (giây đang thao tác, gồm cả từ bỏ qua), tính vào ngày bắt đầu phiên.
//    Phiên cũ chưa có tổng thì cộng words.learn_seconds.
//  - Ôn tập: reviews.seconds (ghi chính xác từ 30/11/2026). Các lượt cũ chưa có số giây thì ƯỚC TÍNH
//    từ khoảng cách giữa hai lần trả lời liên tiếp (tối đa 3 phút; câu đầu mỗi lượt tính 20 giây).
//  - Động từ: bảng verb_time (đã ghi chính xác theo ngày).
(function (root) {
  'use strict';
  var GAP_MAX = 180, FIRST = 20;
  var PARTS = [
    { key: 'bank', name: 'Học từ mới', sub: 'phiên đặt câu' },
    { key: 'review', name: 'Ôn tập', sub: 'ôn Kho từ' },
    { key: 'verbs', name: 'Động từ', sub: 'học + ôn' }
  ];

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

  // Gộp 3 nguồn thành { today: {bank, review, verbs}, total: {...} }.
  function compute(learnRows, reviewRows, verbRows, now) {
    var today = dayKey(now || new Date());
    var out = { today: { bank: 0, review: 0, verbs: 0 }, total: { bank: 0, review: 0, verbs: 0 } };
    (learnRows || []).forEach(function (ls) {
      var s = ls.total_seconds != null ? ls.total_seconds :
        (ls.words || []).reduce(function (a, w) { return a + (w.learn_seconds || 0); }, 0);
      if (!s) return;
      var when = ls.started_at || ls.ended_at || ls.created_at;
      out.total.bank += s;
      if (when && dayKey(new Date(when)) === today) out.today.bank += s;
    });
    var rs = reviewSeconds(reviewRows || []);
    Object.keys(rs).forEach(function (k) { out.total.review += rs[k]; if (k === today) out.today.review += rs[k]; });
    (verbRows || []).forEach(function (v) {
      out.total.verbs += v.seconds || 0;
      if (v.day === today) out.today.verbs += v.seconds || 0;
    });
    ['today', 'total'].forEach(function (p) { Object.keys(out[p]).forEach(function (k) { out[p][k] = Math.round(out[p][k]); }); });
    return out;
  }

  function fmt(sec) {
    var m = Math.round(sec / 60);
    if (m < 60) return m + ' phút';
    var h = Math.floor(m / 60), r = m % 60;
    return h + ' giờ' + (r ? ' ' + r + ' phút' : '');
  }
  function clock(sec) {
    var m = Math.round(sec / 60);
    return Math.floor(m / 60) + ':' + String(m % 60).padStart(2, '0');
  }

  // Vẽ vòng: segs = [{key, value}] theo tỉ lệ của "full". gap = khoảng hở giữa các đoạn (độ).
  function ring(segs, full, opts) {
    var R = 46, C = 2 * Math.PI * R, h = '';
    h += '<svg viewBox="0 0 120 120" class="tring" aria-hidden="true">' +
      '<circle cx="60" cy="60" r="' + R + '" class="tr-bg"/>';
    if (opts.ticks) {
      for (var i = 0; i < 24; i++) {
        var a = i / 24 * 2 * Math.PI - Math.PI / 2, big = i % 6 === 0;
        var r1 = 54, r2 = big ? 58 : 56.5;
        h += '<line class="tr-tick' + (big ? ' big' : '') + '" x1="' + (60 + r1 * Math.cos(a)).toFixed(2) + '" y1="' + (60 + r1 * Math.sin(a)).toFixed(2) +
          '" x2="' + (60 + r2 * Math.cos(a)).toFixed(2) + '" y2="' + (60 + r2 * Math.sin(a)).toFixed(2) + '"/>';
      }
    }
    var start = 0, used = segs.filter(function (s) { return s.value > 0; });
    var gap = used.length > 1 ? (opts.gap || 0) : 0;
    used.forEach(function (s) {
      var len = Math.max(s.value / full * C, opts.min || 0);
      var draw = Math.max(0.5, len - gap);
      h += '<circle cx="60" cy="60" r="' + R + '" class="tr-seg tr-' + s.key + '" stroke-dasharray="' + draw.toFixed(2) + ' ' + C.toFixed(2) +
        '" stroke-dashoffset="' + (-start).toFixed(2) + '" transform="rotate(-90 60 60)"/>';
      start += len;
    });
    return h + '</svg>';
  }

  function render(el, data) {
    var t = data.today, a = data.total;
    var tSum = t.bank + t.review + t.verbs, aSum = a.bank + a.review + a.verbs;
    var segs = function (o) { return PARTS.map(function (p) { return { key: p.key, value: o[p.key] }; }); };
    el.innerHTML =
      '<div class="tb-rings">' +
        '<div class="tb-ring">' + ring(segs(t), 86400, { ticks: true, min: 1.2 }) +
          '<div class="tb-center"><b>' + clock(tSum) + '</b><span>/ 24 giờ</span></div>' +
          '<div class="tb-cap">Hôm nay</div></div>' +
        '<div class="tb-ring">' + ring(segs(a), aSum || 1, { gap: 2.5 }) +
          '<div class="tb-center"><b>' + (aSum >= 36000 ? Math.round(aSum / 3600) : (Math.round(aSum / 360) / 10).toString().replace('.', ',')) + '</b><span>giờ tổng</span></div>' +
          '<div class="tb-cap">Từ trước đến nay</div></div>' +
      '</div>' +
      '<div class="tb-legend">' + PARTS.map(function (p) {
        var pct = aSum ? Math.round(a[p.key] * 100 / aSum) : 0;
        return '<div class="tb-row"><span class="tb-dot tr-' + p.key + '"></span><div class="tb-name"><b>' + p.name + '</b><small>' + p.sub + '</small></div>' +
          '<div class="tb-val"><b>' + fmt(t[p.key]) + '</b><small>hôm nay</small></div>' +
          '<div class="tb-val"><b>' + fmt(a[p.key]) + '</b><small>tổng · ' + pct + '%</small></div></div>';
      }).join('') + '</div>' +
      (tSum ? '' : '<p class="muted small" style="margin:10px 2px 0">Hôm nay bạn chưa học phần nào. Vòng sẽ đầy dần khi bạn học.</p>');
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

  async function load(db, el) {
    var r = await Promise.all([
      all(function () { return db.from('learn_sessions').select('total_seconds, started_at, ended_at, created_at, words(learn_seconds)').order('created_at'); }),
      all(function () { return db.from('reviews').select('reviewed_at, seconds').neq('question_type', 'tra_cuu').order('reviewed_at'); }),
      db.from('verb_time').select('day, kind, seconds').then(function (x) { return x.error ? [] : x.data; })
    ]);
    render(el, compute(r[0], r[1], r[2]));
  }

  var api = { compute: compute, reviewSeconds: reviewSeconds, fmt: fmt, clock: clock, load: load, render: render };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.TWTime = api;
})(typeof window !== 'undefined' ? window : globalThis);
