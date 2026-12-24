// Chuyển động của giao diện Liquid Glass (đi cùng glass.css):
// hướng chuyển màn, ống kính trượt ở thanh tab và nút phân đoạn, ánh sáng theo ngón tay, khúc xạ ở mép thanh tab.
// Chỉ thêm hiệu ứng: thiếu file này app vẫn chạy bình thường.
(function () {
  'use strict';
  var calm = window.matchMedia('(prefers-reduced-motion: reduce)');
  var clear = window.matchMedia('(prefers-reduced-transparency: reduce)');
  var EASE = 'cubic-bezier(.22, 1, .36, 1)';
  var $ = function (id) { return document.getElementById(id); };

  // ---------- Hướng chuyển màn ----------
  // Nhớ đường đi: mở màn mới là đi tới, về màn đã qua là quay lại, bấm thanh tab là đổi tab.
  var ROOTS = ['home-view', 'notes-view', 'community-view', 'guide-view', 'settings-view'];
  var path = [], byTab = false, dir = 'tab', homeY = 0, endT = null, filled = new WeakSet(), entered = null, acted = true;

  function leave(id) { if (id === 'home-view') homeY = window.scrollY; }
  function enter(el) {
    var id = el.id, at = path.indexOf(id);
    if (byTab || !path.length || (ROOTS.indexOf(id) >= 0 && ROOTS.indexOf(path[path.length - 1]) >= 0)) { dir = 'tab'; path = [id]; }
    else if (at >= 0) { dir = 'back'; path = path.slice(0, at + 1); }
    else { dir = 'fwd'; path.push(id); }
    byTab = false; entered = el; filled = new WeakSet(); acted = false;
    clearTimeout(endT);
    document.querySelectorAll('#main > section.view-in').forEach(done);
    if (calm.matches) return;
    void el.offsetWidth;
    el.setAttribute('data-dir', dir);
    el.classList.add('view-in');
    endT = setTimeout(function () { done(el); }, 750);
  }
  function done(el) { el.classList.remove('view-in'); el.removeAttribute('data-dir'); }
  // Quay lại Trang chủ: đứng đúng chỗ vừa rời đi.
  function scrollFor(id) { return id === 'home-view' && dir === 'back' ? homeY : 0; }

  document.addEventListener('click', function (e) {
    var t = e.target.closest('#tabbar [data-tab]');
    if (!t) return;
    byTab = !t.classList.contains('on') || path.length > 1;
    if (!byTab) window.scrollTo({ top: 0, behavior: calm.matches ? 'auto' : 'smooth' });
  }, true);
  ['pointerdown', 'keydown'].forEach(function (ev) { document.addEventListener(ev, function () { acted = true; }, true); });

  // Nội dung tải xong sau khi mở màn thì hiện lên lần lượt, một lần duy nhất.
  function reveal(box) {
    if (acted || calm.matches || !entered || !entered.contains(box) || box.parentElement !== entered || filled.has(box) || box.offsetHeight < 90) return;
    filled.add(box);
    Array.prototype.slice.call(box.children, 0, 9).forEach(function (c, i) {
      if (c.animate) c.animate([{ opacity: 0, transform: 'translateY(16px)' }, { opacity: 1, transform: 'none' }], { duration: 460, delay: i * 40, easing: EASE, fill: 'backwards' });
    });
  }

  // ---------- Ống kính trượt ----------
  var SEG = '.segc, .tabs, .timer-pick, .tabbar-in';
  var last = {}; // vị trí gần nhất theo từng cụm nút, để cụm vừa vẽ lại vẫn trượt tiếp từ chỗ cũ
  function keyOf(box) { var s = box.closest('section'); return (s ? s.id : '') + '|' + (box.id || box.getAttribute('aria-label') || box.className); }
  function lens(box, slide) {
    var on = null, i;
    for (i = 0; i < box.children.length; i++) if (box.children[i].tagName === 'BUTTON' && box.children[i].classList.contains('on')) { on = box.children[i]; break; }
    if (!on || !on.offsetWidth) { if (!on) box.removeAttribute('data-lens'); return; }
    var k = keyOf(box), to = { x: on.offsetLeft, y: on.offsetTop, w: on.offsetWidth, h: on.offsetHeight }, old = last[k];
    if (box.hasAttribute('data-lens') && old && old.x === to.x && old.y === to.y && old.w === to.w && old.h === to.h) return;
    var now = null;
    if (slide && old && !calm.matches && old.y === to.y) {
      now = { x: old.x, w: old.w };
      if (box.hasAttribute('data-lens') && window.DOMMatrixReadOnly) { // đang trượt dở thì đi tiếp từ đúng chỗ đang thấy
        try { now.x = new DOMMatrixReadOnly(getComputedStyle(box, '::before').transform).m41; } catch (e) { /* dùng vị trí cũ */ }
      }
    }
    box.style.setProperty('--lx', to.x + 'px'); box.style.setProperty('--ly', to.y + 'px');
    box.style.setProperty('--lw', to.w + 'px'); box.style.setProperty('--lh', to.h + 'px');
    box.setAttribute('data-lens', '');
    last[k] = to;
    if (now && box.animate && Math.abs(now.x - to.x) > 1) {
      var far = Math.min(1.22, 1 + Math.abs(to.x - now.x) / 900), at = function (x, sx, sy) { return 'translate(' + x + 'px, ' + to.y + 'px) scale(' + sx + ', ' + sy + ')'; };
      box.animate([{ transform: at(now.x, 1, 1), width: now.w + 'px' },
        { transform: at(now.x + (to.x - now.x) * .72, far, .93), offset: .38 },
        { transform: at(to.x + (to.x > now.x ? 3 : -3), 1, 1.02), offset: .72 },
        { transform: at(to.x, 1, 1), width: to.w + 'px' }], { duration: 460, easing: 'cubic-bezier(.3, .7, .3, 1)', pseudoElement: '::before' });
    }
  }
  var sized = window.ResizeObserver ? new ResizeObserver(function (list) { list.forEach(function (r) { lens(r.target, false); }); }) : null;
  function adopt(box) { lens(box, true); if (sized) sized.observe(box); }

  // ---------- Khúc xạ ở mép thanh tab (chỉ trình duyệt nhân Chromium vẽ được, máy khác dùng kính mờ) ----------
  var NS = 'http://www.w3.org/2000/svg', size = '';
  function canRefract() {
    return !!window.chrome && /Chrome\//.test(navigator.userAgent) && window.CSS && CSS.supports('backdrop-filter', 'url(#a)') &&
      !clear.matches && !(navigator.deviceMemory && navigator.deviceMemory < 4);
  }
  function bendMap(w, h, r, edge) {
    var c = document.createElement('canvas'); c.width = w; c.height = h;
    var g = c.getContext('2d'), im = g.createImageData(w, h), d = im.data;
    for (var y = 0; y < h; y++) for (var x = 0; x < w; x++) {
      var px = x + .5 - w / 2, py = y + .5 - h / 2, qx = Math.abs(px) - (w / 2 - r), qy = Math.abs(py) - (h / 2 - r), nx = 0, ny = 0, inside;
      if (qx > 0 && qy > 0) { var l = Math.sqrt(qx * qx + qy * qy) || 1; inside = r - l; nx = qx / l; ny = qy / l; }
      else if (qx > qy) { inside = r - qx; nx = 1; }
      else { inside = r - qy; ny = 1; }
      var t = Math.max(0, Math.min(1, 1 - inside / edge)), m = inside < 0 ? 0 : 1 - Math.sqrt(1 - t * t), i = (y * w + x) * 4;
      d[i] = 128 - 127 * nx * (px < 0 ? -1 : 1) * m; d[i + 1] = 128 - 127 * ny * (py < 0 ? -1 : 1) * m; d[i + 2] = 128; d[i + 3] = 255;
    }
    g.putImageData(im, 0, 0);
    return c.toDataURL();
  }
  function refract() {
    var bar = $('tabbar'), w = bar.offsetWidth, h = bar.offsetHeight;
    if (!w || !h || size === w + 'x' + h) return;
    if (!canRefract()) { bar.classList.remove('refract'); return; }
    size = w + 'x' + h;
    var svg = $('lg-svg');
    if (!svg) {
      svg = document.createElementNS(NS, 'svg'); svg.id = 'lg-svg'; svg.setAttribute('width', 0); svg.setAttribute('height', 0);
      svg.setAttribute('aria-hidden', 'true'); svg.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden'; document.body.appendChild(svg);
    }
    svg.innerHTML = '<filter id="lg-refract" x="0" y="0" width="' + w + '" height="' + h + '" filterUnits="userSpaceOnUse" primitiveUnits="userSpaceOnUse" color-interpolation-filters="sRGB">' +
      '<feImage href="' + bendMap(w, h, Math.min(34, h / 2), 26) + '" x="0" y="0" width="' + w + '" height="' + h + '" preserveAspectRatio="none" result="m"/>' +
      '<feGaussianBlur in="SourceGraphic" stdDeviation="5" result="b"/>' +
      '<feDisplacementMap in="b" in2="m" scale="70" xChannelSelector="R" yChannelSelector="G"/></filter>';
    bar.classList.add('refract');
  }

  // ---------- Ánh sáng theo ngón tay ----------
  var spot = null, queued = false;
  function light(e) {
    var t = e.target.closest && e.target.closest('.mtile');
    if (!t) return;
    spot = { t: t, x: e.clientX, y: e.clientY };
    if (queued) return;
    queued = true;
    requestAnimationFrame(function () {
      queued = false;
      var r = spot.t.getBoundingClientRect();
      spot.t.style.setProperty('--mx', (spot.x - r.left) + 'px'); spot.t.style.setProperty('--my', (spot.y - r.top) + 'px');
    });
  }
  document.addEventListener('pointermove', light, { passive: true });
  document.addEventListener('pointerdown', light, { passive: true });

  // ---------- Số ở đầu Trang chủ đếm lên (chỉ lần đầu mở app) ----------
  function countUp(el) {
    new MutationObserver(function (m, ob) {
      var s = el.textContent, p = /^(\d{1,6})(%?)$/.exec(s);
      if (!p) return;
      ob.disconnect();
      if (calm.matches || +p[1] < 5) return;
      var end = +p[1], t0 = performance.now(), shown = null;
      requestAnimationFrame(function step(t) {
        if (shown !== null && el.textContent !== shown) return; // app vừa ghi số mới: giữ số của app
        var k = Math.min(1, (t - t0) / 700);
        shown = k < 1 ? Math.max(0, Math.round(end * (1 - Math.pow(1 - k, 3)))) + p[2] : s;
        el.textContent = shown;
        if (k < 1) requestAnimationFrame(step);
      });
    }).observe(el, { childList: true, characterData: true, subtree: true });
  }

  // ---------- Bật ----------
  function start() {
    document.querySelectorAll(SEG).forEach(adopt);
    new MutationObserver(function (list) {
      var boxes = new Set(), fills = new Set();
      list.forEach(function (m) {
        if (m.type === 'attributes') { var p = m.target.parentElement; if (p && p.matches(SEG)) boxes.add(p); return; }
        if (m.target.matches && m.target.matches(SEG)) boxes.add(m.target);
        m.addedNodes.forEach(function (n) {
          if (n.nodeType !== 1) return;
          if (n.matches(SEG)) boxes.add(n);
          if (n.firstElementChild) n.querySelectorAll(SEG).forEach(function (b) { boxes.add(b); });
        });
        if (!acted && m.addedNodes.length && m.target.parentElement === entered) fills.add(m.target);
      });
      boxes.forEach(adopt); fills.forEach(reveal);
    }).observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['class'] });
    if (window.ResizeObserver) new ResizeObserver(refract).observe($('tabbar'));
    ['stat-words', 'stat-due', 'stat-rate'].forEach(function (id) { if ($(id)) countUp($(id)); });
  }

  window.TWMotion = { enter: enter, leave: leave, scrollFor: scrollFor };
  start();
})();
