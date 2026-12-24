// Đấu xếp hạng (tuỳ chọn bật/tắt trong Cài đặt).
// Luật tính điểm nằm ở máy chủ (hàm rank_apply, migration 0008). File này chỉ hiển thị và gọi hàm.
//  - 7 rank × 2 bậc (II → I): Đồng, Bạc, Vàng, Bạch Kim, Kim Cương, Cao Thủ, Thách Đấu; sau đó Thách Đấu 1★, 2★… không giới hạn.
//  - Mỗi bậc 0–100 điểm. Đủ 100 là lên bậc ngay (điểm dư giữ lại, hồi đủ 2 khiên). Đã bỏ chuỗi 10 câu (migration 0010).
//  - Ở 0 điểm mà trả lời sai: mất 1 khiên (có 2). Hết khiên mà sai tiếp: rớt 1 bậc (70 điểm, hồi 2 khiên).
//  - Mỗi bậc mới (lên hay xuống) đều được hồi đủ 2 khiên.
//  - Điểm (migration 0015): mọi phần ôn tập — ôn theo lịch, Luyện Rank, ôn tập động từ: đúng +4, sai −3.
//    Siêu tập trung: cộng x2, trừ x1.5 (+8/−5). Mỗi từ/động từ tối đa 3 lượt tính điểm mỗi ngày.
//    Đặt câu, Sổ lỗi, Học nhanh không tính điểm.
(function (root) {
  'use strict';
  var NAMES = ['Đồng', 'Bạc', 'Vàng', 'Bạch Kim', 'Kim Cương', 'Cao Thủ', 'Thách Đấu'];
  var KEYS = ['dong', 'bac', 'vang', 'bach-kim', 'kim-cuong', 'cao-thu', 'thach-dau'];
  var GRAD = {
    dong: ['#f0b07a', '#8a4b22'], bac: ['#f2f5f8', '#8592a0'], vang: ['#ffe27a', '#c08400'],
    'bach-kim': ['#a6f3e4', '#1d8c83'], 'kim-cuong': ['#a9c8ff', '#2f4fd0'], 'cao-thu': ['#e0b0ff', '#7428b8'],
    'thach-dau': ['#ffd76b', '#d9382a']
  };
  var TOP = 13; // bậc Thách Đấu I

  function rankIndex(t) { return Math.min(6, Math.floor(Math.min(t, TOP) / 2)); }
  function key(t) { return KEYS[rankIndex(t)]; }
  function stars(t) { return t > TOP ? t - TOP : 0; }
  function label(t) {
    t = t || 0;
    if (t > TOP) return 'Thách Đấu ' + stars(t) + '★';
    return NAMES[rankIndex(t)] + (t % 2 ? ' I' : ' II');
  }
  // Hạng nhỏ hơn để so sánh trên bảng xếp hạng.
  function score(r) { return (r.tier || 0) * 1000 + (r.points || 0); }

  // Huy hiệu khiên có màu theo rank, ở giữa là bậc (II / I) hoặc số sao.
  function badge(t, size) {
    t = t || 0;
    var k = key(t), mid = t > TOP ? stars(t) + '★' : (t % 2 ? 'I' : 'II');
    var crown = t >= 12 ? '<path class="rk-crown" d="M12.2 5.2l2.2 3.3 3.1-2.2-1.1 4.6H8.6L7.5 6.3l3.1 2.2z"/>' : '';
    return '<svg class="rk-badge" width="' + (size || 40) + '" height="' + (size || 40) + '" viewBox="0 0 24 24" aria-hidden="true">' +
      '<path fill="url(#rkg-' + k + ')" stroke="rgba(0,0,0,.18)" stroke-width=".6" d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"/>' +
      '<path fill="rgba(255,255,255,.28)" d="M12 3.4C10.3 4.8 8 6 6 6.1V13c0 .5 0 1 .1 1.4C8 9.5 11 6.5 18 6.1 16 6 13.7 4.8 12 3.4z"/>' + crown +
      '<text x="12" y="' + (crown ? 16.6 : 15.4) + '" text-anchor="middle" class="rk-num">' + mid + '</text></svg>';
  }

  var api = { label: label, key: key, badge: badge, score: score, NAMES: NAMES, TOP: TOP };
  if (typeof module !== 'undefined' && module.exports) { module.exports = api; return; }

  // ---------------- Trình duyệt ----------------
  var A = window.TWApp;
  var $ = function (id) { return document.getElementById(id); };
  var S = null; // trạng thái hạng của tôi

  document.body.insertAdjacentHTML('afterbegin', '<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>' +
    KEYS.map(function (k) {
      return '<linearGradient id="rkg-' + k + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + GRAD[k][0] + '"/><stop offset="1" stop-color="' + GRAD[k][1] + '"/></linearGradient>';
    }).join('') + '</defs></svg>');

  function db() { return A.db(); }
  function esc(s) { return A.esc(s); }
  function me() { var s = A.session(); return s && s.user.id; }
  function shortName(r) { return r.nickname || ('Người học ' + String(r.user_id || '').slice(0, 4).toUpperCase()); }
  function on() { return !!(S && S.enabled); }

  async function load() {
    var r = await db().from('rank_state').select('*').eq('user_id', me()).maybeSingle();
    if (r.error) throw r.error;
    S = r.data || { enabled: false, tier: 0, points: 0, in_series: false, series: 0, shields: 2, nickname: null };
    paint();
    if (on()) loadBoard().then(paint, function () {});
    return S;
  }

  // ---------- Đấu trường (bản B): thẻ tối, tia sáng sau huy hiệu, chữ vàng ----------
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
    return r.data.slice().sort(function (x, y) { return score(y) - score(x); });
  }

  // Thanh tiến độ: điểm 0–100; đủ 100 là lên bậc.
  function progHtml(s, big) {
    if (!on()) return '';
    if (big) return '<div class="vb-prog"><div class="vb-bar"><div style="width:' + s.points + '%"></div></div>' +
      '<div class="vb-hint">Còn ' + (100 - s.points) + ' điểm nữa là lên ' + esc(label((s.tier || 0) + 1)) + '</div></div>';
    return '<div class="vb-prog"><div class="vb-row"><b>' + s.points + '</b>/100 điểm<span class="sp"></span><span class="vb-left">còn ' + (100 - s.points) + ' điểm lên ' + esc(label((s.tier || 0) + 1)) + '</span></div>' +
      '<div class="vb-bar"><div style="width:' + s.points + '%"></div></div></div>';
  }
  function shieldsHtml(s) {
    return '<span class="rk-shields" title="Ở 0 điểm mà sai thì mất 1 khiên. Hết khiên thì rớt hạng.">' + [0, 1].map(function (i) {
      return '<span class="rk-sh' + (i < s.shields ? ' on' : '') + '">' + window.TWIcon('shield') + '</span>';
    }).join('') + '</span>';
  }
  function shieldRow(s) {
    return on() ? '<div class="vb-shield"><i>Khiên bảo vệ hạng. Hồi lại sau khi lên rank.</i>' + shieldsHtml(s) + '</div>' : '';
  }
  function nick() { return S && S.nickname ? esc(S.nickname) : 'Chưa đặt tên hiển thị'; }
  function switchHtml(cls) {
    return '<label class="ios-switch' + (cls ? ' ' + cls : '') + '" title="Bật/tắt Đấu xếp hạng"><input type="checkbox" data-rank-switch' + (on() ? ' checked' : '') +
      ' aria-label="Đấu xếp hạng"><span class="sw-track"><span class="sw-knob"></span></span></label>';
  }
  function switchNote() {
    return '<p class="vb-note">' + (on()
      ? 'Mọi phần ôn tập đều tính điểm: đúng +4, sai −3. Mỗi từ tối đa 3 lượt/ngày. Tắt để luyện bình thường, hạng vẫn giữ.'
      : 'Công tắc <b>tắt</b>: luyện bình thường, không tính điểm. Bật để lên hạng từ Đồng đến Thách Đấu và thi đua với mọi người.') + '</p>';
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
    return '<button type="button" class="btn ' + (x2 ? 'hot' : 'gold') + '" data-farm>' + window.TWIcon('swords') + farmName() + (x2 ? ' x2' : '') + '</button>';
  }
  function cardCls(base) { return base + (on() ? '' : ' vb-off') + (on() && focus() ? ' vb-hot' : ''); }
  function nameHtml(s) { return '<b class="vb-name">' + (on() ? esc(label(s.tier)) : 'Đang tắt') + '</b>'; }

  // Thẻ hạng trên trang chủ + huy hiệu dưới logo.
  function paint() {
    var chip = $('rank-chip'), card = $('rank-card');
    paintFarm();
    if (!chip || !card) return;
    if (!S) { chip.hidden = true; card.innerHTML = ''; return; }
    var x2 = on() && focus();
    chip.hidden = !on();
    chip.classList.toggle('x2', x2);
    if (on()) chip.innerHTML = badge(S.tier, 22) + '<span>' + esc(label(S.tier)) + '</span>' +
      '<small>' + S.points + ' điểm</small>' + (x2 ? '<em>x2</em>' : '');
    card.innerHTML = '<div class="' + cardCls('vb-card') + '"><div class="vb-head">' + window.TWIcon('swords') + '<span class="vb-cap">Đấu xếp hạng</span>' + switchHtml() + '</div>' +
      '<div class="vb-main"><span class="vb-burst">' + badge(on() ? S.tier : 0, 66) + '</span><div class="vb-who">' + nameHtml(S) +
      '<div class="vb-sub">' + (on() && POS ? 'Hạng <b>#' + POS.pos + '</b> cộng đồng · ' : '') + nick() + '</div></div>' +
      (window.TWProfile ? '<span class="vb-av">' + window.TWProfile.av(me(), S.nickname || 'Bạn', on() ? S.tier : null, 84) + '</span>' : '') + '</div>' +
      x2Html() + progHtml(S, false) + shieldRow(S) + switchNote() +
      '<div class="rk-actions">' + (on() ? farmBtn() : '<button type="button" class="btn gold" data-farm>' + window.TWIcon('swords') + farmName() + '</button>') +
      '<button type="button" class="btn sec" data-rank-open>' + window.TWIcon('trophy') + 'Xếp hạng</button></div></div>';
  }
  // Nút "Luyện" ở Kho từ đổi tên theo trạng thái xếp hạng.
  function paintFarm() {
    document.querySelectorAll('[data-farm-label]').forEach(function (b) { b.textContent = farmName(); });
  }

  // Gọi sau mỗi câu trả lời. Trả về { text, cls } để hiện ngay dưới phản hồi, hoặc null khi đang tắt.
  async function apply(source, correct, wordId, verbId) {
    if (!on() || !counts(source)) return null;
    var before = S;
    var r = source === 'dong_tu'
      ? await db().rpc('rank_apply_verb', { p_correct: !!correct, p_verb: String(verbId) })
      : await db().rpc('rank_apply', { p_source: source, p_correct: !!correct, p_word: wordId || null });
    if (r.error) throw r.error;
    var now = Array.isArray(r.data) ? r.data[0] : r.data;
    if (!now) return null;
    S = Object.assign({}, S, now);
    paint();
    var out = describe(before, S, source, correct);
    if (before && S.tier > before.tier) { window.TWUi.haptic('ok'); celebrate(S.tier); }
    else if (out.big) {
      window.TWUi.haptic(out.cls === 'up' ? 'ok' : 'bad');
      window.TWUi.toast(out.big);
    }
    return out;
  }

  // Màn ăn mừng khi lên hạng: huy hiệu mới, tia sáng, nút Khoe.
  function celebrate(t) {
    var el = document.createElement('div');
    el.className = 'rk-promo';
    el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'Lên hạng');
    el.innerHTML = '<div class="vb-card vb-hero rk-promo-card"><span class="vb-burst rk-promo-burst">' + badge(t, 120) + '</span>' +
      '<div class="rk-promo-k">Lên hạng!</div><b class="vb-name">' + esc(label(t)) + '</b>' +
      '<div class="vb-sub">Hồi đủ 2 khiên. Tích tiếp 100 điểm để lên ' + esc(label(t + 1)) + '.</div>' +
      '<div class="rk-actions"><button type="button" class="btn gold" data-promo-close>Tiếp tục</button>' +
      '<button type="button" class="btn sec" data-promo-share>' + window.TWIcon('share-2') + 'Khoe</button></div></div>';
    document.body.appendChild(el);
    el.addEventListener('click', function (e) {
      var b = e.target.closest('button');
      if (e.target === el || (b && b.hasAttribute('data-promo-close'))) el.remove();
      else if (b && b.hasAttribute('data-promo-share')) { el.remove(); share(); }
    });
  }

  function describe(a, b, source, correct) {
    var lb = label(b.tier), d = b.tier === a.tier ? b.points - a.points : 0;
    var o;
    if (b.tier > a.tier) o = { cls: 'up', text: 'Lên hạng ' + lb + '! (hồi đủ 2 khiên)', big: '🏆 Lên hạng ' + lb + '!', ev: 'Lên hạng ' + lb };
    else if (b.tier < a.tier) o = { cls: 'down', text: 'Rớt xuống ' + lb + ' (70 điểm, hồi 2 khiên)', big: 'Rớt hạng: ' + lb, ev: 'Rớt xuống ' + lb };
    else if (b.shields < a.shields) o = { cls: 'down', text: 'Mất 1 khiên (còn ' + b.shields + ')', big: 'Mất 1 khiên bảo vệ (còn ' + b.shields + ')', ev: 'Mất 1 khiên' };
    else if (d > 0) o = { cls: 'up', text: '+' + d + ' điểm' + (focus() ? ' (x2)' : '') + ' · ' + lb + ' ' + b.points + '/100' };
    else if (d < 0) o = { cls: 'down', text: d + ' điểm · ' + lb + ' ' + b.points + '/100' };
    else if (!correct && !b.tier && !b.points) o = { cls: '', text: 'Đồng II 0 điểm: không bị trừ thêm' };
    else o = { cls: '', text: 'Không tính điểm: mục này đã đủ 3 lượt tính điểm hôm nay · ' + lb + ' ' + b.points + '/100' };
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
      (events.length ? '<ul class="rk-ev">' + events.map(function (e) { return '<li>' + esc(e) + '</li>'; }).join('') + '</ul>' : '') + '</div>';
  }

  async function setEnabled(v) {
    var r = await db().rpc('rank_settings', { p_enabled: !!v, p_nickname: null });
    if (r.error) throw r.error;
    S = Object.assign({}, S, Array.isArray(r.data) ? r.data[0] : r.data);
    paint(); paintSettings();
    // Bật/tắt làm đổi thứ hạng: tải lại bảng (màn Xếp hạng đang mở thì vẽ lại cả màn).
    if ($('rank-view') && !$('rank-view').classList.contains('hidden')) open();
    else if (on()) loadBoard().then(paint, function () {});
  }
  async function setNickname(n) {
    n = String(n || '').trim();
    if (n && (n.length < 2 || n.length > 24)) throw new Error('Tên hiển thị dài 2–24 ký tự.');
    var r = await db().rpc('rank_settings', { p_enabled: null, p_nickname: n });
    if (r.error) throw r.error;
    S = Object.assign({}, S, Array.isArray(r.data) ? r.data[0] : r.data);
    paint();
  }

  // ---------- Màn Xếp hạng ----------
  async function open() {
    A.show('rank-view');
    if (!S) { try { await load(); } catch (e) { return A.say('rank-msg', A.err(e)); } }
    renderMe();
    $('rk-board').innerHTML = '<p class="muted">Đang tải…</p>';
    $('rk-pos').textContent = '';
    try {
      var list = (await loadBoard()).slice(0, 100), mine = me();
      if (window.TWProfile) await window.TWProfile.fetch(list.map(function (x) { return x.user_id; }));
      renderMe(); paint();
      var sub = function (x) { return esc(label(x.tier)) + ' · ' + x.points + ' điểm'; };
      $('rk-board').innerHTML = list.length ? '<div class="vb-board">' + list.map(function (x, i) {
        var self = x.user_id === mine;
        return '<div class="vb-li' + (i < 3 ? ' m' + (i + 1) : '') + (self ? ' me' : '') + '"><span class="n">' + (i + 1) + '</span>' +
          '<span class="vb-li-av">' + (window.TWProfile ? window.TWProfile.av(x.user_id, shortName(x), x.tier, i < 3 ? 44 : 38) : '') + '<span class="vb-li-b">' + badge(x.tier, 20) + '</span></span>' +
          '<span class="t"><b>' + esc(shortName(x)) + '</b><small>' + sub(x) + '</small></span>' +
          (self ? '<span class="vb-you">Bạn</span>' : i === 0 ? window.TWIcon('crown', 'vb-crown') : '') + '</div>';
      }).join('') + '</div>' : '<p class="muted">Chưa có ai bật xếp hạng. Bạn hãy là người đầu tiên!</p>';
    } catch (e) { $('rk-board').innerHTML = ''; A.say('rank-msg', A.err(e)); }
  }

  function renderMe() {
    var s = S || { tier: 0, points: 0, shields: 2, in_series: false, series: 0 };
    $('rk-me').innerHTML = '<div class="' + cardCls('vb-card vb-hero') + '">' +
      '<span class="vb-burst">' + badge(on() ? s.tier : 0, 104) + '</span>' + nameHtml(s) + '<div class="vb-sub">' + nick() + '</div>' +
      (on() ? '<div class="vb-stats"><span><b>' + (POS ? '#' + POS.pos : '–') + '</b><small>' + 'cộng đồng' + '</small></span>' +
        '<span><b>' + s.points + '</b><small>điểm</small></span>' +
        '<span><b>' + s.shields + '</b><small>khiên</small></span></div>' : '') +
      x2Html() + progHtml(s, true) + shieldRow(s) + (on() ? '' : switchNote()) +
      '<div class="rk-actions">' + (on() ? farmBtn() : '<button type="button" class="btn gold" data-rank-enable>' + window.TWIcon('swords') + 'Bật xếp hạng</button>') +
      '<button type="button" class="btn sec" id="rk-share">' + window.TWIcon('share-2') + 'Khoe</button></div></div>';
    renderLadder();
  }
  // Thang hạng (luật chơi) có mốc "Bạn ở đây".
  function renderLadder() {
    var el = $('rk-ladder'); if (!el) return;
    var cur = on() && S ? rankIndex(S.tier) : -1, html = '';
    for (var i = 6; i >= 0; i--) {
      html += '<div class="vb-step' + (cur >= 0 && i < cur ? ' done' : '') + (i === cur ? ' cur' : '') + '">' + badge(i === 6 ? 12 : i * 2 + 1, 38) +
        '<span class="t">' + NAMES[i] + (i === 6 ? ' → 1★, 2★…' : '') + '<small>' + (i === 6 ? 'II, I rồi sao không giới hạn' : 'bậc II rồi bậc I') + '</small></span>' +
        (i === cur ? '<span class="vb-here">Bạn ở đây</span>' : '') + '</div>';
    }
    el.innerHTML = html;
  }

  async function share() {
    var s = S || { tier: 0 };
    var words = $('stat-words') ? $('stat-words').textContent : '';
    var text = 'Mình đang ở hạng ' + label(s.tier) + ' trên Tageswort 🇩🇪' + (words && words !== '–' ? ', kho từ đã có ' + words + ' từ' : '') +
      '. Cùng học từ vựng tiếng Đức và thi đua nhé: https://tageswort.adlervu.id.vn';
    try {
      if (navigator.share) { await navigator.share({ title: 'Tageswort', text: text }); return; }
    } catch (e) { if (e && e.name === 'AbortError') return; }
    var ok = await A.copyText(text);
    window.TWUi.toast(ok ? 'Đã copy, dán vào Facebook/Zalo để khoe nhé' : 'Không copy được');
  }

  // ---------- Cài đặt ----------
  function paintSettings() {
    if (!$('rank-toggle')) return;
    document.querySelectorAll('[data-rank-switch]').forEach(function (b) { b.checked = on(); });
    if (S && document.activeElement !== $('rank-nick')) $('rank-nick').value = S.nickname || '';
  }

  document.addEventListener('click', async function (e) {
    var t = e.target.closest && e.target.closest('[data-rank-enable],[data-rank-open],[data-farm],#rk-share,#rank-chip,#rank-nick-save');
    if (!t) return;
    try {
      if (t.hasAttribute('data-rank-enable')) { await setEnabled(true); window.TWUi.toast('Đã bật Đấu xếp hạng'); }
      else if (t.hasAttribute('data-rank-open') || t.id === 'rank-chip') open();
      else if (t.hasAttribute('data-farm')) window.TWReview.start('tu_do');
      else if (t.id === 'rk-share') share();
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
  $('rank-back').onclick = function () { A.home(); };

  root.TWRank = Object.assign(api, {
    load: load, apply: apply, counts: counts, celebrate: celebrate, open: open, on: on, paintSettings: paintSettings, paint: paint, focus: focus, farmName: farmName, sessionHtml: sessionHtml,
    state: function () { return S; }
  });
})(typeof window !== 'undefined' ? window : globalThis);
