// Cộng đồng: bảng tin đơn giản cho người học. Chỉ người đã đăng nhập xem và đăng.
// Bài: chữ (≤2000 ký tự) + tối đa 4 ảnh (nén trên máy trước khi tải lên). Thích, bình luận, báo cáo.
(function () {
  'use strict';
  var A = window.TWApp;
  var $ = function (id) { return document.getElementById(id); };
  var PAGE = 20, MAX_IMG = 4, BUCKET = 'community';
  var posts = [], mine = null, mineMore = false, urls = {}, signedAt = {}, reports = {}, openC = {}, comments = {};
  // Cảm xúc (chủ dự án chốt 8 biểu tượng). pr[postId] / cr[commentId] = { mine: emoji|null, counts: {emoji: n} }
  var EMOJI = ['😍', '🤣', '😂', '👌', '👍', '🤝', '✈️', '🇩🇪', '🇻🇳'], DEF = '👍';
  // Windows không vẽ được cờ emoji (chỉ hiện chữ DE/VN) → tự vẽ cờ bằng SVG.
  var FLAG = {
    '🇩🇪': '<svg class="emflag" viewBox="0 0 5 3" role="img" aria-label="Cờ Đức"><rect width="5" height="1" fill="#000"/><rect y="1" width="5" height="1" fill="#DD0000"/><rect y="2" width="5" height="1" fill="#FFCE00"/></svg>',
    '🇻🇳': '<svg class="emflag" viewBox="0 0 30 20" role="img" aria-label="Cờ Việt Nam"><rect width="30" height="20" fill="#DA251D"/><polygon fill="#FFFF00" points="15,4 16.76,9.57 22.6,9.53 17.85,12.93 19.7,18.47 15,15 10.3,18.47 12.15,12.93 7.4,9.53 13.24,9.57"/></svg>'
  };
  function emo(e) { return FLAG[e] || e; }
  var pr = {}, cr = {}, replyTo = {}; // replyTo[postId] = { id, name }
  var admin = null, myName = '', more = false, pending = [], busy = false, filter = 'all', tiers = {};
  var topNotes = [], notesL = null, notesMore = false, savedNote = {}, noteOpen = {}; // ô lọc Ghi chú; ghi chú mình đã lưu; ghi chú đang mở rộng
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

  // ---------- Cảm xúc ----------
  function addReact(o, e, mine) { if (!o) return; o.counts[e] = (o.counts[e] || 0) + 1; if (mine) o.mine = e; }
  function total(o) { var n = 0; if (o) for (var k in o.counts) n += o.counts[k]; return n; }
  function topEmoji(o, k) {
    if (!o) return [];
    return Object.keys(o.counts).filter(function (e) { return o.counts[e] > 0; })
      .sort(function (a, b) { return o.counts[b] - o.counts[a]; }).slice(0, k || 3);
  }
  // Đổi cảm xúc của tôi trên một mục (đếm lại tại chỗ, trả về hành động: 'add' | 'change' | 'remove').
  function setMine(o, e) {
    var old = o.mine, act;
    if (old) o.counts[old] = Math.max(0, (o.counts[old] || 0) - 1);
    if (old === e) { o.mine = null; act = 'remove'; }
    else { o.mine = e; o.counts[e] = (o.counts[e] || 0) + 1; act = old ? 'change' : 'add'; }
    return { act: act, old: old };
  }
  function summary(o, cls) {
    var n = total(o); if (!n) return '';
    return '<span class="' + (cls || 'cm-rsum') + '">' + topEmoji(o).map(function (e) { return '<i>' + emo(e) + '</i>'; }).join('') + '<b>' + n + '</b></span>';
  }
  function reactBtn(kind, id, o, small) {
    var m = o && o.mine;
    return '<button type="button" class="' + (small ? 'link cm-clike' : 'cm-act cm-react') + (m ? ' on' : '') + '" data-react="' + kind + '" data-id="' + id + '" aria-pressed="' + !!m + '" aria-label="Thả cảm xúc (nhấn giữ để chọn)">' +
      (small ? (m ? '<span class="em">' + emo(m) + '</span>' : '') + 'Thích'
             : (m ? '<span class="em">' + emo(m) + '</span>' : '<svg class="ic"><use href="#i-heart"/></svg>') + '<span>' + (m ? 'Đã thả' : 'Thích') + '</span>') + '</button>';
  }

  // ---------- Tải dữ liệu ----------
  async function signUrls(list) {
    var need = [];
    list.forEach(function (p) { (p.images || []).forEach(function (x) { if (!urls[x] || Date.now() - signedAt[x] > 50 * 60 * 1000) need.push(x); }); }); // link sống 60 phút
    if (!need.length) return;
    var t = Date.now(), r = await db().storage.from(BUCKET).createSignedUrls(need, 3600);
    (r.data || []).forEach(function (o) { if (o.signedUrl) { urls[o.path] = o.signedUrl; signedAt[o.path] = t; } });
  }
  async function fetchPage(from, own) {
    // Tất cả bài / Ghi chú: xếp "Nổi bật" (càng được yêu thích càng lên trên, bài mới vẫn có chỗ). Bài của tôi: mới nhất trước.
    var r;
    if (own === true) {
      r = await db().from('community_posts').select('id,user_id,author_name,body,images,like_count,comment_count,created_at,kind,note_title,note_body,save_count,updated_at,hidden')
        .eq('hidden', false).eq('user_id', me()).order('created_at', { ascending: false }).range(from, from + PAGE - 1);
    } else {
      r = await db().rpc('community_feed', { p_kind: own === 'notes' ? 'note' : null, p_from: from, p_limit: PAGE });
    }
    if (r.error) throw r.error;
    var list = r.data || [];
    if (own === 'notes') notesMore = list.length === PAGE; else if (own) mineMore = list.length === PAGE; else more = list.length === PAGE;
    if (list.length) {
      var ids = list.map(function (p) { return p.id; });
      var l = await db().from('community_likes').select('post_id, user_id, emoji').in('post_id', ids).limit(5000);
      ids.forEach(function (id) { pr[id] = { mine: null, counts: {} }; });
      (l.data || []).forEach(function (x) { addReact(pr[x.post_id], x.emoji || DEF, x.user_id === me()); });
      var nids = list.filter(function (p) { return p.kind === 'note'; }).map(function (p) { return p.id; });
      if (nids.length) {
        var sv = await db().from('community_note_saves').select('post_id').in('post_id', nids);
        (sv.data || []).forEach(function (x) { savedNote[x.post_id] = true; });
      }
      await signUrls(list);
      await people(list.map(function (p) { return p.user_id; }));
    }
    return list;
  }
  // Báo cáo: người dùng thường chỉ đọc được báo cáo của chính mình (RLS); quản trị viên đọc tất cả.
  var reported = {}, repRows = [];
  async function loadReports() {
    var r = await db().from('community_reports').select('id,post_id,user_id,reason,created_at').order('created_at', { ascending: false }).limit(1000);
    reports = {}; reported = {}; repRows = [];
    (r.data || []).forEach(function (x) {
      if (x.user_id === me()) reported[x.post_id] = true;
      if (admin) { repRows.push(x); (reports[x.post_id] = reports[x.post_id] || []).push(x.reason || ''); }
    });
  }
  function repSync() { repRows = repRows.filter(function (x) { return reports[x.post_id]; }); countUnread(); }
  // Báo cáo nào quản trị viên đã xem: nhớ theo máy.
  function repKey() { return 'tw_rep_read_' + me(); }
  function repRead() { try { return JSON.parse(localStorage.getItem(repKey()) || '[]'); } catch (e) { return []; } }
  function repMark(ids) {
    var a = repRead(); ids.forEach(function (i) { if (a.indexOf(i) < 0) a.push(i); });
    try { localStorage.setItem(repKey(), JSON.stringify(a.slice(-800))); } catch (e) {}
  }

  // Bài có ở cả 2 danh sách thì dùng chung 1 đối tượng (đếm bình luận, cảm xúc khớp nhau).
  function share(list) { return list.map(function (p) { return posts.find(function (x) { return x.id === p.id; }) || p; }); }
  function findPost(id) {
    return posts.find(function (x) { return x.id === id; }) || (mine || []).find(function (x) { return x.id === id; }) ||
      (notesL || []).find(function (x) { return x.id === id; });
  }
  // Điểm "Nổi bật" thay đổi khi đang xem: bỏ bài trùng khi tải thêm.
  function uniq(list) { var seen = {}; return list.filter(function (p) { if (seen[p.id]) return false; seen[p.id] = 1; return true; }); }
  function shown() { return filter === 'mine' ? (mine || []) : filter === 'notes' ? (notesL || []) : posts; }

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
    countUnread().catch(function () {});
    if (!$('community-view').classList.contains('hidden')) return badge(0);
    var seen = getSeen();
    if (!seen) { setSeen(new Date().toISOString()); return badge(0); }
    checking = true;
    try {
      var r = await db().from('community_posts').select('id', { count: 'exact', head: true }).gt('created_at', seen).neq('user_id', me()).eq('hidden', false);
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
      posts = await fetchPage(0); mine = null; notesL = null;
      if (filter === 'mine') mine = share(await fetchPage(0, true));
      if (filter === 'notes') notesL = share(await fetchPage(0, 'notes'));
      await loadTop();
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
    function one(c, isReply) {
      var del = (c.user_id === me() || admin) ? '<button type="button" class="link cm-cdel" data-cm-cdel="' + c.id + '" data-post="' + p.id + '">Xoá</button>' : '';
      return '<div class="cm-c' + (isReply ? ' reply' : '') + '" data-comment="' + c.id + '">' + avatar(c.user_id, c.author_name, isReply ? 26 : 32) +
        '<div class="cm-cb"><div class="cm-cbub"><b>' + esc(c.author_name) + '</b><span>' + linkify(c.body) + '</span>' + summary(cr[c.id], 'cm-csum') + '</div>' +
        '<small class="muted cm-cmeta">' + ago(c.created_at) + reactBtn('comment', c.id, cr[c.id], true) +
        '<button type="button" class="link cm-creply" data-cm-reply="' + c.id + '" data-post="' + p.id + '" data-name="' + esc(c.author_name) + '">Trả lời</button>' + del + '</small></div></div>';
    }
    var body = !list ? '<p class="muted small">Đang tải bình luận…</p>'
      : (list.length ? list.filter(function (c) { return !c.parent_id; }).map(function (c) {
          var kids = list.filter(function (k) { return k.parent_id === c.id; });
          return one(c, false) + (kids.length ? '<div class="cm-replies">' + kids.map(function (k) { return one(k, true); }).join('') + '</div>' : '');
        }).join('') : '<p class="muted small">Chưa có bình luận. Bạn là người đầu tiên!</p>');
    var rt = replyTo[p.id];
    return '<div class="cm-comments">' + body +
      (rt ? '<div class="cm-replying">Đang trả lời <b>' + esc(rt.name) + '</b><button type="button" class="link" data-cm-unreply="' + p.id + '">Huỷ</button></div>' : '') +
      '<form class="cm-cform" data-cm-cform="' + p.id + '"><input maxlength="500" placeholder="' + (rt ? 'Viết câu trả lời…' : 'Viết bình luận…') + '" aria-label="Viết bình luận" autocomplete="off">' +
      '<button type="submit" class="icon-round" aria-label="Gửi bình luận"><svg class="ic"><use href="#i-send"/></svg></button></form></div>';
  }
  // Bài chia sẻ ghi chú: thẻ ghi chú (tiêu đề + nội dung thu gọn) + nút Lưu vào Sổ tay.
  // ---------- Ghi chú được yêu thích nhất: nhiều lượt lưu nhất, rồi nhiều cảm xúc, bình luận ----------
  async function loadTop() {
    var r = await db().from('community_posts').select('id,user_id,author_name,note_title,body,save_count,like_count,comment_count')
      .eq('kind', 'note').eq('hidden', false)
      .order('save_count', { ascending: false }).order('like_count', { ascending: false }).order('comment_count', { ascending: false }).limit(5);
    topNotes = (r.data || []).filter(function (p) { return (p.save_count || 0) + (p.like_count || 0) + (p.comment_count || 0) > 0; });
  }
  function topCard() {
    var n = filter === 'notes' ? 5 : 3, rows = topNotes.slice(0, n);
    if (!rows.length || filter === 'mine') return '';
    return '<section class="card cm-top" aria-label="Ghi chú được yêu thích nhất"><div class="cm-top-h"><svg class="ic"><use href="#i-star"/></svg><b>Ghi chú được yêu thích nhất</b>' +
      (filter === 'notes' ? '' : '<button type="button" class="link" data-cm-f="notes">Xem tất cả</button>') + '</div>' +
      rows.map(function (p, i) {
        var t = p.note_title || (p.body || '').split('\n')[0].slice(0, 60) || 'Ghi chú';
        return '<button type="button" class="cm-top-row" data-cm-open="' + p.id + '"><span class="cm-top-i r' + (i + 1) + '">' + (i + 1) + '</span>' +
          '<span class="cm-top-t"><b>' + esc(t) + '</b><small>' + esc(p.author_name) + ' · ' + (p.like_count || 0) + ' cảm xúc · ' + (p.comment_count || 0) + ' bình luận</small></span>' +
          '<span class="cm-top-s"><svg class="ic"><use href="#i-star"/></svg>' + (p.save_count || 0) + '</span></button>';
      }).join('') + '</section>';
  }
  // Nút ⭐ Lưu kiểu GitHub Star: [⭐ Lưu | số lượt].
  function starBtn(p, own, saved) {
    var n = p.save_count || 0;
    return '<button type="button" class="cm-star' + (saved ? ' on' : '') + '"' + (own ? ' disabled title="Ghi chú của bạn"' : '') + ' data-cm-save="' + p.id + '" aria-pressed="' + !!saved + '">' +
      '<span class="cs-l"><svg class="ic"><use href="#i-star"/></svg>' + (saved ? 'Đã lưu' : 'Lưu') + '</span><span class="cs-n">' + n + '</span></button>';
  }
  function noteBlock(p, own) {
    var nb = p.note_body || p.body || '';
    var long = nb.length > 360 || nb.split('\n').length > 7, open = !!noteOpen[p.id];
    var saved = savedNote[p.id];
    return '<div class="cm-note' + (long && !open ? ' clip' : '') + '">' +
      '<div class="cm-note-k"><svg class="ic"><use href="#i-sticky-note"/></svg>Ghi chú' + (p.updated_at ? ' · đã cập nhật' : '') + '</div>' +
      (p.note_title ? '<h3 class="cm-note-t">' + esc(p.note_title) + '</h3>' : '') +
      '<div class="cm-note-b">' + linkify(nb) + '</div>' +
      (long ? '<button type="button" class="link cm-note-more" data-cm-nmore="' + p.id + '">' + (open ? 'Thu gọn' : 'Xem đầy đủ') + '</button>' : '') + '</div>' +
      '<div class="cm-note-f"><span class="muted small">' + (saved ? 'Đã có trong Sổ tay của bạn' : own ? 'Ghi chú công khai của bạn' : 'Lưu để có bản sao trong Sổ tay') + '</span>' +
      starBtn(p, own, saved) + '</div>';
  }
  function card(p) {
    var own = p.user_id === me();
    var rep = admin && reports[p.id] ? '<div class="cm-rep"><svg class="ic"><use href="#i-flag"/></svg>' + reports[p.id].length + ' báo cáo' +
      (reports[p.id].filter(Boolean).length ? ': ' + esc(reports[p.id].filter(Boolean).join(' · ')) : '') +
      '<button type="button" class="link" data-cm-clear="' + p.id + '">Bỏ qua</button></div>' : '';
    var menu = (own ? '' : (reported[p.id] ? '<span class="muted small cm-more">Đã báo cáo</span>'
        : '<button type="button" class="link cm-more" data-cm-report="' + p.id + '" aria-label="Báo cáo bài viết không phù hợp" title="Báo cáo bài viết"><svg class="ic"><use href="#i-flag"/></svg></button>')) +
      ((own || admin) ? '<button type="button" class="link cm-more danger" data-cm-del="' + p.id + '">Xoá</button>' : '');
    return '<article class="cm-post card" data-post="' + p.id + '">' + rep +
      '<header class="cm-h">' + avatar(p.user_id, p.author_name, 42) +
      '<div class="cm-who"><b>' + esc(p.author_name) + (own ? ' <span class="tag c-slate">Bạn</span>' : '') + '</b><small>' + ago(p.created_at) + '</small></div>' + menu + '</header>' +
      (p.kind === 'note' ? noteBlock(p, own) : (p.body ? '<p class="cm-body">' + linkify(p.body) + '</p>' : '')) + imgGrid(p) +
      ((total(pr[p.id]) || p.comment_count) ? '<div class="cm-stats">' + summary(pr[p.id]) + '<span class="sp"></span>' +
        (p.comment_count ? '<button type="button" class="link" data-cm-com="' + p.id + '">' + p.comment_count + ' bình luận</button>' : '') + '</div>' : '') +
      '<footer class="cm-f">' + reactBtn('post', p.id, pr[p.id]) +
      '<button type="button" class="cm-act" data-cm-com="' + p.id + '" aria-expanded="' + !!openC[p.id] + '"><svg class="ic"><use href="#i-message-circle"/></svg><span>Bình luận</span></button></footer>' +
      commentBox(p) + '</article>';
  }
  function paint() {
    var list = shown();
    if ((filter === 'mine' && !mine) || (filter === 'notes' && !notesL)) {
      $('cm-feed').innerHTML = '<p class="muted small" style="margin:8px 2px">Đang tải…</p>';
    } else if (!list.length) {
      $('cm-feed').innerHTML = filter === 'notes' ? '<div class="card empty-card"><svg class="ic"><use href="#i-sticky-note"/></svg><b>Chưa có ghi chú nào được chia sẻ</b><p class="muted small">Mở một ghi chú trong Sổ tay và bấm Chia sẻ để mọi người cùng học.</p></div>'
        : filter === 'mine' ? '<div class="card empty-card"><svg class="ic"><use href="#i-users"/></svg><b>Bạn chưa đăng bài nào</b><p class="muted small">Bài bạn đăng sẽ được gom lại ở đây để bạn xem lại.</p></div>'
        : '<div class="card empty-card"><svg class="ic"><use href="#i-users"/></svg><b>Chưa có bài viết nào</b><p class="muted small">Chia sẻ câu bạn vừa học, mẹo nhớ từ hay câu hỏi tiếng Đức với mọi người.</p></div>';
    } else {
      $('cm-feed').innerHTML = topCard() + list.map(card).join('');
    }
    $('cm-more').hidden = filter === 'mine' ? !mineMore : filter === 'notes' ? !notesMore : !more;
  }
  function repaint(id) {
    var el = document.querySelector('.cm-post[data-post="' + id + '"]');
    var p = findPost(id);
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
      posts.unshift(r.data); if (mine) mine.unshift(r.data); paint();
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
    try {
      if (filter === 'mine') mine = uniq(mine.concat(share(await fetchPage(mine.length, true))));
      else if (filter === 'notes') notesL = uniq(notesL.concat(share(await fetchPage(notesL.length, 'notes'))));
      else posts = uniq(posts.concat(await fetchPage(posts.length)));
      paint();
    }
    catch (e) { say(A.err(e)); }
    this.disabled = false;
  };
  function syncFilter() { $('cm-filter').querySelectorAll('button').forEach(function (x) { x.classList.toggle('on', x.getAttribute('data-cm-f') === filter); }); }
  $('cm-filter').addEventListener('click', async function (e) {
    var b = e.target.closest('[data-cm-f]'); if (!b) return;
    filter = b.getAttribute('data-cm-f'); syncFilter(); paint();
    if (filter === 'mine' && !mine) {
      try { mine = share(await fetchPage(0, true)); } catch (er) { mine = []; say(A.err(er)); }
      paint();
    }
    if (filter === 'notes' && !notesL) {
      try { notesL = share(await fetchPage(0, 'notes')); } catch (er) { notesL = []; say(A.err(er)); }
      paint();
    }
  });
  $('cm-name-set').onclick = function () { A.settingsView(); setTimeout(function () { var n = $('rank-nick'); if (n) { n.scrollIntoView({ block: 'center' }); n.focus(); } }, 300); };

  // ---------- Thao tác trên bài ----------
  async function loadComments(id) {
    var r = await db().from('community_comments').select('id,post_id,parent_id,user_id,author_name,body,created_at').eq('post_id', id).order('created_at').limit(300);
    comments[id] = r.error ? [] : (r.data || []);
    var cids = comments[id].map(function (c) { return c.id; });
    cids.forEach(function (c) { cr[c] = { mine: null, counts: {} }; });
    if (cids.length) {
      var rr = await db().from('community_comment_reactions').select('comment_id, user_id, emoji').in('comment_id', cids).limit(5000);
      (rr.data || []).forEach(function (x) { addReact(cr[x.comment_id], x.emoji, x.user_id === me()); });
    }
    await people(comments[id].map(function (c) { return c.user_id; }));
    if (r.error) say(A.err(r.error));
  }
  $('cm-feed').addEventListener('click', async function (e) {
    var t;
    if ((t = e.target.closest('#cm-feed [data-cm-f]'))) { $('cm-filter').querySelector('[data-cm-f="' + t.getAttribute('data-cm-f') + '"]').click(); window.scrollTo(0, 0); return; }
    if ((t = e.target.closest('[data-cm-open]'))) { focusPost(t.getAttribute('data-cm-open')); return; }
    if ((t = e.target.closest('[data-cm-nmore]'))) {
      var nm0 = t.getAttribute('data-cm-nmore'); noteOpen[nm0] = !noteOpen[nm0]; repaint(nm0);
      if (!noteOpen[nm0]) { var pe = document.querySelector('.cm-post[data-post="' + nm0 + '"]'); if (pe) pe.scrollIntoView({ block: 'nearest' }); }
      return;
    }
    if ((t = e.target.closest('[data-cm-save]'))) {
      var sp = t.getAttribute('data-cm-save');
      if (savedNote[sp]) { window.TWUi.toast('Ghi chú này đã có trong Sổ tay của bạn'); return; }
      t.disabled = true;
      var rs = await db().rpc('community_save_note', { p_post: sp });
      if (rs.error) { t.disabled = false; return say(A.err(rs.error)); }
      var sp0 = findPost(sp);
      if (sp0 && !savedNote[sp]) sp0.save_count = (sp0.save_count || 0) + 1;
      savedNote[sp] = true; repaint(sp);
      topNotes.forEach(function (x) { if (x.id === sp && sp0) x.save_count = sp0.save_count; });
      window.TWUi.toast('Đã lưu vào Sổ tay của bạn');
      return;
    }
    if ((t = e.target.closest('[data-cm-reply]'))) {
      var rp = t.getAttribute('data-post'), nm = t.getAttribute('data-name');
      replyTo[rp] = { id: t.getAttribute('data-cm-reply'), name: nm }; repaint(rp);
      var ri = document.querySelector('[data-cm-cform="' + rp + '"] input');
      if (ri) { ri.value = '@' + nm + ' '; ri.focus(); }
    } else if ((t = e.target.closest('[data-cm-unreply]'))) {
      delete replyTo[t.getAttribute('data-cm-unreply')]; repaint(t.getAttribute('data-cm-unreply'));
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
      var pp = findPost(pid); pp.comment_count = comments[pid].length; repaint(pid);
    } else if ((t = e.target.closest('[data-cm-del]'))) {
      if (!t.classList.contains('confirm')) {
        t.classList.add('confirm'); t.textContent = 'Bấm lần nữa để xoá';
        setTimeout(function () { if (t.isConnected) { t.classList.remove('confirm'); t.textContent = 'Xoá'; } }, 3000);
        return;
      }
      var did = t.getAttribute('data-cm-del'), dp = findPost(did);
      var r3 = await db().from('community_posts').delete().eq('id', did);
      if (r3.error) return say(A.err(r3.error));
      if (dp.images && dp.images.length) db().storage.from(BUCKET).remove(dp.images);
      posts = posts.filter(function (x) { return x.id !== did; });
      if (mine) mine = mine.filter(function (x) { return x.id !== did; });
      if (notesL) notesL = notesL.filter(function (x) { return x.id !== did; });
      delete reports[did]; paint(); repSync();
      say('Đã xoá bài.', true);
    } else if ((t = e.target.closest('[data-cm-report]'))) {
      var rid = t.getAttribute('data-cm-report');
      var r4 = await db().from('community_reports').insert({ post_id: rid });
      if (r4.error && !/duplicate/i.test(r4.error.message || '')) return say(A.err(r4.error));
      reported[rid] = true; repaint(rid);
      say('Đã gửi báo cáo. Quản trị viên sẽ xem lại bài này.', true);
    } else if ((t = e.target.closest('[data-cm-clear]'))) {
      var xid = t.getAttribute('data-cm-clear');
      var r5 = await db().from('community_reports').delete().eq('post_id', xid);
      if (r5.error) return say(A.err(r5.error));
      delete reports[xid]; paint(); repSync();
    } else if ((t = e.target.closest('[data-cm-view]'))) {
      var vp = findPost(t.getAttribute('data-cm-view'));
      try { await signUrls([vp]); } catch (e1) { /* dùng link đang có */ }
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
    var rt = replyTo[id];
    var row = { post_id: id, body: body.slice(0, 500) };
    if (rt) row.parent_id = rt.id;
    var r = await db().from('community_comments').insert(row).select().single();
    if (r.error) { inp.disabled = false; return say(A.err(r.error)); }
    delete replyTo[id];
    (comments[id] = comments[id] || []).push(r.data);
    cr[r.data.id] = { mine: null, counts: {} };
    var p = findPost(id); p.comment_count = comments[id].length;
    repaint(id);
    var again = document.querySelector('[data-cm-cform="' + id + '"] input'); if (again) again.focus();
  });
  $('cm-viewer').onclick = function () { this.hidden = true; $('cm-viewer-img').removeAttribute('src'); };
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !$('cm-viewer').hidden) $('cm-viewer').click(); });

  // ---------- Thông báo (giống Facebook): gộp theo bài/bình luận, chưa đọc nền xanh nhạt ----------
  var NF_DAYS = 60, nfRows = [];
  function nfSince() { return new Date(Date.now() - NF_DAYS * 864e5).toISOString(); }
  function bell(n) {
    var b = $('cm-bell-n'); if (!b) return;
    b.hidden = !n; b.textContent = n > 99 ? '99+' : String(n || '');
    $('cm-bell').setAttribute('aria-label', n ? 'Thông báo, ' + n + ' chưa đọc' : 'Thông báo');
  }
  async function countUnread() {
    var r = await db().from('community_notifications').select('id', { count: 'exact', head: true })
      .eq('read', false).eq('gone', false).gte('created_at', nfSince());
    var n = r.error ? 0 : (r.count || 0);
    if (admin === null) { var a = await db().rpc('is_admin'); admin = !a.error && a.data === true; }
    if (admin) {
      var q = await db().from('community_reports').select('id').gte('created_at', nfSince()).limit(1000);
      var seen = repRead();
      n += (q.data || []).filter(function (x) { return seen.indexOf(x.id) < 0; }).length;
    }
    bell(n);
    return n;
  }
  function groups(rows) {
    var g = {}, order = [];
    rows.forEach(function (n) {
      var k = n.kind + '|' + n.post_id + '|' + (n.kind === 'react_comment' ? n.comment_id : '');
      if (!g[k]) { g[k] = { key: k, kind: n.kind, post_id: n.post_id, comment_id: n.comment_id, items: [] }; order.push(k); }
      g[k].items.push(n);
    });
    return order.map(function (k) { return g[k]; });
  }
  // Gom báo cáo theo bài thành 1 thông báo riêng cho quản trị viên.
  function repGroups(auth) {
    var g = {}, order = [], seen = repRead(), since = nfSince();
    repRows.forEach(function (x) {
      var a = auth[x.post_id]; if (!a || x.created_at < since) return;
      var k = 'report_post|' + x.post_id + '|';
      if (!g[k]) { g[k] = { key: k, kind: 'report_post', post_id: x.post_id, items: [], reasons: [] }; order.push(k); }
      g[k].items.push({ id: 'r:' + x.id, actor_id: a.user_id, actor_name: a.author_name, read: seen.indexOf(x.id) >= 0, created_at: x.created_at });
      if (x.reason) g[k].reasons.push(x.reason);
    });
    return order.map(function (k) { return g[k]; });
  }
  var nfGroups = [];
  var NF_TEXT = {
    react_post: function (e) { return 'đã bày tỏ cảm xúc ' + e + ' về bài viết của bạn'; },
    comment_post: function () { return 'đã bình luận về bài viết của bạn'; },
    reply_comment: function () { return 'đã trả lời bình luận của bạn'; },
    react_comment: function (e) { return 'đã bày tỏ cảm xúc ' + e + ' về bình luận của bạn'; },
    save_note: function () { return 'đã lưu ghi chú của bạn vào Sổ tay'; }
  };
  async function openNotif() {
    A.show('notif-view'); A.say('nf-msg', '');
    $('nf-list').innerHTML = '<p class="muted small" style="margin:8px 2px">Đang tải…</p>';
    var r = await db().from('community_notifications').select('id,actor_id,actor_name,kind,post_id,comment_id,emoji,read,created_at')
      .eq('gone', false).gte('created_at', nfSince()).order('created_at', { ascending: false }).limit(300);
    if (r.error) { $('nf-list').innerHTML = ''; return A.say('nf-msg', A.err(r.error)); }
    nfRows = r.data || [];
    if (admin) await loadReports();
    var pids = nfRows.map(function (n) { return n.post_id; }).concat(repRows.map(function (x) { return x.post_id; }))
      .filter(function (x, i, a) { return a.indexOf(x) === i; });
    var snip = {}, auth = {};
    if (pids.length) {
      var ps = await db().from('community_posts').select('id, user_id, author_name, body, note_title').in('id', pids);
      (ps.data || []).forEach(function (p) { snip[p.id] = ((p.note_title ? p.note_title + ' · ' : '') + (p.body || '')).replace(/\s+/g, ' ').trim().slice(0, 60); auth[p.id] = p; });
    }
    var gs = groups(nfRows).concat(repGroups(auth));
    gs.sort(function (a, b) { return a.items[0].created_at < b.items[0].created_at ? 1 : -1; });
    nfGroups = gs;
    await people(gs.map(function (g) { return g.items[0].actor_id; }));
    $('nf-all').hidden = !gs.some(function (g) { return g.items.some(function (n) { return !n.read; }); });
    if (!gs.length) {
      $('nf-list').innerHTML = '<div class="card empty-card"><svg class="ic"><use href="#i-bell"/></svg><b>Chưa có thông báo</b><p class="muted small">Khi có người thả cảm xúc, bình luận hay trả lời bạn, thông báo sẽ hiện ở đây.</p></div>';
      return;
    }
    $('nf-list').innerHTML = '<div class="list nf-list">' + gs.map(function (g) {
      var first = g.items[0], others = g.items.map(function (x) { return x.actor_id; }).filter(function (x, i, a) { return a.indexOf(x) === i; }).length - 1;
      var emos = g.items.map(function (x) { return x.emoji; }).filter(function (x, i, a) { return x && a.indexOf(x) === i; }).slice(0, 3).map(emo).join('');
      var unread = g.items.some(function (x) { return !x.read; });
      if (g.kind === 'report_post') {
        return '<button type="button" class="li nf-item nf-rep' + (unread ? ' unread' : '') + '" data-nf="' + esc(g.key) + '">' + avatar(first.actor_id, first.actor_name, 44) +
          '<span class="li-t"><span class="nf-t"><svg class="ic nf-flag"><use href="#i-flag"/></svg>Bài viết của <b>' + esc(first.actor_name) + '</b> bị báo cáo' +
          (g.items.length > 1 ? ' (' + g.items.length + ' lượt)' : '') + (snip[g.post_id] ? ': “' + esc(snip[g.post_id]) + (snip[g.post_id].length >= 60 ? '…' : '') + '”' : '') +
          (g.reasons.length ? ' · Lý do: ' + esc(g.reasons.slice(0, 2).join(' · ')) : '') + '</span>' +
          '<small class="' + (unread ? 'nf-new' : '') + '">' + ago(first.created_at) + ' · Chỉ quản trị viên thấy</small></span>' + (unread ? '<span class="nf-dot" aria-label="Chưa đọc"></span>' : '') + '</button>';
      }
      return '<button type="button" class="li nf-item' + (unread ? ' unread' : '') + '" data-nf="' + esc(g.key) + '">' + avatar(first.actor_id, first.actor_name, 44) +
        '<span class="li-t"><span class="nf-t"><b>' + esc(first.actor_name) + '</b>' + (others > 0 ? ' và ' + others + ' người khác' : '') + ' ' + NF_TEXT[g.kind](emos) +
        (snip[g.post_id] ? ': “' + esc(snip[g.post_id]) + (snip[g.post_id].length >= 60 ? '…' : '') + '”' : '') + '</span>' +
        '<small class="' + (unread ? 'nf-new' : '') + '">' + ago(first.created_at) + '</small></span>' + (unread ? '<span class="nf-dot" aria-label="Chưa đọc"></span>' : '') + '</button>';
    }).join('') + '</div>';
  }
  async function markRead(ids) {
    var rep = ids.filter(function (i) { return /^r:/.test(i); });
    ids = ids.filter(function (i) { return !/^r:/.test(i); });
    if (rep.length) {
      repMark(rep.map(function (i) { return i.slice(2); }));
      nfGroups.forEach(function (g) { g.items.forEach(function (n) { if (rep.indexOf(n.id) >= 0) n.read = true; }); });
    }
    if (!ids.length) return countUnread();
    await db().from('community_notifications').update({ read: true }).in('id', ids);
    nfRows.forEach(function (n) { if (ids.indexOf(n.id) >= 0) n.read = true; });
    countUnread();
  }
  // Mở đúng bài (và bình luận) từ thông báo.
  async function focusPost(pid, cid) {
    if (!posts.length || $('community-view').classList.contains('hidden')) await open();
    var p = posts.find(function (x) { return x.id === pid; });
    if (!p) {
      var r = await db().from('community_posts').select('id,user_id,author_name,body,images,like_count,comment_count,created_at,kind,note_title,note_body,save_count,updated_at,hidden').eq('id', pid).maybeSingle();
      if (!r.data) return say('Bài viết này đã bị xoá.');
      p = r.data; posts.unshift(p);
      var l = await db().from('community_likes').select('post_id, user_id, emoji').eq('post_id', pid);
      pr[pid] = { mine: null, counts: {} };
      (l.data || []).forEach(function (x) { addReact(pr[pid], x.emoji || DEF, x.user_id === me()); });
      await signUrls([p]); await people([p.user_id]);
    }
    if (!document.querySelector('.cm-post[data-post="' + pid + '"]')) { filter = 'all'; syncFilter(); paint(); }
    if (cid) { openC[pid] = true; await loadComments(pid); }
    repaint(pid);
    var el = document.querySelector(cid ? '[data-comment="' + cid + '"]' : '.cm-post[data-post="' + pid + '"]') ||
             document.querySelector('.cm-post[data-post="' + pid + '"]');
    if (el) { el.scrollIntoView({ block: 'center' }); el.classList.add('cm-flash'); setTimeout(function () { el.classList.remove('cm-flash'); }, 2200); }
  }
  $('cm-bell').onclick = openNotif;
  $('nf-back').onclick = function () { open(); };
  $('nf-all').onclick = async function () {
    var ids = [];
    nfGroups.forEach(function (g) { g.items.forEach(function (n) { if (!n.read) ids.push(n.id); }); });
    await markRead(ids);
    openNotif();
  };
  $('nf-list').addEventListener('click', async function (e) {
    var b = e.target.closest('[data-nf]'); if (!b) return;
    var g = nfGroups.find(function (x) { return x.key === b.getAttribute('data-nf'); }); if (!g) return;
    markRead(g.items.filter(function (n) { return !n.read; }).map(function (n) { return n.id; }));
    var cid = g.kind === 'comment_post' || g.kind === 'reply_comment' ? g.items[0].comment_id : (g.kind === 'report_post' ? null : g.comment_id);
    await focusPost(g.post_id, cid);
  });

  // ---------- Thả cảm xúc: chạm nhanh = 👍 (chạm lại để bỏ); nhấn giữ / rê chuột = chọn 1 trong 8 biểu tượng ----------
  function postOfComment(cid) {
    for (var pid in comments) if ((comments[pid] || []).some(function (c) { return c.id === cid; })) return pid;
    return null;
  }
  async function react(kind, id, e) {
    var map = kind === 'post' ? pr : cr, o = map[id] || (map[id] = { mine: null, counts: {} });
    var snap = JSON.stringify(o), res = setMine(o, e), pid = kind === 'post' ? id : postOfComment(id);
    window.TWUi.haptic('ok'); repaint(pid);
    var T = kind === 'post' ? 'community_likes' : 'community_comment_reactions', key = kind === 'post' ? 'post_id' : 'comment_id', r;
    if (res.act === 'remove') r = await db().from(T).delete().eq(key, id).eq('user_id', me());
    else if (res.act === 'change') r = await db().from(T).update({ emoji: o.mine }).eq(key, id).eq('user_id', me());
    else { var row = { emoji: o.mine }; row[key] = id; r = await db().from(T).insert(row); }
    if (r && r.error) { map[id] = JSON.parse(snap); repaint(pid); say(A.err(r.error)); }
  }
  var pick = document.createElement('div');
  pick.className = 'cm-picker'; pick.hidden = true; pick.setAttribute('role', 'menu'); pick.setAttribute('aria-label', 'Chọn cảm xúc');
  pick.innerHTML = EMOJI.map(function (e) { return '<button type="button" role="menuitem" data-emo="' + e + '" aria-label="' + e + '">' + emo(e) + '</button>'; }).join('');
  document.body.appendChild(pick);
  var pickFor = null, holdT = null, longFired = false, hideT = null;
  function showPick(btn) {
    clearTimeout(hideT);
    pickFor = { kind: btn.getAttribute('data-react'), id: btn.getAttribute('data-id') };
    pick.hidden = false;
    var r = btn.getBoundingClientRect(), w = pick.offsetWidth, h = pick.offsetHeight;
    var x = Math.max(8, Math.min(window.innerWidth - w - 8, r.left + r.width / 2 - w / 2));
    var y = r.top - h - 8; if (y < 8) y = r.bottom + 8;
    pick.style.left = x + 'px'; pick.style.top = y + 'px';
    var map = pickFor.kind === 'post' ? pr : cr, mine = map[pickFor.id] && map[pickFor.id].mine;
    pick.querySelectorAll('[data-emo]').forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-emo') === mine); });
  }
  function hidePick() { pick.hidden = true; pickFor = null; }
  document.addEventListener('pointerdown', function (e) {
    var b = e.target.closest && e.target.closest('[data-react]');
    if (!b) { if (!pick.contains(e.target)) hidePick(); return; }
    longFired = false; clearTimeout(holdT);
    holdT = setTimeout(function () { longFired = true; showPick(b); window.TWUi.haptic('ok'); }, 420);
  });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach(function (ev) {
    document.addEventListener(ev, function () { clearTimeout(holdT); }, true);
  });
  document.addEventListener('contextmenu', function (e) { if (e.target.closest && e.target.closest('[data-react]')) e.preventDefault(); });
  document.addEventListener('click', function (e) {
    var em = e.target.closest && e.target.closest('[data-emo]');
    if (em && pickFor) { var f = pickFor; hidePick(); return react(f.kind, f.id, em.getAttribute('data-emo')); }
    var b = e.target.closest && e.target.closest('[data-react]');
    if (!b) return;
    e.preventDefault();
    if (longFired) { longFired = false; return; }
    hidePick();
    var kind = b.getAttribute('data-react'), id = b.getAttribute('data-id'), map = kind === 'post' ? pr : cr;
    react(kind, id, (map[id] && map[id].mine) || DEF);
  });
  // Máy tính: rê chuột lên nút Thích để mở bảng chọn.
  document.addEventListener('mouseover', function (e) {
    var b = e.target.closest && e.target.closest('[data-react]');
    if (b && matchMedia('(hover: hover)').matches) { clearTimeout(hideT); hideT = setTimeout(function () { showPick(b); }, 450); }
    else if (!pick.hidden && !(e.target.closest && e.target.closest('.cm-picker'))) { clearTimeout(hideT); hideT = setTimeout(hidePick, 350); }
    else if (!b) clearTimeout(hideT);
  });
  window.addEventListener('scroll', function () { if (!pick.hidden) hidePick(); }, { passive: true });

  window.TWCommunity = { open: open, checkNew: checkNew, openPost: function (id) { return focusPost(id); } };
})();
