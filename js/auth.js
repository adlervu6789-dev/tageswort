(function () {
  'use strict';
  var cfg = window.TW_CONFIG;
  var db = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseKey);
  window.twDb = db; // dùng lại ở các bước sau

  var $ = function (id) { return document.getElementById(id); };
  var mode = 'login'; // 'login' | 'signup' | 'forgot'

  function show(id) {
    // Mọi màn hình là <section> trong #main (màn mới tự được tính), cộng màn chờ tải.
    var ids = ['loading'];
    document.querySelectorAll('#main > section[id]').forEach(function (s) { ids.push(s.id); });
    ['auth-view', 'reset-view'].forEach(function (v) { if (ids.indexOf(v) < 0) ids.push(v); });
    ids.forEach(function (v) { var el = $(v); if (el) el.classList.toggle('hidden', v !== id); });
    document.body.setAttribute('data-view', id); // CSS chọn theo màn đang mở; không dùng :has() vì Safari cũ chưa có
  }
  // Tra cứu mở được ở mọi màn hình sau khi đăng nhập (kể cả lúc đang học, đang ôn tập).
  var NO_SEARCH = ['auth-view', 'reset-view', 'loading'];
  window.twShow = function (id) {
    var was = document.querySelector('#main > section:not(.hidden)');
    if (was && window.TWMotion) window.TWMotion.leave(was.id);
    show(id);
    // Kính lúp ở đầu trang: hiện ở mọi màn hình khi đã đăng nhập.
    document.getElementById('hdr-search').hidden = NO_SEARCH.indexOf(id) >= 0;
    if (window.TWUi) window.TWUi.syncTabbar(id);
    // Hiện mục mới: đi tới, quay lại hay đổi tab có hướng chuyển động riêng (js/motion.js, tự tắt khi bật Giảm chuyển động).
    var el = $(id);
    if (el && el.tagName === 'SECTION' && (!was || was.id !== id) && window.TWMotion) window.TWMotion.enter(el);
  };
  function say(boxId, text, ok) {
    var el = $(boxId);
    el.textContent = text || '';
    el.className = 'msg' + (text ? (ok ? ' ok' : ' err') : '');
  }

  // Dịch các lỗi hay gặp của Supabase sang tiếng Việt.
  window.twError = function (err) { return viError(err); };
  function viError(err) {
    var m = (err && err.message || '').toLowerCase();
    if (m.indexOf('invalid login credentials') >= 0) return 'Sai email hoặc mật khẩu.';
    if (m.indexOf('email not confirmed') >= 0) return 'Email chưa được xác nhận. Bạn mở hộp thư và bấm link xác nhận trước.';
    if (m.indexOf('already registered') >= 0) return 'Email này đã có tài khoản. Hãy chuyển sang Đăng nhập.';
    if (m.indexOf('password should be') >= 0 || m.indexOf('at least') >= 0) return 'Mật khẩu cần ít nhất 8 ký tự.';
    if (m.indexOf('rate limit') >= 0 || m.indexOf('security purposes') >= 0) return 'Gửi quá nhiều lần. Chờ vài phút rồi thử lại.';
    if (m.indexOf('failed to fetch') >= 0) return 'Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại.';
    return 'Có lỗi: ' + (err && err.message || 'không rõ');
  }

  function setMode(next) {
    mode = next;
    $('tab-login').classList.toggle('on', mode === 'login');
    $('tab-signup').classList.toggle('on', mode === 'signup');
    $('pw-wrap').classList.toggle('hidden', mode === 'forgot');
    $('password').autocomplete = mode === 'signup' ? 'new-password' : 'current-password';
    $('auth-submit').textContent = mode === 'login' ? 'Đăng nhập' : mode === 'signup' ? 'Tạo tài khoản' : 'Gửi link đặt lại mật khẩu';
    $('forgot').textContent = mode === 'forgot' ? 'Quay lại đăng nhập' : 'Quên mật khẩu?';
    say('auth-msg', '');
  }

  $('tab-login').onclick = function () { setMode('login'); };
  $('tab-signup').onclick = function () { setMode('signup'); };
  $('forgot').onclick = function () { setMode(mode === 'forgot' ? 'login' : 'forgot'); };

  $('auth-form').onsubmit = async function (e) {
    e.preventDefault();
    var email = $('email').value.trim();
    var password = $('password').value;
    if (!/^\S+@\S+\.\S+$/.test(email)) return say('auth-msg', 'Email chưa đúng định dạng.');
    if (mode !== 'forgot' && password.length < 8) return say('auth-msg', 'Mật khẩu cần ít nhất 8 ký tự.');

    var btn = $('auth-submit');
    btn.disabled = true;
    try {
      var res;
      if (mode === 'login') {
        res = await db.auth.signInWithPassword({ email: email, password: password });
        if (res.error) throw res.error;
      } else if (mode === 'signup') {
        res = await db.auth.signUp({ email: email, password: password,
          options: { emailRedirectTo: location.origin } });
        if (res.error) throw res.error;
        if (!res.data.session) {
          say('auth-msg', 'Đã tạo tài khoản. Mở email ' + email + ' và bấm link xác nhận, sau đó quay lại đăng nhập.', true);
        }
      } else {
        res = await db.auth.resetPasswordForEmail(email, { redirectTo: location.origin });
        if (res.error) throw res.error;
        say('auth-msg', 'Đã gửi link đặt lại mật khẩu tới ' + email + '.', true);
      }
    } catch (err) {
      say('auth-msg', viError(err));
    } finally {
      btn.disabled = false;
    }
  };

  $('reset-form').onsubmit = async function (e) {
    e.preventDefault();
    var pw = $('new-password').value;
    if (pw.length < 8) return say('reset-msg', 'Mật khẩu cần ít nhất 8 ký tự.');
    var res = await db.auth.updateUser({ password: pw });
    if (res.error) return say('reset-msg', viError(res.error));
    say('reset-msg', 'Đã đổi mật khẩu.', true);
    var s = await db.auth.getSession();
    if (s.data.session) loadHome(s.data.session);
  };

  $('logout').onclick = async function () {
    await db.auth.signOut();
  };

  function loadHome(session) { window.TWApp.start(session); }

  var recovering = false;
  db.auth.onAuthStateChange(function (event, session) {
    if (event === 'PASSWORD_RECOVERY') { recovering = true; window.twShow('reset-view'); return; }
    if (recovering) return;
    // Gọi ra ngoài callback để tránh khoá phiên của thư viện.
    setTimeout(function () {
      if (session) loadHome(session); else { window.twShow('auth-view'); }
    }, 0);
  });
})();
