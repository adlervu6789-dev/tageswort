// Đếm thời gian học ở từng giới (bảng realm_time).
// Quy tắc: chỉ công nhận khoảng thời gian nằm giữa hai lần thao tác (chạm, gõ, cuộn, chuyển cửa sổ).
// Khoảng không thao tác từ 30 phút trở xuống vẫn được tính (đang tra cứu, đang đọc); quá 30 phút thì bỏ cả khoảng đó.
// Máy chủ giới hạn thêm: tổng giờ cộng không vượt thời gian thật đã trôi qua (hàm add_realm_time).
(function (root) {
  'use strict';
  var GAP_MAX = 30 * 60, SEND_AT = 60;

  // Số giây được công nhận giữa hai lần thao tác (mốc tính bằng mili giây).
  function credit(from, to) {
    var s = (to - from) / 1000;
    return s > 0 && s <= GAP_MAX ? s : 0;
  }

  // Giới của một màn khi không mở từ ô ở Trang chủ (ví dụ từ Tra cứu hoặc Hồ sơ năng lực).
  var VIEWS = [
    [/^(prep|learn|summary|review|rv-summary|bank|seed|word|garden|care|ket|reflex|hai|photo)-view$/, 1], [/^gr-/, 2], [/^(verbs|verb|vrv|vrv-summary)-view$/, 3],
    [/^(errors|err-run)-view$/, 4], [/^lesen/, 5], [/^sp-/, 8]
  ];
  // Đang mở một giới thì mọi màn học tính cho giới đó. Động từ luôn là Jötunheim, kể cả khi luyện tiếp từ Kho từ.
  function realmOf(view, realm) {
    if (/^(home|admin|settings|guide|notes|note|community|notif|feedback|hs|walhalla|auth|reset)-view$/.test(view || '')) return 0;
    if (/^(verbs|verb|vrv|vrv-summary)-view$/.test(view || '')) return 3;
    if (realm === 6 || realm === 7) return 0; // Nghe, Viết chưa có bài học: không cộng giờ. Mở bài thì bỏ dòng này.
    if (realm) return realm;
    var hit = VIEWS.filter(function (v) { return v[0].test(view || ''); })[0];
    return hit ? hit[1] : 0;
  }

  var api = { credit: credit, realmOf: realmOf, GAP_MAX: GAP_MAX };
  if (typeof module !== 'undefined' && module.exports) { module.exports = api; return; }

  var last = Date.now(), at = 0, busy = null;
  // Tài khoản chủ app không tính giờ ở cả hai vai trò: coi như chưa đăng nhập.
  function uid() { var s = root.TWApp && !root.TWApp.ownerAccount() && root.TWApp.session(); return s && s.user.id; }
  function key() { return 'tw_realm_time_' + uid(); }
  function read() { try { return JSON.parse(localStorage.getItem(key()) || '{}') || {}; } catch (e) { return {}; } }
  function write(p) { try { localStorage.setItem(key(), JSON.stringify(p)); } catch (e) { /* trình duyệt chặn lưu tạm: bỏ qua */ } }
  function add(id, sec) {
    var p = read(); p[id] = Math.round(((p[id] || 0) + sec) * 10) / 10;
    if (p[id] <= 0) delete p[id];
    write(p);
    return Object.keys(p).reduce(function (a, k) { return a + p[k]; }, 0);
  }
  // Một lần thao tác: ghi nhận khoảng vừa qua cho giới đang mở.
  function touch() {
    var now = Date.now();
    if (now - last < 1000) return;
    var sec = credit(last, now); last = now;
    if (!at || !sec || !uid()) return;
    if (add(root.TWSrs.localDate(0) + '|' + at, sec) >= SEND_AT) flush();
  }
  function flush() {
    if (busy) return busy;
    var p = uid() ? read() : {}, ids = Object.keys(p).filter(function (k) { return p[k] >= 1; });
    if (!ids.length) return Promise.resolve();
    var rows = ids.map(function (k) { var v = k.split('|'); return { day: v[0], realm: +v[1], seconds: Math.floor(p[k]) }; });
    busy = (async function () {
      try {
        var r = await root.TWApp.db().rpc('add_realm_time', { p_rows: rows });
        if (!r.error) {
          rows.forEach(function (x, i) { add(ids[i], -x.seconds); });
          if (root.TWJourney) root.TWJourney.load().catch(function () {}); // vừa cộng giờ: xem có huy hiệu mới không
        }
      } catch (e) { /* mất mạng: giữ lại trên máy, lần sau gửi tiếp */ }
      busy = null;
    })();
    return busy;
  }
  // Gọi mỗi khi đổi màn: khoảng vừa qua thuộc về màn cũ.
  api.enter = function (view, realm) { touch(); at = realmOf(view, realm); };
  api.flush = function () { touch(); return flush(); };
  ['pointerdown', 'keydown', 'scroll', 'touchstart', 'wheel', 'input'].forEach(function (ev) {
    document.addEventListener(ev, touch, { passive: true, capture: true });
  });
  document.addEventListener('visibilitychange', function () { touch(); if (document.visibilityState === 'hidden') flush(); });
  root.TWRealmTime = api;
})(typeof window !== 'undefined' ? window : globalThis);
