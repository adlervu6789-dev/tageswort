// Midgard: màn chính của giới, Vườn của bạn, Chăm cây. Cách cây lớn nằm ở js/garden-core.js.
// Bậc tới ra hoa tính thẳng từ bảng reviews. Kết trái, chín, hái lưu ở bảng fruits (js/fruit.js lo hai màn Kết trái và Hái quả).
(function () {
  'use strict';
  var C = window.TWGardenCore, A = window.TWApp;
  var $ = function (id) { return document.getElementById(id); };
  // Hình tạm của từng bậc cây; khi có tranh chính thức thì thay ở đây.
  document.body.insertAdjacentHTML('afterbegin', '<svg xmlns="http://www.w3.org/2000/svg" style="display:none"><symbol id="p-seed" viewBox="0 0 64 64"><path d="M34 10c13 9 17 23 10 34-6 10-21 9-25-2-4-12 3-25 15-32z" fill="#C98A3B"/><path d="M34 10c13 9 17 23 10 34-3 5-8 7-13 7 9-9 11-26 3-41z" fill="#8F5A22"/><path d="M27 23c-4 6-5 12-3 17" stroke="#F3C987" stroke-width="3" fill="none" stroke-linecap="round"/></symbol><symbol id="p-sown" viewBox="0 0 64 64"><path d="M7 60c4-14 14-20 25-20s21 6 25 20z" fill="#7A5233"/><path d="M32 40c11 0 21 6 25 20H36c4-8 2-15-4-20z" fill="#5C3B23"/><path d="M34 27c6 4 7 11 4 16-3 4-10 4-12-1-2-6 2-12 8-15z" fill="#D39A4C"/><path d="M34 27c6 4 7 11 4 16l-4 2c3-5 3-12 0-18z" fill="#94602A"/><path d="M20 47c7 4 17 4 24 0" stroke="#5C3B23" stroke-width="4" stroke-linecap="round" fill="none"/></symbol><symbol id="p-sprout" viewBox="0 0 64 64"><path d="M14 60c3-8 10-11 18-11s15 3 18 11z" fill="#6E482C"/><path d="M32 52c1-9 0-15-1-22" stroke="#5DAF5B" stroke-width="4.5" fill="none" stroke-linecap="round"/><path d="M31 33C16 34 9 26 9 14c14-1 22 6 22 19z" fill="#8FD468"/><path d="M31 33C27 25 19 18 9 14c0 12 7 20 22 19z" fill="#64B255"/><path d="M31 30c0-13 8-21 23-21 1 14-8 22-23 21z" fill="#A9E27B"/><path d="M31 30c5-9 13-16 23-21 1 14-8 22-23 21z" fill="#74C05D"/></symbol><symbol id="p-flower" viewBox="0 0 64 64"><path d="M32 60V34" stroke="#4E9F57" stroke-width="4.5" stroke-linecap="round"/><path d="M32 54c-10 1-16-4-17-12 10-1 16 4 17 12z" fill="#74C05D"/><path d="M32 50c9 0 15-5 16-12-10-1-16 4-16 12z" fill="#55A553"/><g fill="#FBE3DC"><circle cx="32" cy="11" r="8"/><circle cx="42.500" cy="18.600" r="8"/><circle cx="38.500" cy="31" r="8"/><circle cx="25.500" cy="31" r="8"/><circle cx="21.500" cy="18.600" r="8"/></g><path d="M50 21a8 8 0 0 1-9 5 8 8 0 0 1-9 10 8 8 0 0 0 14-5 8 8 0 0 0 4-10z" fill="#EDB3AE"/><circle cx="32" cy="22" r="6.500" fill="#F4C75E"/><path d="M38.500 22a6.500 6.500 0 0 1-9 6 8 8 0 0 0 5-12 6.500 6.500 0 0 1 4 6z" fill="#D9962F"/></symbol><symbol id="p-green" viewBox="0 0 64 64"><path d="M33 20c0-7 2-11 6-14" stroke="#7A5233" stroke-width="4" fill="none" stroke-linecap="round"/><path d="M37 14c5-8 13-9 20-6-4 8-12 11-20 6z" fill="#55A553"/><path d="M32 21c-5-4-20-4-22 12-1 13 9 26 16 26 3 0 4-1 6-1s3 1 6 1c7 0 17-13 16-26-2-16-17-16-22-12z" fill="#A4D85F"/><path d="M45 18c11 11 1 33-17 40l4 0c2 0 3 1 6 1 7 0 17-13 16-26-1-9-5-13-9-15z" fill="#6DAF45"/><path d="M18 30c-2 5-1 10 1 14" stroke="#DDF5A6" stroke-width="4" fill="none" stroke-linecap="round"/></symbol><symbol id="p-ripe" viewBox="0 0 64 64"><path d="M33 20c0-7 2-11 6-14" stroke="#7A5233" stroke-width="4" fill="none" stroke-linecap="round"/><path d="M37 14c5-8 13-9 20-6-4 8-12 11-20 6z" fill="#74C05D"/><path d="M32 21c-5-4-20-4-22 12-1 13 9 26 16 26 3 0 4-1 6-1s3 1 6 1c7 0 17-13 16-26-2-16-17-16-22-12z" fill="#E5483B"/><path d="M45 18c11 11 1 33-17 40l4 0c2 0 3 1 6 1 7 0 17-13 16-26-1-9-5-13-9-15z" fill="#A92A2C"/><path d="M18 30c-2 5-1 10 1 14" stroke="#FFB9A6" stroke-width="4" fill="none" stroke-linecap="round"/></symbol><symbol id="p-basket" viewBox="0 0 64 64"><path d="M14 32C14 2 50 2 50 32" stroke="#9A6A38" stroke-width="4.500" fill="none"/><circle cx="22" cy="28" r="9" fill="#E5483B"/><circle cx="42" cy="28" r="9" fill="#A92A2C"/><circle cx="32" cy="24" r="10" fill="#F0604E"/><path d="M7 32h50l-6 25a4 4 0 0 1-4 3H17a4 4 0 0 1-4-3z" fill="#B98247"/><path d="M40 32h17l-6 25a4 4 0 0 1-4 3H34z" fill="#94622F"/><path d="M10 42h44M12 51h40" stroke="#6E4621" stroke-width="3"/></symbol></svg>');
  function plant(k) { return '<svg class="pl" aria-hidden="true"><use href="#p-' + k + '"/></svg>'; }
  function ic(n) { return window.TWIcon(n); }
  function esc(s) { return A.esc(s); }

  var trees = null, byId = {}, queue = 0, sownToday = 0, careToday = 0, dueNow = 0, ready = false, failed = '', run = 0, tuning = false, tab = '', shown = 60;

  // ---------- Lựa chọn của người dùng (lưu trên máy) ----------
  function key() { return 'tw_garden_' + A.session().user.id; }
  function prefs() {
    var p = {};
    try { p = JSON.parse(localStorage.getItem(key()) || '{}') || {}; } catch (e) { /* bỏ qua */ }
    return { sow: p.sow == null ? 5 : +p.sow, care: p.care == null ? 20 : +p.care, mix: C.MIX[p.mix] ? p.mix : 'hh', known: !!p.known };
  }
  function keep(o) { try { localStorage.setItem(key(), JSON.stringify(Object.assign(prefs(), o))); } catch (e) { /* trình duyệt chặn lưu tạm: bỏ qua */ } }

  // ---------- Dữ liệu ----------
  async function load() {
    var my = ++run, db = A.db(), all = [], today = window.TWSrs.localDate(0), day = new Date(); day.setHours(0, 0, 0, 0);
    for (var at = 0; ; at += 1000) { // Supabase trả tối đa 1000 dòng/lần
      var r = await db.from('words').select('id, word, word_type, meaning, due_date, created_at, reviews(correct, question_type, reviewed_at), reflex_answers(correct, created_at), fruits(step, due_date, picked_at)').neq('status', 'moi')
        .order('created_at', { ascending: false }).order('id').range(at, at + 999);
      if (r.error) throw r.error;
      all = all.concat(r.data);
      if (r.data.length < 1000) break;
    }
    var s = await db.from('sentences').select('word_id').eq('context', 'nap').neq('result', 'chua_cham').gte('created_at', day.toISOString()).limit(1000);
    if (s.error) throw s.error;
    if (my !== run) return;
    var sown = {}, care = 0;
    s.data.forEach(function (x) { sown[x.word_id] = 1; });
    byId = {}; dueNow = 0;
    trees = all.map(function (w) {
      care += (w.reviews || []).filter(function (x) { return x.question_type !== 'tra_cuu' && new Date(x.reviewed_at) >= day; }).length;
      if (w.due_date && w.due_date <= today) dueNow += 1;
      var t = Object.assign({ id: w.id, word: w.word, word_type: w.word_type, meaning: w.meaning, due: w.due_date }, C.fromRow(w));
      byId[t.id] = t;
      return t;
    });
    sownToday = Object.keys(sown).filter(function (id) { return byId[id]; }).length; careToday = care;
    ready = true; failed = '';
    await bear().catch(function () { /* mất mạng: lần mở vườn sau ghi lại */ });
  }
  // Hoa đã đủ điều kiện thì xin máy chủ ghi thành quả xanh. Máy chủ tự kiểm lại điều kiện.
  async function bear() {
    var ids = trees.filter(function (t) { return t.g.ready; }).map(function (t) { return t.id; });
    if (!ids.length) return;
    var r = await A.db().rpc('garden_green', { p_words: ids, p_today: window.TWSrs.localDate(0) });
    if (r.error) throw r.error;
    (r.data || []).forEach(function (f) { setFruit(f); });
  }
  function setFruit(f) { var t = byId[f.word_id]; if (t) { t.f = f; t.g = C.grow(t.a, t.r, f); } }
  async function refresh() {
    try { await load(); } catch (e) { failed = A.err(e); }
    paint();
    if (!$('garden-view').classList.contains('hidden')) paintGarden();
    if (!$('care-view').classList.contains('hidden')) paintCare();
    window.TWFruit.paint();
  }
  // Đổi tài khoản: không để lại vườn của người trước.
  function reset() { run += 1; trees = null; byId = {}; ready = false; failed = ''; queue = 0; tab = ''; tuning = false; $('mg-today').innerHTML = ''; $('mg-beds').innerHTML = ''; }
  function setQueue(n) { queue = n; if (A.realm() === 1) paint(); }
  // Kết quả một lần gặp: peek xem trước, met ghi nhận khi đã lưu xong.
  function after(id, ok) { var t = byId[id]; if (!t) return null; var g = C.grow(t.a.concat(ok), t.r, t.f); return { g: g, up: g.stage > t.g.stage }; }
  function met(id, ok) { var t = byId[id]; if (!t) return; t.a.push(ok); careToday += 1; regrow(t); }
  function reflexed(id, ok) { var t = byId[id]; if (!t) return null; var was = t.g.stage; t.r.push(ok); regrow(t); return { g: t.g, up: t.g.stage > was }; }
  function regrow(t) { t.g = C.grow(t.a, t.r, t.f); if (t.g.ready) bear().catch(function () { /* lần mở vườn sau ghi lại */ }); }
  // Quả hái được, quả đến ngày kiểm tra, quả chờ ngày, quả đã hái.
  function fruits() {
    var today = window.TWSrs.localDate(0), o = { ripe: [], check: [], wait: [], basket: [] };
    (trees || []).forEach(function (t) { if (t.f) o[t.f.picked_at ? 'basket' : t.f.step >= C.STEPS ? 'ripe' : t.f.due_date <= today ? 'check' : 'wait'].push(t); });
    o.wait.sort(function (a, b) { return a.f.due_date < b.f.due_date ? -1 : a.f.due_date > b.f.due_date ? 1 : 0; });
    return o;
  }

  // ---------- Màn chính Midgard ----------
  function plan() {
    var p = prefs();
    var f = fruits();
    return { p: p, pick: f.ripe.length + f.check.length, sow: Math.min(p.sow, queue), care: C.size(trees ? trees.length : 0, p.care), maxSow: Math.min(queue, 30) };
  }
  function minutes(x) { return Math.max(1, Math.round(x.sow * 2 + x.care / 3 + x.pick / 3)); } // ước tính: 2 phút một câu tự đặt, 20 giây một câu ôn
  function slider(k, label, v, max, step) {
    return '<label for="mg-' + k + '">' + label + '<output>' + v + '</output></label><input type="range" id="mg-' + k + '" data-tune="' + k + '" min="0" max="' + max + '" step="' + step + '" value="' + v + '"' + (max ? '' : ' disabled') + '>';
  }
  function paint() {
    if (!A.session()) return;
    var box = $('mg-today'), x = plan(), p = x.p;
    $('mg-intro').hidden = p.known;
    if (!ready) {
      box.innerHTML = '<h2>Hôm nay làm gì?</h2><p class="muted">' + (failed ? 'Chưa mở được vườn: ' + esc(failed) : 'Đang mở vườn…') + '</p>' + (failed ? '<button type="button" class="btn" data-mg="retry">Thử lại</button>' : '');
      return;
    }
    var first = !trees.length && !queue, col = function (icon, n, label, soon) {
      return '<div' + (soon ? ' class="soon"' : '') + '>' + plant(icon) + '<b>' + n + '</b><small>' + label + '</small></div>';
    };
    var idle = !x.sow && !x.care && !x.pick, pickNow = toPick(x);
    var done = [sownToday ? 'đã gieo ' + sownToday + ' hạt' : '', careToday ? 'đã chăm ' + careToday + ' câu' : ''].filter(Boolean).join(', ');
    box.innerHTML = '<div class="mg-h"><h2>Hôm nay làm gì?</h2>' + (first ? '' : '<button type="button" class="mg-link" data-mg="tune" aria-expanded="' + tuning + '">' + ic(tuning ? 'check' : 'list-filter') + (tuning ? 'Xong' : 'Chỉnh') + '</button>') + '</div>' +
      (first ? '<div class="mg-first">' + plant('seed') + '<p>Vườn của bạn còn trống. Chuẩn bị vài từ bạn vừa gặp, rồi đặt câu để gieo.</p></div>'
        : '<div class="mg-trio">' + col('sown', x.sow, 'Gieo hạt') + col('sprout', x.care, 'Câu chăm cây') + col('ripe', x.pick, 'Hái quả') + '</div>') +
      (tuning && !first ? '<div class="mg-tune">' + slider('sow', 'Số hạt gieo', x.sow, x.maxSow, 1) + (queue ? '' : '<p class="muted small">Túi hạt giống đang trống. Hãy chuẩn bị thêm từ.</p>') +
        slider('care', 'Số câu chăm cây', x.care, C.size(trees.length, 60), 1) + (trees.length ? '' : '<p class="muted small">Gieo hạt trước, rồi mới có cây để chăm.</p>') + '</div>' : '') +
      '<button type="button" class="btn" data-mg="go">' + (first ? ic('feather') + 'Chuẩn bị hạt giống' : idle ? (trees.length || queue ? 'Chọn số lượng' : ic('feather') + 'Chuẩn bị hạt giống') : pickNow ? 'Hái quả' : 'Bắt đầu · khoảng ' + minutes(x) + ' phút') + '</button>' +
      (done ? '<p class="mg-done">' + ic('circle-check') + 'Hôm nay bạn ' + done + '</p>' : '');
    $('mg-beds').innerHTML = beds();
    $('mg-n-seed').textContent = queue ? queue + ' hạt chờ gieo' : 'Thêm từ bạn vừa gặp';
    $('mg-n-sow').textContent = queue ? 'Đặt câu với ' + queue + ' từ' : 'Chưa có hạt nào chờ';
    $('mg-n-care').textContent = dueNow ? dueNow + ' từ cần ôn' : trees.length ? trees.length + ' cây trong vườn' : 'Ôn lại cho cây lớn';
    $('mg-nap').hidden = !trees.length; // vườn trống thì chưa có gì để soạn bài
    var fr = fruits(), hoa = count(C.FLOWER);
    $('mg-n-ket').textContent = hoa ? hoa + ' hoa chờ kết trái' : 'Luyện phản xạ 3 giây';
    $('mg-n-hai').textContent = fr.ripe.length ? fr.ripe.length + ' quả đã chín' : fr.check.length ? fr.check.length + ' quả cần kiểm tra' : fr.basket.length ? fr.basket.length + ' quả trong giỏ' : 'Khi từ đã thuộc lòng';
    $('bank-entry-info').textContent = trees.length ? trees.length + ' từ đã gieo' : 'Chưa có từ nào';
  }
  function count(s) { return trees.filter(function (t) { return t.g.stage === s; }).length; }
  function beds() {
    return '<span class="mg-row">' + C.STAGES.map(function (s) { return '<span>' + plant(s.icon) + '</span>'; }).join('') + '</span>' +
      '<span class="mg-soil">' + C.STAGES.map(function (s, i) { return '<span><b>' + count(i) + '</b>' + s.name + '</span>'; }).join('') + '</span>';
  }

  // Hết hạt để gieo và hôm nay đã chăm đủ thì tới lượt hái quả.
  function toPick(x) { return x.pick && !x.sow && (!x.care || careToday >= x.care); }
  function go() {
    var x = plan();
    if (!trees.length && !queue) return A.openPrep();
    if (x.sow) return window.TWLearn.start(x.sow);
    if (toPick(x)) return window.TWFruit.open();
    if (x.care) return openCare();
    tuning = true; paint();
  }

  // ---------- Vườn của bạn ----------
  function open() {
    A.show('garden-view');
    $('garden-back-t').textContent = A.backName();
    paintGarden();
    return refresh();
  }
  function paintGarden() {
    var tabs = [['tui', 'seed', 'Hạt giống', queue]].concat(C.STAGES.map(function (s, i) { return [s.key, s.icon, s.name, ready ? count(i) : 0]; }));
    if (!tab) tab = 'gieo';
    if (!ready) { $('garden-list').innerHTML = '<p class="muted">' + (failed ? esc(failed) : 'Đang mở vườn…') + '</p>'; $('garden-tabs').innerHTML = ''; return; }
    $('garden-tabs').innerHTML = tabs.map(function (t) {
      return '<button type="button" data-bed="' + t[0] + '" class="' + (t[0] === tab ? 'on' : '') + '" aria-pressed="' + (t[0] === tab) + '">' + plant(t[1]) + '<b>' + t[3] + '</b><small>' + t[2] + '</small></button>';
    }).join('');
    $('garden-queue').hidden = tab !== 'tui';
    $('garden-care').hidden = !trees.length;
    if (tab === 'tui') {
      $('garden-list').innerHTML = queue ? '' : '<div class="card mg-empty">' + plant('seed') + '<p>Túi hạt giống đang trống.</p><button type="button" class="btn" data-mg="prep">Chuẩn bị hạt giống</button></div>';
      return;
    }
    var today = window.TWSrs.localDate(0), i = C.STAGES.findIndex(function (s) { return s.key === tab; }), icon = C.STAGES[i].icon;
    var list = trees.filter(function (t) { return t.g.stage === i; }).sort(function (a, b) { return (a.g.left || 0) - (b.g.left || 0) || b.g.meets - a.g.meets; });
    $('garden-list').innerHTML = list.length ? '<div class="list">' + list.slice(0, shown).map(function (t) {
      return '<button type="button" class="li" data-tree="' + t.id + '">' + plant(icon) + '<span class="li-t"><b lang="de">' + esc(t.word) + '</b><small>' + esc(t.meaning) + '</small><small class="mg-left">' + C.leftText(t.g, today) + '</small></span>' + window.TWIcon('chevron-right', 'chev') + '</button>';
    }).join('') + '</div>' + (list.length > shown ? '<button type="button" class="btn sec" data-mg="more">Xem thêm</button>' : '')
      : '<div class="card mg-empty">' + plant(icon) + '<p>' + (i ? 'Chưa có cây nào ' + C.STAGES[i].verb + '. ' + (i === C.GREEN ? 'Hoa cần thêm luyện phản xạ để kết trái.' : i === C.RIPE ? 'Quả xanh chín dần qua nhiều tuần.' : 'Chăm cây đều thì cây sẽ lớn.') : trees.length ? 'Mọi hạt bạn gieo đều đã nảy mầm.' : 'Bạn chưa gieo hạt nào. Đặt câu với một từ để gieo hạt đầu tiên.') + '</p></div>';
  }

  // ---------- Chăm cây: chọn cách ôn trước mỗi lượt ----------
  function openCare() {
    A.show('care-view');
    paintCare();
    return refresh();
  }
  function paintCare() {
    var p = prefs(), n = plan().care || C.size(trees ? trees.length : 0, 20), box = $('care-body'), act = Math.round(n * C.MIX[p.mix].active);
    if (!ready) { box.innerHTML = '<p class="muted">' + (failed ? esc(failed) : 'Đang mở vườn…') + '</p>'; return; }
    if (!trees.length) {
      box.innerHTML = '<div class="card mg-empty">' + plant('seed') + '<p>Chưa có cây nào để chăm. Hãy gieo hạt trước.</p><button type="button" class="btn" data-mg="' + (queue ? 'sow' : 'prep') + '">' + (queue ? 'Gieo hạt' : 'Chuẩn bị hạt giống') + '</button></div>';
      return;
    }
    box.innerHTML = (dueNow ? '<p class="care-due">' + ic('droplets') + 'Bạn có ' + dueNow + ' từ cần ôn. App sẽ hỏi các từ này trước.</p>' : '') +
      '<div role="group" aria-label="Cách ôn">' + Object.keys(C.MIX).map(function (k) {
        var m = C.MIX[k], on = k === p.mix, a = m.active * 100;
        return '<button type="button" class="card mg-mix' + (on ? ' on' : '') + '" data-mix="' + k + '" aria-pressed="' + on + '"><span><b>' + m.name + (k === 'hh' ? ' <span class="tag gold">Đề xuất</span>' : '') + '</b><small>' + m.sub + '</small><small>' + a + '% chủ động, ' + (100 - a) + '% bị động</small></span><i>' + ic('check') + '</i></button>';
      }).join('') + '</div>' +
      '<button type="button" class="btn" data-mg="care">' + ic('play') + 'Chăm ' + n + ' câu</button>' +
      '<p class="muted small mg-note">' + act + ' câu chủ động, ' + (n - act) + ' câu bị động. Trả lời sai thì cây chỉ lớn chậm hơn.</p>';
  }
  function care() { return window.TWReview.start({ n: plan().care || 20, mix: prefs().mix }); }

  // ---------- Các nút Thu thập hạt giống ở đầu Midgard ----------
  // Mở màn Chuẩn bị trước để nạp lại danh sách đang dở, rồi mới gõ hay chụp; nếu không, từ thêm trước đó sẽ bị ghi đè.
  var WAY = {
    type: function () { A.openPrep(); if ($('type-box').hidden) $('way-type').click(); else $('word-list').focus(); },
    text: function () { shoot('text'); }, thing: function () { shoot('thing'); },
    search: function () { window.TWSearch.open(); }, verb: function () { window.TWVerbs.open('learn'); }, seed: function () { window.TWSeed.open(); }
  };
  function shoot(k) { A.openPrep(); document.querySelector('.ph-ways [data-photo="' + k + '"]').click(); }

  // ---------- Bấm ----------
  var DO = {
    go: go, retry: function () { failed = ''; paint(); refresh(); }, tune: function () { tuning = !tuning; paint(); },
    known: function () { keep({ known: true }); paint(); }, prep: function () { A.openPrep(); }, sow: function () { queue ? window.TWLearn.start() : A.openPrep(); },
    open: function () { open(); }, opencare: openCare, care: care, ket: function () { window.TWFruit.openKet(); }, hai: function () { window.TWFruit.open(); }, more: function () { shown += 60; paintGarden(); }
  };
  document.addEventListener('click', function (e) {
    if (!e.target.closest) return;
    var b = e.target.closest('[data-mg]');
    if (b) return DO[b.getAttribute('data-mg')]();
    b = e.target.closest('[data-way]');
    if (b) return WAY[b.getAttribute('data-way')]();
    if (e.target.closest('[data-soon]')) return window.TWUi.toast('Mục này sắp mở');
    b = e.target.closest('[data-bed]');
    if (b) { tab = b.getAttribute('data-bed'); shown = 60; return paintGarden(); }
    b = e.target.closest('[data-tree]');
    if (b) return window.TWBank.detail(b.getAttribute('data-tree'), 'garden');
    b = e.target.closest('[data-mix]');
    if (b) { keep({ mix: b.getAttribute('data-mix') }); paintCare(); }
  });
  // Đang kéo thì chỉ đổi con số, thả tay mới vẽ lại cả ô.
  $('mg-today').addEventListener('input', function (e) {
    var k = e.target.getAttribute('data-tune'); if (!k) return;
    e.target.previousElementSibling.lastElementChild.textContent = e.target.value;
  });
  $('mg-today').addEventListener('change', function (e) {
    var k = e.target.getAttribute('data-tune'), o = {}; if (!k) return;
    o[k] = +e.target.value; keep(o); paint();
    if ($('mg-' + k)) $('mg-' + k).focus({ preventScroll: true });
  });
  $('garden-back').onclick = $('care-back').onclick = function () { A.home(); };

  window.TWGarden = { refresh: refresh, load: load, reset: reset, stale: function () { ready = false; }, setQueue: setQueue, open: open, openCare: openCare, after: after, met: met, reflexed: reflexed, fruits: fruits, setFruit: setFruit, isReady: function () { return ready; }, error: function () { return failed; }, plant: plant,
    trees: function () { return trees || []; }, tree: function (id) { return byId[id]; }, prefs: prefs };
})();
