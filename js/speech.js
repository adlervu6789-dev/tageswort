// Đọc tiếng Đức bằng giọng có sẵn của trình duyệt (miễn phí). Dựa trên bản TagesWort v1.6.
(function () {
  'use strict';
  var voice = null;
  function pick() {
    if (!('speechSynthesis' in window)) return;
    var vs = window.speechSynthesis.getVoices() || [];
    voice = vs.find(function (v) { return v.lang === 'de-DE' && /Google|Anna|Microsoft/.test(v.name); }) ||
            vs.find(function (v) { return v.lang && v.lang.toLowerCase().indexOf('de') === 0; }) || null;
  }
  if ('speechSynthesis' in window) {
    pick();
    window.speechSynthesis.onvoiceschanged = pick;
  }
  window.twSpeak = function (text, slow) {
    if (!('speechSynthesis' in window)) return false;
    // Bỏ dấu | của động từ tách và phần số nhiều sau dấu phẩy khi đọc từ.
    var t = String(text || '').replace(/\|/g, '').replace(/\s+/g, ' ').trim();
    if (!t) return false;
    window.speechSynthesis.cancel();
    var u = new SpeechSynthesisUtterance(t);
    u.lang = 'de-DE';
    if (voice) u.voice = voice;
    u.rate = slow ? 0.85 : 0.95;
    window.__twUtter = u; // giữ tham chiếu để Chrome không huỷ giữa chừng
    window.speechSynthesis.speak(u);
    return true;
  };
})();
