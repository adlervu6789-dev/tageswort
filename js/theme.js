// Giao diện Sáng / Tối / Tự động theo giờ trên điện thoại.
// Lưu theo từng thiết bị (localStorage), không cần tài khoản. Chạy sớm trong <head> để không bị nháy màu.
(function () {
  'use strict';
  var KEY = 'tw_theme', KEY_L = 'tw_theme_light', KEY_D = 'tw_theme_dark';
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
  function resolved() {
    var p = prefs();
    return p.mode === 'auto' ? autoTheme(new Date(), p.light, p.dark) : p.mode;
  }
  function apply(animate) {
    var root = document.documentElement, next = resolved();
    if (root.getAttribute('data-theme') === next) return;
    if (animate) {
      root.classList.add('theme-anim');
      setTimeout(function () { root.classList.remove('theme-anim'); }, 400);
    }
    root.setAttribute('data-theme', next);
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', next === 'dark' ? '#0B0B0C' : '#FAFAF7');
  }

  apply(false);
  // Chế độ Tự động: kiểm tra lại mỗi phút và khi quay lại ứng dụng.
  setInterval(function () { apply(true); }, 60000);
  document.addEventListener('visibilitychange', function () { if (!document.hidden) apply(true); });

  window.TWTheme = {
    prefs: prefs,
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
