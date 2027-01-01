(function () {
  'use strict';
  var cfg = window.TW_CONFIG;
  // Link trong email đưa về trang kèm #access_token=… (hợp lệ) hoặc #error_code=… (hết hạn, đã dùng).
  // App tự đọc và xoá ngay khỏi địa chỉ, không để thư viện làm: gặp link cũ (dấu trang, lịch sử, tab mở lại)
  // thư viện xoá luôn phiên đang lưu trên máy, nên người dùng phải gõ lại mật khẩu mỗi lần mở.
  var linkError = /[#&?]error_code=([^&]+)/.exec(location.hash + '&' + location.search);
  var link = null;
  if (/[#&]access_token=/.test(location.hash)) {
    var q = new URLSearchParams(location.hash.slice(1));
    link = { access_token: q.get('access_token'), refresh_token: q.get('refresh_token'), recovery: q.get('type') === 'recovery' };
  }
  if (link || linkError) history.replaceState(null, '', location.pathname);
  function claims(token) {
    try { return JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))); } catch (e) { return {}; }
  }
  // Link đã quá giờ thì bỏ qua, dùng phiên đang có.
  if (link && !(link.refresh_token && claims(link.access_token).exp * 1000 > Date.now())) link = null;

  var pending = ''; // email vừa đăng ký, đang chờ xác nhận
  // Nơi lưu phiên: localStorage, kèm một bản trong lúc trang đang mở. Trình duyệt có lúc xoá trắng localStorage giữa chừng
  // (gặp trên Safari iPhone): phiên mất mà trang vẫn như đang đăng nhập, mọi lần lưu đều bị máy chủ từ chối.
  // Dấu MARK luôn đi cùng phiên và không bị xoá khi đăng xuất: mất cả hai là trình duyệt xoá, thì ghi lại phiên;
  // chỉ mất phiên là đã đăng xuất (kể cả ở tab khác), thì bỏ luôn bản đang giữ.
  var MARK = 'tw_phien', held = {};
  var store = {
    getItem: function (k) {
      var v = null, mark = null;
      try { v = localStorage.getItem(k); mark = localStorage.getItem(MARK); } catch (e) { return held[k] || null; }
      if (v !== null) { held[k] = v; if (!mark) store.setItem(k, v); return v; }
      if (mark) delete held[k];
      if (!held[k]) return null;
      store.setItem(k, held[k]);
      return held[k];
    },
    setItem: function (k, v) {
      held[k] = v;
      try { localStorage.setItem(k, v); localStorage.setItem(MARK, '1'); } catch (e) { /* trình duyệt chặn lưu: dùng bản đang giữ */ }
    },
    removeItem: function (k) {
      delete held[k];
      try { localStorage.setItem(MARK, '1'); } catch (e) { /* bỏ qua */ }
      try { localStorage.removeItem(k); } catch (e) { /* bỏ qua */ }
    }
  };
  var db = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseKey, { auth: { detectSessionInUrl: false, storage: store } });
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
    if (text) el.scrollIntoView({ block: 'nearest' }); // điện thoại nhỏ: thông báo nằm dưới nút, phải kéo vào tầm nhìn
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
    if (m.indexOf('not authorized') >= 0 || m.indexOf('error sending') >= 0) return 'Chưa gửi được email tới địa chỉ này. Bạn thử lại sau ít phút nhé.';
    if (m.indexOf('database error saving new user') >= 0) return FULL;
    if (m.indexOf('row-level security') >= 0 || m.indexOf('jwt') >= 0) return 'Phiên đăng nhập đã hết nên chưa lưu được. Bạn đăng nhập lại rồi thử tiếp nhé.';
    if (m.indexOf('failed to fetch') >= 0 || m.indexOf('load failed') >= 0) return 'Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại.';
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
    $('auth-agree').hidden = mode !== 'signup';
    $('auth-resend').hidden = true;
    say('auth-msg', '');
  }
  function askResend(email) { pending = email; $('auth-resend').hidden = false; }
  $('auth-resend').onclick = async function () {
    var btn = this;
    btn.disabled = true;
    try {
      var r = await db.auth.resend({ type: 'signup', email: pending, options: { emailRedirectTo: location.origin } });
      if (r.error) throw r.error;
      say('auth-msg', 'Đã gửi lại email xác nhận tới ' + pending + '. Bạn xem cả mục Thư rác nhé.', true);
    } catch (err) { say('auth-msg', viError(err)); } finally { btn.disabled = false; }
  };

  $('tab-login').onclick = function () { setMode('login'); };
  $('tab-signup').onclick = function () { setMode('signup'); };
  $('forgot').onclick = function () { setMode(mode === 'forgot' ? 'login' : 'forgot'); };

  // Nút Đăng ký ở trang chủ tageswort.vn dẫn tới #dang-ky: mở sẵn thẻ Đăng ký.
  if (location.hash === '#dang-ky') { setMode('signup'); history.replaceState(null, '', location.pathname + location.search); }
  // Đợt đăng ký có giới hạn chỗ: đủ người thì khoá thẻ Đăng ký. Không hỏi được máy chủ thì để nguyên, máy chủ vẫn tự chặn.
  var FULL = 'Đợt đăng ký đầu tiên đã đủ người. Bạn để lại email ở tageswort.vn hoặc theo dõi facebook.com/tageswort.vn để nhận tin đợt sau.';
  var full = false;
  function lockSignup() { $('auth-submit').disabled = full && mode === 'signup'; if (full && mode === 'signup') say('auth-msg', FULL); }
  $('tab-login').addEventListener('click', lockSignup); $('tab-signup').addEventListener('click', lockSignup); $('forgot').addEventListener('click', lockSignup);
  db.rpc('signup_slots').then(function (r) { if (r && r.data && r.data.left === 0) { full = true; lockSignup(); } }, function () {});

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
        // Email đã có tài khoản: Supabase không báo lỗi và cũng không gửi thư, chỉ trả về danh sách identities trống.
        if (res.data.user && res.data.user.identities && !res.data.user.identities.length) throw new Error('already registered');
        if (!res.data.session) {
          say('auth-msg', 'Đã tạo tài khoản. Mở email ' + email + ' và bấm link xác nhận, sau đó quay lại đăng nhập. Chưa thấy thư thì xem mục Thư rác.', true);
          askResend(email);
        }
      } else {
        res = await db.auth.resetPasswordForEmail(email, { redirectTo: location.origin });
        if (res.error) throw res.error;
        say('auth-msg', 'Đã gửi link đặt lại mật khẩu tới ' + email + '.', true);
      }
    } catch (err) {
      say('auth-msg', viError(err));
      if (/email not confirmed/i.test(err && err.message || '')) askResend(email);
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
    recovering = false;
    var s = await db.auth.getSession();
    if (s.data.session) loadHome(s.data.session);
  };

  $('logout').onclick = async function () {
    // Chỉ đăng xuất trên máy này; mặc định của thư viện là đăng xuất mọi máy của người dùng.
    var r = await db.auth.signOut({ scope: 'local' });
    if (r.error) window.TWUi.toast('Chưa đăng xuất được. Kiểm tra mạng rồi thử lại.');
  };

  function loadHome(session) { window.TWApp.start(session); }

  function go(session) {
    if (session) return loadHome(session);
    window.TWFirst.close(); window.twShow('auth-view');
    if (linkError) {
      say('auth-msg', 'Link trong email đã hết hạn hoặc đã được dùng. Nếu bạn vừa xác nhận email, hãy thử đăng nhập.');
      linkError = null;
    }
  }

  // Trang tưởng còn đăng nhập mà phiên đã mất hẳn: mời đăng nhập lại. Trả về true nếu đúng là đã mất.
  window.twSignInAgain = async function (user, text) {
    var s = await db.auth.getSession();
    if (s.error || s.data.session) return false;
    go(null); setMode('login');
    $('email').value = user && user.email || '';
    say('auth-msg', text);
    setTimeout(function () { $('auth-msg').scrollIntoView({ block: 'end' }); }, 500); // màn trượt vào xong mới kéo lời nhắn vào tầm nhìn
    return true;
  };

  var recovering = false, entering = !!link;
  db.auth.onAuthStateChange(function (event, session) {
    // USER_UPDATED: vừa đổi mật khẩu hoặc lưu dấu đã xem huy hiệu, không phải đăng nhập mới.
    if (entering || recovering || event === 'USER_UPDATED') return;
    // Gọi ra ngoài callback để tránh khoá phiên của thư viện.
    setTimeout(function () { go(session); }, 0);
  });

  // Vào bằng link trong email còn hạn. Link hỏng thì phiên đang lưu vẫn còn nguyên.
  async function enter() {
    var saved = null;
    try {
      saved = (await db.auth.getSession()).data.session;
      var c = claims(link.access_token), old = saved ? claims(saved.access_token) : {};
      if (!saved || (old.session_id !== c.session_id && (link.recovery || old.sub !== c.sub))) {
        // Hỏi máy chủ bằng một phiên riêng, không lưu lại, trước khi thay phiên trên máy.
        var probe = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseKey,
          { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, storageKey: 'tw_link' } });
        var r = await probe.auth.getUser(link.access_token);
        if (r.error) throw r.error;
        r = await db.auth.setSession({ access_token: link.access_token, refresh_token: link.refresh_token });
        if (r.error) throw r.error;
        saved = r.data.session;
      }
      recovering = link.recovery;
    } catch (e) { linkError = linkError || true; }
    entering = false;
    if (recovering) window.twShow('reset-view'); else go(saved);
  }
  if (entering) enter();
})();
