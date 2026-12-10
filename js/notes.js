// Sổ tay: ghi chú tự do của riêng bạn (ngữ pháp, mẫu câu, việc cần nhớ…). Tự lưu khi gõ.
(function () {
  'use strict';
  var A = window.TWApp;
  var $ = function (id) { return document.getElementById(id); };
  var list = [], cur = null, timer = null, saving = null, q = '';
  var shared = null, shareAsk = false, stopArm = false; // bài chia sẻ của ghi chú đang mở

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
        '<span class="li-t"><b>' + (n.pinned ? '<svg class="ic note-pin" aria-label="Đã ghim"><use href="#i-pin"/></svg>' : '') + esc(firstLine(n)) + '</b><small>' + esc(fmt(n.updated_at)) +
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
    shared = null; shareAsk = false; stopArm = false; paintShare();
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
    })();
    await saving; saving = null;
  }

  // ---------- Chia sẻ lên Cộng đồng ----------
  async function loadShare() {
    var id = cur && cur.id; if (!id) return;
    var r = await db().from('community_posts').select('id,body,note_title,save_count,like_count,comment_count,created_at,updated_at')
      .eq('note_id', id).eq('kind', 'note').maybeSingle();
    if (!cur || cur.id !== id) return;
    shared = r.error ? null : r.data; paintShare();
  }
  function changed() { return shared && (shared.body !== ($('note-body').value || '') || shared.note_title !== ($('note-title').value || '')); }
  function paintShare() {
    var box = $('note-share'), has = cur && (cur.id || $('note-title').value.trim() || $('note-body').value.trim());
    $('note-privacy').textContent = shared ? 'Tự lưu khi bạn gõ. Ghi chú này đang được chia sẻ lên Cộng đồng.' : 'Tự lưu khi bạn gõ. Chỉ bạn xem được.';
    if (!has) { box.hidden = true; return; }
    box.hidden = false;
    if (!shared) {
      box.className = 'note-share card';
      box.innerHTML = shareAsk
        ? '<div class="ns-t"><b>Chia sẻ ghi chú này lên Cộng đồng?</b><small>Mọi người sẽ xem được, thả cảm xúc, bình luận và lưu một bản sao vào Sổ tay của họ. Bạn có thể cập nhật hoặc ngừng chia sẻ bất cứ lúc nào.</small></div>' +
          '<div class="ns-act"><button type="button" class="btn sm" data-ns="go"><svg class="ic"><use href="#i-share-2"/></svg>Đồng ý chia sẻ</button>' +
          '<button type="button" class="btn sec sm" data-ns="cancel">Huỷ</button></div>'
        : '<div class="ns-t"><b>Chia sẻ lên Cộng đồng</b><small>Để mọi người cùng học theo cách hiểu của bạn.</small></div>' +
          '<div class="ns-act"><button type="button" class="btn sec sm" data-ns="ask"><svg class="ic"><use href="#i-share-2"/></svg>Chia sẻ</button></div>';
      return;
    }
    var st = [shared.save_count ? shared.save_count + ' lượt lưu' : '', shared.like_count ? shared.like_count + ' cảm xúc' : '', shared.comment_count ? shared.comment_count + ' bình luận' : ''].filter(Boolean).join(' · ');
    box.className = 'note-share card on';
    box.innerHTML = '<div class="ns-t"><b><svg class="ic"><use href="#i-share-2"/></svg>Đang chia sẻ trên Cộng đồng</b><small>' +
      (changed() ? 'Bạn đã sửa ghi chú. Bấm Cập nhật bài để mọi người thấy bản mới.' : (st || 'Chưa có tương tác nào.')) + '</small></div>' +
      '<div class="ns-act">' + (changed() ? '<button type="button" class="btn sm" data-ns="update">Cập nhật bài</button>' : '') +
      '<button type="button" class="btn sec sm" data-ns="view">Xem bài</button>' +
      '<button type="button" class="btn sec sm danger-t' + (stopArm ? ' confirm' : '') + '" data-ns="stop">' + (stopArm ? 'Bấm lần nữa để gỡ' : 'Ngừng chia sẻ') + '</button></div>';
  }
  $('note-share').addEventListener('click', async function (e) {
    var b = e.target.closest('[data-ns]'); if (!b) return;
    var k = b.getAttribute('data-ns');
    if (k === 'ask') { shareAsk = true; return paintShare(); }
    if (k === 'cancel') { shareAsk = false; return paintShare(); }
    if (k === 'view') { await save(); return window.TWCommunity.openPost(shared.id); }
    b.disabled = true;
    try {
      await save();
      if (!cur.id) throw new Error('Ghi chú trống, chưa chia sẻ được.');
      var title = ($('note-title').value || '').slice(0, 120), body = $('note-body').value || '';
      if (!title.trim() && !body.trim()) throw new Error('Ghi chú trống, chưa chia sẻ được.');
      if (body.length > 20000) throw new Error('Ghi chú dài quá 20000 ký tự.');
      var r;
      if (k === 'go') {
        r = await db().from('community_posts').insert({ kind: 'note', note_id: cur.id, note_title: title, body: body }).select('id,body,note_title,save_count,like_count,comment_count,created_at,updated_at').single();
        if (r.error) throw r.error;
        shared = r.data; shareAsk = false;
        window.TWUi.toast('Đã chia sẻ lên Cộng đồng');
      } else if (k === 'update') {
        r = await db().from('community_posts').update({ note_title: title, body: body }).eq('id', shared.id).select('id,body,note_title,save_count,like_count,comment_count,created_at,updated_at').single();
        if (r.error) throw r.error;
        shared = r.data;
        window.TWUi.toast('Đã cập nhật bài chia sẻ');
      } else if (k === 'stop') {
        if (!stopArm) { stopArm = true; paintShare(); setTimeout(function () { if (stopArm) { stopArm = false; paintShare(); } }, 3000); return; }
        r = await db().from('community_posts').delete().eq('id', shared.id);
        if (r.error) throw r.error;
        shared = null; stopArm = false;
        window.TWUi.toast('Đã ngừng chia sẻ');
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
  $('note-title').addEventListener('input', function () { schedule(); paintShare(); });
  $('note-body').addEventListener('input', function () { grow(); schedule(); paintShare(); });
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
    var r = await db().from('notes').delete().eq('id', cur.id);
    if (r.error) return status('Chưa xoá được: ' + A.err(r.error));
    cur = null; open();
  };
  // Rời trang hoặc chuyển tab giữa chừng: lưu ngay.
  document.addEventListener('visibilitychange', function () { if (document.hidden && dirty()) save(); });

  window.TWNotes = { open: open, leave: function () { if (dirty()) save(); } };
})();
