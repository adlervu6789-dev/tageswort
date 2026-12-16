// Đổi bản ghi âm (WebM/Ogg/MP4 do trình duyệt ghi) sang MP3 ngay trên máy, không cần server.
// MP3 mở được trên iPhone, gửi được qua Zalo, AirDrop và cho AI (Gemini, ChatGPT).
// Dùng thư viện LAME (lamejs, LGPL, https://lame.sourceforge.net, https://github.com/zhuker/lamejs),
// để nguyên trong js/vendor/lame.min.js và chỉ tải khi cần.
(function () {
  'use strict';
  var RATE = 44100, KBPS = 64, BLOCK = 1152;
  var libP = null;

  function loadLib() {
    if (window.lamejs) return Promise.resolve(window.lamejs);
    if (libP) return libP;
    libP = new Promise(function (ok, fail) {
      var s = document.createElement('script');
      s.src = 'js/vendor/lame.min.js';
      s.onload = function () { window.lamejs ? ok(window.lamejs) : fail(new Error('lamejs')); };
      s.onerror = function () { libP = null; fail(new Error('lamejs')); };
      document.head.appendChild(s);
    });
    return libP;
  }

  function decode(buf) {
    var AC = window.AudioContext || window.webkitAudioContext;
    var ctx = new AC();
    return new Promise(function (ok, fail) {
      // Safari cũ chỉ hỗ trợ dạng callback
      var p = ctx.decodeAudioData(buf, ok, fail);
      if (p && p.then) p.then(ok, fail);
    }).finally(function () { try { ctx.close(); } catch (e) {} });
  }

  // Trộn về 1 kênh và đổi tần số mẫu về 44,1 kHz (đủ rõ cho giọng nói, file nhẹ)
  function toMono(audio) {
    var OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    var len = Math.max(1, Math.ceil(audio.duration * RATE));
    var off = new OAC(1, len, RATE);
    var src = off.createBufferSource();
    src.buffer = audio; src.connect(off.destination); src.start(0);
    return new Promise(function (ok, fail) {
      off.oncomplete = function (e) { ok(e.renderedBuffer.getChannelData(0)); };
      var p = off.startRendering();
      if (p && p.then) p.then(function (b) { ok(b.getChannelData(0)); }, fail);
    });
  }

  function encode(lame, f32) {
    var enc = new lame.Mp3Encoder(1, RATE, KBPS);
    var pcm = new Int16Array(f32.length);
    for (var i = 0; i < f32.length; i++) {
      var v = Math.max(-1, Math.min(1, f32[i]));
      pcm[i] = v < 0 ? v * 0x8000 : v * 0x7fff;
    }
    var out = [];
    for (var j = 0; j < pcm.length; j += BLOCK) {
      var b = enc.encodeBuffer(pcm.subarray(j, j + BLOCK));
      if (b.length) out.push(new Uint8Array(b));
    }
    var end = enc.flush();
    if (end.length) out.push(new Uint8Array(end));
    return new Blob(out, { type: 'audio/mpeg' });
  }

  async function fromBlob(blob) {
    if (/mpeg|mp3/.test(blob.type || '')) return blob;
    var lame = await loadLib();
    var audio = await decode(await blob.arrayBuffer());
    var mono = await toMono(audio);
    return encode(lame, mono);
  }

  window.TWMp3 = { fromBlob: fromBlob };
})();
