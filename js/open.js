// Giới nào đang mở cho người học. MUỐN MỞ THÊM MỘT GIỚI: thêm số của giới đó vào OPEN, rồi chạy node scripts/stamp.js.
// 1 từ vựng, 2 ngữ pháp, 3 động từ, 4 sổ lỗi, 5 đọc, 6 nghe, 7 viết, 8 nói, 9 luyện thi. (Nghe và Viết chưa có bài học.)
// Khoá chỉ chặn lối vào, không đụng tới dữ liệu đã có. Mọi lối vào các phần học đều hỏi ở đây.
(function (root) {
  'use strict';
  var OPEN = [1, 2, 3, 4];
  var NAMES = ['Midgard (từ vựng)', 'Svartalfheim (ngữ pháp)', 'Jötunheim (động từ)', 'Hel (sổ lỗi)', 'Alfheim (đọc)', 'Niflheim (nghe)', 'Vanaheim (viết)', 'Muspelheim (nói)', 'Asgard (luyện thi)'];
  function pub(n) { return OPEN.indexOf(n) >= 0; }           // mở cho mọi người
  function admin() { return !!(root.TWApp && root.TWApp.isOwner()); } // chủ app ở vai trò Admin vào được mọi giới để thử
  function is(n) { return pub(n) || admin(); }
  function any(list) { return list.some(is); }
  // Còn khoá thì báo "sắp mở" và trả về false.
  function guard(n) {
    if (is(n)) return true;
    root.TWUi.toast(NAMES[n - 1] + ' sắp mở');
    return false;
  }
  function names(open) { return NAMES.filter(function (x, i) { return pub(i + 1) === open; }).join(', '); }
  // Vẽ lại khi đăng nhập hoặc đổi vai trò. Ô ở Trang chủ, và các đoạn chữ gắn data-when-open="5 9" (hiện khi có giới mở) hoặc data-when-locked (hiện khi tất cả còn khoá).
  function paint() {
    document.querySelectorAll('.htile[data-realm]').forEach(function (b) {
      var n = +b.getAttribute('data-realm'), tag = b.querySelector('.tag');
      if (tag) tag.remove();
      b.classList.toggle('soon', !is(n)); b.classList.toggle('lock', !pub(n));
      if (is(n)) b.removeAttribute('aria-disabled'); else b.setAttribute('aria-disabled', 'true');
      if (!pub(n)) b.insertAdjacentHTML('beforeend', '<span class="tag">' + (is(n) ? 'Chỉ Admin' : 'Sắp mở') + '</span>');
    });
    function list(el, a) { return el.getAttribute(a).split(' ').map(Number); }
    document.querySelectorAll('[data-when-open]').forEach(function (el) { el.hidden = !any(list(el, 'data-when-open')); });
    document.querySelectorAll('[data-when-locked]').forEach(function (el) { el.hidden = list(el, 'data-when-locked').some(pub); });
    document.querySelectorAll('[data-open-names]').forEach(function (el) { el.textContent = names(el.getAttribute('data-open-names') === '1'); });
  }
  var api = { OPEN: OPEN, is: is, any: any, guard: guard, paint: paint };
  if (typeof module !== 'undefined' && module.exports) { module.exports = api; return; }
  root.TWOpen = api;
  paint();
})(typeof window !== 'undefined' ? window : globalThis);
