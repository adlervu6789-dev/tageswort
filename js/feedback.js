// Góp ý: người dùng gửi lỗi/ý tưởng. Chỉ người gửi và chủ app (quản trị) đọc được.
// Hai nguồn chung một danh sách: bảng feedback (form ở màn này, từ đóng góp cho kho) và bảng gop_y (bong bóng, js/gop-y.js, có thể kèm ảnh và gửi khi chưa đăng nhập).
(function () {
  'use strict';
  var A = window.TWApp;
  var $ = function (id) { return document.getElementById(id); };
  var KIND = { loi: 'Báo lỗi', y_tuong: 'Ý tưởng', khac: 'Khác' };
  var KIND_C = { loi: 'red', y_tuong: 'c-blue', khac: 'c-slate' };
  var STATUS = { moi: 'Đã gửi', da_xem: 'Đã xem', xong: 'Đã xử lý' };
  var STATUS_C = { moi: 'c-slate', da_xem: 'gold', xong: 'green' };
  var kind = 'y_tuong', admin = false, all = [], filter = 'mo', busy = false;

  function db() { return A.db(); }
  function esc(s) { return A.esc(s); }
  function me() { return A.session().user.id; }
  function fmt(t) {
    var d = new Date(t), p2 = function (x) { return (x < 10 ? '0' : '') + x; };
    return p2(d.getDate()) + '/' + p2(d.getMonth() + 1) + ' ' + p2(d.getHours()) + ':' + p2(d.getMinutes());
  }
  // Lọc theo việc ở màn Quản trị: 'tu' từ đóng góp · 'loi' báo lỗi · 'gop-y' ý tưởng và việc khác · 'gioi-2' gửi từ giới 2 (từ đóng góp có dòng riêng).
  var SCOPE = { tu: 'Từ đóng góp cho kho', loi: 'Báo lỗi', 'gop-y': 'Góp ý, ý tưởng' }, scope = '';
  function fits(f, k) {
    var seed = f.page === window.TWSeed.PAGE;
    return !k || (k === 'tu' ? seed : !seed && (k === 'loi' ? f.kind === 'loi' : k === 'gop-y' ? f.kind !== 'loi' : f.page === k));
  }
  // Tin từ bong bóng: màn hình và loại máy; ảnh chỉ tải khi bấm xem.
  var pics = {};
  function extra(f, adm) {
    if (f.src !== 'gop_y') return '';
    if (!adm) return f.has_image ? '<p class="muted small fb-meta">Kèm 1 ảnh</p>' : '';
    return '<p class="muted small fb-meta">' + esc([f.screen, f.device].filter(Boolean).join(' · ')) + '</p>' +
      (!f.has_image ? '' : pics[f.id] ? '<img class="fb-pic" src="data:image/jpeg;base64,' + esc(pics[f.id]) + '" alt="Ảnh người dùng gửi kèm">'
        : '<button type="button" class="btn sec sm fb-see" data-fb-pic="' + f.id + '"><svg class="ic"><use href="#i-image"/></svg>Xem ảnh</button>');
  }
  function item(f, adm) {
    var seed = f.page === window.TWSeed.PAGE; // đóng góp từ cho Kho Tageswort
    var who = adm ? (!f.user_id ? 'Khách chưa đăng nhập' : f.user_id === me() ? 'Bạn' : 'Người dùng ' + f.user_id.slice(0, 4).toUpperCase()) + ' · ' : '';
    var acts = adm
      ? '<div class="fb-acts">' +
          (seed && f.status !== 'xong' ? '<button type="button" class="btn sm" data-fb-seed="' + f.id + '">Kiểm tra, thêm vào kho</button>' : '') +
          (f.status === 'moi' ? '<button type="button" class="btn sec sm" data-fb-set="da_xem" data-id="' + f.id + '">Đã xem</button>' : '') +
          (f.status !== 'xong' ? '<button type="button" class="btn sec sm" data-fb-set="xong" data-id="' + f.id + '"><svg class="ic"><use href="#i-check"/></svg>Xong</button>'
                               : '<button type="button" class="btn sec sm" data-fb-set="da_xem" data-id="' + f.id + '">Mở lại</button>') +
          '<button type="button" class="btn sec sm danger-t" data-fb-del="' + f.id + '"><svg class="ic"><use href="#i-trash-2"/></svg>Xoá</button></div>'
      : '';
    return '<div class="fb-item card"><div class="row small"><span class="tag ' + KIND_C[f.kind] + '">' + (seed ? 'Từ cho kho' : KIND[f.kind]) + '</span>' +
      '<span class="muted sp">' + esc(who + fmt(f.created_at)) + '</span><span class="tag ' + STATUS_C[f.status] + '">' + STATUS[f.status] + '</span></div>' +
      '<p class="fb-text">' + esc(f.body) + '</p>' + extra(f, adm) + acts + '</div>';
  }

  function table(id) { return all.some(function (f) { return f.id === id && f.src === 'gop_y'; }) ? 'gop_y' : 'feedback'; }

  function paint() {
    var mine = all.filter(function (f) { return f.user_id === me(); });
    $('fb-mine').innerHTML = mine.length ? mine.map(function (f) { return item(f, false); }).join('')
      : '<p class="muted small" style="margin:4px 2px">Bạn chưa gửi góp ý nào.</p>';
    $('fb-admin').hidden = !admin;
    if (!admin) return;
    var mineAll = all.filter(function (f) { return fits(f, scope); }), rows = mineAll.filter(function (f) { return (f.status === 'xong') === (filter === 'xong'); });
    var fresh = mineAll.filter(function (f) { return f.status === 'moi'; }).length;
    $('fb-admin-n').textContent = fresh ? '· ' + fresh + ' mới' : '';
    $('fb-admin-list').innerHTML = rows.length ? rows.map(function (f) { return item(f, true); }).join('')
      : '<p class="muted small" style="margin:4px 2px">Không có gì ở đây.</p>';
  }

  async function load() {
    admin = await A.isAdmin();
    var r = await Promise.all([db().from('feedback').select('id,user_id,kind,body,page,status,created_at').order('created_at', { ascending: false }).limit(300),
      db().from('gop_y').select('id,user_id,kind,body,page,screen,device,has_image,status,created_at').order('created_at', { ascending: false }).limit(300)]);
    r.forEach(function (x) { if (x.error) throw x.error; });
    (r[1].data || []).forEach(function (f) { f.src = 'gop_y'; });
    all = (r[0].data || []).concat(r[1].data || []).sort(function (a, b) { return new Date(b.created_at) - new Date(a.created_at); });
  }

  async function open(k) {
    scope = typeof k === 'string' ? k : '';
    $('fb-title').textContent = SCOPE[scope] || 'Góp ý' + (scope ? ' về ' + A.backName() : '');
    $('fb-back-t').textContent = A.realm() || A.isOwner() ? A.backName() : 'Cài đặt';
    A.show('feedback-view');
    A.say('fb-msg', ''); A.say('fb-msg-adm', '');
    $('fb-mine').innerHTML = '<p class="muted small" style="margin:4px 2px">Đang tải…</p>';
    try { await load(); paint(); }
    catch (e) { $('fb-mine').innerHTML = '<div class="msg err">' + esc(A.err(e)) + '</div>'; if (A.isOwner()) { $('fb-admin').hidden = false; A.say('fb-msg-adm', 'Chưa tải được góp ý: ' + A.err(e)); } }
  }

  function count() {
    var n = $('fb-body').value.trim().length;
    $('fb-count').textContent = $('fb-body').value.length + '/2000';
    $('fb-send').disabled = busy || n < 3;
  }

  document.querySelectorAll('[data-fb-kind]').forEach(function (b) {
    b.onclick = function () {
      kind = b.getAttribute('data-fb-kind');
      document.querySelectorAll('[data-fb-kind]').forEach(function (x) { x.classList.toggle('on', x === b); });
      $('fb-body').placeholder = kind === 'loi' ? 'Lỗi xảy ra ở màn nào, bạn đã bấm gì, app hiện ra sao?'
        : kind === 'y_tuong' ? 'Bạn muốn Tageswort có thêm gì?' : 'Bạn muốn nói gì với Tageswort?';
    };
  });
  $('fb-body').addEventListener('input', count);
  $('fb-send').onclick = async function () {
    var body = $('fb-body').value.trim();
    if (body.length < 3) return;
    busy = true; count();
    var r = await db().from('feedback').insert({ kind: kind, body: body.slice(0, 2000), page: A.realm() ? 'gioi-' + A.realm() : null }).select().single();
    busy = false;
    if (r.error) { count(); return A.say('fb-msg', A.err(r.error)); }
    $('fb-body').value = ''; count();
    A.say('fb-msg', 'Đã gửi. Cảm ơn bạn đã góp ý!', true);
    all.unshift(r.data); paint();
  };
  $('fb-back').onclick = function () { if (A.realm() || A.isOwner()) A.home(); else A.settingsView(); };
  $('fb-filter').addEventListener('click', function (e) {
    var b = e.target.closest('[data-fb-f]'); if (!b) return;
    filter = b.getAttribute('data-fb-f');
    $('fb-filter').querySelectorAll('button').forEach(function (x) { x.classList.toggle('on', x === b); });
    paint();
  });
  $('feedback-view').addEventListener('click', async function (e) {
    var sd = e.target.closest('[data-fb-seed]'), one = sd && all.filter(function (f) { return f.id === sd.getAttribute('data-fb-seed'); })[0];
    if (one) return window.TWSeed.review(one.body, one.id);
    var pb = e.target.closest('[data-fb-pic]');
    if (pb) {
      var pid = pb.getAttribute('data-fb-pic'); pb.disabled = true;
      var pr = await db().rpc('gop_y_xem_anh', { p_id: pid });
      pb.disabled = false;
      if (pr.error || !pr.data) return A.say('fb-msg-adm', 'Chưa mở được ảnh' + (pr.error ? ': ' + A.err(pr.error) : '.'));
      pics[pid] = pr.data; return paint();
    }
    var s = e.target.closest('[data-fb-set]'), d = e.target.closest('[data-fb-del]');
    if (s) {
      var id = s.getAttribute('data-id'), st = s.getAttribute('data-fb-set');
      var r = await db().from(table(id)).update({ status: st }).eq('id', id);
      if (r.error) return A.say('fb-msg-adm', A.err(r.error));
      all.forEach(function (f) { if (f.id === id) f.status = st; }); paint();
    } else if (d) {
      if (!d.classList.contains('confirm')) {
        d.classList.add('confirm'); d.lastChild.textContent = 'Bấm lần nữa';
        setTimeout(function () { d.classList.remove('confirm'); d.lastChild.textContent = 'Xoá'; }, 3000);
        return;
      }
      var id2 = d.getAttribute('data-fb-del');
      var r2 = await db().from(table(id2)).delete().eq('id', id2);
      if (r2.error) return A.say('fb-msg-adm', A.err(r2.error));
      all = all.filter(function (f) { return f.id !== id2; }); paint();
    }
  });

  window.TWFeedback = { open: open, fits: fits };
})();
