// Đấu xếp hạng (tuỳ chọn bật/tắt trong Cài đặt).
// Luật tính điểm nằm ở máy chủ (hàm rank_apply, migration 0008). File này chỉ hiển thị và gọi hàm.
//  - 7 rank × 2 bậc (II → I): Lữ Khách, Người Chăm Cây, Học Giả, Sứ Giả, Kỵ Sĩ, Người Giữ Cầu, Huyền Thoại;
//    sau đó Huyền Thoại 1★, 2★… không giới hạn. Dữ liệu chỉ lưu số bậc (tier), tên chỉ để hiển thị.
//  - Mỗi bậc 0–100 điểm. Đủ 100 là lên bậc ngay (điểm dư giữ lại, hồi đủ 2 khiên). Đã bỏ chuỗi 10 câu (migration 0010).
//  - Ở 0 điểm mà trả lời sai: mất 1 khiên (có 2). Hết khiên mà sai tiếp: rớt 1 bậc (70 điểm, hồi 2 khiên).
//  - Mỗi bậc mới (lên hay xuống) đều được hồi đủ 2 khiên.
//  - Điểm (migration 0015): mọi phần ôn tập — ôn theo lịch, Luyện Rank, ôn tập động từ: đúng +4, sai −3.
//    Siêu tập trung: cộng x2, trừ x1.5 (+8/−5). Mỗi từ/động từ tối đa 3 lượt tính điểm mỗi ngày.
//    Đặt câu, Sổ lỗi, Học nhanh không tính điểm.
(function (root) {
  'use strict';
  // Một bảng duy nhất cho tên, mã màu và tên cũ. Mã (key) ổn định: khung ảnh đại diện (.av-<key>) dùng theo.
  var RANKS = [
    { key: 'dong', name: 'Lữ Khách', old: 'Đồng', accent: '#C98153' },
    { key: 'bac', name: 'Người Chăm Cây', old: 'Bạc', accent: '#C4D0D8' },
    { key: 'vang', name: 'Học Giả', old: 'Vàng', accent: '#E9B949' },
    { key: 'bach-kim', name: 'Sứ Giả', old: 'Bạch Kim', accent: '#48C7B5' },
    { key: 'kim-cuong', name: 'Kỵ Sĩ', old: 'Kim Cương', accent: '#78ACF5' },
    { key: 'cao-thu', name: 'Người Giữ Cầu', old: 'Cao Thủ', accent: '#B9A0EE' },
    { key: 'thach-dau', name: 'Huyền Thoại', old: 'Thách Đấu', accent: '#8B2438' }
  ];
  var NAMES = RANKS.map(function (r) { return r.name; });
  var TOP = 13; // bậc Huyền Thoại I

  function rankIndex(t) { return Math.min(6, Math.floor(Math.min(t, TOP) / 2)); }
  function key(t) { return RANKS[rankIndex(t)].key; }
  function stars(t) { return t > TOP ? t - TOP : 0; }
  function label(t) {
    t = t || 0;
    if (t > TOP) return NAMES[6] + ' ' + stars(t) + '★';
    return NAMES[rankIndex(t)] + (t % 2 ? ' I' : ' II');
  }
  // Hạng nhỏ hơn để so sánh trên bảng xếp hạng.
  function score(r) { return (r.tier || 0) * 1000 + (r.points || 0); }

  // Tên mốc kế tiếp, viết gọn khi đã ở phần sao: "15★".
  function nextLabel(t) { return t >= TOP ? stars(t + 1) + '★' : label(t + 1); }

  // Ảnh trong img/rank (tạo bởi scripts/rank_images.py). Trình duyệt tự chọn cỡ theo sizes.
  // v1 = 22 ảnh gốc; v2 = 8 ảnh cây của chủ đề Bình minh và Cực quang.
  var IMG = 'img/rank/';
  function widths(id) { return id === 'KHUNG' || /^H/.test(id) ? [96, 192, 384] : /^LA-/.test(id) ? [192, 384] : /^CAY/.test(id) ? [480, 768, 1536] : [480, 768, 1254]; }
  function src(id, w) { return IMG + (/-(binh-minh|cuc-quang)$/.test(id) ? 'v2/' : 'v1/') + id + '-' + w + '.webp'; }
  // Hình cây đổi nền theo chủ đề đang chọn (js/theme.js); Rừng thiêng dùng ảnh gốc.
  function themed(id) {
    var k = (typeof document !== 'undefined' && document.documentElement.getAttribute('data-skin')) || '';
    return /^CAY/.test(id) && (k === 'binh-minh' || k === 'cuc-quang') ? id + '-' + k : id;
  }
  function img(id, sizes, cls, alt) {
    var ws = widths(id), wide = /^CAY/.test(id);
    id = themed(id);
    return '<img data-rk-img class="' + (cls || '') + '" src="' + src(id, ws[ws.length > 2 ? 1 : 0]) + '" srcset="' +
      ws.map(function (w) { return src(id, w) + ' ' + w + 'w'; }).join(', ') + '" sizes="' + sizes + '" width="' + (wide ? 3 : 1) + '" height="' + (wide ? 2 : 1) + '" alt="' + (alt || '') + '" decoding="async">';
  }
  // Huy hiệu của hạng. Tên hạng luôn viết bằng chữ bên cạnh nên ảnh không cần mô tả.
  function badge(t, size) {
    size = size || 40;
    return '<span class="rk-badge" style="--b:' + size + 'px">' + img('H' + (rankIndex(t || 0) + 1), size + 'px') + '</span>';
  }

  var api = { label: label, nextLabel: nextLabel, rankIndex: rankIndex, stars: stars, key: key, badge: badge, img: img, src: src, themed: themed, score: score, RANKS: RANKS, NAMES: NAMES, TOP: TOP };
  if (typeof module !== 'undefined' && module.exports) { module.exports = api; return; }

  // ---------------- Trình duyệt ----------------
  var A = window.TWApp;
  var $ = function (id) { return document.getElementById(id); };
  var S = null; // trạng thái hạng của tôi

  // Ảnh không tải được thì ẩn đi, tên hạng và nút học bằng chữ vẫn dùng bình thường.
  document.addEventListener('error', function (e) {
    if (e.target && e.target.hasAttribute && e.target.hasAttribute('data-rk-img')) e.target.classList.add('gone');
  }, true);

  function db() { return A.db(); }
  function esc(s) { return A.esc(s); }
  function me() { var s = A.session(); return s && s.user.id; }
  function shortName(r) { return r.nickname || ('Người học ' + String(r.user_id || '').slice(0, 4).toUpperCase()); }
  function on() { return !!(S && S.enabled); }

  var owner = null; // tài khoản mà S đang giữ
  async function load() {
    if (owner !== me()) { S = null; POS = null; LIST = []; owner = me(); window.TWStory.reset(); paint(); }
    var id = owner;
    var r = await db().from('rank_state').select('*').eq('user_id', id).maybeSingle();
    if (r.error) throw r.error;
    if (id !== me()) return S;
    if (r.data && !(r.data.tier >= 0)) throw new Error('Không đọc được mã hạng.');
    S = r.data || { enabled: false, tier: 0, points: 0, in_series: false, series: 0, shields: 2, best_tier: 0, nickname: null };
    window.TWStory.sync(S);
    paint();
    if (on()) loadBoard().then(paint, function () {});
    return S;
  }

  var POS = null; // { pos, total } thứ hạng của tôi trong cộng đồng
  function posOf(list) {
    var mine = me(), sorted = list.slice().sort(function (x, y) { return score(y) - score(x); });
    var i = sorted.findIndex(function (x) { return x.user_id === mine; });
    return i >= 0 ? { pos: i + 1, total: sorted.length } : null;
  }
  async function loadBoard() {
    var r = await db().from('rank_state').select('user_id, nickname, tier, points, in_series, series')
      .eq('enabled', true).order('tier', { ascending: false }).limit(300);
    if (r.error) throw r.error;
    POS = posOf(r.data);
    LIST = r.data.slice().sort(function (x, y) { return score(y) - score(x); });
    return LIST.slice();
  }

  // Thanh tiến độ: điểm 0–100; đủ 100 là lên bậc.
  function progHtml(s) {
    return '<div class="rk-prog"><div class="rk-row"><span><b>' + s.points + '</b>/100 điểm</span><span>Còn ' + (100 - s.points) + ' điểm tới ' + esc(nextLabel(s.tier)) + '</span></div>' +
      '<div class="rk-bar" role="progressbar" aria-label="Điểm hạng" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + s.points + '"><div style="width:' + s.points + '%"></div></div></div>';
  }
  function shieldsHtml(s) { return '<span class="rk-shield">' + window.TWIcon('shield') + s.shields + ' khiên</span>'; }
  function switchHtml() {
    return '<label class="ios-switch" title="Bật/tắt Đấu xếp hạng"><input type="checkbox" data-rank-switch' + (on() ? ' checked' : '') +
      ' aria-label="Đấu xếp hạng"><span class="sw-track"><span class="sw-knob"></span></span></label>';
  }
  // Siêu tập trung (Cài đặt → Chế độ học): điểm cộng x2, điểm trừ x1.5 (máy chủ tính).
  // Nguồn được tính điểm hạng (máy chủ cũng chặn các nguồn khác).
  var RANKED = { lich: 1, tu_do: 1, dong_tu: 1 };
  function counts(source) { return !!RANKED[source]; }
  function focus() { var st = A.settings() || {}; return st.learn_mode === 'focus'; }
  function farmName() { return on() ? 'Luyện Rank' : 'Luyện Thường'; }
  function x2Html() {
    return on() && focus() ? '<div class="rk-x2">' + window.TWIcon('flame') + '<b>x2 kinh nghiệm</b><span>Siêu tập trung: điểm cộng x2, điểm trừ x1.5</span></div>' : '';
  }
  function farmBtn() {
    var x2 = on() && focus();
    return '<button type="button" class="btn ' + (x2 ? 'hot' : 'gold') + '" data-farm>' + window.TWIcon('play') + farmName() + (x2 ? ' x2' : '') + '</button>';
  }
  function nameHtml(t) {
    var n = stars(t);
    return '<b class="rk-name">' + (n ? esc(NAMES[6]) + ' <span class="rk-stars">' + n + '★</span>' : esc(label(t))) + '</b>';
  }
  function posHtml() { return POS ? '<button type="button" class="rk-link" data-rank-open="bang">Hạng #' + POS.pos + ' cộng đồng</button>' : ''; }

  // Thẻ hạng trên trang chủ, huy hiệu dưới logo và dải hạng trong phiên ôn.
  function paint() {
    var chip = $('rank-chip'), card = $('rank-card');
    paintFarm(); paintMini(); paintMe(); paintHomeBoard();
    if (window.TWStory) window.TWStory.paintNow();
    if (!chip || !card) return;
    if (!S) { chip.hidden = true; card.innerHTML = '<div class="rk-card"><p class="rk-sub">Đang tải hạng của bạn…</p></div>'; return; }
    var x2 = on() && focus(), had = window.TWStory.hasProgress(S);
    chip.hidden = !on();
    chip.classList.toggle('x2', x2);
    if (on()) chip.innerHTML = badge(S.tier, 24) + '<span>' + esc(label(S.tier)) + '</span>' +
      '<small>' + S.points + ' điểm</small>' + (x2 ? '<em>x2</em>' : '');
    card.innerHTML = '<div class="rk-card' + (on() ? '' : ' off') + '" style="--ac:' + RANKS[rankIndex(S.tier)].accent + '">' +
      '<div class="rk-card-t" data-t="' + window.TWStory.treeOf(S) + '" aria-hidden="true">' + img(window.TWStory.TREES[window.TWStory.treeOf(S)].id, '(min-width: 1000px) 400px, 320px') + '</div>' +
      '<div class="rk-head"><span class="rk-cap">Đấu xếp hạng</span>' + switchHtml() + '</div>' +
      '<div class="rk-main">' + (on() || had ? badge(S.tier, 68) : '<span class="rk-badge" style="--b:68px">' + img('KHUNG', '68px') + '</span>') +
      '<div class="rk-who">' + (on() ? nameHtml(S.tier) + '<div class="rk-sub">' + shieldsHtml(S) + posHtml() + '</div>'
        : '<b class="rk-name">Đang tắt</b><div class="rk-sub">' + (had ? 'Vẫn giữ ' + esc(label(S.tier)) + ' · ' + S.points + ' điểm' : 'Bật xếp hạng để bắt đầu hành trình') + '</div>') + '</div></div>' +
      (on() ? x2Html() + progHtml(S) : had ? '<p class="rk-sub">Bật xếp hạng để tiếp tục hành trình.</p>' : '') +
      '<div class="rk-actions">' + farmBtn() +
      (on() || had ? '<button type="button" class="btn sec" data-rank-open="hanh-trinh">Xem hành trình' + (window.TWStory.unread(S) ? '<i class="rk-dot" role="img" aria-label="có chương mới"></i>' : '') + '</button>'
        : '<button type="button" class="btn sec" data-rk-intro>Xem giới thiệu</button>') + '</div></div>';
  }
  document.addEventListener('tw-skin', function () { if (window.TWStory) { window.TWStory.repaintTree(); paint(); } });
  // Ảnh đại diện ở đầu Trang chủ và trên thanh mục của máy tính.
  function paintMe() {
    document.querySelectorAll('[data-me]').forEach(function (b) {
      b.innerHTML = S && window.TWProfile ? window.TWProfile.av(me(), S.nickname || 'Bạn', on() ? S.tier : null, 38) : '';
    });
  }
  // Bảng xếp hạng thu gọn cạnh Trang chủ, chỉ trên màn rộng: 3 người đầu và bạn.
  var LIST = [], wide = window.matchMedia('(min-width: 1000px)');
  function paintHomeBoard() {
    var box = $('home-board'); if (!box) return;
    if (!wide.matches || !on() || !LIST.length) { box.innerHTML = ''; return; }
    var mine = me(), rows = LIST.map(function (x, i) { return [x, i]; }).filter(function (p) { return p[1] < 3 || p[0].user_id === mine; });
    box.innerHTML = '<h2 class="h-sec">Bảng xếp hạng</h2><div class="card hb-list">' + rows.map(function (p) {
      var x = p[0], self = x.user_id === mine;
      return '<button type="button" class="hb-li' + (self ? ' me' : '') + '" data-rank-open="bang"><span class="n">' + (p[1] + 1) + '</span>' +
        (window.TWProfile ? window.TWProfile.av(x.user_id, shortName(x), x.tier, 38) : '') + '<span class="t"><b>' + (self ? 'Bạn' : esc(shortName(x))) + '</b><small>' + esc(label(x.tier)) + '</small></span>' +
        badge(x.tier, 34) + '<span class="p">' + x.points + ' điểm</span></button>';
    }).join('') + '</div>';
  }
  if (wide.addEventListener) wide.addEventListener('change', paintHomeBoard);
  // Dải nhỏ trong phiên ôn: hạng, khiên, điểm. Không che câu hỏi.
  function paintMini() {
    document.querySelectorAll('[data-rank-mini]').forEach(function (el) {
      el.hidden = !on();
      if (!on()) { el.innerHTML = ''; return; }
      el.innerHTML = badge(S.tier, 40) + '<div class="rk-mini-t"><div class="rk-mini-r">' + nameHtml(S.tier) + shieldsHtml(S) + '<span>' + S.points + '/100</span></div>' +
        '<div class="rk-bar"><div style="width:' + S.points + '%"></div></div></div>';
    });
  }
  // Nút "Luyện" ở Kho từ đổi tên theo trạng thái xếp hạng.
  function paintFarm() {
    document.querySelectorAll('[data-farm-label]').forEach(function (b) { b.textContent = farmName(); });
  }

  // Trạng thái hạng lúc bắt đầu một phiên ôn (để tổng kết cuối phiên).
  function startSession() {
    window.TWStory.startSession();
    return Object.assign({}, S);
  }

  // Gọi sau mỗi câu trả lời. Trả về { text, cls, story } để hiện ngay dưới phản hồi, hoặc null khi đang tắt.
  // name: từ/động từ hiển thị khi nhận lá.
  async function apply(source, correct, wordId, verbId, name) {
    if (!on() || !counts(source)) return null;
    var before = S, id = owner;
    var r = source === 'dong_tu'
      ? await db().rpc('rank_apply_verb', { p_correct: !!correct, p_verb: String(verbId) })
      : await db().rpc('rank_apply', { p_source: source, p_correct: !!correct, p_word: wordId || null });
    if (r.error) throw r.error;
    var now = Array.isArray(r.data) ? r.data[0] : r.data;
    if (!now || id !== me()) return null;
    var next = Object.assign({}, S, now);
    // Hai câu trả lời có thể về ngược thứ tự: chỉ vẽ trạng thái mới nhất.
    if (!(S && S.updated_at && now.updated_at && Date.parse(now.updated_at) < Date.parse(S.updated_at))) { S = next; paint(); }
    var out = describe(before, next, source, correct);
    if (out.big) {
      window.TWUi.haptic(out.cls === 'up' ? 'ok' : 'bad');
      window.TWUi.toast(out.big);
    }
    // Phần truyện (lá, tưới cây) chỉ đọc lại lịch sử hạng; lỗi ở đây không ảnh hưởng điểm đã chấm.
    if (correct && out.d > 0) {
      out.story = window.TWStory.observe(before, source === 'dong_tu' ? { verb: String(verbId) } : { word: wordId }, name || '').catch(function () { return []; });
    }
    return out;
  }

  // Ghi kết quả hạng vào khung phản hồi của câu vừa trả lời.
  function note(box, rk) {
    if (!rk || !rk.text) return;
    box.insertAdjacentHTML('beforeend', '<span class="rk-note ' + rk.cls + '">' + window.TWIcon('trophy') + ' ' + esc(rk.text) + '</span>');
    var line = box.lastElementChild;
    if (rk.story) rk.story.then(function (list) {
      if (!line.isConnected) return; // đã sang câu khác
      line.insertAdjacentHTML('afterend', list.map(function (x) { return '<span class="rk-note leaf' + (x.gold ? ' gold' : '') + '">' + (x.img ? img(x.img, '20px', 'rk-leaf-i') : '') + esc(x.text) + '</span>'; }).join(''));
    });
  }
  function retryNote(box) { if (on()) box.insertAdjacentHTML('beforeend', '<span class="rk-note">Lượt làm lại · Không tính điểm Rank</span>'); }

  function describe(a, b, source, correct) {
    var lb = label(b.tier), here = lb + ' · ' + b.points + '/100';
    var d = b.tier === a.tier ? b.points - a.points : b.tier > a.tier ? (b.tier - a.tier) * 100 + b.points - a.points : 0;
    var o;
    if (b.tier > a.tier) o = { cls: 'up', text: 'Đúng rồi · +' + d + ' điểm · Lên ' + here + ' · hồi đủ 2 khiên', big: 'Lên ' + lb, ev: 'Lên ' + lb };
    else if (b.tier < a.tier) o = { cls: 'down', text: 'Bạn đang ở ' + lb + ' · ' + b.points + ' điểm. Các lá đã lưu vẫn còn.', big: 'Bạn đang ở ' + lb, ev: 'Lùi về ' + lb };
    else if (b.shields < a.shields) o = { cls: 'down', text: 'Đã dùng 1 khiên · Còn ' + b.shields + ' khiên', big: 'Đã dùng 1 khiên · Còn ' + b.shields + ' khiên', ev: 'Đã dùng 1 khiên' };
    else if (d > 0) o = { cls: 'up', text: 'Đúng rồi · +' + d + ' điểm' + (focus() ? ' (x2)' : '') + ' · ' + here };
    else if (d < 0) o = { cls: 'down', text: '−' + -d + ' điểm · Xem lại đáp án · ' + here };
    else if (!correct && !b.tier && !b.points) o = { cls: '', text: label(0) + ' · 0 điểm: không bị trừ thêm' };
    else o = { cls: '', text: 'Mục này đã đủ 3 lượt tính điểm hôm nay · ' + here };
    o.d = d;
    return o;
  }

  // Tổng kết hạng của một phiên luyện/ôn: trạng thái đầu → cuối, điểm cộng/trừ, sự kiện.
  function sessionHtml(a, b, gain, loss, events, x2) {
    if (!a || !b) return '';
    var moved = b.tier !== a.tier;
    var st = function (r) { return r.points + ' điểm'; };
    return '<div class="card rk-sum' + (x2 ? ' rk-hot' : '') + '"><div class="rk-sum-h">' + window.TWIcon('trophy') + '<b>Xếp hạng trong phiên này</b>' + (x2 ? '<em class="x2-tag">x2</em>' : '') + '</div>' +
      '<div class="rk-sum-flow"><div>' + badge(a.tier, 40) + '<b>' + esc(label(a.tier)) + '</b><small>' + st(a) + '</small></div>' +
      '<span class="rk-arrow">' + window.TWIcon('chevron-right') + '</span>' +
      '<div' + (moved ? ' class="' + (b.tier > a.tier ? 'up' : 'down') + '"' : '') + '>' + badge(b.tier, 40) + '<b>' + esc(label(b.tier)) + '</b><small>' + st(b) + '</small></div></div>' +
      '<div class="rk-sum-pts"><span class="ok">+' + gain + ' điểm cộng</span><span class="bad">−' + loss + ' điểm trừ</span><span>khiên ' + b.shields + '/2</span></div>' +
      window.TWStory.sessionHtml(a, b) +
      (events.length ? '<ul class="rk-ev">' + events.slice().reverse().map(function (e) { return '<li>' + esc(e) + '</li>'; }).join('') + '</ul>' : '') + '</div>';
  }

  async function setEnabled(v) {
    var r = await db().rpc('rank_settings', { p_enabled: !!v, p_nickname: null });
    if (r.error) throw r.error;
    S = Object.assign({}, S, Array.isArray(r.data) ? r.data[0] : r.data);
    var first = window.TWStory.sync(S);
    paint(); paintSettings();
    // Bật/tắt làm đổi thứ hạng: tải lại bảng (màn Xếp hạng đang mở thì vẽ lại cả màn).
    if (!$('rank-view').classList.contains('hidden')) open(tab);
    else if (on()) loadBoard().then(paint, function () {});
    if (first && on()) window.TWStory.intro();
  }
  async function setNickname(n) {
    n = String(n || '').trim();
    if (n && (n.length < 2 || n.length > 24)) throw new Error('Tên hiển thị dài 2–24 ký tự.');
    var r = await db().rpc('rank_settings', { p_enabled: null, p_nickname: n });
    if (r.error) throw r.error;
    S = Object.assign({}, S, Array.isArray(r.data) ? r.data[0] : r.data);
    paint();
  }

  // ---------- Màn Xếp hạng: Hành trình · Lá từ vựng · Bảng xếp hạng ----------
  var tab = 'hanh-trinh';
  function setTab(t) {
    tab = t;
    document.querySelectorAll('[data-rk-tab]').forEach(function (b) {
      var is = b.getAttribute('data-rk-tab') === t;
      b.classList.toggle('on', is); b.setAttribute('aria-selected', is); b.tabIndex = is ? 0 : -1;
      $(b.getAttribute('aria-controls')).hidden = !is;
    });
    if (t === 'hanh-trinh') window.TWStory.journey();
    else if (t === 'la') window.TWStory.leaves();
    else board();
  }
  async function open(t) {
    A.say('rank-msg', '');
    A.show('rank-view');
    if (!S) { try { await load(); } catch (e) { return A.say('rank-msg', A.err(e)); } }
    setTab(t || 'hanh-trinh');
    if (on() && tab !== 'bang') loadBoard().then(paint, function () {});
  }
  async function board() {
    if (!$('rk-board').children.length) $('rk-board').innerHTML = '<p class="muted">Đang tải…</p>';
    try {
      var list = (await loadBoard()).slice(0, 100), mine = me();
      if (window.TWProfile) await window.TWProfile.fetch(list.map(function (x) { return x.user_id; }));
      paint();
      $('rk-board').innerHTML = list.length ? '<ol class="rk-list">' + list.map(function (x, i) {
        var self = x.user_id === mine;
        return '<li class="rk-li' + (self ? ' me' : '') + '"><span class="n' + (i < 3 ? ' m' + (i + 1) : '') + '">' + (i + 1) + '</span>' +
          (window.TWProfile ? window.TWProfile.av(x.user_id, shortName(x), x.tier, 42) : '') +
          '<span class="t"><b>' + esc(shortName(x)) + (self ? ' <em>Bạn</em>' : '') + '</b><small>' + esc(label(x.tier)) + '</small></span>' +
          badge(x.tier, 40) + '<span class="p">' + x.points + '<small>điểm</small></span></li>';
      }).join('') + '</ol>' : '<p class="muted">Chưa có ai bật xếp hạng. Bạn hãy là người đầu tiên!</p>';
    } catch (e) { $('rk-board').innerHTML = ''; A.say('rank-msg', A.err(e)); }
  }

  // ---------- Cài đặt ----------
  function paintSettings() {
    if (!$('rank-toggle')) return;
    document.querySelectorAll('[data-rank-switch]').forEach(function (b) { b.checked = on(); });
    if (S && document.activeElement !== $('rank-nick')) $('rank-nick').value = S.nickname || '';
  }

  document.addEventListener('click', async function (e) {
    var t = e.target.closest && e.target.closest('[data-rank-enable],[data-rank-open],[data-rk-tab],[data-farm],[data-rk-share],#rank-chip,#rank-nick-save');
    if (!t) return;
    try {
      if (t.hasAttribute('data-rank-enable')) { await setEnabled(true); window.TWUi.toast('Đã bật Đấu xếp hạng'); }
      else if (t.hasAttribute('data-rk-tab')) setTab(t.getAttribute('data-rk-tab'));
      else if (t.hasAttribute('data-rank-open') || t.id === 'rank-chip') open(t.getAttribute('data-rank-open'));
      else if (t.hasAttribute('data-farm')) window.TWReview.start('tu_do');
      else if (t.hasAttribute('data-rk-share')) window.TWStory.share(S, POS);
      else if (t.id === 'rank-nick-save') { try { await setNickname($('rank-nick').value); A.say('pf-msg', 'Đã lưu tên hiển thị.', true); if (window.TWProfile) window.TWProfile.paintSettings(); } catch (e2) { A.say('pf-msg', A.err(e2)); } }
    } catch (ex) {
      if ($('settings-view').classList.contains('hidden')) A.say(!$('rank-view').classList.contains('hidden') ? 'rank-msg' : 'home-msg', A.err(ex));
      else A.say('rank-set-msg', A.err(ex));
    }
  });
  // Công tắc kiểu iPhone (thẻ Xếp hạng, màn Xếp hạng, Cài đặt).
  document.addEventListener('change', async function (e) {
    var t = e.target;
    if (!t.matches || !t.matches('[data-rank-switch]')) return;
    var v = t.checked;
    try {
      await setEnabled(v);
      window.TWUi.haptic('ok');
      window.TWUi.toast(v ? 'Đã bật Đấu xếp hạng' : 'Đã tắt Đấu xếp hạng (hạng vẫn được giữ)');
    } catch (ex) {
      t.checked = !v;
      A.say(!$('settings-view').classList.contains('hidden') ? 'rank-set-msg' : 'home-msg', A.err(ex));
    }
  });
  // Mũi tên trái/phải để đổi mục con.
  $('rk-tabs').addEventListener('keydown', function (e) {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    var all = Array.prototype.slice.call(this.children), i = all.indexOf(document.activeElement);
    if (i < 0) return;
    e.preventDefault();
    var b = all[(i + (e.key === 'ArrowRight' ? 1 : all.length - 1)) % all.length];
    b.focus(); setTab(b.getAttribute('data-rk-tab'));
  });
  $('rank-back').onclick = function () { A.home(); };

  root.TWRank = Object.assign(api, {
    load: load, apply: apply, startSession: startSession, note: note, retryNote: retryNote, counts: counts, open: open, on: on, paintSettings: paintSettings, paint: paint,
    focus: focus, farmName: farmName, farmBtn: farmBtn, nameHtml: nameHtml, progHtml: progHtml, shieldsHtml: shieldsHtml, posHtml: posHtml, x2Html: x2Html, sessionHtml: sessionHtml,
    state: function () { return S; }
  });
})(typeof window !== 'undefined' ? window : globalThis);
