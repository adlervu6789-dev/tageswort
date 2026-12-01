// Đo thời gian học thật, dùng chung cho Phiên học và Ôn tập (giống cách Động từ đang đo):
// chỉ tính khi trang đang mở trên màn hình VÀ có thao tác (chạm, gõ, cuộn) trong 2 phút gần nhất.
(function (root) {
  'use strict';
  var IDLE_MS = 120000;
  var last = Date.now();
  function touch() { last = Date.now(); }
  if (typeof document !== 'undefined') {
    ['pointerdown', 'keydown', 'scroll', 'touchstart', 'wheel', 'input'].forEach(function (ev) {
      document.addEventListener(ev, touch, { passive: true, capture: true });
    });
    document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible') touch(); });
  }
  function isActive(now) {
    if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return false;
    return (now || Date.now()) - last <= IDLE_MS;
  }
  var api = { isActive: isActive, touch: touch, IDLE_MS: IDLE_MS };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.TWActive = api;
})(typeof window !== 'undefined' ? window : globalThis);
