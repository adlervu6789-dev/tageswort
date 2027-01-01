// Hàng phím ä ö ü ß: tự hiện khi bấm vào bất kỳ ô gõ chữ nào (kể cả ô tạo sau này), nằm sát trên bàn phím.
// Bỏ qua ô email, mật khẩu, số, giờ và ô có data-no-umlaut (ô dán kết quả Gemini, ô gõ XOA).
(function () {
  'use strict';
  var LOWER = ['ä', 'ö', 'ü', 'ß'], UPPER = ['Ä', 'Ö', 'Ü', 'ẞ'];
  var bar = document.createElement('div'), target = null, upper = false, hideT = null;
  bar.className = 'uml-bar'; bar.hidden = true;
  bar.setAttribute('role', 'toolbar'); bar.setAttribute('aria-label', 'Chữ cái tiếng Đức');
  function render() {
    bar.innerHTML = '<div class="uml-in">' + (upper ? UPPER : LOWER).map(function (c) {
      return '<button type="button" data-ch="' + c + '" aria-label="Gõ ' + c + '">' + c + '</button>';
    }).join('') + '<button type="button" class="uml-shift' + (upper ? ' on' : '') + '" data-shift aria-pressed="' + upper + '" aria-label="Chữ hoa">⇧</button>' +
      '<button type="button" class="uml-tra" data-tra aria-label="Tra từ">' + window.TWIcon('search') + '</button></div>';
  }
  render();
  document.body.appendChild(bar);

  function ok(el) {
    if (!el || el.disabled || el.readOnly || el.hasAttribute('data-no-umlaut')) return false;
    if (el.tagName === 'TEXTAREA') return true;
    if (el.tagName !== 'INPUT') return false;
    return ['text', 'search', ''].indexOf((el.getAttribute('type') || '').toLowerCase()) >= 0;
  }
  function place() {
    var vv = window.visualViewport;
    var gap = vv ? Math.max(0, window.innerHeight - (vv.offsetTop + vv.height)) : 0;
    bar.style.bottom = gap + 'px';
    document.documentElement.style.setProperty('--uml-h', (bar.offsetHeight || 58) + 'px');
  }
  // Kính lúp: tra từ mà không rời câu đang viết (js/gop-y.js). Không hiện ở màn đăng nhập và ngay trong ô tra từ.
  function canLook(el) { var G = window.TWGopY; return !!G && G.can() && !G.inside(el) && el.id !== 'search-input'; }
  function show(el) { clearTimeout(hideT); target = el; bar.hidden = false; bar.classList.toggle('no-tra', !canLook(el)); place(); document.body.classList.add('uml-on'); }
  // Đang bấm chuột hoặc chạm: chờ bấm xong mới ẩn. Ẩn ngay thì trang ngắn lại, nút bên dưới con trỏ chạy đi và cú bấm bị trượt.
  var down = false, later = false;
  ['pointerup', 'pointercancel'].forEach(function (ev) { document.addEventListener(ev, function () { setTimeout(function () { down = false; if (later && !ok(document.activeElement)) hide(); later = false; }, 60); }, true); });
  document.addEventListener('pointerdown', function () { down = true; }, true);
  function hide() {
    if (down && !bar.hidden) { later = true; return; }
    bar.hidden = true; target = null; document.body.classList.remove('uml-on');
  }

  document.addEventListener('focusin', function (e) { if (ok(e.target)) show(e.target); else hide(); });
  document.addEventListener('focusout', function () {
    clearTimeout(hideT);
    hideT = setTimeout(function () { if (!ok(document.activeElement)) hide(); }, 120);
  });
  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', function () { if (!bar.hidden) place(); });
    window.visualViewport.addEventListener('scroll', function () { if (!bar.hidden) place(); });
  }

  // Giữ con trỏ trong ô khi bấm phím (không làm mất bàn phím điện thoại).
  bar.addEventListener('pointerdown', function (e) { e.preventDefault(); });
  bar.addEventListener('mousedown', function (e) { e.preventDefault(); });
  bar.addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b || !target) return;
    if (b.hasAttribute('data-shift')) { upper = !upper; render(); return; }
    if (b.hasAttribute('data-tra')) return window.TWGopY.open('tra');
    insert(target, b.getAttribute('data-ch'));
    if (upper) { upper = false; render(); }
  });
  function insert(el, ch) {
    el.focus();
    var s = el.selectionStart, en = el.selectionEnd;
    if (s == null) { el.value += ch; }
    else { el.setRangeText(ch, s, en, 'end'); }
    el.dispatchEvent(new Event('input', { bubbles: true }));
  }
})();
