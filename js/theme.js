// Ba chủ đề của bộ nhận diện 1.0: Rừng thiêng (mặc định), Bình minh, Cực quang; hoặc Tự động (ngày Bình minh, tối Rừng thiêng).
// Lưu theo từng thiết bị (localStorage), không cần tài khoản. Chạy sớm trong <head> để không bị nháy màu.
(function () {
  'use strict';
  var KEY = 'tw_theme', KEY_L = 'tw_theme_light', KEY_D = 'tw_theme_dark', KEY_S = 'tw_skin';
  // Mỗi chủ đề dựa trên nền sáng hoặc tối; màu riêng nằm trong themes.css (html[data-skin]).
  var SKINS = { 'rung-thieng': { base: 'dark', bar: '#0B1F1C' }, 'binh-minh': { base: 'light', bar: '#FAF7EE' }, 'cuc-quang': { base: 'dark', bar: '#111631' } };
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
  function prefs() { return { light: get(KEY_L, '06:00'), dark: get(KEY_D, '18:00') }; }
  function known(k) { return k === 'auto' || Object.prototype.hasOwnProperty.call(SKINS, k); }
  // Lựa chọn của người dùng. Chưa chọn: ai từng để nền Sáng thì dùng Bình minh, còn lại Rừng thiêng.
  function choice() { var k = get(KEY_S, ''); return known(k) ? k : get(KEY, '') === 'light' ? 'binh-minh' : 'rung-thieng'; }
  function skin() {
    var k = choice(), p = prefs();
    return k !== 'auto' ? k : autoTheme(new Date(), p.light, p.dark) === 'light' ? 'binh-minh' : 'rung-thieng';
  }
  function resolved() { return SKINS[skin()].base; }
  function apply(animate) {
    var root = document.documentElement, k = skin(), was = root.getAttribute('data-skin') || '';
    if (was === k) return;
    if (animate) {
      root.classList.add('theme-anim');
      setTimeout(function () { root.classList.remove('theme-anim'); }, 400);
    }
    root.setAttribute('data-theme', SKINS[k].base);
    root.setAttribute('data-skin', k);
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', SKINS[k].bar);
    document.dispatchEvent(new Event('tw-skin'));
  }

  apply(false);
  // Chế độ Tự động: kiểm tra lại mỗi phút và khi quay lại ứng dụng.
  setInterval(function () { apply(true); }, 60000);
  document.addEventListener('visibilitychange', function () { if (!document.hidden) apply(true); });

  window.TWTheme = {
    prefs: prefs,
    skin: skin,
    choice: choice,
    setSkin: function (k) { set(KEY_S, k); apply(true); },
    autoTheme: autoTheme,
    setTimes: function (light, dark) {
      if (mins(light) != null) set(KEY_L, light);
      if (mins(dark) != null) set(KEY_D, dark);
      apply(true);
    },
    current: resolved
  };
})();
