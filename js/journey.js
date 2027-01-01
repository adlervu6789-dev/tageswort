// Hành trình cửu giới: 45 huy hiệu, 9 Ấn, 7 danh hiệu và bảng Walhalla.
// Máy chủ tính tất cả (my_journey, walhalla). App không biết và không hiện điều kiện thời gian của huy hiệu.
(function (root) {
  'use strict';
  var TITLES = ['Lữ Khách', 'Người Gieo Mầm', 'Học Giả', 'Sứ Giả', 'Loki', 'Bifröst', 'Yggdrasil'];
  // Mỗi mức có ba phần: câu ngắn cho danh sách bảy mức; câu chuyện khi mức đó vừa mở khóa (kết bằng một câu hỏi);
  // lời chúc mừng khi vượt qua mức đó, cũng là lúc mức kế tiếp mở khóa.
  var MEANS = [
    ['Vô danh, nhưng khát khao có được trí tuệ.',
      ['Một lữ khách vô danh đứng trước cánh cổng của chín giới. Hành trang chẳng có gì ngoài khát khao có được trí tuệ. Người lữ khách ấy chính là bạn.', 'Bạn đã sẵn sàng lên đường chưa?'],
      'Bạn đã dám bước qua cánh cổng và đi những bước đầu tiên. Con đường phía trước còn dài, nhưng bạn không còn đứng nhìn từ xa nữa.'],
    ['Rèn luyện mỗi ngày, gieo những mầm tri thức đầu tiên.',
      ['Trong tay bạn là một hạt giống nhỏ xíu. Cây lớn nào cũng bắt đầu như thế. Nhưng hạt giống chỉ nảy mầm khi được chăm mỗi ngày, kể cả những ngày bạn thấy mệt.', 'Liệu bạn có đủ kiên nhẫn?'],
      'Những mầm xanh đầu tiên đã nhú lên từ chính tay bạn. Bạn đã trở thành người gieo mầm tri thức.'],
    ['Từ người đi tìm trở thành một học giả đáng kính.',
      ['Mầm xanh đã nhú, nhưng rễ còn nông. Trước mặt bạn là giếng trí tuệ, nước sáng như vàng. Ai muốn uống cũng phải trả giá bằng công sức của chính mình.', 'Liệu bạn có dám trả?'],
      'Bạn đã uống ngụm nước đầu tiên từ giếng trí tuệ. Từ một người đi tìm, bạn trở thành một học giả đáng kính.'],
    ['Được các vị thần chọn để mang tri thức đi muôn nơi.',
      ['Một con quạ đậu xuống trước mặt bạn, mỏ ngậm chiếc lá vàng. Các vị thần đang tìm người mang tri thức đi muôn nơi. Biết thôi chưa đủ, người đó còn phải đem điều mình biết ra dùng.', 'Liệu bạn có được chọn?'],
      'Các vị thần đã nhìn thấy công sức của bạn. Họ chọn bạn làm sứ giả, mang tri thức đi muôn nơi.'],
    ['Đánh bại kẻ thù lớn nhất của đời người: chính mình.',
      ['Một người hiện ra mang gương mặt của chính bạn. Hắn chính là thần lừa lọc Loki. Hắn mang đến những cám dỗ quen thuộc như trì hoãn, lười nhác để khiến bạn bỏ cuộc. Thật bất ngờ, kẻ thù lớn nhất của bạn lại là chính bạn. Trận chiến cuối cùng của bạn lại là trận chiến với chính bản thân mình.', 'Liệu bạn có vượt qua?'],
      'Bạn đã đánh bại hắn một cách vất vả, khó khăn. Giờ đây bạn đã chiến thắng chính mình.'],
    ['Bước lên cây cầu, tự do đi khắp chín giới và vũ trụ.',
      ['Loki đã lùi lại phía sau. Qua làn sương, một cây cầu bảy sắc hiện ra, dẫn đi khắp chín giới và cả vũ trụ. Cây cầu chỉ đỡ những bước chân đều đặn, không bỏ dở giữa chừng.', 'Liệu bạn có đi tới được?'],
      'Không còn gì giữ chân bạn nữa. Bạn đặt chân lên cầu Bifröst, tự do đi khắp chín giới và cả vũ trụ.'],
    ['Chạm vào cây thế giới, nắm tri thức của muôn loài.',
      ['Phía bên kia cầu, cây thế giới vươn lên giữa trời với muôn vàn lá vàng. Mỗi chiếc lá là một điều bạn đã học, lớn lên từ những mầm xanh ngày đầu tiên. Chỉ còn một đoạn đường cuối.', 'Liệu bạn có chạm tới?'],
      'Bạn chạm tay vào cây thế giới, và tri thức của muôn loài mở ra trước mắt. Từ một lữ khách vô danh, bạn đã đi đến tận đây.']
  ];
  var REALMS = [
    { name: 'Midgard', seal: 'Lông quạ Munin', b: ['Ask và Embla', 'Ratatosk', 'Rắn Midgard', 'Hugin', 'Munin'] },
    { name: 'Svartalfheim', seal: 'Búa Mjölnir', b: ['Andvari', 'Alvíss', 'Dvalin', 'Brokk', 'Sindri'] },
    { name: 'Jötunheim', seal: 'Con mắt của Odin', b: ['Logi', 'Hugi', 'Elli', 'Utgarda-Loki', 'Mímir'] },
    { name: 'Hel', seal: 'Nhẫn Draupnir', b: ['Chó Garm', 'Módgud', 'Hermod', 'Nữ thần Hel', 'Baldr'] },
    { name: 'Alfheim', seal: 'Gươm của Freyr', b: ['Tiên ánh sáng', 'Byggvir', 'Beyla', 'Skírnir', 'Freyr'] },
    { name: 'Niflheim', seal: 'Tù và Gjallarhorn', b: ['Rắn Góinn', 'Níðhöggr', 'Audhumla', 'Ymir', 'Heimdall'] },
    { name: 'Vanaheim', seal: 'Rượu thơ Odrerir', b: ['Hönir', 'Njörd', 'Freyja', 'Kvasir', 'Bragi'] },
    { name: 'Muspelheim', seal: 'Gươm lửa của Surtr', b: ['Ngựa Alsvid', 'Sól', 'Con trai Muspell', 'Sinmara', 'Surtr'] },
    { name: 'Asgard', seal: 'Giáo Gungnir', b: ['Idun', 'Týr', 'Frigg', 'Thor', 'Odin'] }
  ];
  var ART = [1, 2, 3, 4, 5, 6, 7, 8, 9]; // Các giới đã có tranh huy hiệu, giới còn lại hiện biểu tượng tạm.
  var OPEN = typeof module !== 'undefined' && module.exports ? require('./open.js') : root.TWOpen; // giới nào đang mở
  var GROUPS = [{ k: 'f', name: 'Nền tảng', r: [1, 2, 3, 4] }, { k: 's', name: 'Kỹ năng', r: OPEN.ORDER.filter(function (n) { return n > 4 && n < 9; }) }, { k: 'e', name: 'Luyện thi', r: [9] }];
  // Tổng huy hiệu cần có cho từng danh hiệu, giống hàm journey_needs trên máy chủ (máy chủ quyết định, đây chỉ để hiện).
  var NEEDS = [[0, 0, 0, 0], [4, 0, 0, 0], [8, 4, 0, 0], [12, 8, 0, 0], [16, 12, 2, 1], [20, 16, 4, 4], [20, 20, 5, 4, true]].map(function (x) { return { f: x[0], s: x[1], e: x[2], weeks: x[3], final: !!x[4] }; });
  function soon(k) { return OPEN.any(GROUPS.filter(function (g) { return g.k === k; })[0].r) ? '' : ' (sắp mở)'; } // cả nhóm còn khoá
  function title(n) { return TITLES[n - 1] || TITLES[0]; }
  function start(n) { return MEANS[n - 1][1]; }
  function reached(n) { return MEANS[n - 1][2]; }
  function mine(j, realm) { return j.badges.filter(function (b) { return b.realm === realm; }).map(function (b) { return b.n; }); }

  // Nên đến giới nào: trong nhóm còn thiếu, giới đang dở nhiều huy hiệu nhất; bằng nhau thì theo thứ tự.
  function pick(j) {
    var need = GROUPS.filter(function (g) { return j.next && j.next[g.k]; });
    function best(gs) {
      var rs = [].concat.apply([], gs.map(function (g) { return g.r; })).filter(function (n) { return OPEN.is(n) && mine(j, n).length < 5; });
      return rs.sort(function (a, b) { return mine(j, b).length - mine(j, a).length || a - b; })[0] || 0;
    }
    return need.reduce(function (got, g) { return got || best([g]); }, 0) || best(GROUPS);
  }
  // Còn thiếu gì để vượt qua mức hiện tại.
  function missing(next) {
    if (!next) return '';
    var out = [];
    if (next.f) out.push(next.f + ' huy hiệu nền tảng');
    if (next.s) out.push(next.s + ' huy hiệu kỹ năng' + soon('s'));
    if (next.e) out.push(next.e + ' huy hiệu luyện thi' + soon('e'));
    if (next.weeks_done < next.weeks) out.push(next.weeks === 1 ? 'một tuần học đủ 5 ngày' : next.weeks + ' tuần liền học đủ 5 ngày (đang có ' + next.weeks_done + ')');
    if (next.final) out.push('trận cuối (sắp mở)');
    var last = out.pop();
    return 'Để vượt qua ' + title(next.title - 1) + ' và mở khóa ' + title(next.title) + ', bạn còn cần ' + (out.length ? out.join(', ') + ' và ' : '') + last + '.';
  }
  // Những thứ vừa nhận, so với lần xem trước ({ b: ['1-1', …], t: danh hiệu }).
  // Trả về các khóa của js/tale.js: '1-3' huy hiệu, '1-an' Ấn,
  // 't-1' lời chúc mừng đã vượt qua mức 1, 'm-2' câu chuyện mở khóa mức 2.
  function news(old, j) {
    if (!old) return [];
    var out = [];
    REALMS.forEach(function (r, i) {
      var n = i + 1, got = mine(j, n).sort(), had = got.filter(function (k) { return old.b.indexOf(n + '-' + k) >= 0; });
      got.forEach(function (k) { if (had.indexOf(k) < 0) out.push(n + '-' + k); });
      if (had.length < 5 && got.length === 5) out.push(n + '-an');
    });
    if (j.title > old.t) out.push('t-' + (j.title - 1), 'm-' + j.title);
    if (j.title > old.t && j.title === TITLES.length) out.push('t-' + j.title); // mức cuối: chạm tới là trọn hành trình
    return out;
  }
  // Người mới tinh gặp Lữ Khách trước. Người học từ trước khi có truyện của các mức (chưa có dấu v) đọc truyện của mức đang ở, một lần.
  function openings(old, j) {
    if (!old) return j.title === 1 && !j.badges.length ? ['m-1'] : [];
    return old.v || j.title > old.t ? [] : ['m-' + j.title];
  }
  // Truyện chờ từ lần trước: bỏ khóa danh hiệu kiểu cũ và truyện của mức đã qua.
  function keep(old, j) {
    return ((old && old.q) || []).filter(function (k) { return k[0] !== 'm' && k[0] !== 't' ? true : old.v && (k[0] === 't' || +k.slice(2) >= j.title); });
  }

  // Dấu đã xem { b, t, v, q } có ở hai nơi: trên máy và trong tài khoản. Gộp lại: món nào đã xem ở một nơi thì coi như đã xem.
  function knows(o, k) {
    var p = k.split('-'), n = +p[1];
    if (p[0] === 't') return o.t > n || o.t === TITLES.length;
    if (p[0] === 'm') return o.t >= n;
    return p[1] === 'an' ? o.b.filter(function (x) { return x[0] === p[0]; }).length === 5 : o.b.indexOf(k) >= 0;
  }
  function merge(a, b) {
    if (!a || !b) return a || b || null;
    function left(x, y) { return (x.q || []).filter(function (k) { return !knows(y, k) || (y.q || []).indexOf(k) >= 0; }); }
    return { b: a.b.concat(b.b.filter(function (k) { return a.b.indexOf(k) < 0; })), t: Math.max(a.t, b.t), v: a.v || b.v,
      q: left(a, b).concat(left(b, a).filter(function (k) { return (a.q || []).indexOf(k) < 0; })) };
  }

  // Ấn 9 đã vẽ lại nên mang tên mới, trình duyệt không lấy nhầm ảnh cũ.
  function sealSrc(n, w) { return 'img/cuu-gioi/an-' + (n === 9 ? '9c' : n) + '-' + w + '.webp'; }
  // Mức 5 Loki và mức 6 Bifröst có hình mới ở v3.
  function rankSrc(n, w) { return 'img/rank/' + (n === 5 || n === 6 ? 'v3' : 'v1') + '/H' + n + '-' + w + '.webp'; }
  var api = { sealSrc: sealSrc, rankSrc: rankSrc, TITLES: TITLES, REALMS: REALMS, title: title, start: start, reached: reached, missing: missing, news: news, openings: openings, keep: keep, merge: merge, pick: pick, NEEDS: NEEDS };
  if (typeof module !== 'undefined' && module.exports) { module.exports = api; return; }

  var $ = function (id) { return document.getElementById(id); };
  var J = null, real = null, owner = '', board = 0; // real: từ máy chủ, J: đang hiện
  function A() { return root.TWApp; }
  function esc(s) { return A().esc(s); }
  function uid() { var s = A().session(); return s && s.user.id; }
  function ic(n) { return '<svg class="ic" aria-hidden="true"><use href="#i-' + n + '"/></svg>'; }
  function medal(t, w) { return '<img src="' + rankSrc(t, w > 48 ? 192 : 96) + '" width="' + w + '" height="' + w + '" alt="">'; }
  function tree(t) {
    var n = Math.min(4, Math.ceil(t / 2)), k = document.documentElement.getAttribute('data-skin');
    return k === 'binh-minh' || k === 'cuc-quang' ? 'img/rank/v2/CAY-' + n + '-' + k + '-768.webp' : 'img/rank/v1/CAY-' + n + '-768.webp';
  }
  function counts(b, s) { return b + ' huy hiệu' + (s ? ' · ' + s + ' Ấn' : ''); }

  async function load() {
    var id = uid(); if (!id) return;
    var r = await A().db().rpc('my_journey');
    if (r.error) throw r.error;
    if (id !== uid()) return;
    real = r.data; owner = id;
    view();
    if (!A().isOwner()) tell();
  }
  // Tài khoản chủ app thấy mọi thứ đã mở khóa. Chỉ để xem, không ghi lên máy chủ và không lên Walhalla.
  function all() {
    var b = [];
    REALMS.forEach(function (r, i) { r.b.forEach(function (x, k) { b.push({ realm: i + 1, n: k + 1 }); }); });
    return { badges: b, seals: REALMS.length, title: TITLES.length, next: null };
  }
  function view() {
    if (!real) return;
    J = A().isOwner() ? all() : real;
    paint();
  }
  async function tell() {
    var id = owner, key = 'tw_journey_' + id, old = null;
    try { old = JSON.parse(localStorage.getItem(key) || 'null'); } catch (e) { /* coi như chưa xem lần nào */ }
    // Hỏi tài khoản lần đầu mở app và mỗi khi sắp báo có món mới: có thể đã xem ở máy khác.
    if (cloud.id !== id || news(old, J).length || keep(old, J).length) await pull(id);
    if (!ready() || id !== owner) return;
    try { old = JSON.parse(localStorage.getItem(key) || 'null'); } catch (e) { /* như trên */ }
    old = merge(old, cloud.id === id ? cloud.mark : null);
    // Chưa có dấu ở cả hai nơi (máy mới của người học từ trước): không báo lại huy hiệu cũ.
    var list = news(old, J).concat(openings(old, J)).filter(function (k) { return !seen[id + k]; });
    queue(keep(old, J).filter(function (k) { return !seen[id + k]; }).concat(list));
    unlock();
    if (list.length && !root.TWTale.isOpen() && !root.TWFirst.isOpen()) root.TWUi.toast('Có câu chuyện mới đang chờ bạn ở Cửu Giới');
  }
  // Dấu đã xem trong tài khoản (user_metadata.tw_journey của Supabase Auth), nhờ vậy đổi máy hay trình duyệt không phải xem lại.
  var cloud = { id: '', mark: null }, want = null, sending = false;
  async function pull(id) {
    try {
      var r = await A().db().auth.getUser();
      if (r.error || r.data.user.id !== id) return;
      var m = (r.data.user.user_metadata || {}).tw_journey;
      cloud = { id: id, mark: m && Array.isArray(m.b) ? m : null };
    } catch (e) { /* mất mạng: dùng dấu trên máy */ }
  }
  async function push() {
    if (sending) return;
    sending = true;
    try {
      while (want && want.id === uid() && cloud.id === want.id && JSON.stringify(want.mark) !== JSON.stringify(cloud.mark)) {
        var w = want, r = await A().db().auth.updateUser({ data: { tw_journey: w.mark } });
        if (r.error) break; // lần mở sau gửi lại
        cloud = { id: w.id, mark: w.mark };
      }
    } catch (e) { /* mất mạng: lần mở sau gửi lại */ }
    sending = false;
  }
  // Túi hạt giống những truyện chưa xem (q), lưu trên máy để không mất khi đang học dở, và chép lên tài khoản.
  function queue(q) {
    var m = { b: J.badges.map(function (b) { return b.realm + '-' + b.n; }).sort(), q: q, t: J.title, v: 2 };
    try { localStorage.setItem('tw_journey_' + owner, JSON.stringify(m)); } catch (e) { /* trình duyệt chặn lưu tạm: bỏ qua */ }
    want = { id: owner, mark: m };
    push();
  }
  function waiting() { try { return JSON.parse(localStorage.getItem('tw_journey_' + owner)).q || []; } catch (e) { return []; } }
  // Truyện vừa xem ở nơi khác (Lữ Khách trong js/first.js): không mở lại, kể cả khi danh sách tải xong sau.
  var seen = {};
  function met(key) { seen[uid() + key] = 1; if (ready()) queue(waiting().filter(function (k) { return k !== key; })); }
  // Mở truyện đang chờ. Chỉ mở ở màn nghỉ (Cửu Giới, trong một giới, Hồ sơ), không cắt ngang lúc học.
  function unlock() {
    if (!ready() || root.TWFirst.isOpen() || root.TWTale.isOpen() || document.querySelector('.modal:not([hidden])')) return;
    var el = document.querySelector('#main > section:not(.hidden)');
    if (!el || !/^(home|realm|hs)-view$/.test(el.id)) return;
    root.TWTale.open(waiting(), { seen: met });
  }
  function ready() { return J && owner === uid(); }

  function paint() {
    if (!ready()) return;
    $('hoso-info').textContent = title(J.title) + ' · ' + counts(J.badges.length, J.seals);
    paintRealm(); paintHoso();
  }
  function seal(n, on, w) { return '<img class="seal' + (on ? ' on' : '') + '" src="' + sealSrc(n, w > 96 ? 384 : 192) + '" width="' + w + '" height="' + w + '" alt="" loading="lazy">'; }
  // Trong một giới: Ấn và 5 huy hiệu. Huy hiệu chưa mở hiện tranh xám mờ, giống Ấn.
  function badge(realm, n, on) {
    if (ART.indexOf(realm) < 0) return '<span class="jb-c">' + ic(on ? 'star' : 'lock') + '</span>';
    return '<span class="jb-a"><img class="seal' + (on ? ' on' : '') + '" src="img/cuu-gioi/hh-' + realm + '-' + n + '-192.webp" width="80" height="80" alt="" loading="lazy">' + (on ? '' : '<i>' + ic('lock') + '</i>') + '</span>';
  }
  function paintRealm() {
    var n = A().realm(), box = $('realm-badges');
    box.hidden = !n || !ready();
    if (box.hidden) return;
    var R = REALMS[n - 1], got = mine(J, n), full = got.length === 5, test = A().isOwner(); // chủ app xem thử được mọi truyện
    box.innerHTML = '<h2 class="h-sec">Huy hiệu của ' + R.name + '</h2><div class="card jb"><div class="jb-s">' + (full || test ? '<button type="button" class="jb-o" data-tale="' + n + '-an" aria-label="Câu chuyện của ' + esc(R.seal) + '">' + seal(n, full, 104) + '</button>' : seal(n, full, 104)) + '<div><small class="muted">Ấn của giới</small><h3>' + esc(R.seal) + '</h3><p>' +
      (full ? 'Đã nhận. Bạn có đủ 5 huy hiệu.' : 'Học và luyện trong giới này để mở từng huy hiệu. Đủ 5 thì nhận Ấn.') + '</p></div></div><div class="jb-g">' + R.b.map(function (name, i) {
      var on = got.indexOf(i + 1) >= 0;
      var tag = on || test ? ['button type="button" data-tale="' + n + '-' + (i + 1) + '"', 'button'] : ['div', 'div'];
      return '<' + tag[0] + ' class="jb-i' + (on ? ' on' : '') + '">' + badge(n, i + 1, on) + '<b>' + esc(name) + '</b><small>' + (on ? 'Đã nhận' : 'Chưa mở') + '</small></' + tag[1] + '>';
    }).join('') + '</div>' + (got.length ? '<p class="jb-h">Chạm vào huy hiệu đã nhận để đọc lại câu chuyện.</p>' : '') + '<button type="button" class="btn sec" data-board="' + n + '">' + ic('trophy') + 'Bảng xếp hạng của ' + R.name + '</button></div>';
  }
  // ---------- Mục Hành trình của Hồ sơ năng lực: đang ở mức nào, có bao nhiêu mức, cần huy hiệu nào, đi đến giới nào ----------
  function fn(n) { return document.querySelector('.htile[data-realm="' + n + '"] em').textContent; }
  function bar(have, all, label) {
    return '<div class="jm-g"><span>' + label + '</span><b>' + have + '/' + all + '</b><i aria-hidden="true"><i style="width:' + Math.round(have / all * 100) + '%"></i></i></div>';
  }
  function goals() {
    var next = J.next, all = NEEDS[next.title - 1], out = GROUPS.map(function (g) { return all[g.k] ? bar(all[g.k] - next[g.k], all[g.k], 'Huy hiệu ' + g.name.toLowerCase() + soon(g.k)) : ''; }).join('');
    if (next.weeks) out += bar(next.weeks_done, next.weeks, next.weeks > 1 ? 'Tuần liền học đủ 5 ngày' : 'Tuần học đủ 5 ngày');
    return out;
  }
  function here() {
    var to = pick(J);
    return '<div class="card jh jm-a"><img class="jh-tree" src="' + tree(J.title) + '" alt=""><div class="jh-t">' + medal(J.title, 72) + '<div><small class="muted">Bạn đang ở mức ' + J.title + ' trên 7</small><h2>' + title(J.title) + '</h2><span class="muted small">' + J.badges.length + '/45 huy hiệu · ' + J.seals + '/9 Ấn</span></div></div>' +
      '<div class="jm-t" aria-hidden="true">' + TITLES.map(function (x, i) { return '<span class="' + (i + 1 === J.title ? 'now' : i + 1 < J.title ? 'on' : '') + '">' + medal(i + 1, 34) + '</span>'; }).join('') + '</div>' +
      (J.next ? '<p class="jh-n">' + esc(missing(J.next)) + '</p>' + goals() : '<p class="jh-n">' + 'Bạn đã đến mức cao nhất của hành trình.' + '</p>') +
      (to ? '<button type="button" class="btn" data-to-realm="' + to + '">Đến ' + REALMS[to - 1].name + ' · ' + fn(to) + '</button>' : '') + '</div>';
  }
  function mini(n, k, on) {
    if (ART.indexOf(n) < 0) return '<i class="jm-c' + (on ? ' on' : '') + '"></i>';
    return '<img class="seal' + (on ? ' on' : '') + '" src="img/cuu-gioi/hh-' + n + '-' + k + '-192.webp" width="30" height="30" alt="" loading="lazy">';
  }
  function realmRow(n) {
    var R = REALMS[n - 1], got = mine(J, n), wait = R.b.filter(function (x, i) { return got.indexOf(i + 1) < 0; })[0];
    return '<button type="button" class="jm-r' + (OPEN.is(n) ? '' : ' soon" aria-disabled="true') + '" data-to-realm="' + n + '"><span class="tile art"><img src="img/cuu-gioi/gioi-' + n + '-144.webp" width="52" height="52" alt="" loading="lazy"></span><span class="h-t"><b>' + R.name + ' <em>' + fn(n) + '</em></b><small>' +
      (!wait ? 'Đủ 5 huy hiệu, đã nhận Ấn' : !OPEN.is(n) ? (OPEN.when(n) ? 'Mở lúc ' + OPEN.when(n).full : 'Sắp mở') : got.length + '/5 huy hiệu · Kế tiếp: ' + esc(wait)) + '</small>' +
      '<span class="jm-b" aria-hidden="true">' + R.b.map(function (x, i) { return mini(n, i + 1, got.indexOf(i + 1) >= 0); }).join('') + ic('chevron-right') + seal(n, !wait, 34) + '</span></span>' + ic('chevron-right').replace('"ic"', '"ic chev"') + '</button>';
  }
  function group(g) {
    var need = J.next ? J.next[g.k] : 0, all = J.next && NEEDS[J.next.title - 1][g.k];
    return '<div class="jm-h"><h3>' + g.name + '</h3>' + (!J.next ? '' : need ? '<span class="need">Cần thêm ' + need + ' huy hiệu' + soon(g.k) + '</span>' : '<span>' + (all ? ic('check') + 'Đủ cho mức kế tiếp' : 'Mức kế tiếp chưa cần') + '</span>') + '</div>' +
      '<div class="card jm-l' + (need ? ' need' : '') + '">' + g.r.map(realmRow).join('') + '</div>';
  }
  // Bảy mức danh hiệu với điều kiện cộng dồn.
  function levels() {
    return '<ol class="card jm-s">' + TITLES.map(function (name, i) {
      var t = i + 1, x = NEEDS[i], c = t < J.title ? 'on' : t === J.title ? 'now' : t === J.title + 1 ? 'next' : '';
      var ask = GROUPS.filter(function (g) { return x[g.k]; }).map(function (g) { return (x[g.k] + ' ' + g.name.toLowerCase() + soon(g.k)).replace(/ /g, '\u00a0'); }).join(' · ') || 'Bắt đầu từ đây';
      if (x.weeks) ask += '<br>' + (x.weeks > 1 ? x.weeks + ' tuần liền' : 'Một tuần') + ' học đủ 5 ngày';
      if (x.final) ask += '<br>Trận cuối (sắp mở)';
      return '<li class="' + c + '"' + (c === 'now' ? ' aria-current="step"' : '') + '>' + (t <= J.title ? '<button type="button" class="jm-o" data-tale="m-' + t + (t < J.title || t === TITLES.length ? ' t-' + t : '') + '" aria-label="Đọc câu chuyện của ' + name + '"></button>' : '') + medal(t, 46) + '<span class="h-t"><b>' + name + '</b><small class="jm-y">' + MEANS[i][0] + '</small><small>' + ask + '</small></span>' +
        (c === 'on' ? '<span class="tag">' + ic('check') + 'Đã vượt qua</span>' : c === 'now' ? '<span class="tag">Bạn ở đây</span>' : c === 'next' ? '<span class="tag">Kế tiếp</span>' : '') + '</li>';
    }).join('') + '</ol><p class="jm-p">Con số ở mỗi mức là tổng huy hiệu cần có, cộng dồn từ đầu hành trình. Chạm vào mức đã mở khóa để đọc lại câu chuyện.</p>';
  }
  function paintHoso() {
    if (!ready()) return;
    $('hs-journey').innerHTML = here() + '<section class="jm-m"><h2 class="h-sec">Nhận huy hiệu ở đâu</h2><p class="jm-p">Học và luyện trong một giới thì huy hiệu của giới đó mở dần theo thứ tự. Đủ 5 thì nhận Ấn. Chạm vào một giới để đến đó.</p>' + GROUPS.map(group).join('') + '</section>' +
      '<section class="jm-x"><h2 class="h-sec">Bảy mức danh hiệu</h2>' + levels() + '</section>';
  }

  // ---------- Walhalla (realm = 0) hoặc bảng của một giới ----------
  function you(x) { return x.me ? ' <em>Bạn</em>' : ''; }
  function sealIc() { return '<img class="wh-an" src="img/cuu-gioi/khung-an-96.webp" width="20" height="20" alt="">'; }
  function starIc() { return '<span class="wh-hh">' + ic('star') + '</span>'; }
  function num(n, word, icon) { return '<span class="wh-n">' + (icon || '') + '<b>' + n + '</b><span class="wh-w">' + word + '</span></span>'; }
  function meAttr(x) { return x.me ? ' id="wh-me" tabindex="-1"' : ''; }
  // Bục ba người đầu. Đọc theo thứ tự 1, 2, 3; trên màn hình hạng 1 đứng giữa.
  function podium(rows) {
    return '<ol class="wh-pod">' + rows.map(function (x) {
      return '<li class="wh-p p' + x.pos + (x.me ? ' me' : '') + '"' + meAttr(x) + '><span class="wh-f">' + root.TWProfile.av(x.user_id, x.name, 96) + '<img src="img/cuu-gioi/khung-' + x.pos + '-384.webp" alt=""></span>' +
        '<b class="wh-no"><span class="sr-only">Hạng </span>' + x.pos + '</b><b class="wh-name">' + esc(x.name) + you(x) + '</b><span class="wh-t">' + medal(x.title, 23) + '<span>' + title(x.title) + '</span></span>' +
        '<span class="wh-c">' + num(x.seals, 'Ấn', sealIc()) + num(x.badges, 'huy hiệu', starIc()) + '</span></li>';
    }).join('') + '</ol>';
  }
  function row(x, gap) {
    return (gap ? '<li class="wh-gap" aria-hidden="true">•••</li>' : '') + '<li class="wh-r' + (x.me ? ' me' : '') + '"' + meAttr(x) + '><b class="wh-pos"><span class="sr-only">Hạng </span>' + x.pos + '</b>' + root.TWProfile.av(x.user_id, x.name, 44) +
      '<span class="wh-who"><b class="wh-name">' + esc(x.name) + you(x) + '</b><span class="wh-t">' + medal(x.title, 23) + '<span>' + title(x.title) + '</span></span></span>' + num(x.seals, 'Ấn') + num(x.badges, 'huy hiệu') + '</li>';
  }
  function table(rows) {
    var rule = '<p class="wh-rule">Ưu tiên danh hiệu, số Ấn, rồi số huy hiệu.<br>Nếu bằng nhau, người đạt trước xếp trên.</p>';
    function col(list, from, note) {
      return '<div class="wh-col"><div class="wh-th" aria-hidden="true"><span>Hạng</span><span>Người học</span><span>' + sealIc() + 'Ấn</span><span>' + starIc() + 'Huy hiệu</span></div><ol>' + list.map(function (x, i) {
        var before = rows[from + i - 1]; return row(x, before && x.pos > before.pos + 1);
      }).join('') + '</ol>' + note + '</div>';
    }
    if (!rows.length) return '';
    var two = rows.length > 9;
    return '<div class="wh-tb' + (two ? ' two' : '') + '">' + col(rows.slice(0, 9), 0, two ? '' : rule) + (two ? col(rows.slice(9), 9, rule) : '') + '</div>';
  }
  function hall(rows) {
    var top = rows.filter(function (x) { return x.pos <= 3; }), rest = rows.filter(function (x) { return x.pos > 3; }), mineRow = rows.some(function (x) { return x.me; });
    return podium(top) + (rest.length ? '<div class="wh-h"><h2>Bảng xếp hạng</h2>' + (mineRow ? '<button type="button" id="wh-find">' + ic('arrow-down') + 'Vị trí của bạn</button>' : '') + '</div>' : '') + table(rest) +
      (mineRow || A().isOwner() ? '' : '<p class="muted small jw-m">Bạn sẽ có tên ở đây khi nhận huy hiệu đầu tiên.</p>') +
      '<h2 class="wh-line wh-nine"><span>Chín Ấn</span></h2><div class="wh-seals">' + OPEN.ORDER.map(function (n) { return '<img src="' + sealSrc(n, 192) + '" width="58" height="58" alt="' + esc(REALMS[n - 1].seal) + '" loading="lazy">'; }).join('') + '</div>';
  }
  function emptyHall() {
    return '<div class="wh-empty"><img src="img/cuu-gioi/ghe-trong-640.webp" width="245" height="245" alt=""><p>Một chỗ ngồi đang chờ bạn<br>tại Walhalla.</p><button type="button" class="btn" id="wh-home">Về ' + (A().fromAdmin() ? 'Quản trị' : 'Cửu Giới') + '</button></div>';
  }
  function realmBoard(rows) {
    return '<div class="card jw-card">' + (!rows.length ? '<p class="muted small jw-m">Chưa có ai trên bảng. Hãy là người đầu tiên nhận huy hiệu.</p>' : rows.map(function (x, i) {
      return (i && x.pos > rows[i - 1].pos + 1 ? '<div class="jw-gap" aria-hidden="true">···</div>' : '') +
        '<div class="jw' + (x.me ? ' me' : '') + '"><b class="jw-p">' + x.pos + '</b>' + root.TWProfile.av(x.user_id, x.name, 40) + '<span class="h-t"><b>' + esc(x.name) + you(x) + '</b><small>' + x.badges + '/5 huy hiệu</small></span></div>';
    }).join('') + (rows.some(function (x) { return x.me; }) ? '' : '<p class="muted small jw-m">Bạn sẽ có tên ở đây khi nhận huy hiệu đầu tiên.</p>')) + '</div>';
  }
  function lead(n) { return n + ' người học đi xa nhất qua chín giới'; }
  async function openBoard(realm) {
    board = realm || 0;
    var all = !board, name = all ? 'Walhalla' : REALMS[board - 1].name, me = board, back = all ? (A().fromAdmin() ? 'Quản trị' : 'Cửu Giới') : name;
    $('walhalla-view').classList.toggle('wh', all); document.body.classList.toggle('in-hall', all);
    $('wh-title').innerHTML = '<span>' + esc(name) + '</span>';
    $('wh-back').querySelector('span').textContent = back;
    $('wh-back').setAttribute('aria-label', 'Về ' + back);
    $('wh-note').textContent = all ? lead(20) : 'Xếp theo số huy hiệu trong ' + name + ', rồi ai đạt trước.';
    $('wh-body').innerHTML = '<p class="muted small jw-m">Đang tải…</p>';
    A().show('walhalla-view');
    try {
      var r = await A().db().rpc('walhalla', all ? {} : { p_realm: board });
      if (r.error) throw r.error;
      var rows = r.data || [];
      await root.TWProfile.fetch(rows.map(function (x) { return x.user_id; }));
      if (me !== board) return;
      if (all) $('wh-note').textContent = rows.length ? lead(rows.filter(function (x) { return x.pos <= 20; }).length) : '';
      $('wh-body').innerHTML = !all ? realmBoard(rows) : rows.length ? hall(rows) : emptyHall();
      $('wh-body').classList.toggle('one', !!$('wh-body').querySelector('.wh-tb:not(.two)'));
    } catch (e) {
      if (me === board) $('wh-body').innerHTML = '<p class="muted small jw-m">Chưa tải được bảng xếp hạng: ' + esc(A().err(e)) + '</p>';
    }
  }
  function findMe() {
    var el = $('wh-me'), calm = root.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!el) return;
    el.scrollIntoView({ block: 'center', behavior: calm ? 'auto' : 'smooth' });
    el.focus({ preventScroll: true });
  }
  function leaveBoard() { if (A().fromAdmin()) A().openAdmin(); else A().home(); }
  $('open-walhalla').onclick = function () { openBoard(0); };
  $('wh-back').onclick = leaveBoard;
  $('wh-body').onclick = function (e) {
    var b = e.target.closest('button');
    if (b && b.id === 'wh-find') findMe(); else if (b && b.id === 'wh-home') leaveBoard();
  };
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-board], [data-to-realm], [data-tale]');
    if (!b) return;
    if (b.hasAttribute('data-tale')) { var keys = b.getAttribute('data-tale').split(' '); return root.TWTale.open(keys, { read: !A().isOwner() && !/^[mt]/.test(keys[0]) }); }
    if (b.hasAttribute('data-board')) openBoard(+b.getAttribute('data-board')); else A().openRealm(+b.getAttribute('data-to-realm'));
  });

  api.hasArt = function (n) { return ART.indexOf(n) >= 0; };
  // Có bao nhiêu huy hiệu của giới khi vừa nhận huy hiệu này. Xem thử thì tính theo thứ tự trong giới.
  api.count = function (n, key) {
    var q = waiting(), left = q.slice(q.indexOf(key) + 1).filter(function (k) { return /^\d-\d$/.test(k) && +k[0] === n; }).length;
    return A().isOwner() ? +key[2] : mine(J, n).length - (q.indexOf(key) < 0 ? 0 : left);
  };
  api.load = load; api.view = view; api.unlock = unlock; api.met = met; api.paintRealm = paintRealm; api.paintHoso = paintHoso;
  root.TWJourney = api;
})(typeof window !== 'undefined' ? window : globalThis);
