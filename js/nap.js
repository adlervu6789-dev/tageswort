// Nạp câu hỏi bằng AI: một màn dùng chung cho Ngữ Pháp, Kho từ, Động từ, Sổ lỗi, Luyện nói, Luyện đọc.
// App soạn prompt theo tuỳ chỉnh → người học copy sang AI → dán kết quả về → app kiểm tra, cất vào kho và cho làm.
(function () {
  'use strict';
  var N = window.TWNap, G = window.TWGrammar, S = window.TWSprechen, V = window.TW_VERBS;
  var $ = function (id) { return document.getElementById(id); };
  function A() { return window.TWApp; }
  function db() { return A().db(); }
  function esc(s) { return A().esc(s == null ? '' : String(s)); }
  function toast(t) { window.TWUi.toast(t); }
  function ic(n) { return '<svg class="ic" aria-hidden="true"><use href="#i-' + n + '"/></svg>'; }
  function btn(act, html, cls) { return '<button type="button" class="' + (cls == null ? 'btn' : cls) + '" data-nap="' + act + '">' + html + '</button>'; }
  function today() { return G.dateKey(new Date()); }
  function uuid() {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    var b = crypto.getRandomValues(new Uint8Array(16)); b[6] = b[6] & 15 | 64; b[8] = b[8] & 63 | 128;
    return Array.prototype.map.call(b, function (x, i) { return (i === 4 || i === 6 || i === 8 || i === 10 ? '-' : '') + ('0' + x.toString(16)).slice(-2); }).join('');
  }
  var ICON = { gram: 'square-pen', vocab: 'library-big', verb: 'languages', loi: 'notebook-pen', noi: 'mic', lesen: 'newspaper' };

  // ---------- Tuỳ chỉnh nhớ trên máy, theo tài khoản ----------
  function key() { return 'tw_nap_' + A().session().user.id; }
  var pref = null, prefKey = '';
  function P(area) {
    if (!pref || prefKey !== key()) { prefKey = key(); try { pref = JSON.parse(localStorage.getItem(prefKey) || 'null') || {}; } catch (e) { pref = {}; } }
    return pref[area] = Object.assign({ mode: 'auto', codes: [], kind: 'mix', diff: 'mix', count: 20, level: 'B1', src: 'yeu', sit: '', part: 1 }, pref[area]);
  }
  function setP(area, o) { Object.assign(P(area), o); try { localStorage.setItem(prefKey, JSON.stringify(pref)); } catch (e) { /* bộ nhớ máy đầy: chỉ mất phần nhớ tuỳ chỉnh */ } }

  // ---------- Kho câu hỏi trên tài khoản ----------
  var rows = [], owner = '', loadErr = '', COLS = 'id, area, topic, ref, level, diff, qtype, data, hash, tries, rights, streak, last_ok, last_at, due_date, hidden, created_at';
  async function pages(make) {
    var out = [];
    for (var from = 0; ; from += 1000) {
      var r = await make().range(from, from + 999); if (r.error) throw r.error;
      out = out.concat(r.data || []); if (!r.data || r.data.length < 1000) return out;
    }
  }
  async function load() {
    var me = A().session().user.id; if (owner !== me) { rows = []; owner = me; }
    try { rows = await pages(function () { return db().from('ai_questions').select(COLS).order('created_at', { ascending: false }).order('id', { ascending: true }); }); loadErr = ''; }
    catch (e) { loadErr = A().err(e); }
  }
  function items(area) { return rows.filter(function (r) { return r.area === area && !r.hidden && r.qtype !== 'DE'; }).map(N.fromRow); }
  // done: chỉ tính câu đã làm hoặc đã bỏ (câu nạp rồi mà chưa làm thì vẫn cho dán lại để làm).
  function known(area, done) { var k = {}; rows.forEach(function (r) { if (r.area === area && (!done || r.tries || r.hidden)) k[r.hash] = 1; }); return k; }
  // Cất câu vào kho, trả về chính các câu đó kèm mã trong kho (bid). Lỗi mạng: vẫn trả câu về để làm được ngay.
  async function store(list) {
    var r = await db().from('ai_questions').upsert(list, { onConflict: 'user_id,area,hash', ignoreDuplicates: true }).select(COLS);
    if (r.error) throw r.error;
    rows = (r.data || []).concat(rows); return r.data || [];
  }
  async function keep(area, its, o) {
    try {
      var by = {}; (await store(its.map(function (x) { return N.toRow(area, x, o); }))).concat(rows).forEach(function (r) { if (r.area === area) by[r.hash] = by[r.hash] || r.id; });
      return its.map(function (x) { return by[x.id] ? Object.assign({}, x, { bid: by[x.id] }) : x; });
    } catch (e) { toast('Chưa cất được câu vào kho: ' + A().err(e)); return its; }
  }
  async function hide(id) {
    var r = await db().from('ai_questions').update({ hidden: true }).eq('id', id);
    if (r.error) { toast('Chưa bỏ được: ' + A().err(r.error)); return false; }
    rows.forEach(function (x) { if (x.id === id) x.hidden = true; }); return true;
  }
  // Ghi kết quả từng câu + lịch ôn. Câu đang chờ xác nhận (st = 2) chưa ghi.
  async function saveRun(id, its) {
    var list = its.filter(function (x) { return x.bid && (x.st === 0 || x.st === 1); }); if (!list.length) return;
    var r = await db().rpc('ai_save_run', { p_run: id, p_today: today(), p_rows: list.map(function (x) { return { id: x.bid, ok: x.st === 1, h: !!x.h, u: String(x.u || '').slice(0, 500) }; }) });
    if (r.error) throw r.error;
    list.forEach(function (x) {
      var q = rows.filter(function (y) { return y.id === x.bid; })[0]; if (!q) return;
      var ok = x.st === 1, s = ok && !x.h ? q.streak + 1 : 0;
      Object.assign(q, { tries: q.tries + 1, rights: q.rights + (ok ? 1 : 0), streak: s, last_ok: ok, last_at: new Date().toISOString(), due_date: G.addDays(today(), [1, 3, 7, 14][s] || 30) });
    });
  }
  function saved(id, its) { return saveRun(id, its).catch(function (e) { toast('Đã lưu điểm, nhưng chưa cập nhật được kho câu hỏi: ' + A().err(e)); }); }

  // ---------- Dữ liệu để app chọn giúp ----------
  var ctx = {}, area = 'gram', memo = { k: '', p: null }, last = null;
  async function need(ar) {
    if (ctx[ar]) return ctx[ar];
    var c = {}, r;
    if (ar === 'gram') {
      var d = await window.TWGrammarUi.data(), st = d.stats, due = G.due(d.tops);
      c.weak = G.focus(d.tops).concat(due).filter(function (x, i, a) { return a.indexOf(x) === i; }); c.acc = st.week == null ? st.acc : st.week; c.errs = d.errs.filter(function (e) { return !e.fixed; }); c.none = !c.weak.length;
    } else if (ar === 'lesen') {
      r = await db().from('reading_sets').select('id, tries').limit(1000); if (r.error) throw r.error; c.sets = r.data || [];
    } else if (ar !== 'noi') {
      r = await db().from('ai_answers').select('area, topic, correct, helped, created_at').eq('area', ar).order('created_at', { ascending: false }).limit(200); if (r.error) throw r.error;
      var own = (r.data || []).filter(function (x) { return !x.helped; }).slice(0, 40), ok = own.filter(function (x) { return x.correct; }).length;
      c.weak = N.weakCodes(r.data, ar); c.acc = own.length >= 10 ? Math.round(ok / own.length * 100) : null;
      if (ar === 'vocab') { c.words = await pages(function () { return db().from('words').select('id, word, meaning, prep_kasus, status, lapses, reps, due_date, created_at').neq('status', 'moi').order('created_at', { ascending: false }).order('id', { ascending: true }); }); }
      if (ar === 'verb') { r = await db().from('verb_progress').select('verb_id, wrong_count, due_date').limit(1000); if (r.error) throw r.error; c.prog = {}; (r.data || []).forEach(function (x) { c.prog[x.verb_id] = x; }); }
      if (ar === 'loi') {
        r = await db().from('sentences').select('sentence, corrected, error_codes, created_at').eq('result', 'sai').order('created_at', { ascending: false }).limit(300); if (r.error) throw r.error;
        c.bad = (r.data || []).filter(function (x) { return x.corrected; }); var cnt = {}; c.bad.forEach(function (x) { (x.error_codes || []).forEach(function (k) { cnt[k] = (cnt[k] || 0) + 1; }); });
        c.cnt = cnt; c.weak = Object.keys(cnt).filter(function (k) { return N.TOPICS.loi[k]; }).sort(function (a, b) { return cnt[b] - cnt[a]; });
      }
    }
    return ctx[ar] = c;
  }
  // Thông số thật sẽ dùng: App chọn giúp hoặc tự chỉnh.
  function plan(ar) {
    var p = P(ar), c = ctx[ar] || {};
    if (p.mode !== 'auto') return Object.assign({}, p);
    var a = N.auto(ar, { weak: c.weak, acc: c.acc });
    return Object.assign({}, p, a, { count: p.count, sit: p.sit });
  }
  function levelOf(ar, codes) { return ar === 'gram' ? codes.map(G.level).sort().pop() || '' : ''; }

  function build() {
    var o = plan(area), c = ctx[area] || {}, k = area + JSON.stringify(o) + rows.length;
    if (memo.k === k) return memo;
    memo = { k: k, o: o, p: '' };
    if (area === 'noi') { memo.p = N.promptSpeak(S.part(o.part), { diff: o.diff, sit: o.sit }); return memo; }
    var codes = o.codes.length ? o.codes : N.topicCodes(area), has = function (x) { return codes.indexOf(x) >= 0; };
    var q = { codes: codes, count: o.count, kind: o.kind, diff: o.diff, level: o.level, sit: o.sit };
    q.known = rows.filter(function (r) { return r.area === area && r.qtype !== 'DE' && has(r.topic); }).slice(0, 10).map(function (r) { return G.full(r.data); });
    if (area === 'gram') {
      if (!o.codes.length) q.codes = codes = G.shuffle(codes.filter(function (x) { return G.level(x) !== 'B1' || !c.none; })).slice(0, 10);
      q.errors = (c.errs || []).filter(function (e) { return e.item && codes.indexOf(e.item.c) >= 0; }).slice(0, 8);
    }
    if (area === 'vocab') q.words = N.pickWords(c.words || [], Math.min(o.count, 30), o.src, today());
    if (area === 'verb') q.words = N.pickVerbs(V, { level: o.level, src: o.src, codes: o.codes, prog: c.prog, n: Math.min(o.count, 20) });
    if (area === 'loi') q.errors = (c.bad || []).filter(function (x) { return (x.error_codes || []).some(has); }).slice(0, 10).map(function (x) { return { wrong: x.sentence, correct: x.corrected }; });
    memo.p = N.prompt(area, q); memo.codes = codes; return memo;
  }

  // ---------- Màn chính ----------
  async function open(ar, preset) {
    if (ar) area = ar; else if (P('_').area) area = P('_').area;
    setP('_', { area: area }); ctx = {}; memo.k = ''; last = null;
    // Mở để luyện đúng một chỗ yếu: chỉ áp dụng cho lần này, lần sau mở từ Menu thì trở lại "App chọn giúp".
    if (preset && preset.codes && preset.codes.length) setP(area, { mode: 'tu', codes: preset.codes.slice(), kind: 'mix', diff: 'mix', pre: 1 });
    else if (P(area).pre) setP(area, { mode: 'auto', codes: [], pre: 0 });
    if (preset && preset.level) setP(area, { level: preset.level });
    if (preset && preset.part) setP(area, { part: preset.part });
    if (window.TWSprechenUi) window.TWSprechenUi.leave(); // mở từ Luyện nói: dừng ghi âm
    A().show('nap-view'); window.scrollTo(0, 0); render(true);
    await load(); await ready();
  }
  async function ready() {
    var ar = area, err = '';
    try { await need(ar); } catch (e) { err = A().err(e); }
    if (ar !== area || $('nap-view').classList.contains('hidden')) return;
    render(false, err || loadErr);
  }
  function chips(act, map, on, lab, sm) {
    return '<div class="small muted gr-kl">' + lab + '</div><div class="gr-kinds' + (sm ? ' sm' : '') + '" role="group" aria-label="' + lab + '">' + Object.keys(map).map(function (k) {
      var y = Array.isArray(on) ? on.indexOf(k) >= 0 : String(on) === k; return '<button type="button" data-nap="' + act + ':' + k + '" aria-pressed="' + y + '" class="' + (y ? 'on' : '') + '">' + esc(map[k]) + '</button>';
    }).join('') + '</div>';
  }
  function obj(list, f) { var o = {}; list.forEach(function (x) { o[x] = f ? f(x) : x; }); return o; }
  function info(ar) {
    if (ar === 'lesen') return ctx.lesen ? ctx.lesen.sets.filter(function (x) { return !x.tries; }).length + ' bài chưa làm' : 'bài đọc mới';
    if (ar === 'noi') { var n = rows.filter(function (r) { return r.area === 'noi' && !r.hidden; }).length; return n ? n + ' đề AI' : 'đề mới'; }
    var b = N.bank(rows, ar, today()); return b.fresh ? b.fresh + ' câu mới' : b.all ? 'hết câu mới' : 'chưa nạp';
  }
  function tiles() {
    return '<div class="nap-areas" role="group" aria-label="Chọn phần">' + Object.keys(N.AREAS).map(function (k) {
      var on = k === area; return '<button type="button" data-nap="area:' + k + '" aria-pressed="' + on + '" class="' + (on ? 'on' : '') + '">' + ic(ICON[k]) + '<b>' + N.AREAS[k].vi + '</b><small' + (info(k) === 'hết câu mới' ? ' class="low"' : '') + '>' + info(k) + '</small></button>';
    }).join('') + '</div>';
  }
  function bankCard() {
    var b = N.bank(rows, area, today()), pz = window.TWGrammarUi.paused(area), h = '';
    if (pz) h += btn('resume', ic('play') + 'Làm tiếp bài đang dở (' + pz.items.filter(function (x) { return x.st != null; }).length + '/' + pz.items.length + ')', 'btn');
    if (b.fresh) h += btn('do:fresh', ic('play') + 'Làm ' + Math.min(20, b.fresh) + ' câu mới', pz ? 'btn sec' : 'btn');
    if (b.due) h += btn('do:due', ic('repeat-2') + 'Ôn lại ' + Math.min(20, b.due) + ' câu đến hạn', b.fresh || pz ? 'btn sec' : 'btn');
    return '<div class="card gr-card nap-bank"><h3>Kho câu hỏi AI · ' + N.AREAS[area].vi + '</h3><div class="gr-psum"><span><b>' + b.fresh + '</b>câu mới</span><span><b>' + b.due + '</b>đến hạn ôn</span><span><b>' + b.done + '</b>đã làm</span></div>' +
      (!b.all ? '<p>Kho chưa có câu nào. Làm 3 bước dưới đây để nạp bộ đầu tiên.</p>' : !b.fresh ? '<p><b>Bạn đã làm hết câu mới.</b> Nạp bộ tiếp theo ở dưới, app đã soạn sẵn prompt cho bạn.</p>' : b.low ? '<p>Sắp hết câu mới. Bạn có thể nạp thêm ngay bây giờ.</p>' : '') + h + '</div>';
  }
  var DL = { mix: 'dễ đến khó', de: 'dễ', tb: 'trung bình', kho: 'khó' };
  function names(codes, max) { var l = codes.map(function (c) { return N.topicName(area, c); }).filter(Boolean); return l.slice(0, max).join(', ') + (l.length > max ? ' và ' + (l.length - max) + ' mục nữa' : ''); }
  function autoText(o, c) {
    var why = area === 'loi' ? (o.codes.length ? 'Lỗi bạn hay mắc nhất: <b>' + esc(names(o.codes, 4)) + '</b>.' : 'Sổ lỗi chưa có câu sai nào, app sẽ trộn các lỗi người Việt hay mắc.')
      : o.codes.length ? 'Chỗ bạn còn yếu hoặc đến hạn ôn: <b>' + esc(names(o.codes, 5)) + '</b>.' : 'Chưa đủ dữ liệu để biết chỗ yếu, app sẽ trộn nhiều nội dung.';
    if (area === 'vocab') why += ' Từ được chọn: các từ hay quên và đến hạn ôn.'; if (area === 'verb') why += ' Ưu tiên động từ bạn đang học và hay sai.';
    return '<div class="nap-auto"><p>' + why + '</p><p>Độ khó: <b>' + DL[o.diff] + '</b>' + (c.acc == null ? '' : ', vì gần đây bạn đúng ' + c.acc + '%') + ' · trộn các dạng bài.</p></div>';
  }
  function manual(p) {
    var h = '';
    if (area === 'gram') {
      var on = N.GROUPS.filter(function (g) { var cs = g[2].filter(function (c) { return G.TOPICS[c]; }); return cs.every(function (c) { return p.codes.indexOf(c) >= 0; }); }).map(function (g) { return g[0]; });
      h += chips('grp', obj(N.GROUPS.map(function (g) { return g[0]; }), function (k) { return N.GROUPS.filter(function (g) { return g[0] === k; })[0][1]; }), on, 'Nhóm ngữ pháp (chọn một hoặc nhiều)') +
        '<label class="small muted" for="nap-one">Hoặc một chủ điểm cụ thể</label><select id="nap-one"><option value="">' + (p.codes.length > 1 ? 'Đang chọn ' + p.codes.length + ' chủ điểm' : 'Chọn chủ điểm') + '</option>' + ['A1', 'A2', 'B1'].map(function (lv) { return '<optgroup label="' + lv + '">' + Object.keys(G.TOPICS).filter(function (c) { return G.level(c) === lv; }).map(function (c) { return '<option value="' + c + '"' + (p.codes.length === 1 && p.codes[0] === c ? ' selected' : '') + '>' + esc(G.TOPICS[c][1]) + '</option>'; }).join('') + '</optgroup>'; }).join('') + '</select>';
    } else h += chips('code', obj(N.topicCodes(area), function (c) { return N.topicName(area, c); }), p.codes, 'Nội dung (không chọn thì trộn tất cả)');
    if (area === 'vocab') h += chips('src', { yeu: 'Từ hay quên', moi: 'Từ mới nạp', ngau: 'Ngẫu nhiên' }, p.src, 'Lấy từ nào');
    if (area === 'verb') h += chips('src', { yeu: 'Động từ đang học, hay sai', ngau: 'Ngẫu nhiên' }, p.src === 'moi' ? 'yeu' : p.src, 'Lấy động từ nào');
    h += chips('kind', N.KINDS[area], p.kind, 'Dạng bài') + chips('diff', N.DIFFS, p.diff, 'Độ khó');
    if (area !== 'gram') h += chips('level', obj(N.LEVELS), p.level, 'Trình độ');
    return h;
  }
  function links() { return '<div class="nap-ai">' + [['Gemini', 'https://gemini.google.com/app'], ['ChatGPT', 'https://chatgpt.com/'], ['Claude', 'https://claude.ai/new']].map(function (x) { return '<a class="btn sec sm" href="' + x[1] + '" target="_blank" rel="noopener">' + x[0] + '</a>'; }).join('') + '</div>'; }
  function render(loading, err) {
    var p = P(area), c = ctx[area], y = window.scrollY, h = tiles();
    if (loading) { $('nap-body').innerHTML = h + '<p class="muted small" style="margin:14px 6px">Đang tải kho câu hỏi…</p>'; return; }
    if (err || !c) { $('nap-body').innerHTML = h + '<div class="msg err" style="display:block">Chưa tải được dữ liệu: ' + esc(err || 'mất kết nối') + '</div>' + btn('retry', ic('rotate-ccw') + 'Thử lại', 'btn sec'); return; }
    if (area === 'lesen') {
      var fresh = c.sets.filter(function (x) { return !x.tries; }).length;
      h += '<div class="card gr-card"><h3>Luyện đọc</h3><p>Phần này vốn đã nạp bài không giới hạn: chọn kỳ thi hoặc trình độ, độ khó, dạng và số câu, rồi copy prompt.</p><p>Bạn có <b>' + fresh + '</b> bài chưa làm, <b>' + (c.sets.length - fresh) + '</b> bài đã làm.</p>' + btn('lesen', 'Mở Luyện đọc' + ic('chevron-right')) + '</div>' + step3(1);
    } else if (area === 'noi') {
      var list = rows.filter(function (r) { return r.area === 'noi' && !r.hidden; });
      if (list.length) h += '<div class="card gr-card"><h3>Đề nói AI đã nạp</h3>' + list.slice(0, 30).map(function (r) { return '<div class="nap-sp"><button type="button" data-nap="speak:' + r.topic + ':' + r.id + '"><b lang="de">' + esc(r.data.de) + '</b><small>Phần ' + r.topic + ' · ' + DL[r.diff] + (r.data.vi ? ' · ' + esc(r.data.vi) : '') + '</small></button>' + btn('hide:' + r.id, ic('trash-2') + '<span>Xoá</span>', 'qw-del') + '</div>'; }).join('') + '</div>';
      h += '<div class="step"><div class="step-h"><span class="num">1</span> Tuỳ chỉnh đề nói</div><label class="small muted" for="nap-part">Phần muốn luyện</label><select id="nap-part">' + window.TWSprechenData.PARTS.map(function (x) { return '<option value="' + x.n + '"' + (x.n === p.part ? ' selected' : '') + '>Phần ' + x.n + ' · ' + x.lv + ' · ' + esc(x.vi) + '</option>'; }).join('') + '</select>' +
        chips('diff', { de: 'Dễ', tb: 'Trung bình', kho: 'Khó' }, p.diff === 'mix' ? 'tb' : p.diff, 'Độ khó') + sits(p) + '<p class="muted small">Đề mới giữ đúng cấu trúc và tiêu chí chấm của phần gốc, chỉ đổi chủ đề. Điểm vẫn vào Bảng tiến bộ nói.</p></div>' + step2(2) + step3(3);
    } else {
      var o = plan(area), nowords = area === 'vocab' && !c.words.length;
      h += bankCard();
      if (nowords) h += '<div class="card gr-card"><p>Kho từ của bạn chưa có từ nào, nên chưa soạn được câu hỏi. Hãy nạp vài từ, đặt câu với chúng, rồi quay lại đây.</p>' + btn('prep', ic('feather') + 'Chuẩn bị từ mới') + '</div>';
      else h += '<div class="step"><div class="step-h"><span class="num">1</span> Tuỳ chỉnh bộ câu</div><div class="segc" role="group" aria-label="Cách chọn">' + [['auto', 'App chọn giúp'], ['tu', 'Tự chọn']].map(function (m) { var on = (p.mode === 'auto') === (m[0] === 'auto'); return '<button type="button" data-nap="mode:' + m[0] + '" aria-pressed="' + on + '" class="' + (on ? 'on' : '') + '">' + m[1] + '</button>'; }).join('') + '</div>' +
        (p.mode === 'auto' ? autoText(o, c) : manual(p)) + chips('count', obj(N.COUNTS), p.count, 'Số câu muốn tạo thêm') + sits(p) + '</div>' + step2(2) + step3(3);
    }
    h += '<p class="muted small nap-foot">Câu hỏi AI có tính vào <button type="button" class="linkish" data-nap="hoso">Hồ sơ năng lực</button>.</p>';
    $('nap-body').innerHTML = h; if ($('nap-prompt')) $('nap-prompt').textContent = build().p; window.scrollTo(0, y);
  }
  function sits(p) {
    return '<label class="small muted" for="nap-sit">Tình huống (tuỳ chọn)</label><input id="nap-sit" data-no-umlaut maxlength="200" placeholder="Ví dụ: đi khám bệnh, xin nghỉ phép" value="' + esc(p.sit) + '"><div class="gr-kinds sm" role="group" aria-label="Chọn nhanh tình huống">' + N.SITS.map(function (x) { return '<button type="button" data-nap="sit:' + x + '">' + x + '</button>'; }).join('') + '</div>';
  }
  function step2(n) {
    return '<div class="step"><div class="step-h"><span class="num">' + n + '</span> Copy prompt, gửi cho AI</div>' + btn('copy', ic('clipboard-copy') + 'Copy prompt', 'btn soft') + '<p class="muted small" style="margin:10px 0 6px">Mở một AI, dán vào và gửi:</p>' + links() + '<details class="prompt-box"><summary>Xem nội dung prompt</summary><pre id="nap-prompt"></pre></details></div>';
  }
  function step3(n) {
    return '<div class="step" id="nap-s3"><div class="step-h"><span class="num">' + n + '</span> Dán câu trả lời của AI</div>' + btn('paste', ic('clipboard-copy') + 'Dán và nạp vào kho') + '<p class="muted small" style="margin:10px 0 6px">Trên AI, bấm nút Copy ở góc khung code trước. Nếu nút trên không chạy, dán vào ô này:</p>' +
      '<label class="sr-only" for="nap-raw">Câu trả lời của AI</label><textarea id="nap-raw" data-no-umlaut rows="4" placeholder="Có ### … ### ở đầu và ###ENDE### ở cuối"></textarea><div id="nap-msg" class="msg" role="status"></div></div>';
  }
  function say(ok, html) { var m = $('nap-msg'); if (!m) return; m.className = 'msg' + (ok ? ' ok' : ' err'); m.innerHTML = html; }

  // ---------- Nạp ----------
  var busy = false;
  async function take(raw) {
    if (busy) return;
    if (!String(raw || '').trim()) return say(false, 'Chưa có gì để dán. Hãy copy câu trả lời của AI trước.');
    if (G.isPrompt(raw)) return say(false, esc(G.PASTED));
    var ar = N.detect(raw) || area;
    if (ar === 'lesen') return window.TWLesenUi.open(raw);
    busy = true; say(true, 'Đang kiểm tra…');
    try { if (ar === 'noi') await takeSpeak(raw); else await takeQs(ar, raw); }
    catch (e) { say(false, 'Chưa lưu được vào kho: ' + esc(A().err(e)) + ' Câu trả lời của AI vẫn còn trong ô, hãy thử lại.'); $('nap-raw').value = raw; }
    finally { busy = false; }
  }
  async function takeQs(ar, raw) {
    var o = ar === area && memo.o ? memo.o : P(ar), c = await need(ar);
    var words = ar === 'vocab' ? (c.words || []).map(function (x) { return { id: x.id, w: x.word }; }) : ar === 'verb' ? V.map(function (v) { return { id: v.id, w: v.v }; }) : [];
    var r = N.parse(ar, raw, { codes: ar === area ? memo.codes : null, known: known(ar), diff: o.diff, words: words });
    if (!r.items.length) { $('nap-raw').value = raw; return say(false, esc(r.problems.join(' ')) + ' Hãy bấm nút Copy ở góc khung code của AI rồi dán lại.'); }
    var got = await store(r.items.map(function (x) { return N.toRow(ar, x, { level: o.level }); }));
    $('nap-raw').value = ''; ctx = {}; ctx[ar] = c; area = ar; setP('_', { area: ar }); last = got.map(function (x) { return x.id; });
    window.TWUi.haptic('ok'); render();
    say(true, '<b>Đã nạp ' + got.length + ' câu vào kho ' + N.AREAS[ar].vi + '.</b> ' + esc(r.problems.join(' ')) + btn('do:last', ic('play') + 'Làm ngay ' + got.length + ' câu này'));
    $('nap-s3').scrollIntoView({ block: 'center' });
  }
  async function takeSpeak(raw) {
    var r = N.parseSpeak(raw, S.part, P('noi').part);
    if (r.error) { $('nap-raw').value = raw; return say(false, esc(r.error) + ' Hãy copy lại toàn bộ khung code của AI.'); }
    if (known('noi')[r.hash]) return say(false, 'Đề này đã có trong kho.');
    var d = P('noi').diff, got = await store([{ area: 'noi', topic: String(r.n), ref: null, level: S.part(r.n).lv, diff: d === 'mix' ? 'tb' : d, qtype: 'DE', data: r.data, hash: r.hash }]);
    $('nap-raw').value = ''; area = 'noi'; ctx.noi = ctx.noi || {}; render();
    say(true, '<b>Đã nạp đề mới cho Phần ' + r.n + '.</b> ' + btn('speak:' + r.n + ':' + got[0].id, ic('mic') + 'Luyện đề này'));
    $('nap-s3').scrollIntoView({ block: 'center' });
  }
  async function pasteBtn() {
    var typed = $('nap-raw').value; if (typed.trim()) return take(typed);
    var t = ''; try { t = await navigator.clipboard.readText(); } catch (e) { $('nap-raw').focus(); return say(false, 'Trình duyệt không cho đọc bộ nhớ tạm. Hãy chạm giữ vào ô bên dưới rồi chọn Dán.'); }
    take(t);
  }
  function speakTasks(n) { return rows.filter(function (r) { return r.area === 'noi' && !r.hidden && +r.topic === n; }); }

  // ---------- Làm bài và kết quả ----------
  function start(list, title) {
    if (!list.length) return toast('Không còn câu nào ở mục này');
    window.TWGrammarUi.play(list, { ext: area === 'gram' ? '' : area, title: title });
  }
  function go(mode) {
    var name = N.AREAS[area].vi;
    if (mode === 'last' && last) return start(rows.filter(function (r) { return last.indexOf(r.id) >= 0 && !r.hidden; }).map(N.fromRow), name + ' · Câu mới');
    start(N.choose(free(), area, { mode: mode, max: 20, today: today() }), name + (mode === 'due' ? ' · Ôn lại' : ' · Câu mới'));
  }
  var res = null;
  // Kho trừ các câu đang chờ xác nhận ở màn kết quả.
  function free() {
    if (!res || $('nap-done-view').classList.contains('hidden')) return rows;
    var w = {}; res.items.forEach(function (x) { if (x.st === 2) w[x.bid] = 1; }); return rows.filter(function (r) { return !w[r.id]; });
  }
  // Nộp bài của Kho từ, Động từ, Sổ lỗi (bài Ngữ Pháp do js/grammar.js lưu).
  async function finish(run) {
    if (!run.id) { run.id = uuid(); }
    await saveRun(run.id, run.items); area = run.ext; ctx = {}; res = run; A().show('nap-done-view'); window.scrollTo(0, 0); renderDone();
  }
  function renderDone() {
    var l = res.items, ok = l.filter(function (x) { return x.st === 1; }).length, bad = l.filter(function (x) { return x.st === 0; }), wait = l.filter(function (x) { return x.st === 2; }), b = N.bank(free(), area, today()), by = {};
    l.forEach(function (x) { if (x.st === 2) return; var t = by[x.c] = by[x.c] || { ok: 0, n: 0 }; t.n++; if (x.st === 1) t.ok++; });
    var wrong = Object.keys(by).filter(function (c) { return by[c].ok < by[c].n; }).sort(function (x, y) { return by[x].ok / by[x].n - by[y].ok / by[y].n; });
    $('nd-sub').textContent = res.t;
    var h = '<div class="stat3 card"><div><b class="ok">' + ok + '</b><span>đúng</span></div><div><b class="bad">' + bad.length + '</b><span>sai</span></div><div><b>' + (ok + bad.length ? Math.round(ok / (ok + bad.length) * 100) + '%' : '–') + '</b><span>tỉ lệ đúng</span></div></div>';
    if (wait.length) h += '<div class="sec-h">Chờ bạn xác nhận <small class="muted">' + wait.length + ' câu</small></div>' + wait.map(function (x) { var i = l.indexOf(x); return '<div class="card gr-card"><p>Bạn viết: <span lang="de">' + esc(x.u) + '</span></p>' + window.TWGrammarUi.verdict(x, x, btn('ok:' + i + ':1', 'Câu của tôi đúng', 'btn soft sm') + btn('ok:' + i + ':0', 'Câu của tôi sai', 'btn sec sm')) + '</div>'; }).join('');
    h += '<div class="nap-next">' + (b.fresh ? btn('do:fresh', ic('play') + 'Làm tiếp ' + Math.min(20, b.fresh) + ' câu mới') : btn('more:' + wrong.slice(0, 5).join(','), ic('plus') + (wrong.length ? 'Nạp bộ mới nhắm vào chỗ vừa sai' : 'Nạp bộ câu mới'))) +
      (!b.fresh ? '<p class="muted small">Kho đã hết câu mới của ' + N.AREAS[area].vi + '.</p>' : '') + btn('hoso', 'Xem Hồ sơ năng lực', 'btn sec') + btn('open:' + area, 'Về Nạp câu hỏi', 'btn sec') + '</div>';
    h += '<div class="sec-h">Theo nội dung</div><div class="card gr-card">' + Object.keys(by).map(function (c) { var t = by[c], p = Math.round(t.ok / t.n * 100); return '<div class="hs-row"><div class="hs-l"><span>' + esc(N.topicName(area, c) || 'Khác') + '</span><b>' + t.ok + '/' + t.n + '</b></div><div class="hs-bar"><i class="' + N.tone(p) + '" style="width:' + Math.max(3, p) + '%"></i></div></div>'; }).join('') + '</div>';
    if (bad.length) h += '<div class="sec-h">Câu sai <small class="muted">sẽ được hỏi lại từ ngày mai</small></div>' + bad.map(function (x) { return '<div class="card gr-card">' + (x.u ? '<p>Bạn trả lời: <span lang="de">' + esc(x.u) + '</span></p>' : '') + window.TWGrammarUi.verdict(x, x) + '</div>'; }).join('');
    $('nd-body').innerHTML = h;
  }
  async function settle(i, ok, b) {
    var x = res.items[i]; b.disabled = true; x.st = ok ? 1 : 0; x.ov = true;
    try { await saveRun(res.id, [x]); } catch (e) { x.st = 2; toast('Chưa lưu được: ' + A().err(e)); }
    renderDone();
  }

  // ---------- Lời mời nạp câu ở các phần khác ----------
  function offer(id, ar, text) {
    var m = $(id); if (!m || m.querySelector('[data-nap]')) return;
    m.insertAdjacentHTML('beforeend', ' ' + btn('open:' + ar, text || 'Làm câu mới do AI soạn', 'linkish'));
  }

  // ---------- Sự kiện ----------
  function upd(o) { setP(area, Object.assign({ pre: 0 }, o)); render(); }
  function toggle(list, add, on) { return on ? list.filter(function (x) { return add.indexOf(x) < 0; }) : list.concat(add.filter(function (x) { return list.indexOf(x) < 0; })); }
  var ACT = {
    prep: function () { A().openPrep(); }, home: function () { A().home(); }, open: function (v) { open(v[0], { codes: v[1] ? v[1].split(',') : null, part: v[2] ? +v[2] : 0 }); }, more: function (v) { open(area, { codes: v[0] ? v[0].split(',') : null }); },
    area: function (v) { area = v[0]; setP('_', { area: area }); memo.k = ''; last = null; if (ctx[area]) render(); else { render(true); ready(); } }, retry: function () { open(area); },
    mode: function (v) { if (v[0] === 'tu') { var o = plan(area); if (P(area).mode === 'auto') return upd({ mode: 'tu', codes: o.codes, kind: o.kind, diff: o.diff, src: o.src }); } upd({ mode: v[0] }); },
    grp: function (v) { var g = N.GROUPS.filter(function (x) { return x[0] === v[0]; })[0][2].filter(function (c) { return G.TOPICS[c]; }), l = P('gram').codes; upd({ codes: toggle(l, g, g.every(function (c) { return l.indexOf(c) >= 0; })) }); },
    code: function (v) { var l = P(area).codes; upd({ codes: toggle(l, [v[0]], l.indexOf(v[0]) >= 0) }); },
    kind: function (v) { upd({ kind: v[0] }); }, diff: function (v) { upd({ diff: v[0] }); }, level: function (v) { upd({ level: v[0] }); }, src: function (v) { upd({ src: v[0] }); }, count: function (v) { upd({ count: +v[0] }); }, sit: function (v) { upd({ sit: v[0] }); },
    copy: async function () { var ok = await A().copyText(build().p); toast(ok ? 'Đã copy prompt. Mở AI, dán vào và gửi' : 'Không copy được, hãy mở "Xem nội dung prompt"'); },
    paste: pasteBtn, 'do': function (v) { go(v[0]); }, resume: function () { if (!window.TWGrammarUi.resume(area)) render(); }, lesen: function () { window.TWLesenUi.open(); }, hoso: function () { window.TWHoSo.open(); },
    speak: function (v) { window.TWSprechenUi.openTask(+v[0], v[1]); }, ok: function (v, t) { settle(+v[0], v[1] === '1', t); },
    hide: async function (v, t) { if (!t.classList.contains('armed')) return t.classList.add('armed'); t.disabled = true; if (await hide(v[0])) render(); else t.disabled = false; }
  };
  document.addEventListener('click', function (e) {
    var t = e.target.closest('[data-nap]'); if (!t || t.disabled) return;
    var v = t.getAttribute('data-nap').split(':'), f = ACT[v.shift()]; if (f) f(v, t);
  });
  document.addEventListener('change', function (e) {
    if (e.target.id === 'nap-part') upd({ part: +e.target.value });
    else if (e.target.id === 'nap-one' && e.target.value) upd({ codes: [e.target.value] });
  });
  document.addEventListener('input', function (e) {
    if (e.target.id === 'nap-sit') { setP(area, { sit: e.target.value }); $('nap-prompt').textContent = build().p; }
    else if (e.target.id === 'nap-raw' && /###\s*ENDE\s*###\s*(```)?\s*$/i.test(e.target.value.replace(/\\/g, ''))) take(e.target.value); // dán đủ khối là nạp luôn
  });

  window.TWNapUi = { open: open, load: load, items: items, known: known, keep: keep, hide: hide, saved: saved, finish: finish, topicName: N.topicName, speakTasks: speakTasks, offer: offer };
})();
