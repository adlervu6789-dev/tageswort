// Cộng đồng: bảng tin đơn giản cho người học. Chỉ người đã đăng nhập xem và đăng.
// Bài: chữ (≤2000 ký tự) + tối đa 4 ảnh (nén trên máy trước khi tải lên). Thích, bình luận, báo cáo.
(function () {
  'use strict';
  var A = window.TWApp;
  var $ = function (id) { return document.getElementById(id); };
  var PAGE = 20, MAX_IMG = 4, BUCKET = 'community';
  var posts = [], liked = {}, urls = {}, reports = {}, openC = {}, comments = {};
  var admin = null, myName = '', more = false, pending = [], busy = false, filter = 'all', tiers = {};
  // Ảnh đại diện có khung theo rank (tier = null nếu người đó không bật xếp hạng).
  function avatar(uid, name, size) {
    if (window.TWProfile) return window.TWProfile.av(uid, name, uid in tiers ? tiers[uid] : null, size);
    return '<span class="cm-av" style="--h:' + hue(uid) + '">' + initial(name) + '</span>';
  }
  async function people(ids) {
    ids = ids.filter(function (x, i, a) { return x && a.indexOf(x) === i && !(x in tiers); });
    if (!ids.length) return;
    var r = await db().from('rank_state').select('user_id, tier, enabled').in('user_id', ids);
    (r.data || []).forEach(function (x) { if (x.enabled) tiers[x.user_id] = x.tier; });
    if (window.TWProfile) await window.TWProfile.fetch(ids);
  }

  function db() { return A.db(); }
  function esc(s) { return A.esc(s); }
  function me() { return A.session().user.id; }
  function ago(t) {
    var s = (Date.now() - new Date(t).getTime()) / 1000;
    if (s < 60) return 'vừa xong';
    if (s < 3600) return Math.floor(s / 60) + ' phút';
    if (s < 86400) return Math.floor(s / 3600) + ' giờ';
    if (s < 7 * 86400) return Math.floor(s / 86400) + ' ngày';
    var d = new Date(t), p2 = function (x) { return (x < 10 ? '0' : '') + x; };
    return p2(d.getDate()) + '/' + p2(d.getMonth() + 1) + (d.getFullYear() === new Date().getFullYear() ? '' : '/' + d.getFullYear());
  }
  function initial(n) { return esc((n || '?').replace(/^Người học\s*/, '').charAt(0).toUpperCase() || '?'); }
  function hue(id) { var h = 0; for (var i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) % 360; return h; }
  // Tự nhận link http(s) trong bài.
  function linkify(t) {
    return esc(t).replace(/https?:\/\/[^\s<]+/g, function (u) { return '<a href="' + u + '" target="_blank" rel="noopener noreferrer nofollow">' + u + '</a>'; });
  }

  // ---------- Tải dữ liệu ----------
  async function signUrls(list) {
    var need = [];
    list.forEach(function (p) { (p.images || []).forEach(function (x) { if (!urls[x]) need.push(x); }); });
    if (!need.length) return;
    var r = await db().storage.from(BUCKET).createSignedUrls(need, 3600);
    (r.data || []).forEach(function (o) { if (o.signedUrl) urls[o.path] = o.signedUrl; });
  }
  async function fetchPage(from) {
    var r = await db().from('community_posts').select('id,user_id,author_name,body,images,like_count,comment_count,created_at')
      .order('created_at', { ascending: false }).range(from, from + PAGE - 1);
    if (r.error) throw r.error;
    var list = r.data || [];
    more = list.length === PAGE;
    if (list.length) {
      var ids = list.map(function (p) { return p.id; });
      var l = await db().from('community_likes').select('post_id').eq('user_id', me()).in('post_id', ids);
      (l.data || []).forEach(function (x) { liked[x.post_id] = true; });
      await signUrls(list);
      await people(list.map(function (p) { return p.user_id; }));
    }
    return list;
  }
  async function loadReports() {
    reports = {};
    if (!admin) return;
    var r = await db().from('community_reports').select('post_id,reason');
    (r.data || []).forEach(function (x) { (reports[x.post_id] = reports[x.post_id] || []).push(x.reason || ''); });
  }

  // ---------- Số bài mới trên tab Cộng đồng (nhớ theo máy) ----------
  function seenKey() { return 'tw_cm_seen_' + me(); }
  function getSeen() { try { return localStorage.getItem(seenKey()); } catch (e) { return null; } }
  function setSeen(t) { try { localStorage.setItem(seenKey(), t); } catch (e) {} }
  function badge(n) {
    var tab = document.querySelector('#tabbar [data-tab="community"]'); if (!tab) return;
    var b = tab.querySelector('.tab-badge');
    if (!n) { if (b) b.remove(); tab.classList.remove('glow'); return; }
    if (!b) { b = document.createElement('span'); b.className = 'tab-badge'; tab.appendChild(b); }
    b.textContent = n > 99 ? '99+' : String(n);
    tab.setAttribute('aria-label', 'Cộng đồng, ' + n + ' bài mới');
    tab.classList.add('glow');
  }
  var checking = false;
  async function checkNew() {
    if (checking || !A.session() || document.hidden) return;
    if (!$('community-view').classList.contains('hidden')) return badge(0);
    var seen = getSeen();
    if (!seen) { setSeen(new Date().toISOString()); return badge(0); }
    checking = true;
    try {
      var r = await db().from('community_posts').select('id', { count: 'exact', head: true }).gt('created_at', seen).neq('user_id', me());
      if (!r.error) badge(r.count || 0);
    } catch (e) {} finally { checking = false; }
  }
  setInterval(checkNew, 60000);
  document.addEventListener('visibilitychange', function () { if (!document.hidden) checkNew(); });
  $('tabbar').addEventListener('click', function () { setTimeout(checkNew, 400); });

  async function open() {
    setSeen(new Date().toISOString()); badge(0);
    A.show('community-view');
    say('');
    $('cm-feed').innerHTML = '<p class="muted small" style="margin:8px 2px">Đang tải…</p>';
    try {
      if (admin === null) { var a = await db().rpc('is_admin'); admin = !a.error && a.data === true; }
      var n = await db().rpc('community_name'); myName = (n && n.data) || '';
      $('cm-me').textContent = myName || 'tên hiển thị của bạn';
      tiers = {}; await people([me()]);
      $('cm-me-av').outerHTML = '<span id="cm-me-av">' + avatar(me(), myName, 42) + '</span>';
      liked = {};
      posts = await fetchPage(0);
      await loadReports();
      paint();
    } catch (e) { $('cm-feed').innerHTML = '<div class="msg err">' + esc(A.err(e)) + '</div>'; }
  }

  // ---------- Vẽ bảng tin ----------
  function imgGrid(p) {
    var im = p.images || [];
    if (!im.length) return '';
    return '<div class="cm-imgs n' + im.length + '">' + im.map(function (x, i) {
      return '<button type="button" class="cm-img" data-cm-view="' + p.id + '" data-i="' + i + '" aria-label="Xem ảnh ' + (i + 1) + '">' +
        (urls[x] ? '<img src="' + esc(urls[x]) + '" alt="" loading="lazy">' : '') + '</button>';
    }).join('') + '</div>';
  }
  function commentBox(p) {
    if (!openC[p.id]) return '';
    var list = comments[p.id];
    var body = !list ? '<p class="muted small">Đang tải bình luận…</p>'
      : (list.length ? list.map(function (c) {
          var del = (c.user_id === me() || admin) ? '<button type="button" class="link cm-cdel" data-cm-cdel="' + c.id + '" data-post="' + p.id + '">Xoá</button>' : '';
          return '<div class="cm-c">' + avatar(c.user_id, c.author_name, 32) +
            '<div class="cm-cb"><div class="cm-cbub"><b>' + esc(c.author_name) + '</b><span>' + linkify(c.body) + '</span></div>' +
            '<small class="muted">' + ago(c.created_at) + del + '</small></div></div>';
        }).join('') : '<p class="muted small">Chưa có bình luận. Bạn là người đầu tiên!</p>');
    return '<div class="cm-comments">' + body +
      '<form class="cm-cform" data-cm-cform="' + p.id + '"><input maxlength="500" placeholder="Viết bình luận…" aria-label="Viết bình luận" autocomplete="off">' +
      '<button type="submit" class="icon-round" aria-label="Gửi bình luận"><svg class="ic"><use href="#i-send"/></svg></button></form></div>';
  }
  function card(p) {
    var mine = p.user_id === me();
    var rep = admin && reports[p.id] ? '<div class="cm-rep"><svg class="ic"><use href="#i-flag"/></svg>' + reports[p.id].length + ' báo cáo' +
      (reports[p.id].filter(Boolean).length ? ': ' + esc(reports[p.id].filter(Boolean).join(' · ')) : '') +
      '<button type="button" class="link" data-cm-clear="' + p.id + '">Bỏ qua</button></div>' : '';
    var menu = (mine || admin)
      ? '<button type="button" class="link cm-more danger" data-cm-del="' + p.id + '">Xoá</button>'
      : '<button type="button" class="link cm-more" data-cm-report="' + p.id + '" aria-label="Báo cáo bài viết"><svg class="ic"><use href="#i-flag"/></svg></button>';
    return '<article class="cm-post card" data-post="' + p.id + '">' + rep +
      '<header class="cm-h">' + avatar(p.user_id, p.author_name, 42) +
      '<div class="cm-who"><b>' + esc(p.author_name) + (mine ? ' <span class="tag c-slate">Bạn</span>' : '') + '</b><small>' + ago(p.created_at) + '</small></div>' + menu + '</header>' +
      (p.body ? '<p class="cm-body">' + linkify(p.body) + '</p>' : '') + imgGrid(p) +
      '<footer class="cm-f"><button type="button" class="cm-act' + (liked[p.id] ? ' on' : '') + '" data-cm-like="' + p.id + '" aria-pressed="' + !!liked[p.id] + '">' +
      '<svg class="ic"><use href="#i-heart"/></svg>' + (p.like_count || '') + '<span class="sr-only"> lượt thích</span></button>' +
      '<button type="button" class="cm-act" data-cm-com="' + p.id + '" aria-expanded="' + !!openC[p.id] + '"><svg class="ic"><use href="#i-message-circle"/></svg>' +
      (p.comment_count || '') + '<span class="sr-only"> bình luận</span></button></footer>' + commentBox(p) + '</article>';
  }
  function paint() {
    $('cm-admin').hidden = !admin;
    var nRep = Object.keys(reports).length;
    $('cm-rep-n').textContent = nRep ? ' (' + nRep + ')' : '';
    var list = filter === 'rep' ? posts.filter(function (p) { return reports[p.id]; }) : posts;
    if (!list.length) {
      $('cm-feed').innerHTML = filter === 'rep' ? '<p class="muted small" style="margin:8px 2px">Không có bài nào bị báo cáo.</p>'
        : '<div class="card empty-card"><svg class="ic"><use href="#i-users"/></svg><b>Chưa có bài viết nào</b><p class="muted small">Chia sẻ câu bạn vừa học, mẹo nhớ từ hay câu hỏi tiếng Đức với mọi người.</p></div>';
    } else {
      $('cm-feed').innerHTML = list.map(card).join('');
    }
    $('cm-more').hidden = !more || filter === 'rep';
  }
  function repaint(id) {
    var el = document.querySelector('.cm-post[data-post="' + id + '"]');
    var p = posts.find(function (x) { return x.id === id; });
    if (el && p) el.outerHTML = card(p);
  }
  function say(t, ok) { A.say('cm-msg', t, ok); }

  // ---------- Soạn bài ----------
  function compress(file) {
    return new Promise(function (res, rej) {
      var url = URL.createObjectURL(file), img = new Image();
      img.onload = function () {
        var max = 1280, w = img.naturalWidth, h = img.naturalHeight, k = Math.min(1, max / Math.max(w, h));
        var c = document.createElement('canvas'); c.width = Math.round(w * k); c.height = Math.round(h * k);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        var q = 0.82;
        (function go() {
          c.toBlob(function (b) {
            if (!b) return rej(new Error('Không đọc được ảnh.'));
            if (b.size > 950 * 1024 && q > 0.4) { q -= 0.12; return go(); }
            res(b);
          }, 'image/jpeg', q);
        })();
      };
      img.onerror = function () { URL.revokeObjectURL(url); rej(new Error('Không đọc được ảnh này.')); };
      img.src = url;
    });
  }
  function paintPending() {
    $('cm-previews').innerHTML = pending.map(function (p, i) {
      return '<span class="cm-prev"><img src="' + p.url + '" alt=""><button type="button" data-cm-unpick="' + i + '" aria-label="Bỏ ảnh"><svg class="ic"><use href="#i-x"/></svg></button></span>';
    }).join('');
    $('cm-pick').disabled = pending.length >= MAX_IMG;
    canPost();
  }
  function canPost() {
    var t = $('cm-text').value.trim();
    $('cm-count').textContent = $('cm-text').value.length ? $('cm-text').value.length + '/2000' : '';
    $('cm-post').disabled = busy || (!t && !pending.length);
  }
  async function publish() {
    var text = $('cm-text').value.trim();
    if (!text && !pending.length) return;
    busy = true; canPost(); say('');
    $('cm-post').textContent = pending.length ? 'Đang tải ảnh…' : 'Đang đăng…';
    var paths = [];
    try {
      for (var i = 0; i < pending.length; i++) {
        var path = me() + '/' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8) + '.jpg';
        var up = await db().storage.from(BUCKET).upload(path, pending[i].blob, { contentType: 'image/jpeg', upsert: false });
        if (up.error) throw up.error;
        paths.push(path);
      }
      var r = await db().from('community_posts').insert({ body: text.slice(0, 2000), images: paths }).select().single();
      if (r.error) throw r.error;
      pending.forEach(function (p) { URL.revokeObjectURL(p.url); });
      pending = []; $('cm-text').value = ''; paintPending();
      await signUrls([r.data]);
      posts.unshift(r.data); filter = 'all'; syncFilter(); paint();
      say('Đã đăng.', true);
    } catch (e) {
      if (paths.length) db().storage.from(BUCKET).remove(paths);
      say(A.err(e));
    } finally {
      busy = false; $('cm-post').textContent = 'Đăng'; canPost();
    }
  }

  $('cm-text').addEventListener('input', canPost);
  $('cm-pick').onclick = function () { $('cm-file').click(); };
  $('cm-file').onchange = async function () {
    var files = Array.prototype.slice.call(this.files || []).slice(0, MAX_IMG - pending.length);
    this.value = '';
    for (var i = 0; i < files.length; i++) {
      try { var b = await compress(files[i]); pending.push({ blob: b, url: URL.createObjectURL(b) }); }
      catch (e) { say(e.message); }
    }
    paintPending();
  };
  $('cm-previews').addEventListener('click', function (e) {
    var b = e.target.closest('[data-cm-unpick]'); if (!b) return;
    var i = +b.getAttribute('data-cm-unpick');
    URL.revokeObjectURL(pending[i].url); pending.splice(i, 1); paintPending();
  });
  $('cm-post').onclick = publish;
  $('cm-more').onclick = async function () {
    this.disabled = true;
    try { var list = await fetchPage(posts.length); posts = posts.concat(list); paint(); }
    catch (e) { say(A.err(e)); }
    this.disabled = false;
  };
  function syncFilter() { $('cm-filter').querySelectorAll('button').forEach(function (x) { x.classList.toggle('on', x.getAttribute('data-cm-f') === filter); }); }
  $('cm-filter').addEventListener('click', function (e) {
    var b = e.target.closest('[data-cm-f]'); if (!b) return;
    filter = b.getAttribute('data-cm-f'); syncFilter(); paint();
  });
  $('cm-name-set').onclick = function () { A.settingsView(); setTimeout(function () { var n = $('rank-nick'); if (n) { n.scrollIntoView({ block: 'center' }); n.focus(); } }, 300); };

  // ---------- Thao tác trên bài ----------
  async function loadComments(id) {
    var r = await db().from('community_comments').select('id,post_id,user_id,author_name,body,created_at').eq('post_id', id).order('created_at').limit(200);
    comments[id] = r.error ? [] : (r.data || []);
    await people(comments[id].map(function (c) { return c.user_id; }));
    if (r.error) say(A.err(r.error));
  }
  $('cm-feed').addEventListener('click', async function (e) {
    var t;
    if ((t = e.target.closest('[data-cm-like]'))) {
      var id = t.getAttribute('data-cm-like'), p = posts.find(function (x) { return x.id === id; });
      var on = !liked[id];
      liked[id] = on; p.like_count = Math.max(0, (p.like_count || 0) + (on ? 1 : -1)); repaint(id);
      var r = on ? await db().from('community_likes').insert({ post_id: id })
                 : await db().from('community_likes').delete().eq('post_id', id).eq('user_id', me());
      if (r.error && !/duplicate/i.test(r.error.message || '')) {
        liked[id] = !on; p.like_count = Math.max(0, p.like_count + (on ? -1 : 1)); repaint(id); say(A.err(r.error));
      }
    } else if ((t = e.target.closest('[data-cm-com]'))) {
      var cid = t.getAttribute('data-cm-com');
      openC[cid] = !openC[cid]; repaint(cid);
      if (openC[cid]) {
        await loadComments(cid); repaint(cid);
        var inp = document.querySelector('[data-cm-cform="' + cid + '"] input'); if (inp) inp.focus();
      }
    } else if ((t = e.target.closest('[data-cm-cdel]'))) {
      var pid = t.getAttribute('data-post'), r2 = await db().from('community_comments').delete().eq('id', t.getAttribute('data-cm-cdel'));
      if (r2.error) return say(A.err(r2.error));
      await loadComments(pid);
      var pp = posts.find(function (x) { return x.id === pid; }); pp.comment_count = comments[pid].length; repaint(pid);
    } else if ((t = e.target.closest('[data-cm-del]'))) {
      if (!t.classList.contains('confirm')) {
        t.classList.add('confirm'); t.textContent = 'Bấm lần nữa để xoá';
        setTimeout(function () { if (t.isConnected) { t.classList.remove('confirm'); t.textContent = 'Xoá'; } }, 3000);
        return;
      }
      var did = t.getAttribute('data-cm-del'), dp = posts.find(function (x) { return x.id === did; });
      var r3 = await db().from('community_posts').delete().eq('id', did);
      if (r3.error) return say(A.err(r3.error));
      if (dp.images && dp.images.length) db().storage.from(BUCKET).remove(dp.images);
      posts = posts.filter(function (x) { return x.id !== did; }); delete reports[did]; paint();
      say('Đã xoá bài.', true);
    } else if ((t = e.target.closest('[data-cm-report]'))) {
      var rid = t.getAttribute('data-cm-report');
      var r4 = await db().from('community_reports').insert({ post_id: rid });
      if (r4.error && !/duplicate/i.test(r4.error.message || '')) return say(A.err(r4.error));
      t.outerHTML = '<span class="muted small cm-more">Đã báo cáo</span>';
      say('Đã gửi báo cáo. Chủ app sẽ xem lại bài này.', true);
    } else if ((t = e.target.closest('[data-cm-clear]'))) {
      var xid = t.getAttribute('data-cm-clear');
      var r5 = await db().from('community_reports').delete().eq('post_id', xid);
      if (r5.error) return say(A.err(r5.error));
      delete reports[xid]; paint();
    } else if ((t = e.target.closest('[data-cm-view]'))) {
      var vp = posts.find(function (x) { return x.id === t.getAttribute('data-cm-view'); });
      var src = urls[vp.images[+t.getAttribute('data-i')]];
      if (src) { $('cm-viewer-img').src = src; $('cm-viewer').hidden = false; }
    }
  });
  $('cm-feed').addEventListener('submit', async function (e) {
    var f = e.target.closest('[data-cm-cform]'); if (!f) return;
    e.preventDefault();
    var id = f.getAttribute('data-cm-cform'), inp = f.querySelector('input'), body = inp.value.trim();
    if (!body) return;
    inp.disabled = true;
    var r = await db().from('community_comments').insert({ post_id: id, body: body.slice(0, 500) }).select().single();
    if (r.error) { inp.disabled = false; return say(A.err(r.error)); }
    (comments[id] = comments[id] || []).push(r.data);
    var p = posts.find(function (x) { return x.id === id; }); p.comment_count = comments[id].length;
    repaint(id);
    var again = document.querySelector('[data-cm-cform="' + id + '"] input'); if (again) again.focus();
  });
  $('cm-viewer').onclick = function () { this.hidden = true; $('cm-viewer-img').removeAttribute('src'); };
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !$('cm-viewer').hidden) $('cm-viewer').click(); });

  window.TWCommunity = { open: open, checkNew: checkNew };
})();
