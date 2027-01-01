// Tiện ích giao diện theo nguyên tắc Apple design:
// thông báo nổi, rung nhẹ, sheet kéo để đóng, vuốt thẻ, vuốt hàng để lộ thao tác.
(function () {
  'use strict';
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var $ = function (id) { return document.getElementById(id); };

  // ---------- Thông báo hoàn thành (tự ẩn, không chặn thao tác) ----------
  var toastTimer = null;
  function toast(text) {
    var t = $('toast');
    if (!t) return;
    $('toast-text').textContent = text;
    t.classList.add('on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.remove('on'); }, 2200);
  }

  // ---------- Rung nhẹ (chỉ ở khoảnh khắc quan trọng) ----------
  function haptic(kind) {
    if (!navigator.vibrate) return;
    try { navigator.vibrate(kind === 'bad' ? [18, 60, 18] : 12); } catch (e) { /* bỏ qua */ }
  }

  // ---------- Sheet: mở/đóng, kéo tay cầm xuống để đóng ----------
  function openSheet(modal) {
    modal.hidden = false;
    var card = modal.firstElementChild;
    card.style.transform = '';
  }
  function closeSheet(modal, done) {
    var card = modal.firstElementChild;
    if (reduce) { modal.hidden = true; if (done) done(); return; }
    card.style.transition = 'transform .28s cubic-bezier(.2,.8,.2,1)';
    card.style.transform = 'translateY(100%)';
    modal.style.transition = 'opacity .25s ease';
    modal.style.opacity = '0';
    setTimeout(function () {
      modal.hidden = true;
      card.style.transition = ''; card.style.transform = '';
      modal.style.transition = ''; modal.style.opacity = '';
      if (done) done();
    }, 260);
  }
  // Kéo theo ngón tay 1:1; thả ra: nếu kéo xa hoặc vuốt nhanh xuống thì đóng, không thì bật về.
  function draggableSheet(modal, onClose) {
    var card = modal.firstElementChild, y0 = 0, dy = 0, t0 = 0, active = false;
    card.addEventListener('pointerdown', function (e) {
      var onHandle = e.target.closest('.grabber, .sheet-h');
      if (!onHandle && card.scrollTop > 0) return;
      if (!onHandle && e.target.closest('textarea, input, button, select, .chips')) return;
      active = true; y0 = e.clientY; dy = 0; t0 = Date.now();
      card.style.transition = 'none';
    });
    window.addEventListener('pointermove', function (e) {
      if (!active) return;
      dy = e.clientY - y0;
      // Kéo lên quá mép: có lực cản (rubber-band)
      var y = dy > 0 ? dy : -Math.sqrt(-dy) * 2;
      card.style.transform = 'translateY(' + y + 'px)';
    });
    window.addEventListener('pointerup', function () {
      if (!active) return;
      active = false;
      var v = dy / Math.max(1, Date.now() - t0); // px/ms
      card.style.transition = '';
      if (dy > 120 || (dy > 30 && v > 0.6)) onClose();
      else card.style.transform = '';
    });
    modal.addEventListener('click', function (e) { if (e.target === modal) onClose(); });
  }

  // ---------- Vuốt thẻ lên để sang câu tiếp ----------
  // canGo(): chỉ cho vuốt khi đã trả lời. go(): sang câu tiếp.
  function swipeCard(el, canGo, go) {
    var y0 = 0, x0 = 0, dy = 0, t0 = 0, active = false;
    el.addEventListener('pointerdown', function (e) {
      if (!canGo() || e.target.closest('input, textarea, button')) return;
      active = true; y0 = e.clientY; x0 = e.clientX; dy = 0; t0 = Date.now();
      el.style.transition = 'none';
    });
    window.addEventListener('pointermove', function (e) {
      if (!active) return;
      dy = Math.min(0, e.clientY - y0);
      var dx = (e.clientX - x0) * 0.15;
      el.style.transform = 'translate(' + dx + 'px,' + dy + 'px) rotate(' + (dx / 20) + 'deg)';
    });
    window.addEventListener('pointerup', function () {
      if (!active) return;
      active = false;
      var v = -dy / Math.max(1, Date.now() - t0);
      if (dy < -90 || (dy < -24 && v > 0.5)) {
        // Bay tiếp theo hướng vuốt rồi mới sang câu sau
        el.style.transition = 'transform .25s ease-out, opacity .2s ease';
        el.style.transform = 'translateY(-70vh) rotate(-4deg)';
        el.style.opacity = '0';
        setTimeout(function () { resetCard(el); go(); }, reduce ? 0 : 200);
      } else {
        el.style.transition = '';
        el.style.transform = '';
      }
    });
  }
  function resetCard(el) {
    el.style.transition = 'none'; el.style.transform = ''; el.style.opacity = '';
    if (!reduce) { el.classList.remove('view-in'); void el.offsetWidth; el.classList.add('view-in'); }
    setTimeout(function () { el.style.transition = ''; }, 30);
  }

  // ---------- Vuốt trái một hàng để lộ thao tác (Kho từ) ----------
  var OPEN = -156;
  function swipeRows(container, rowSel) {
    var row = null, x0 = 0, y0 = 0, base = 0, dx = 0, mode = null;
    function closeAll(except) {
      container.querySelectorAll(rowSel + '.open').forEach(function (r) {
        if (r !== except) { r.classList.remove('open'); r.style.transform = ''; }
      });
    }
    container.addEventListener('pointerdown', function (e) {
      var r = e.target.closest(rowSel);
      if (!r) { if (!e.target.closest('button')) closeAll(); return; }
      row = r; x0 = e.clientX; y0 = e.clientY; dx = 0; mode = null;
      base = r.classList.contains('open') ? OPEN : 0;
    });
    container.addEventListener('pointermove', function (e) {
      if (!row) return;
      var mx = e.clientX - x0, my = e.clientY - y0;
      if (!mode) {
        if (Math.abs(mx) < 10 && Math.abs(my) < 10) return; // ngưỡng để phân biệt vuốt ngang / cuộn dọc
        mode = Math.abs(mx) > Math.abs(my) ? 'h' : 'v';
        if (mode === 'h') { row.classList.add('drag'); closeAll(row); }
      }
      if (mode !== 'h') return;
      dx = mx;
      var x = base + dx;
      if (x > 0) x = x * 0.25;                       // kéo quá mép phải: lực cản
      if (x < OPEN) x = OPEN + (x - OPEN) * 0.3;     // kéo quá vùng thao tác: lực cản
      row.style.transform = 'translateX(' + x + 'px)';
    });
    function end() {
      if (!row) return;
      var r = row; row = null;
      r.classList.remove('drag');
      if (mode !== 'h') return;
      r.dataset.swiped = '1';
      setTimeout(function () { delete r.dataset.swiped; }, 50);
      var open = base + dx < OPEN / 2;
      r.classList.toggle('open', open);
      r.style.transform = open ? 'translateX(' + OPEN + 'px)' : '';
    }
    container.addEventListener('pointerup', end);
    container.addEventListener('pointercancel', end);
  }

  // ---------- Thanh tab dưới ----------
  // Mọi phần học và Sổ tay đều mở từ Cửu Giới nên thuộc mục đó.
  var TAB_OF = { 'home-view': 'home', 'admin-view': 'home', 'ad-realm-view': 'home', 'ad-notes-view': 'ad-notes', 'ad-learners-view': 'home', 'ad-learner-view': 'home', 'realm-view': 'home', 'walhalla-view': 'home', 'about-view': 'home', 'bank-view': 'home', 'seed-view': 'home', 'garden-view': 'home', 'care-view': 'home', 'ket-view': 'home', 'photo-view': 'home', 'reflex-view': 'home', 'hai-view': 'home', 'word-view': 'home', 'verbs-view': 'home', 'verb-view': 'home',
                 'errors-view': 'home', 'settings-view': 'settings', 'guide-view': 'guide',
                 'notes-view': 'home', 'note-view': 'home', 'feedback-view': 'settings',
                 'community-view': 'community', 'notif-view': 'community', 'lesen-view': 'home', 'sp-view': 'home', 'sp-part-view': 'home', 'sp-result-view': 'home', 'sp-err-view': 'home',
                 'gr-view': 'home', 'gr-look-view': 'home', 'gr-day-view': 'home', 'gr-result-view': 'home', 'gr-err-view': 'home', 'gr-rep-view': 'home',
                 'gr-prac-view': 'home', 'gr-prof-view': 'home', 'gr-topic-view': 'home', 'nap-view': 'home', 'nap-done-view': 'home', 'hs-view': 'home' };
  function syncTabbar(view) {
    var tab = TAB_OF[view];
    if (view === 'feedback-view' && window.TWApp.isOwner()) tab = 'home'; // chủ app mở Góp ý từ màn Quản trị
    document.body.classList.toggle('has-tabbar', !!tab);
    document.querySelectorAll('#tabbar .tab').forEach(function (b) {
      var on = b.getAttribute('data-tab') === tab;
      b.classList.toggle('on', on);
      if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
    });
  }

  // ---------- Màu cho tag (loại từ, trình độ, nhóm động từ) ----------
  var TAGC = {
    Nomen: 'blue', Verb: 'green', Adjektiv: 'orange', Adverb: 'teal', 'Präposition': 'purple', Konjunktion: 'pink', Andere: 'slate',
    A1: 'green', A2: 'teal', B1: 'blue', B2: 'purple', C1: 'indigo',
    thuong: 'slate', manh: 'orange', tro: 'indigo', modal: 'purple', tach: 'teal', khong_tach: 'cyan',
    dativ: 'blue', sich: 'pink', hon_hop: 'brown', gioi_tu: 'indigo'
  };
  function tag(text, key) {
    var c = TAGC[key || text] || 'slate';
    var e = String(text == null ? '' : text).replace(/[&<>"']/g, function (ch) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]; });
    return '<span class="tag c-' + c + '">' + e + '</span>';
  }
  function tagClass(key) { return 'tag c-' + (TAGC[key] || 'slate'); }

  window.TWUi = {
    tag: tag, tagClass: tagClass,
    toast: toast, haptic: haptic, openSheet: openSheet, closeSheet: closeSheet, draggableSheet: draggableSheet,
    swipeCard: swipeCard, resetCard: resetCard, swipeRows: swipeRows, syncTabbar: syncTabbar, reduceMotion: reduce
  };
})();
