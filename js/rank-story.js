// "Hạt giống cuối cùng": phần truyện của Đấu xếp hạng (7 chương, cây Yggdrasil, lá từ vựng, thẻ Khoe).
// Chỉ ĐỌC kết quả hạng, không tính và không ghi điểm. Mọi thứ suy ra từ dữ liệu máy chủ đã có:
//  - chương và dáng cây: rank_state.best_tier (chỉ tăng, tụt hạng không mất);
//  - lá, ngày tưới, lá vàng: rank_events (mỗi lượt được tính điểm). Suy ra nên mở hai tab, tải lại hay đổi máy không bao giờ trùng.
// Riêng "đã xem mở đầu / đã đọc chương nào" lưu trên từng máy (localStorage), chỉ để hiện dấu chấm chương mới.
(function (root) {
  'use strict';
  // Mốc lá vàng chỉ tính từ khi có hành trình này; 5★, 10★ đạt trước đó không được cấp bù.
  var SINCE = '2026-12-25T00:00:00+01:00';
  var TOP = 13, GOLD_STEP = 5;
  var TREES = [
    { id: 'CAY-1', name: 'Mầm non' }, { id: 'CAY-2', name: 'Cây non' },
    { id: 'CAY-3', name: 'Cổ thụ' }, { id: 'CAY-4', name: 'Tán vàng' }
  ];
  var TREE_OF = [0, 0, 1, 1, 2, 2, 3]; // theo chặng 1–7
  var INTRO = { img: 'LU-KHACH', title: 'Mở đầu', alt: 'Lữ Khách trùm mũ xanh, quàng khăn đỏ, tay cầm đèn',
    text: 'Đến một vùng đất lạ, Lữ Khách chẳng hiểu ai nói gì. Giữa bao lời xa lạ, một ông lão lặng lẽ chìa bàn tay ra.' };
  var CHAPTERS = [
    { img: 'C1', de: 'Was bedeutet das?', vi: 'Điều đó có nghĩa là gì?', alt: 'Lữ Khách nâng hạt giống phát sáng bên hồ, sóc Ratatosk ngước nhìn',
      text: 'Ông lão trao một hạt giống rồi khuất dần trong sương. Sóc Ratatosk ở lại, vểnh tai chờ tiếng nói đầu tiên.' },
    { img: 'C2', de: 'Ich gieße die Pflanze.', vi: 'Tôi tưới cây.', alt: 'Urd và Lữ Khách tưới mầm cây, rồng Lãng Quên cuộn mình dưới rễ',
      text: 'Dưới đất, rồng Lãng Quên gặm rễ. Ngày nào Lữ Khách cũng cùng Urd tưới cây và ôn lại những từ đã học.' },
    { img: 'C3', de: 'Jetzt fällt es mir wieder ein.', vi: 'Giờ tôi nhớ ra rồi.', alt: 'Lữ Khách khum tay uống nước giếng, Mímir ngồi bên cạnh',
      text: 'Lữ Khách khum tay uống nước giếng của Mímir. Một từ ngỡ đã quên chợt trở về trên đầu lưỡi.' },
    { img: 'C4', de: 'Das ist mein erstes Wort.', vi: 'Đây là từ đầu tiên của tôi.', alt: 'Quạ Hugin đậu trên tay Lữ Khách, quạ Munin bay tới ngậm lá vàng',
      text: 'Hugin vừa đậu xuống tay, Munin đã mang về một lá vàng. Lữ Khách nhận ra từ đầu tiên mình học.' },
    { img: 'C5', de: 'Schritt für Schritt komme ich weiter.', vi: 'Từng bước một, tôi tiến lên.', alt: 'Lữ Khách cưỡi ngựa tám chân Sleipnir vượt bão tuyết',
      text: 'Giữa bão tuyết, ngọn đèn chỉ soi được một quãng ngắn. Cứ từng quãng như thế, Sleipnir đã vượt cả dãy núi.' },
    { img: 'C6', de: 'Guten Morgen!', vi: 'Chào buổi sáng!', alt: 'Heimdall hạ tù và chào Lữ Khách bên cầu Bifröst',
      text: 'Heimdall hạ tù và. Giữa tiếng gió trên cầu Bifröst, Lữ Khách nghe rõ một lời chào và biết cách đáp lại.' },
    { img: 'C7', de: 'Jetzt verstehe ich dich.', vi: 'Giờ tôi hiểu ông nói gì rồi.', alt: 'Lữ Khách và Odin đứng trên ban công Asgard nhìn cây vàng',
      text: 'Ông lão năm ấy chính là Odin. Từ ban công Asgard, cả hai nhìn xuống tán cây sáng rực những từ đã học.' }
  ];

  // ---------- Phần tính thuần (có kiểm thử: tests/rank-story.test.js) ----------
  function rankIdx(t) { return Math.min(6, Math.floor(Math.min(t, TOP) / 2)); }
  function peak(s) { return Math.max(s.best_tier || 0, s.tier || 0); }
  function hasProgress(s) { return !!(s && (peak(s) > 0 || s.points > 0)); }
  function treeOf(s) { return TREE_OF[rankIdx(peak(s))]; }
  // Mốc lá vàng: 5★, 10★, 15★… Trả về số sao, hoặc 0.
  function goldStar(tier) { var n = tier - TOP; return n > 0 && n % GOLD_STEP === 0 ? n : 0; }
  function keyOf(e) { return e.item_key || (e.word_id ? 'w:' + e.word_id : ''); }
  // Ngày học tính theo giờ Đức, giống giới hạn 3 lượt/ngày ở máy chủ.
  function berlinDay(d) { return new Date(d).toLocaleDateString('en-CA', { timeZone: 'Europe/Berlin' }); }

  // events: các lượt đúng có tính điểm, cũ trước mới sau. Trả về mỗi mục đúng một lá, lá mới nhất trước.
  function deriveLeaves(events, since) {
    var by = {}, list = [], seen = {}, from = Date.parse(since || SINCE);
    events.forEach(function (e) {
      var k = keyOf(e), verb = k.slice(0, 2) === 'v:', leaf = null;
      if (k && (verb || e.word_id)) { // từ đã xoá khỏi Kho từ: máy chủ để word_id trống, không hiện lá
        leaf = by[k];
        if (!leaf) { leaf = by[k] = { key: k, word: verb ? null : e.word_id, verb: verb ? k.slice(2) : null, first: e.created_at, gold: [] }; list.push(leaf); }
        leaf.last = e.created_at;
      }
      var star = e.event === 'len_hang' ? goldStar(e.tier_after) : 0;
      if (star && !seen[star]) { // chỉ lần đầu đạt mốc mới tính, tụt rồi lên lại thì không
        seen[star] = 1;
        if (leaf && Date.parse(e.created_at) >= from) leaf.gold.push(star);
      }
    });
    return list.reverse();
  }
  // Từ dài hơn khoảng trống giữa lá thì viết xuống dưới lá.
  function fitsLeaf(t) { return t.length <= 20 && t.split(' ').every(function (x) { return x.length <= 10; }); }

  var pure = { CHAPTERS: CHAPTERS, TREES: TREES, SINCE: SINCE, peak: peak, hasProgress: hasProgress, treeOf: treeOf, goldStar: goldStar, berlinDay: berlinDay, deriveLeaves: deriveLeaves, fitsLeaf: fitsLeaf, rankIdx: rankIdx };
  if (typeof module !== 'undefined' && module.exports) { module.exports = pure; return; }

  // ---------------- Trình duyệt ----------------
  var A = window.TWApp, R = window.TWRank;
  var $ = function (id) { return document.getElementById(id); };
  var icon = function (n, c) { return window.TWIcon(n, c); };
  var calm = window.matchMedia('(prefers-reduced-motion: reduce)');
  function esc(s) { return A.esc(s); }
  function db() { return A.db(); }
  function me() { var s = A.session(); return s && s.user.id; }
  function state() { return R.state(); }

  // ---------- Đã xem gì (trên máy này) ----------
  function recKey() { return 'tw_rank_story_' + me(); }
  function rec() { try { return JSON.parse(localStorage.getItem(recKey()) || 'null'); } catch (e) { return null; } }
  function saveRec(r) { try { localStorage.setItem(recKey(), JSON.stringify(r)); } catch (e) {} }
  function patch(o) { saveRec(Object.assign({ intro: false, read: [], tree: 0 }, rec(), o)); }
  // Lần đầu gặp trên máy này: người đã có thành tích coi như đã xem hết tới đỉnh, không báo lại chuyện cũ.
  // Trả về true nếu là người mới tinh, cần cho xem mở đầu.
  function sync(s) {
    if (rec()) return false;
    if (hasProgress(s)) {
      var read = []; for (var i = 0; i <= rankIdx(peak(s)); i++) read.push(i);
      saveRec({ intro: true, read: read, tree: treeOf(s) });
      return false;
    }
    if (s.enabled) { saveRec({ intro: false, read: [], tree: 0 }); return true; }
    return false;
  }
  function opened(s, i) { return i === 0 ? s.enabled || hasProgress(s) || !!rec() : i <= rankIdx(peak(s)) && hasProgress(s); }
  function isNew(s, i) { var r = rec(); return !!r && opened(s, i) && r.read.indexOf(i) < 0; }
  function unread(s) { return CHAPTERS.some(function (c, i) { return isNew(s, i); }); }

  // ---------- Hộp thoại (truyện, lá, luật chơi, khoe) ----------
  // <dialog> của trình duyệt: giữ tiêu điểm bên trong, Esc để đóng, đóng xong trả tiêu điểm về nút đã bấm.
  var dlg = document.createElement('dialog');
  dlg.className = 'rk-dlg';
  document.body.appendChild(dlg);
  var onClose = null;
  function openDlg(label, html, closed) {
    onClose = null;
    dlg.setAttribute('aria-label', label);
    dlg.innerHTML = '<div class="rk-dlg-in"><button type="button" class="icon-round rk-x" data-close aria-label="Đóng">' + icon('x') + '</button>' + html + '</div>';
    if (dlg.open) dlg.querySelector('.rk-x').focus(); else dlg.showModal();
    dlg.firstElementChild.scrollTop = 0;
    onClose = closed || null;
  }
  dlg.addEventListener('close', function () { var f = onClose; onClose = null; dlg.innerHTML = ''; if (f) f(); });
  dlg.addEventListener('click', function (e) { if (e.target === dlg || e.target.closest('[data-close]')) dlg.close(); });

  // ---------- Truyện ----------
  var SCENE = '(min-width: 600px) 520px, 100vw';
  function scene(c, body) {
    return R.img(c.img, SCENE, 'rk-scene', esc(c.alt)) + '<div class="rk-read">' + body + '</div>';
  }
  function intro() {
    if (state().enabled || hasProgress(state())) patch({ intro: true }); // xem thử khi chưa bật thì chưa tính
    openDlg('Mở đầu', scene(INTRO, '<span class="rk-cap">Hạt giống cuối cùng</span><h2>' + INTRO.title + '</h2><p>' + INTRO.text + '</p>' +
      '<div class="rk-actions">' + (opened(state(), 0) ? '<button type="button" class="btn gold" data-ch="0">Đọc chương 1</button><button type="button" class="btn sec" data-close>Bỏ qua</button>'
        : '<button type="button" class="btn gold" data-close>Tiếp tục học</button>') + '</div>'));
  }
  function chapter(i) {
    var s = state(), c = CHAPTERS[i], r = rec();
    if (!s || !c || !opened(s, i)) return;
    var first = isNew(s, i) && i === 0 && !hasProgress(s);
    if (!r || r.read.indexOf(i) < 0) patch({ read: (r ? r.read : []).concat(i) });
    var next = opened(s, i + 1) && CHAPTERS[i + 1] ? '<button type="button" class="btn sec" data-ch="' + (i + 1) + '">Chương ' + (i + 2) + icon('chevron-right') + '</button>' : '';
    openDlg('Chương ' + (i + 1) + ': ' + R.NAMES[i], scene(c,
      '<div class="rk-read-h"><div><span class="rk-cap">Chặng ' + (i + 1) + '</span><h2>' + R.NAMES[i] + '</h2></div>' + R.badge(i * 2, 64) + '</div><p>' + c.text + '</p>' +
      '<div class="rk-de"><button type="button" class="rk-de-t" aria-expanded="false" data-mean><b lang="de">' + c.de + '</b><small>Chạm để xem nghĩa</small></button>' +
      '<button type="button" class="icon-round" data-say="' + esc(c.de) + '" aria-label="Nghe câu tiếng Đức">' + icon('volume-2') + '</button></div>' +
      '<div class="rk-actions"><button type="button" class="btn gold" data-close>Tiếp tục học</button>' + next + '</div>'),
      function () { R.paint(); if (first) R.open('hanh-trinh'); });
    dlg.querySelector('[data-mean]').onclick = function () { this.setAttribute('aria-expanded', 'true'); this.querySelector('small').textContent = c.vi; };
  }

  // ---------- Hành trình ----------
  function journeyOpen() { return !$('rank-view').classList.contains('hidden') && !$('rk-journey').hidden; }
  function paintNow() { if (journeyOpen()) journey(); }
  function journey() {
    var s = state(), box = $('rk-journey');
    if (!s) { box.innerHTML = '<p class="muted">Đang tải…</p>'; return; }
    var cur = rankIdx(s.tier), top = peak(s), t = treeOf(s), r = rec(), had = hasProgress(s);
    if (!box.querySelector('.rk-tree')) box.innerHTML = '<div class="rk-left"><div class="rk-tree"></div><div class="rk-now"></div></div><div class="rk-right"><h2 class="rk-h">Bảy chặng tới Asgard</h2><ol class="rk-steps"></ol></div>';
    var held = document.activeElement && box.contains(document.activeElement) ? document.activeElement.getAttribute('data-ch') : null;
    paintTree(box.querySelector('.rk-tree'), t, r);
    box.querySelector('.rk-now').innerHTML = '<div class="rk-hero-b">' + R.badge(s.tier, 76) + '</div>' +
      (s.enabled ? '<span class="rk-cap">' + (top > s.tier ? 'Hạng hiện tại' : TREES[t].name) + '</span>' + R.nameHtml(s.tier) + '<div class="rk-sub">' + R.posHtml() + R.shieldsHtml(s) + '</div>' +
          (top > s.tier ? '<div class="rk-sub">Chặng cao nhất: ' + esc(R.label(top)) + ' · ' + TREES[t].name + '</div>' : '') + R.x2Html() + R.progHtml(s)
        : '<b class="rk-name">Đang tắt</b><div class="rk-sub">' + (had ? 'Vẫn giữ ' + esc(R.label(s.tier)) + ' · ' + s.points + ' điểm' : 'Bật xếp hạng để bắt đầu hành trình') + '</div>') +
      '<div class="rk-actions">' + (s.enabled ? R.farmBtn() + '<button type="button" class="btn sec rk-small" data-rk-share>' + icon('share-2') + 'Khoe</button>'
        : '<button type="button" class="btn gold" data-rank-enable>Bật xếp hạng</button>') + '</div>' +
      (s.enabled ? '<div class="rk-care" id="rk-care"></div>' : '');
    box.querySelector('.rk-steps').innerHTML = '<li class="rk-step"><span class="rk-badge rk-seed" style="--b:52px">' + icon('sprout') + '</span><span class="t"><b>Mở đầu</b><small>Một vùng đất lạ</small></span><button type="button" class="btn sm sec" data-rk-intro>Đọc</button></li>' +
      CHAPTERS.map(function (c, i) {
        var ok = opened(s, i), here = s.enabled && i === cur, fresh = isNew(s, i);
        return '<li class="rk-step' + (here ? ' cur' : '') + (ok ? '' : ' lock') + '"' + (here ? ' aria-current="step"' : '') + '>' +
          (ok ? R.badge(i * 2, 52) : '<span class="rk-badge" style="--b:52px">' + R.img('KHUNG', '52px') + '</span>') +
          '<span class="t"><b>' + R.NAMES[i] + '</b><small>' + (here ? '<em>Bạn ở đây</em>' : ok ? 'Đã mở' : icon('lock') + 'Chưa mở · Đạt ' + R.NAMES[i] + ' II') + '</small></span>' +
          (ok ? '<button type="button" class="btn sm sec" data-ch="' + i + '" aria-label="' + (fresh ? 'Đọc chương mới ' : 'Đọc lại chương ') + R.NAMES[i] + '">' + (fresh ? '<i class="rk-dot"></i>Đọc' : 'Đọc lại') + '</button>' : '') + '</li>';
      }).join('');
    if (s.enabled) paintCare();
    if (held !== null) { var back = box.querySelector('[data-ch="' + held + '"]'); if (back) back.focus({ preventScroll: true }); }
  }
  // Cây đổi dáng: hiện dáng cũ rồi hoà mờ sang dáng mới sau khi ảnh tải xong.
  function repaintTree() { document.querySelectorAll('.rk-tree').forEach(function (el) { el.removeAttribute('data-t'); }); }
  function paintTree(el, t, r) {
    if (el.getAttribute('data-t') === String(t)) return;
    var old = el.hasAttribute('data-t') ? +el.getAttribute('data-t') : r ? r.tree : t;
    var size = '(min-width: 1000px) 420px, (min-width: 600px) 560px, 100vw', html = R.img(TREES[t].id, size, '', 'Cây Yggdrasil của bạn: ' + TREES[t].name);
    el.setAttribute('data-t', t);
    if (r && r.tree !== t) patch({ tree: t });
    if (old === t || calm.matches) { el.innerHTML = html; return; }
    el.innerHTML = R.img(TREES[old].id, size) + html;
    var im = el.lastElementChild; im.classList.add('wait');
    var go = function () { im.classList.remove('wait'); setTimeout(function () { if (el.children.length > 1) el.firstElementChild.remove(); }, 400); };
    if (im.decode) im.decode().then(go, go); else im.onload = go;
  }

  // Tưới cây = lượt đúng đầu tiên được tính điểm trong ngày. Từ đến hạn = rồng Lãng Quên nhắc nhẹ.
  var water = null; // ngày (giờ Đức) của lượt đúng có tính điểm gần nhất
  function scored(cols) {
    return db().from('rank_events').select(cols).eq('user_id', me()).eq('correct', true).gt('delta', 0).in('source', ['lich', 'tu_do']);
  }
  async function loadWater() {
    var id = me(), r = await scored('created_at').order('created_at', { ascending: false }).limit(1);
    if (r.error) throw r.error;
    if (id === me()) water = r.data.length ? berlinDay(r.data[0].created_at) : '';
  }
  var due = null, careBusy = false;
  function careHtml() {
    if (water === null) return '';
    var done = water === berlinDay(new Date());
    return (done ? '<span class="rk-care-ok">' + icon('droplets') + 'Hôm nay bạn đã tưới cây</span>'
        : '<button type="button" class="rk-care-b" data-farm>' + icon('droplets') + '<span>Tưới cây bằng một lượt ôn đúng</span>' + icon('chevron-right') + '</button>') +
      (due ? '<button type="button" class="rk-care-b" data-rk-due>' + icon('repeat-2') + '<span>Rồng Lãng Quên đang rình ' + due + ' từ đến hạn. Ôn lại nhé.</span>' + icon('chevron-right') + '</button>' : '');
  }
  function paintCare() { if ($('rk-care')) $('rk-care').innerHTML = careHtml(); }
  async function loadCare() {
    if (careBusy) return;
    careBusy = true;
    try {
      await loadWater();
      var d = await db().from('words').select('id', { count: 'exact', head: true }).in('status', ['dang_hoc', 'da_thuoc']).lte('due_date', window.TWSrs.localDate(0));
      if (!d.error) due = d.count || 0;
      paintCare();
    } catch (e) { /* chỉ là lời nhắc, bỏ qua khi lỗi mạng */ } finally { careBusy = false; }
  }

  // ---------- Quan sát một lượt đúng vừa được tính điểm ----------
  var ses = null; // { green, gold: [tên], water, wait: Promise }
  function startSession() { ses = { green: 0, gold: [], water: false, wait: Promise.resolve() }; loadWater().catch(function () {}); }
  function observe(before, item, name) {
    var mine = ses, p = look(before, item, name, mine);
    if (mine) mine.wait = mine.wait.then(function () { return p; }).catch(function () {});
    return p;
  }
  async function look(before, item, name, mine) {
    var q = scored('event, tier_after, created_at');
    q = item.verb ? q.eq('item_key', 'v:' + item.verb) : q.eq('word_id', item.word);
    var id = me(), r = await q.order('created_at', { ascending: false }).limit(2);
    if (r.error) throw r.error;
    if (!r.data.length || id !== me()) return [];
    var e = r.data[0], out = [], day = berlinDay(e.created_at);
    if (water !== null && water !== day) { out.push({ text: 'Hôm nay bạn đã tưới cây', img: null }); if (mine) mine.water = true; }
    if (water !== null) water = day;
    var star = e.event === 'len_hang' && e.tier_after > peak(before) ? goldStar(e.tier_after) : 0;
    if (star) { out.unshift({ text: 'Lá vàng mới · ' + name, img: 'LA-2', gold: true }); if (mine) mine.gold.push(name); }
    if (r.data.length === 1) { if (mine) mine.green += 1; if (!star) out.unshift({ text: 'Lá xanh mới · ' + name, img: 'LA-1' }); }
    return out;
  }

  // Khối truyện trong bảng tổng kết phiên: mốc cao nhất trước, một chỗ duy nhất, không bật hộp thoại.
  function sessionHtml(a, b) {
    var i0 = rankIdx(peak(a)), i1 = rankIdx(peak(b)), id = 'rk-ses-' + Date.now(), h = '';
    if (i1 > i0) {
      h += '<div class="rk-open">' + R.badge(i1 * 2, 56) + '<div><b>Đã mở chương ' + R.NAMES[i1] + '</b>' + (i1 - i0 > 1 ? '<small>và ' + (i1 - i0 - 1) + ' chương khác trong Hành trình</small>' : '') +
        '<div class="rk-actions"><button type="button" class="btn sm gold" data-ch="' + i1 + '">Đọc ngay</button><button type="button" class="btn sm sec" data-rk-later>Để sau</button></div></div></div>';
    }
    var mine = ses;
    if (mine) mine.wait.then(function () {
      var el = $(id); if (!el) return;
      el.innerHTML = mine.gold.map(function (n) { return '<div class="rk-got gold">' + R.img('LA-2', '40px') + '<span>Lá vàng mới · <b lang="de">' + esc(n) + '</b></span></div>'; }).join('') +
        (mine.green ? '<div class="rk-got">' + R.img('LA-1', '40px') + '<span>' + mine.green + ' lá xanh mới</span></div>' : '') +
        (mine.water ? '<div class="rk-got">' + icon('droplets') + '<span>Hôm nay bạn đã tưới cây</span></div>' : '');
    });
    return h + '<div id="' + id + '"></div>';
  }

  // ---------- Lá từ vựng ----------
  var L = null, PAGE = 24; // { all, gold, filter, shown, words, broken }
  async function fetchLeaves() {
    var id = me(), rows = [], STEP = 1000;
    for (var from = 0; ; from += STEP) {
      var r = await scored('word_id, item_key, event, tier_after, created_at').order('created_at', { ascending: true }).order('id', { ascending: true }).range(from, from + STEP - 1);
      if (r.error) throw r.error;
      if (id !== me()) return null;
      rows = rows.concat(r.data);
      if (r.data.length < STEP) break;
    }
    var all = deriveLeaves(rows).filter(function (x) { return x.word || verbOf(x.verb); });
    return { all: all, gold: all.filter(function (x) { return x.gold.length; }), filter: L ? L.filter : 'all', shown: PAGE, words: {} };
  }
  function verbOf(id) { return (window.TW_VERBS || []).find(function (v) { return v.id === id; }); }
  function baseWord(w) { return String(w || '').split(',')[0].trim(); }
  async function leaves() {
    var box = $('rk-leaves');
    if (!L) box.innerHTML = '<p class="muted">Đang tải…</p>';
    try {
      var got = await fetchLeaves();
      if (!got) return;
      L = got;
      await paintLeaves();
    } catch (e) { box.innerHTML = ''; A.say('rank-msg', A.err(e)); }
  }
  async function paintLeaves() {
    var my = L, box = $('rk-leaves'), list = my.filter === 'gold' ? my.gold : my.all, page = list.slice(0, my.shown);
    var need = page.filter(function (x) { return x.word && !(x.word in my.words); }).map(function (x) { return x.word; });
    for (var i = 0; i < need.length; i += 50) {
      var r = await db().from('words').select('id, word, meaning, ipa, word_type, prep_kasus, example, example_vi').in('id', need.slice(i, i + 50));
      if (r.error) throw r.error;
      r.data.forEach(function (w) { my.words[w.id] = w; });
    }
    if (my !== L) return; // đã đổi tài khoản hoặc tải lại
    var on = state() && state().enabled;
    box.innerHTML = '<div class="rk-leaf-h"><p><b>' + my.all.length + '</b> lá<span>trong đó <b>' + my.gold.length + '</b> lá vàng</span></p>' +
      '<div class="rk-filter" role="group" aria-label="Lọc lá"><button type="button" data-leaf-f="all" aria-pressed="' + (my.filter === 'all') + '">Tất cả</button><button type="button" data-leaf-f="gold" aria-pressed="' + (my.filter === 'gold') + '">Lá vàng</button></div></div>' +
      (page.length ? '<ul class="rk-leaves">' + page.map(function (x) {
        var d = info(x, my); if (!d) return '';
        var fit = fitsLeaf(d.word);
        return '<li><button type="button" class="rk-leaf' + (x.gold.length ? ' gold' : '') + '" data-leaf="' + esc(x.key) + '">' + leafArt(x, fit ? d.word : '', '(min-width: 700px) 170px, 44vw') +
          (fit ? '' : '<b class="u" lang="de">' + esc(d.word) + '</b>') + '<small>' + esc(d.meaning) + '</small></button></li>';
      }).join('') + '</ul>' : '<div class="rk-empty">' + R.img(my.filter === 'gold' ? 'LA-2' : 'LA-1', '120px') + '<p>' + (my.filter === 'gold' && my.all.length
        ? 'Chưa có lá vàng. Ở hạng Huyền Thoại, cứ mỗi 5★ mới, chiếc lá của từ đưa bạn tới mốc sẽ hoá vàng.'
        : on ? 'Trả lời đúng một câu được tính điểm để lưu chiếc lá đầu tiên.' : 'Bật xếp hạng rồi trả lời đúng một câu được tính điểm để lưu chiếc lá đầu tiên.') + '</p></div>') +
      (list.length > page.length ? '<button type="button" class="btn sec" data-leaf-more>Xem thêm ' + Math.min(PAGE, list.length - page.length) + ' lá</button>' : '') +
      (my.all.length ? '<p class="rk-foot">Mỗi từ, mỗi động từ một chiếc lá, tính từ lần đầu trả lời đúng có điểm. Mốc lá vàng tính từ 25/12/2026.</p>' : '');
  }
  function leafArt(x, text, sizes) {
    return '<span class="rk-leaf-a">' + R.img(x.gold.length ? 'LA-2' : 'LA-1', sizes) + (text ? '<b lang="de">' + esc(text) + '</b>' : '') + '</span>';
  }
  // Nội dung thật của lá lấy từ Kho từ / Kho động từ; không có thì không hiện.
  function info(x, my) {
    if (x.verb) {
      var v = verbOf(x.verb);
      return v && { word: v.v.replace(/\|/g, ''), meaning: v.m, sub: 'Động từ · ' + v.lv, forms: 'er/sie/es ' + v.p[2] + ' · ' + v.pt + ' · ' + v.pf, ex: v.ex, exVi: '' };
    }
    var w = my.words[x.word];
    return w && { word: baseWord(w.word), full: w.word, meaning: w.meaning || '', sub: [w.word_type, w.ipa].filter(Boolean).join(' · '),
      forms: [w.word !== baseWord(w.word) ? w.word : '', w.prep_kasus].filter(Boolean).join(' · '), ex: w.example, exVi: w.example_vi };
  }
  function leafDlg(key) {
    var x = L && L.all.find(function (y) { return y.key === key; }), d = x && info(x, L);
    if (!d) return;
    var fit = fitsLeaf(d.word);
    openDlg('Lá ' + d.word, '<div class="rk-leaf-d' + (x.gold.length ? ' gold' : '') + '">' + leafArt(x, fit ? d.word : '', '260px') +
      '<div class="rk-read"><div class="rk-read-h"><h2 lang="de">' + esc(d.word) + '</h2><button type="button" class="icon-round" data-say="' + esc(d.word) + '" aria-label="Nghe từ">' + icon('volume-2') + '</button></div>' +
      '<p class="m">' + esc(d.meaning) + '</p>' + (d.sub ? '<p class="s">' + esc(d.sub) + '</p>' : '') + (d.forms ? '<p class="s" lang="de">' + esc(d.forms) + '</p>' : '') +
      (d.ex ? '<div class="rk-ex"><p><span lang="de">' + esc(d.ex) + '</span></p>' + (d.exVi ? '<p class="s">' + esc(d.exVi) + '</p>' : '') + '</div>' : '') +
      (x.gold.length ? '<p class="g">Lá vàng ở mốc ' + x.gold.map(function (n) { return n + '★'; }).join(', ') + '</p>' : '') +
      '<div class="rk-actions"><button type="button" class="btn gold" data-leaf-review>Ôn lại</button><button type="button" class="btn sec" data-close>Đóng</button></div></div></div>');
    dlg.querySelector('[data-leaf-review]').onclick = function () {
      dlg.close();
      if (x.verb) window.TWVerbs.rankPractice(x.verb); else window.TWReview.start('tu_do', x.word);
    };
  }

  // ---------- Khoe: xem trước, chọn thông tin, rồi mới chia sẻ ----------
  function loadImg(src) { return new Promise(function (ok, no) { var i = new Image(); i.onload = function () { ok(i); }; i.onerror = no; i.src = src; }); }
  // Màu của ảnh khoe theo chủ đề đang dùng (bộ nhận diện 1.0).
  var CARD = {
    'rung-thieng': { bg: '#0B1F1C', text: '#F5EBD3', sub: '#CBDFD4', label: '#F4C75E' },
    'cuc-quang': { bg: '#111631', text: '#F7F5FF', sub: '#DAD6F3', label: '#FFD986' },
    'binh-minh': { bg: '#FAF7EE', text: '#0B3026', sub: '#315E50', label: '#8C551B' }
  };
  async function card(s, pos, showName, showPos) {
    var W = 1080, H = 1350, c = document.createElement('canvas'), x = c.getContext('2d');
    c.width = W; c.height = H;
    var skin = document.documentElement.getAttribute('data-skin') || 'rung-thieng', C = CARD[skin] || CARD['rung-thieng'];
    if (document.fonts) await Promise.all([document.fonts.load('700 88px Lora', 'Huyền Thoại'), document.fonts.load('700 30px Inter', 'Hạt giống'), document.fonts.load('400 36px Inter', 'Hạng')]).catch(function () {});
    var im = await Promise.all([loadImg(R.src(R.themed(TREES[treeOf(s)].id), 1536)), loadImg(R.src('H' + (rankIdx(s.tier) + 1), 384)), loadImg('img/brand/logo-' + skin + '.svg')]);
    x.fillStyle = C.bg; x.fillRect(0, 0, W, H);
    x.drawImage(im[0], 0, 0, W, 720);
    var g = x.createLinearGradient(0, 480, 0, 720); g.addColorStop(0, C.bg + '00'); g.addColorStop(1, C.bg);
    x.fillStyle = g; x.fillRect(0, 480, W, 241);
    x.drawImage(im[1], W / 2 - 160, 560, 320, 320);
    x.textAlign = 'center';
    x.fillStyle = C.label; x.font = '700 30px Inter, sans-serif'; if ('letterSpacing' in x) x.letterSpacing = '4px'; x.fillText('HẠT GIỐNG CUỐI CÙNG', W / 2, 948); if ('letterSpacing' in x) x.letterSpacing = '0px';
    x.fillStyle = C.text; x.font = '700 88px Lora, serif'; x.fillText(R.label(s.tier), W / 2, 1050, W - 100);
    x.font = '400 36px Inter, sans-serif'; x.fillStyle = C.sub;
    var line = [showName && s.nickname, showPos && pos && 'Hạng #' + pos.pos + ' cộng đồng'].filter(Boolean).join(' · ');
    if (line) x.fillText(line, W / 2, 1118, W - 100);
    x.drawImage(im[2], W / 2 - 170, 1170, 340, 80); // logo gốc, đúng tỉ lệ 2040 x 480
    x.font = '400 28px Inter, sans-serif'; x.fillText('tageswort.adlervu.id.vn', W / 2, 1304);
    return new Promise(function (ok) { c.toBlob(ok, 'image/png'); });
  }
  function share(s, pos) {
    if (!s) return;
    var blob = null, url = '', turn = 0;
    openDlg('Khoe hạng', '<div class="rk-read"><h2>Khoe hạng</h2><div class="rk-prev"><p class="muted">Đang vẽ ảnh…</p></div>' +
      (s.nickname ? '<label class="rk-chk"><input type="checkbox" data-n>Hiện tên “' + esc(s.nickname) + '”</label>' : '') +
      (pos ? '<label class="rk-chk"><input type="checkbox" data-p>Hiện vị trí #' + pos.pos + ' cộng đồng</label>' : '') +
      '<div class="rk-actions"><button type="button" class="btn gold" data-go disabled>' + icon('share-2') + 'Chia sẻ</button><button type="button" class="btn sec" data-save disabled>Tải ảnh</button></div>' +
      '<button type="button" class="link" data-close>Huỷ</button></div>', function () { if (url) URL.revokeObjectURL(url); });
    var n = dlg.querySelector('[data-n]'), p = dlg.querySelector('[data-p]'), go = dlg.querySelector('[data-go]'), save = dlg.querySelector('[data-save]'), prev = dlg.querySelector('.rk-prev');
    var text = 'Mình đang ở hạng ' + R.label(s.tier) + ' trên Tageswort. Cùng học từ vựng tiếng Đức nhé: https://tageswort.adlervu.id.vn';
    async function draw() {
      var my = ++turn;
      try {
        var b = await card(s, pos, n && n.checked, p && p.checked);
        if (my !== turn || !prev.isConnected) return;
        blob = b; if (url) URL.revokeObjectURL(url);
        url = URL.createObjectURL(b);
        prev.innerHTML = '<img src="' + url + '" alt="Ảnh xem trước: ' + esc(R.label(s.tier)) + '">';
        go.disabled = save.disabled = false;
      } catch (e) { prev.innerHTML = '<p class="muted">Không vẽ được ảnh. Bạn vẫn có thể chia sẻ bằng chữ.</p>'; go.disabled = false; }
    }
    [n, p].forEach(function (i) { if (i) i.onchange = draw; });
    save.onclick = function () { var a = document.createElement('a'); a.href = url; a.download = 'tageswort-hang.png'; a.click(); };
    go.onclick = async function () {
      var f = blob && window.File ? new File([blob], 'tageswort-hang.png', { type: 'image/png' }) : null;
      var data = f && navigator.canShare && navigator.canShare({ files: [f] }) ? { files: [f], text: text } : { title: 'Tageswort', text: text };
      try { if (navigator.share) { await navigator.share(data); dlg.close(); return; } } catch (e) { if (e && e.name === 'AbortError') return; }
      var ok = await A.copyText(text);
      dlg.close();
      window.TWUi.toast(ok ? 'Đã copy lời giới thiệu. Bấm Tải ảnh để gửi kèm ảnh.' : 'Không copy được');
    };
    draw();
  }

  function rules() { openDlg('Luật chơi', '<div class="rk-read">' + $('rk-rules-tpl').innerHTML + '</div>'); }

  document.addEventListener('click', function (e) {
    var t = e.target.closest && e.target.closest('[data-ch],[data-rk-intro],[data-rk-rules],[data-rk-due],[data-rk-later],[data-leaf],[data-leaf-f],[data-leaf-more],.rk-dlg [data-say]');
    if (!t) return;
    if (t.hasAttribute('data-ch')) chapter(+t.getAttribute('data-ch'));
    else if (t.hasAttribute('data-rk-intro')) intro();
    else if (t.hasAttribute('data-rk-rules')) rules();
    else if (t.hasAttribute('data-rk-due')) window.TWReview.start('lich');
    else if (t.hasAttribute('data-rk-later')) t.closest('.rk-open').remove();
    else if (t.hasAttribute('data-leaf')) leafDlg(t.getAttribute('data-leaf'));
    else if (t.hasAttribute('data-say')) window.twSpeak(t.getAttribute('data-say'), true);
    else if (L) {
      if (t.hasAttribute('data-leaf-f')) { L.filter = t.getAttribute('data-leaf-f'); L.shown = PAGE; } else L.shown += PAGE;
      paintLeaves().catch(function (x) { A.say('rank-msg', A.err(x)); });
    }
  });

  // Đổi tài khoản: xoá mọi thứ đang giữ của người trước.
  function reset() {
    L = null; ses = null; water = null; due = null;
    if (dlg.open) { onClose = null; dlg.close(); }
    ['rk-journey', 'rk-leaves', 'rk-board'].forEach(function (id) { $(id).innerHTML = ''; });
  }

  root.TWStory = Object.assign(pure, {
    repaintTree: repaintTree,
    sync: sync, unread: unread, intro: intro, journey: function () { journey(); if (state() && state().enabled) loadCare(); }, paintNow: paintNow, leaves: leaves,
    startSession: startSession, observe: observe, sessionHtml: sessionHtml, share: share, reset: reset
  });
})(typeof window !== 'undefined' ? window : globalThis);
