// Giao diện: 3 chủ đề (Rừng thiêng, Bình minh, Cực quang) hoặc Cổ điển với Sáng / Tối / Tự động theo giờ trên điện thoại.
// Lưu theo từng thiết bị (localStorage), không cần tài khoản. Chạy sớm trong <head> để không bị nháy màu.
(function () {
  'use strict';
  var KEY = 'tw_theme', KEY_L = 'tw_theme_light', KEY_D = 'tw_theme_dark', KEY_S = 'tw_skin';
  // Mỗi chủ đề dựa trên nền sáng hoặc tối; màu riêng nằm trong themes.css (html[data-skin]).
  var SKINS = { 'rung-thieng': { base: 'dark', bar: '#091E1A' }, 'binh-minh': { base: 'light', bar: '#FAF7EE' }, 'cuc-quang': { base: 'dark', bar: '#10142B' } };
  function get(k, d) { try { return localStorage.getItem(k) || d; } catch (e) { return d; } }
  function set(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* trình duyệt chặn lưu: chỉ dùng cho lần này */ } }
  function mins(hhmm) {
    var m = /^(\d{1,2}):(\d{2})$/.exec(hhmm || '');
    return m ? (+m[1]) * 60 + (+m[2]) : null;
  }

  // Tự động: sáng trong khoảng [giờ sáng, giờ tối), còn lại là tối. Hỗ trợ cả khi giờ tối < giờ sáng.
  function autoTheme(now, light, dark) {
    var t = now.getHours() * 60 + now.getMinutes();
    var l = mins(light), d = mins(dark);
    if (l == null) l = 360;
    if (d == null) d = 1080;
    if (l === d) return 'light';
    var isLight = l < d ? (t >= l && t < d) : (t >= l || t < d);
    return isLight ? 'light' : 'dark';
  }
  function prefs() {
    var mode = get(KEY, 'auto');
    if (mode !== 'light' && mode !== 'dark') mode = 'auto';
    return { mode: mode, light: get(KEY_L, '06:00'), dark: get(KEY_D, '18:00') };
  }
  function skin() { var k = get(KEY_S, ''); return Object.prototype.hasOwnProperty.call(SKINS, k) ? k : ''; }
  function resolved() {
    var p = prefs(), k = skin();
    if (k) return SKINS[k].base;
    return p.mode === 'auto' ? autoTheme(new Date(), p.light, p.dark) : p.mode;
  }
  function apply(animate) {
    var root = document.documentElement, next = resolved(), k = skin(), was = root.getAttribute('data-skin') || '';
    if (root.getAttribute('data-theme') === next && was === k) return;
    if (animate) {
      root.classList.add('theme-anim');
      setTimeout(function () { root.classList.remove('theme-anim'); }, 400);
    }
    root.setAttribute('data-theme', next);
    if (k) root.setAttribute('data-skin', k); else root.removeAttribute('data-skin');
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', k ? SKINS[k].bar : next === 'dark' ? '#0B0B0C' : '#FAFAF7');
    if (was !== k) document.dispatchEvent(new Event('tw-skin'));
  }

  apply(false);
  // Chế độ Tự động: kiểm tra lại mỗi phút và khi quay lại ứng dụng.
  setInterval(function () { apply(true); }, 60000);
  document.addEventListener('visibilitychange', function () { if (!document.hidden) apply(true); });

  window.TWTheme = {
    prefs: prefs,
    skin: skin,
    setSkin: function (k) { set(KEY_S, k || ''); apply(true); },
    autoTheme: autoTheme,
    setMode: function (m) { set(KEY, m); apply(true); },
    setTimes: function (light, dark) {
      if (mins(light) != null) set(KEY_L, light);
      if (mins(dark) != null) set(KEY_D, dark);
      apply(true);
    },
    current: resolved
  };
})();
