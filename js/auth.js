(function () {
  'use strict';
  var cfg = window.TW_CONFIG;
  var db = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseKey);
  window.twDb = db; // dùng lại ở các bước sau

  var $ = function (id) { return document.getElementById(id); };
  var mode = 'login'; // 'login' | 'signup' | 'forgot'

  function show(id) {
    ['auth-view', 'reset-view', 'home-view', 'settings-view', 'prep-view', 'learn-view', 'summary-view', 'errors-view', 'review-view', 'rv-summary-view', 'bank-view', 'word-view', 'verbs-view', 'verb-view', 'vrv-view', 'vrv-summary-view', 'loading'].forEach(function (v) {
      $(v).classList.toggle('hidden', v !== id);
    });
  }
  var NO_SEARCH = ['auth-view', 'reset-view', 'loading', 'settings-view', 'bank-view', 'review-view', 'rv-summary-view',
                   'summary-view', 'vrv-view', 'vrv-summary-view'];
  window.twShow = function (id) {
    var was = document.querySelector('#main > section:not(.hidden)');
    show(id);
    // Kính lúp ở đầu trang: chỉ hiện khi đã đăng nhập (ẩn khi học Siêu tập trung, xem learn.js).
    document.getElementById('hdr-search').hidden = NO_SEARCH.indexOf(id) >= 0;
    if (window.TWUi) window.TWUi.syncTabbar(id);
    // Hiện mục mới bằng chuyển động nhẹ (không áp dụng khi bật Giảm chuyển động).
    var el = $(id);
    if (el && el.tagName === 'SECTION' && (!was || was.id !== id) && !(window.TWUi && window.TWUi.reduceMotion)) {
      el.classList.remove('view-in'); void el.offsetWidth; el.classList.add('view-in');
    }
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
