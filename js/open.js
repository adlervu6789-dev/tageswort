// Giới nào đang mở cho người học, và lịch mở các giới còn lại. ĐỔI LỊCH: sửa PLAN, rồi chạy node scripts/stamp.js.
// OPEN: mở sẵn. PLAN: đến giờ thì tự mở, chỉ khi ready là true (đã có bài học). Chưa ready mà đến giờ thì vẫn khoá và ghi "Sắp mở".
// Giờ ghi theo giờ Việt Nam (+07:00), không phụ thuộc múi giờ của máy người dùng.
// 1 từ vựng, 2 ngữ pháp, 3 động từ, 4 sổ lỗi, 5 đọc, 6 nghe, 7 viết, 8 nói, 9 luyện thi. Khi Nghe, Viết có bài học: đổi ready và bỏ dòng loại trừ trong js/realm-time.js.
// Khoá chỉ chặn lối vào, không đụng tới dữ liệu đã có. Mọi lối vào các phần học đều hỏi ở đây.
(function (root) {
  'use strict';
  var OPEN = [1, 2, 3, 4];
  var PLAN = [
    { n: 7, at: '2027-01-05T09:00:00+07:00', ready: false },
    { n: 5, at: '2027-01-10T09:00:00+07:00', ready: true },
    { n: 8, at: '2027-01-15T09:00:00+07:00', ready: true },
    { n: 6, at: '2027-01-20T09:00:00+07:00', ready: false },
    { n: 9, at: '2027-01-25T09:00:00+07:00', ready: true }
  ];
  // Thứ tự hiện chín giới ở mọi nơi: theo trình tự ra mắt. Đổi lịch thì xếp lại cả các ô .htile trong index.html (tests/open.test.js kiểm tra).
  var ORDER = OPEN.concat(PLAN.map(function (p) { return p.n; }));
  var NAMES = ['Midgard (từ vựng)', 'Svartalfheim (ngữ pháp)', 'Jötunheim (động từ)', 'Hel (sổ lỗi)', 'Alfheim (đọc)', 'Niflheim (nghe)', 'Vanaheim (viết)', 'Muspelheim (nói)', 'Asgard (luyện thi)'];
  function plan(n) { return PLAN.filter(function (p) { return p.n === n; })[0]; }
  function come(p, now) { return (now || Date.now()) >= Date.parse(p.at); }
  // Mở cho mọi người.
  function pub(n, now) { var p = plan(n); return OPEN.indexOf(n) >= 0 || !!p && p.ready && come(p, now); }
  // Ngày mở còn ở phía trước: { day: '5/1', full: '9:00 ngày 5/1/2027' }; không có hoặc đã qua thì null.
  function when(n, now) {
    var p = plan(n), m = p && /^(\d+)-(\d+)-(\d+)T(\d+):(\d+)/.exec(p.at);
    if (!m || pub(n, now) || come(p, now)) return null;
    var day = +m[3] + '/' + +m[2];
    return { day: day, full: +m[4] + ':' + m[5] + ' ngày ' + day + '/' + m[1] };
  }
  function label(n, now) { var w = when(n, now); return w ? 'Mở ' + w.day : 'Sắp mở'; }
  function admin() { return !!(root.TWApp && root.TWApp.isOwner()); } // chủ app quản lý cả chín giới
  function is(n) { return pub(n) || admin(); }
  function any(list) { return list.some(is); }
  // Còn khoá thì báo "sắp mở" và trả về false.
  function guard(n) {
    if (is(n)) return true;
    var w = when(n); root.TWUi.toast(NAMES[n - 1] + (w ? ' mở lúc ' + w.full : ' sắp mở'));
    return false;
  }
  function names(open) { return ORDER.filter(function (n) { return pub(n) === open; }).map(function (n) { return NAMES[n - 1]; }).join(', '); }
  // Vẽ lại khi đăng nhập. Ô ở Trang chủ, và các đoạn chữ gắn data-when-open="5 9" (hiện khi có giới mở) hoặc data-when-locked (hiện khi tất cả còn khoá).
  function paint() {
    document.querySelectorAll('.htile[data-realm]').forEach(function (b) {
      var n = +b.getAttribute('data-realm'), tag = b.querySelector('.tag');
      if (tag) tag.remove();
      b.classList.toggle('soon', !is(n)); b.classList.toggle('lock', !pub(n));
      if (is(n)) b.removeAttribute('aria-disabled'); else b.setAttribute('aria-disabled', 'true');
      if (!pub(n)) b.insertAdjacentHTML('beforeend', '<span class="tag">' + (is(n) ? 'Chỉ Admin' : label(n)) + '</span>');
    });
    function list(el, a) { return el.getAttribute(a).split(' ').map(Number); }
    document.querySelectorAll('[data-when-open]').forEach(function (el) { el.hidden = !any(list(el, 'data-when-open')); });
    document.querySelectorAll('[data-when-locked]').forEach(function (el) { el.hidden = list(el, 'data-when-locked').some(function (n) { return pub(n); }); });
    document.querySelectorAll('[data-open-names]').forEach(function (el) { el.textContent = names(el.getAttribute('data-open-names') === '1'); });
    var next = PLAN.filter(function (p) { return when(p.n); });
    document.querySelectorAll('[data-plan]').forEach(function (el) { el.hidden = !next.length; });
    document.querySelectorAll('[data-plan-list]').forEach(function (el) {
      el.innerHTML = next.map(function (p) { return '<li><b>' + when(p.n).full + ':</b> ' + NAMES[p.n - 1] + '</li>'; }).join('');
    });
  }
  // Đang để app mở mà đến giờ mở giới: vẽ lại, không cần tải lại trang.
  function state() { return PLAN.map(function (p) { return pub(p.n) + label(p.n); }).join(); }
  function watch() {
    var old = state();
    setInterval(function () { var s = state(); if (s === old) return; old = s; paint(); if (root.TWJourney) root.TWJourney.view(); }, 30000);
  }
  var api = { OPEN: OPEN, PLAN: PLAN, ORDER: ORDER, NAMES: NAMES, pub: pub, when: when, label: label, is: is, any: any, guard: guard, paint: paint };
  if (typeof module !== 'undefined' && module.exports) { module.exports = api; return; }
  root.TWOpen = api;
  paint(); watch();
})(typeof window !== 'undefined' ? window : globalThis);
