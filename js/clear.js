// Nút Xoá ở góc các ô dán chữ dài (<div class="clr">ô + nút</div>). Nút chỉ hiện khi ô có chữ (CSS :placeholder-shown).
// Bấm một lần là xoá sạch; trong 6 giây nút đổi thành Hoàn tác.
(function () {
  'use strict';
  var undo = null; // { el, btn, old, timer }
  function end() {
    if (!undo) return;
    clearTimeout(undo.timer); undo.btn.classList.remove('undo'); undo.btn.textContent = 'Xoá'; undo = null;
  }
  function put(el, v) { el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); }
  document.addEventListener('click', function (e) {
    var any = e.target.closest && e.target.closest('button'); if (!any) return;
    var b = any.hasAttribute('data-clr') ? any : null, u = undo;
    if (b && u && u.btn === b && !u.el.value) { end(); put(u.el, u.old); return; }
    end(); // bấm nút khác (ví dụ Dán kết quả) thì thôi hoàn tác
    if (!b) return;
    var el = b.parentNode.querySelector('textarea'), old = el.value;
    put(el, ''); el.scrollTop = 0;
    b.textContent = 'Hoàn tác'; b.classList.add('undo');
    undo = { el: el, btn: b, old: old, timer: setTimeout(end, 6000) };
  }, true);
  document.addEventListener('input', function (e) { if (undo && e.target === undo.el && e.target.value) end(); });
  // Giữ bàn phím đang mở để dán tiếp được ngay.
  document.addEventListener('mousedown', function (e) { if (e.target.closest && e.target.closest('[data-clr]')) e.preventDefault(); });
})();
