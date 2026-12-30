// Hàng chọn trình độ ngay trên nút Copy prompt. Một lựa chọn dùng chung cho mọi chức năng, máy nhớ lần chọn trước.
// Đặt <div data-ai-level></div> ở đâu thì hàng nút hiện ở đó; màn nào cần soạn lại prompt thì gọi TWLevel.on(fn).
(function () {
  'use strict';
  var C = window.TWLevelCore, KEY = 'tw_ai_level', subs = [], cur = C.DEF;
  try { var s = localStorage.getItem(KEY); if (C.isOpen(s)) cur = s; } catch (e) { /* không đọc được bộ nhớ máy: dùng mức mặc định */ }
  function html() {
    return '<div class="small muted ai-lv-t">Trình độ của câu</div><div class="segc ai-lv" role="group" aria-label="Trình độ của câu">' + C.ALL.map(function (l) {
      var open = C.isOpen(l), on = l === cur;
      return '<button type="button" data-ai-lv="' + l + '" aria-pressed="' + on + '" class="' + (on ? 'on' : open ? '' : 'soon') + '"' + (open ? '' : ' aria-disabled="true" aria-label="' + l + ', sắp mở"') + '>' + l + '</button>';
    }).join('') + '</div><p class="muted small ai-lv-n">Mỗi trình độ là một prompt riêng. C1 và C2 sắp mở.</p>';
  }
  function paint() { document.querySelectorAll('[data-ai-level]').forEach(function (h) { h.innerHTML = html(); }); }
  function set(l) {
    if (!C.isOpen(l) || l === cur) return;
    cur = l; try { localStorage.setItem(KEY, l); } catch (e) { /* bộ nhớ máy đầy: chỉ mất phần nhớ lựa chọn */ }
    paint(); subs.forEach(function (f) { f(l); });
  }
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-ai-lv]'); if (!b) return;
    var l = b.getAttribute('data-ai-lv'), host = b.closest('[data-ai-level]');
    if (!C.isOpen(l)) return window.TWUi.toast('Trình độ ' + l + ' sắp mở');
    set(l);
    var n = host && document.contains(host) ? host.querySelector('[data-ai-lv="' + l + '"]') : document.querySelector('.view:not(.hidden) [data-ai-lv="' + l + '"]');
    if (n) n.focus({ preventScroll: true }); // vẽ lại hàng nút: giữ chỗ đang đứng cho bàn phím
  });
  window.TWLevel = { get: function () { return cur; }, set: set, html: html, on: function (f) { subs.push(f); } };
  paint();
})();
