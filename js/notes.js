// Sổ tay: ghi chú tự do của riêng bạn (ngữ pháp, mẫu câu, việc cần nhớ…). Tự lưu khi gõ.
(function () {
  'use strict';
  var A = window.TWApp;
  var $ = function (id) { return document.getElementById(id); };
  var pubIds = {}, list = [], cur = null, timer = null, saving = null, q = '';
  var shared = null, shareAsk = false; // bài Cộng đồng của ghi chú đang mở (nếu đã từng công khai)

  function db() { return A.db(); }
  function esc(s) { return A.esc(s); }
  function fmt(t) {
    var d = new Date(t), now = new Date();
    if (d.toDateString() === now.toDateString()) return d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
    var p2 = function (x) { return (x < 10 ? '0' : '') + x; };
    return p2(d.getDate()) + '/' + p2(d.getMonth() + 1) + (d.getFullYear() === now.getFullYear() ? '' : '/' + d.getFullYear());
  }
  function firstLine(n) {
    var t = (n.title || '').trim();
    if (t) return t;
    var b = (n.body || '').trim().split('\n')[0];
    return b ? b.slice(0, 60) : 'Ghi chú trống';
  }
  function preview(n) {
    var b = (n.body || '').replace(/\s+/g, ' ').trim();
    if (!(n.title || '').trim()) b = (n.body || '').trim().split('\n').slice(1).join(' ').replace(/\s+/g, ' ').trim();
    return b.slice(0, 90);
  }

  async function load() {
    var r = await db().from('notes').select('id,title,body,pinned,created_at,updated_at')
      .order('pinned', { ascending: false }).order('updated_at', { ascending: false });
    if (r.error) throw r.error;
    list = r.data || [];
    pubIds = {};
    var pp = await db().from('community_posts').select('note_id').eq('kind', 'note').eq('hidden', false).eq('user_id', A.session().user.id);
    (pp.data || []).forEach(function (x) { if (x.note_id) pubIds[x.note_id] = true; });
  }

  function paintList() {
    var key = q.trim().toLowerCase();
    var rows = list.filter(function (n) {
      return !key || ((n.title || '') + '\n' + (n.body || '')).toLowerCase().indexOf(key) >= 0;
    });
    $('notes-count').textContent = list.length ? list.length + ' ghi chú' : '';
    $('notes-search-wrap').hidden = list.length < 4 && !key;
    if (!list.length) {
      $('notes-list').innerHTML = '<div class="card empty-card"><svg class="ic"><use href="#i-sticky-note"/></svg>' +
        '<b>Chưa có ghi chú nào</b><p class="muted small">Ghi lại ngữ pháp, mẫu câu hay điều bạn muốn nhớ. Chỉ bạn xem được.</p></div>';
      return;
    }
    if (!rows.length) { $('notes-list').innerHTML = '<p class="muted small" style="margin:8px 2px">Không thấy ghi chú nào khớp "' + esc(q) + '".</p>'; return; }
    $('notes-list').innerHTML = '<div class="list">' + rows.map(function (n) {
      return '<button type="button" class="li" data-note="' + n.id + '">' +
        '<span class="li-t"><b>' + (pubIds[n.id] ? '<svg class="ic note-pin note-pub" aria-label="Công khai"><use href="#i-users"/></svg>' : '') + (n.pinned ? '<svg class="ic note-pin" aria-label="Đã ghim"><use href="#i-pin"/></svg>' : '') + esc(firstLine(n)) + '</b><small>' + esc(fmt(n.updated_at)) +
        (preview(n) ? ' · ' + esc(preview(n)) : '') + '</small></span>' +
        '<svg class="ic chev"><use href="#i-chevron-right"/></svg></button>';
    }).join('') + '</div>';
  }

  async function open() {
    A.show('notes-view');
    $('notes-list').innerHTML = '<p class="muted small" style="margin:8px 2px">Đang tải…</p>';
    try { await load(); paintList(); }
    catch (e) { $('notes-list').innerHTML = '<div class="msg err">' + esc(A.err(e)) + '</div>'; }
  }

  function status(t) { $('note-status').textContent = t || ''; }
  function grow() { var b = $('note-body'); b.style.height = 'auto'; b.style.height = Math.max(240, b.scrollHeight + 2) + 'px'; }

  function edit(n) {
    cur = n;
    $('note-title').value = n.title || '';
    $('note-body').value = n.body || '';
    paintPin();
    status(n.id ? 'Sửa lần cuối ' + fmt(n.updated_at) : 'Ghi chú mới');
    A.show('note-view');
    grow();
    shared = null; shareAsk = false; paintShare();
    loadShare();
    if (!n.id) setTimeout(function () { $('note-title').focus(); }, 50);
  }
  function paintPin() {
    var b = $('note-pin');
    b.classList.toggle('on', !!cur.pinned);
    b.setAttribute('aria-pressed', cur.pinned ? 'true' : 'false');
    b.lastChild.textContent = cur.pinned ? 'Bỏ ghim' : 'Ghim';
  }

  function dirty() { return cur && ($('note-title').value !== (cur.title || '') || $('note-body').value !== (cur.body || '')); }
  function schedule() { clearTimeout(timer); status('Đang gõ…'); timer = setTimeout(save, 800); }

  async function save() {
    clearTimeout(timer);
    if (!cur) return;
    if (saving) await saving;
    if (!dirty() && cur.id) return;
    var title = $('note-title').value.slice(0, 120), body = $('note-body').value;
    if (!cur.id && !title.trim() && !body.trim()) return; // không lưu ghi chú trống
    var now = new Date().toISOString();
    status('Đang lưu…');
    saving = (async function () {
      var r = cur.id
        ? await db().from('notes').update({ title: title, body: body, pinned: !!cur.pinned, updated_at: now }).eq('id', cur.id).select().single()
        : await db().from('notes').insert({ title: title, body: body, pinned: !!cur.pinned }).select().single();
      if (r.error) { status('Chưa lưu được: ' + A.err(r.error)); return; }
      cur = r.data;
      status('Đã lưu ' + fmt(cur.updated_at));
      await syncShare();
    })();
    await saving; saving = null;
  }

  // ---------- Công khai / Riêng tư (kiểu Facebook) ----------
  // Công khai = 1 bài loại ghi chú trên Cộng đồng, tự cập nhật khi bạn sửa. Riêng tư = ẩn bài (giữ cảm xúc, bình luận, lượt lưu).
  var COLS = 'id,note_body,note_title,save_count,like_count,comment_count,hidden';
  async function loadShare() {
    var id = cur && cur.id; if (!id) return;
    var r = await db().from('community_posts').select(COLS).eq('note_id', id).eq('kind', 'note').maybeSingle();
    if (!cur || cur.id !== id) return;
    shared = r.error ? null : r.data; paintShare();
  }
  function isPublic() { return !!(shared && !shared.hidden); }
  function paintShare() {
    var box = $('note-share'), pub = isPublic();
    $('note-privacy').textContent = pub ? 'Tự lưu khi bạn gõ. Ghi chú công khai: mọi người thấy bản mới nhất.' : 'Tự lưu khi bạn gõ. Chỉ bạn xem được.';
    var seg = '<div class="segc ns-seg" role="radiogroup" aria-label="Ai xem được ghi chú này">' +
      '<button type="button" role="radio" aria-checked="' + !pub + '" class="' + (pub ? '' : 'on') + '" data-ns="private"><svg class="ic"><use href="#i-lock"/></svg>Riêng tư</button>' +
      '<button type="button" role="radio" aria-checked="' + pub + '" class="' + (pub ? 'on' : '') + '" data-ns="public"><svg class="ic"><use href="#i-users"/></svg>Công khai</button></div>';
    var info;
    if (shareAsk) {
      info = '<div class="ns-ask"><b>Công khai ghi chú này?</b><small>Mọi người trong Cộng đồng Tageswort sẽ xem, thả cảm xúc, bình luận và lưu bản sao vào Sổ tay của họ. Bạn sửa ghi chú thì bài tự cập nhật. Chuyển lại Riêng tư bất cứ lúc nào.</small>' +
        '<div class="ns-act"><button type="button" class="btn sm" data-ns="go">Công khai</button><button type="button" class="btn sec sm" data-ns="cancel">Huỷ</button></div></div>';
    } else if (pub) {
      info = '<div class="ns-stats"><span><svg class="ic"><use href="#i-star"/></svg>' + (shared.save_count || 0) + ' lưu</span>' +
        '<span>' + (shared.like_count || 0) + ' cảm xúc</span><span>' + (shared.comment_count || 0) + ' bình luận</span>' +
        '<button type="button" class="link" data-ns="view">Xem trên Cộng đồng</button></div>';
    } else {
      info = '<small class="muted ns-hint">Chuyển sang Công khai để chia sẻ cách hiểu của bạn với cộng đồng.</small>';
    }
    box.className = 'note-share card' + (pub ? ' on' : '');
    box.innerHTML = seg + info;
  }
  // Ghi chú công khai: sửa xong (đã tự lưu) thì bài trên Cộng đồng cập nhật theo.
  async function syncShare() {
    if (!isPublic() || !cur || !cur.id) return;
    if (shared.note_body === (cur.body || '') && shared.note_title === (cur.title || '')) return;
    var r = await db().from('community_posts').update({ note_title: (cur.title || '').slice(0, 120), note_body: (cur.body || '').slice(0, 20000) }).eq('id', shared.id).select(COLS).single();
    if (!r.error) shared = r.data;
  }
  $('note-share').addEventListener('click', async function (e) {
    var b = e.target.closest('[data-ns]'); if (!b) return;
    var k = b.getAttribute('data-ns');
    if (k === 'view') { await save(); return window.TWCommunity.openPost(shared.id); }
    if (k === 'public') { if (!isPublic()) { shareAsk = true; paintShare(); } return; }
    if (k === 'cancel') { shareAsk = false; return paintShare(); }
    if (k === 'private' && !isPublic()) { shareAsk = false; return paintShare(); }
    b.disabled = true;
    try {
      await save();
      var r;
      if (k === 'go') {
        if (!cur.id) throw new Error('Ghi chú trống, hãy viết gì đó trước khi công khai.');
        var title = (cur.title || '').slice(0, 120), body = cur.body || '';
        if (body.length > 20000) throw new Error('Ghi chú dài quá 20000 ký tự.');
        r = shared
          ? await db().from('community_posts').update({ hidden: false, note_title: title, note_body: body }).eq('id', shared.id).select(COLS).single()
          : await db().from('community_posts').insert({ kind: 'note', note_id: cur.id, note_title: title, note_body: body }).select(COLS).single();
        if (r.error) throw r.error;
        shared = r.data; shareAsk = false;
        window.TWUi.toast('Ghi chú đã công khai trên Cộng đồng');
      } else if (k === 'private') {
        r = await db().from('community_posts').update({ hidden: true }).eq('id', shared.id).select(COLS).single();
        if (r.error) throw r.error;
        shared = r.data;
        window.TWUi.toast('Ghi chú đã chuyển về Riêng tư');
      }
    } catch (ex) { status(A.err(ex)); }
    finally { b.disabled = false; paintShare(); }
  });

  async function back() {
    await save();
    open();
  }

  $('notes-new').onclick = function () { edit({ id: null, title: '', body: '', pinned: false }); };
  $('notes-list').addEventListener('click', function (e) {
    var b = e.target.closest('[data-note]'); if (!b) return;
    var n = list.find(function (x) { return x.id === b.getAttribute('data-note'); });
    if (n) edit(Object.assign({}, n));
  });
  $('notes-search').addEventListener('input', function () { q = this.value; paintList(); });
  $('note-title').addEventListener('input', schedule);
  $('note-body').addEventListener('input', function () { grow(); schedule(); });
  $('note-back').onclick = back;
  $('note-pin').onclick = async function () {
    cur.pinned = !cur.pinned; paintPin();
    if (cur.id) {
      var r = await db().from('notes').update({ pinned: cur.pinned }).eq('id', cur.id);
      if (r.error) { cur.pinned = !cur.pinned; paintPin(); status('Chưa lưu được: ' + A.err(r.error)); }
    } else save();
  };
  $('note-del').onclick = async function () {
    if (!cur.id) { cur = null; return open(); }
    var b = $('note-del');
    if (!b.classList.contains('confirm')) {
      b.classList.add('confirm'); b.lastChild.textContent = 'Bấm lần nữa để xoá';
      setTimeout(function () { b.classList.remove('confirm'); b.lastChild.textContent = 'Xoá'; }, 3000);
      return;
    }
    clearTimeout(timer);
    if (shared) await db().from('community_posts').delete().eq('id', shared.id); // xoá ghi chú thì gỡ luôn bài công khai
    var r = await db().from('notes').delete().eq('id', cur.id);
    if (r.error) return status('Chưa xoá được: ' + A.err(r.error));
    cur = null; open();
  };
  // Rời trang hoặc chuyển tab giữa chừng: lưu ngay.
  document.addEventListener('visibilitychange', function () { if (document.hidden && dirty()) save(); });

  window.TWNotes = { open: open, leave: function () { if (dirty()) save(); } };
})();
