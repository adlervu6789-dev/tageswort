// Chạy trước khi vẽ trang: chọn giao diện theo máy (hoặc theo lựa chọn đã lưu) và ảnh đúng giao diện.
(function () {
  'use strict';
  var root = document.documentElement, TROI = { 'binh-minh': '#F3CFB4', 'rung-thieng': '#0A3531', 'cuc-quang': '#2C2D6B' };
  var pref = 'auto', dark = window.matchMedia ? matchMedia('(prefers-color-scheme: dark)') : null;
  try { var s = localStorage.getItem('tageswort-skin'); if (TROI[s]) pref = s; } catch (e) {}
  function skin() { return pref !== 'auto' ? pref : dark && dark.matches ? 'rung-thieng' : 'binh-minh'; }
  function set(img, src) { if (img && img.getAttribute('src') !== src) img.setAttribute('src', src); }
  window.twMo = function () {
    var img = document.getElementById('mo-anh'); if (!img) return;
    var p = 'tai-san/tranh/lu-khach-' + skin(), hep = matchMedia('(max-width:900px)').matches;
    var rong = Math.max(innerWidth, Math.max(innerHeight, 800) * 1.6) * Math.min(devicePixelRatio || 1, 2);
    set(img, p + (hep ? '-dt' : rong > 1700 ? '' : '-1600') + '.webp');
  };
  window.twCay = function () { set(document.getElementById('cay-anh'), 'tai-san/tranh/yggdrasil-' + skin() + (matchMedia('(max-width:1140px)').matches ? '-dt' : '') + '.webp'); };
  function apply() {
    var k = skin(); root.setAttribute('data-skin', k);
    var m = document.querySelector('meta[name=theme-color]'); if (m) m.setAttribute('content', TROI[k]);
    document.querySelectorAll('img[data-skin-src]').forEach(function (i) { set(i, i.getAttribute('data-skin-src').replace('{skin}', k)); });
    twMo(); twCay();
  }
  window.twMau = { get: function () { return pref; }, set: function (v) { pref = v; try { localStorage.setItem('tageswort-skin', v); } catch (e) {} apply(); } };
  root.className += ' js'; apply();
  document.addEventListener('DOMContentLoaded', apply);
  if (dark && dark.addEventListener) dark.addEventListener('change', function () { if (pref === 'auto') apply(); });
  var t; addEventListener('resize', function () { clearTimeout(t); t = setTimeout(function () { twMo(); twCay(); }, 200); });
})();
