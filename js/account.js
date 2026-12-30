// Xoá tài khoản (Cài đặt → Tài khoản). Thứ tự: hỏi lại mật khẩu → xoá ảnh đã đăng → xoá tài khoản cùng mọi dữ liệu
// (hàm delete_my_account, migration 0036) → dọn dữ liệu của người này trên máy → về màn đăng nhập.
(function () {
  'use strict';
  var A = window.TWApp, $ = function (id) { return document.getElementById(id); };
  var BUCKETS = ['avatars', 'community', 'word-photos'], PAGE = 100;
  // Bản nháp và bộ lọc không ghi theo tài khoản, chỉ nằm trên máy.
  var SHARED = ['tw_prep_draft', 'tw_live_session', 'tw_lesen_lib', 'tw_lesen_draft', 'tw_sp_pref', 'tw_verb_filter'];

  async function removeFiles(c, uid) {
    for (var i = 0; i < BUCKETS.length; i++) {
      var box = c.storage.from(BUCKETS[i]);
      for (;;) {
        var r = await box.list(uid, { limit: PAGE });
        if (r.error) throw r.error;
        if (!r.data.length) break;
        var d = await box.remove(r.data.map(function (f) { return uid + '/' + f.name; }));
        if (d.error) throw d.error;
        if (!d.data.length) throw new Error('Chưa xoá được ảnh đã đăng. Tài khoản vẫn còn, bạn thử lại sau.');
      }
    }
  }
  function cleanDevice(uid) {
    try {
      Object.keys(localStorage).forEach(function (k) {
        if (SHARED.indexOf(k) >= 0 || (k.indexOf('tw_') === 0 && k.indexOf(uid) >= 0)) localStorage.removeItem(k);
      });
      if (window.indexedDB) indexedDB.deleteDatabase('tw_sprechen');
    } catch (e) { /* trình duyệt chặn: dữ liệu trên máy chủ vẫn đã xoá */ }
  }

  $('del-box').addEventListener('toggle', function () {
    var own = A.isOwner();
    $('del-form').hidden = own; $('del-owner').hidden = !own;
  });
  $('del-form').onsubmit = async function (e) {
    e.preventDefault();
    var pw = $('del-pw').value, user = A.session().user, btn = $('del-btn');
    if (!pw) return A.say('del-msg', 'Nhập mật khẩu của bạn.');
    if ($('del-confirm').value.trim().toUpperCase() !== 'XOA TAI KHOAN') return A.say('del-msg', 'Gõ đúng chữ XOA TAI KHOAN để xác nhận.');
    btn.disabled = true;
    A.say('del-msg', 'Đang xoá…', true);
    try {
      // Phiên riêng, không lưu lại: kiểm tra mật khẩu mà không làm app tải lại Trang chủ.
      var c = window.supabase.createClient(window.TW_CONFIG.supabaseUrl, window.TW_CONFIG.supabaseKey,
        { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, storageKey: 'tw_del' } });
      var r = await c.auth.signInWithPassword({ email: user.email, password: pw });
      if (r.error) throw /invalid login/i.test(r.error.message || '') ? new Error('Mật khẩu chưa đúng.') : r.error;
      if (r.data.user.id !== user.id) throw new Error('Phiên đăng nhập đã đổi. Tải lại trang rồi thử lại.');
      await removeFiles(c, user.id);
      r = await c.rpc('delete_my_account');
      if (r.error) throw r.error;
      cleanDevice(user.id);
      $('del-form').reset(); A.say('del-msg', ''); $('del-box').open = false;
      await A.db().auth.signOut({ scope: 'local' });
      A.say('auth-msg', 'Đã xoá tài khoản và toàn bộ dữ liệu của bạn. Cảm ơn bạn đã học cùng Tageswort.', true);
    } catch (x) {
      A.say('del-msg', x && x.message && !x.code && !x.status ? x.message : A.err(x));
    } finally { btn.disabled = false; }
  };
})();
