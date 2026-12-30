// Lõi phần Động từ: chia đủ 6 ngôi Präsens/Präteritum/Perfekt, tạo câu hỏi, chấm và phân loại lỗi.
// Không đụng tới giao diện, kiểm thử được bằng Node (tests/verbcore.test.js).
(function (root) {
  'use strict';

  var PERSONS = ['ich', 'du', 'er/sie/es', 'wir', 'ihr', 'sie/Sie'];
  var PRON_KEYS = [['ich'], ['du'], ['er', 'sie', 'es', 'man'], ['wir'], ['ihr'], ['sie', 'Sie']];
  var HABEN = ['habe', 'hast', 'hat', 'haben', 'habt', 'haben'];
  var SEIN = ['bin', 'bist', 'ist', 'sind', 'seid', 'sind'];
  var ENDINGS = ['e', 'st', 't', 'en', 't', 'en'];

  var GROUPS = {
    thuong: 'Động từ thường (yếu)', manh: 'Động từ mạnh / bất quy tắc', tro: 'Trợ động từ',
    modal: 'Động từ khuyết thiếu', tach: 'Động từ tách', khong_tach: 'Tiền tố không tách',
    dativ: 'Đi với Dativ', sich: 'Phản thân (sich)', hon_hop: 'Động từ hỗn hợp', gioi_tu: 'Đi kèm giới từ / zu + Inf.'
  };
  var TENSES = { praesens: 'Präsens (hiện tại)', praeteritum: 'Präteritum (quá khứ viết)', perfekt: 'Perfekt (quá khứ nói)' };
  var ERRORS = {
    NGOI: 'Sai đuôi theo ngôi', NGUYEN_AM: 'Quên đổi nguyên âm (a→ä, e→i…)', TACH: 'Động từ tách (tiền tố)',
    PHAN_THAN: 'Đại từ phản thân (mich/dich/sich…)', TRO_DT: 'Chọn sai haben / sein', PII: 'Sai Partizip II',
    PRAET: 'Sai dạng Präteritum', NHAM_THI: 'Nhầm thì', KHONG_NHO: 'Không nhớ'
  };
  var KINDS = {
    ngoi_tn: 'Chia đúng ngôi · trắc nghiệm', ngoi_go: 'Chia đúng ngôi · gõ', thi_tro: 'Perfekt · haben hay sein?',
    thi_praet: 'Präteritum · gõ', thi_perfekt: 'Perfekt · gõ', dien_cau: 'Điền động từ vào câu'
  };
  var FAST = { ngoi_tn: 6, thi_tro: 5, ngoi_go: 12, thi_praet: 12, thi_perfekt: 15, dien_cau: 15 };

  // ---------- Chuẩn hoá ----------
  function fold(s) {
    return String(s || '').toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss');
  }
  function norm(s) {
    return fold(String(s || '').replace(/\.\.\.|…/g, ' ').replace(/[.,!?;:"„“()]/g, ' ')).replace(/\s+/g, ' ').trim();
  }
  function tokens(s) { return String(s || '').replace(/…/g, '...').split(/\s+/).filter(Boolean); }

  // ---------- Phân tích một động từ ----------
  // "sich an|ziehen" → {refl:true, verb:'an|ziehen', prefix:'an', main:'ziehen'}; "warten auf + Akk" → verb 'warten', extra 'auf + Akk'.
  function parseInf(v) {
    var s = String(v.v || '').replace(/\s*\(.*?\)\s*/g, ' ').trim();
    var t = s.split(/\s+/), refl = false;
    if (t[0] === 'sich') { refl = true; t.shift(); }
    var verb = t.shift() || '';
    var extra = t.join(' ').trim();
    var bar = verb.indexOf('|');
    return { refl: refl, verb: verb, prefix: bar >= 0 ? verb.slice(0, bar) : '', main: bar >= 0 ? verb.slice(bar + 1) : verb,
             extra: extra, plain: (refl ? 'sich ' : '') + verb.replace('|', '') };
  }
  function note(v) { var m = String(v.v || '').match(/\((.*?)\)/); return m ? m[1] : ''; }

  // Đại từ phản thân của từng ngôi, lấy từ chính bảng Präsens (giữ đúng Akk/Dat như dữ liệu).
  function reflPronouns(v) {
    return v.p.map(function (f) { var t = tokens(f); return t[1] || ''; });
  }

  // Chia 1 dạng Präteritum (gốc ich/er) cho ngôi i. Trả về [dạng chuẩn, dạng chấp nhận thêm...].
  function praetForm(base, i) {
    if (i === 0 || i === 2) return [base];
    if (/e$/.test(base)) return [base + ['', 'st', '', 'n', 't', 'n'][i]];
    if (i === 1) return /[td]$/.test(base) ? [base + 'est', base + 'st'] : /[sßzx]$/.test(base) ? [base + 'est', base + 't'] : [base + 'st'];
    if (i === 4) return /[td]$/.test(base) ? [base + 'et'] : [base + 't'];
    return [base + 'en'];
  }

  function info(v) {
    if (v._info) return v._info;
    var inf = parseInf(v), pron = inf.refl ? reflPronouns(v) : null;
    // Präsens: dùng nguyên dữ liệu.
    var praes = v.p.map(function (f) { return [f]; });
    // Präteritum: mỗi phương án (cách nhau " / ") → chia 6 ngôi.
    var ptAlts = String(v.pt || '').split(/\s+\/\s+/).filter(Boolean);
    var praet = PERSONS.map(function (_, i) {
      var out = [];
      ptAlts.forEach(function (alt) {
        var t = tokens(alt);
        praetForm(t[0], i).forEach(function (head) {
          var rest = t.slice(1).map(function (x) { return x === 'sich' && pron ? pron[i] : x; });
          out.push([head].concat(rest).join(' '));
        });
      });
      return out;
    });
    // Perfekt: trợ động từ + (đại từ phản thân) + Partizip II.
    var pfAlts = String(v.pf || '').split(/\s+\/\s+/).filter(function (a) { return a && !/^\.\.\./.test(a.trim()); });
    var auxSet = {}, pii = '', lastAux = 'hat';
    var perf = PERSONS.map(function (_, i) {
      var out = [];
      pfAlts.forEach(function (alt) {
        var t = tokens(alt);
        if (!/^(hat|ist)(\/(hat|ist))?$/.test(t[0])) t = [lastAux].concat(t); // "hat gesandt / gesendet"
        lastAux = t[0];
        var auxs = t[0].split('/');
        var rest = t.slice(1).map(function (x) { return x === 'sich' && pron ? pron[i] : x; });
        if (!pii) pii = t.slice(1).filter(function (x) { return x !== 'sich' && x !== '...'; }).join(' ');
        auxs.forEach(function (a) {
          var kind = a === 'ist' ? 'sein' : 'haben';
          auxSet[kind] = 1;
          out.push([(kind === 'sein' ? SEIN : HABEN)[i]].concat(rest).join(' '));
        });
      });
      return out;
    });
    var auxKinds = Object.keys(auxSet);
    v._info = { inf: inf, pron: pron, praes: praes, praet: praet, perf: perf, pii: pii,
                aux: auxKinds.length === 1 ? auxKinds[0] : (auxKinds.length ? 'ca_hai' : ''), note: note(v) };
    return v._info;
  }

  // Dạng "chia đều" (không đổi nguyên âm) của ngôi i — dùng làm đáp án nhiễu và nhận ra lỗi quên biến âm.
  function regularForm(v, i) {
    var inf = info(v).inf, m = inf.main.toLowerCase(), head;
    if (/e[lr]n$/.test(m)) {
      // wandern, sammeln: wir/sie = nguyên mẫu; ich sammle (bỏ e của -el), ich wandere
      var st = m.slice(0, -1);
      head = [/eln$/.test(m) ? m.slice(0, -3) + 'le' : st + 'e', st + 'st', st + 't', m, st + 't', m][i];
    } else {
      var stem = m.replace(/e?n$/, '');
      if (!stem || stem === m) return '';
      var end = ENDINGS[i];
      // gốc tận cùng -t/-d hoặc phụ âm + m/n (regnen, öffnen, atmen): thêm -e- ở du/er/ihr
      if ((/[td]$/.test(stem) || /([^aeiouäöülrmnh]|ch)[mn]$/.test(stem)) && (end === 'st' || end === 't')) end = 'e' + end;
      if (/[sßzx]$/.test(stem) && end === 'st') end = 't';
      head = stem + end;
    }
    var t = tokens(v.p[i]);
    if (/^[A-ZÄÖÜ]/.test(t[0])) head = head.charAt(0).toUpperCase() + head.slice(1);
    t[0] = head;
    return t.join(' ');
  }
  // Ngôi có đổi nguyên âm/bất quy tắc so với chia đều (để tô màu khi học).
  function irregular(v, i) {
    var r = regularForm(v, i);
    return !!r && norm(r) !== norm(v.p[i]);
  }

  // ---------- Chấm ----------
  function stripPronoun(ans, i) {
    var t = tokens(ans);
    if (t.length > 1 && PRON_KEYS[i].some(function (p) { return fold(p) === fold(t[0]); })) t.shift();
    return t.join(' ');
  }
  function matches(ans, list, i) {
    var a = norm(stripPronoun(ans, i));
    return !!a && list.some(function (x) { return norm(x) === a; });
  }

  // Xác định loại lỗi khi trả lời sai. tense: praesens | praeteritum | perfekt.
  function classify(v, tense, i, given) {
    var I = info(v), g = norm(stripPronoun(given, i));
    if (!g) return 'KHONG_NHO';
    var gt = g.split(' ');
    var expected = (I[tense === 'praesens' ? 'praes' : tense === 'praeteritum' ? 'praet' : 'perf'][i] || [])[0] || '';
    var et = norm(expected).split(' ');
    // Nhầm thì: câu trả lời đúng là dạng của thì khác.
    var other = ['praes', 'praet', 'perf'].filter(function (k) { return k !== { praesens: 'praes', praeteritum: 'praet', perfekt: 'perf' }[tense]; });
    if (other.some(function (k) { return I[k][i].some(function (x) { return norm(x) === g; }); })) return 'NHAM_THI';
    if (tense === 'perfekt') {
      var auxOk = I.perf[i].some(function (x) { return norm(x).split(' ')[0] === gt[0]; });
      if (!auxOk) {
        var wrongAux = (I.aux === 'sein' ? HABEN : SEIN).map(fold);
        return wrongAux.indexOf(gt[0]) >= 0 ? 'TRO_DT' : 'NGOI';
      }
      if (I.inf.refl && I.pron && gt.indexOf(fold(I.pron[i])) < 0) return 'PHAN_THAN';
      return 'PII';
    }
    if (I.inf.refl && I.pron && gt.indexOf(fold(I.pron[i])) < 0) return 'PHAN_THAN';
    if (I.inf.prefix) {
      var pre = fold(I.inf.prefix);
      if (gt[gt.length - 1] !== pre || gt[0].indexOf(pre) === 0) return 'TACH';
    }
    if (tense === 'praeteritum') return 'PRAET';
    var reg = regularForm(v, i);
    if (reg && norm(reg) === g && norm(reg) !== norm(expected)) return 'NGUYEN_AM';
    if (gt[0] !== et[0]) {
      var irr = irregular(v, i);
      return irr && gt[0] === norm(regularForm(v, i)).split(' ')[0] ? 'NGUYEN_AM' : 'NGOI';
    }
    return 'NGOI';
  }

  // ---------- Điền vào câu ví dụ ----------
  // Tìm trong câu ví dụ một chữ là dạng chia của động từ (bỏ qua dạng trùng nguyên mẫu, vì gợi ý đã có nguyên mẫu).
  function findCloze(v) {
    var I = info(v), ex = String(v.ex || '').split(' / ')[0];
    if (!ex) return null;
    var infs = [norm(I.inf.main), norm(I.inf.verb.replace('|', ''))];
    var cand = {};
    function add(form, tense, i) {
      var t = norm(form).split(' ')[0];
      if (t && infs.indexOf(t) < 0 && t !== 'sich' && !cand[t]) cand[t] = { tense: tense, i: i };
    }
    I.praes.forEach(function (l, i) { l.forEach(function (f) { add(f, 'praesens', i); }); });
    I.praet.forEach(function (l, i) { l.forEach(function (f) { add(f, 'praeteritum', i); }); });
    var pii = norm(I.pii).split(' ').pop();
    if (pii && infs.indexOf(pii) < 0) cand[pii] = cand[pii] || { tense: 'perfekt', i: 2, pii: true };
    var re = /[A-Za-zÄÖÜäöüß]+/g, m, best = null;
    while ((m = re.exec(ex))) {
      var c = cand[fold(m[0])];
      if (c && (!best || m[0].length > best.tok.length)) best = { tok: m[0], idx: m.index, c: c };
    }
    if (!best) return null;
    return { before: ex.slice(0, best.idx), answer: best.tok, after: ex.slice(best.idx + best.tok.length),
             tense: best.c.tense, person: best.c.i, pii: !!best.c.pii };
  }

  // ---------- Tạo câu hỏi ----------
  // Mức: 1 = mới học (trắc nghiệm), 2 = đang nhớ (gõ, ngôi ich/er cho quá khứ), 3 = nhớ chắc (mọi ngôi, điền câu).
  function stageOf(interval) { return interval >= 10 ? 3 : interval >= 3 ? 2 : 1; }
  function typesFor(v, stage) {
    var I = info(v), t;
    if (stage === 1) { t = ['ngoi_tn']; if (I.aux === 'haben' || I.aux === 'sein') t.push('thi_tro'); }
    else if (stage === 2) t = ['ngoi_go', 'thi_praet', 'thi_perfekt'];
    else { t = ['ngoi_go', 'thi_praet', 'thi_perfekt']; if (findCloze(v)) t.push('dien_cau'); }
    if (!I.perf[0].length || /\.\.\./.test(v.pf)) t = t.filter(function (x) { return x !== 'thi_perfekt' && x !== 'thi_tro'; });
    if (!I.praet[0].length) t = t.filter(function (x) { return x !== 'thi_praet'; });
    return t.length ? t : ['ngoi_tn'];
  }
  function pick(a, rnd) { return a[Math.floor((rnd || Math.random)() * a.length)]; }
  function shuffle(a, rnd) {
    a = a.slice();
    for (var i = a.length - 1; i > 0; i--) { var j = Math.floor((rnd || Math.random)() * (i + 1)); var x = a[i]; a[i] = a[j]; a[j] = x; }
    return a;
  }

  function personFor(type, stage, rnd) {
    if (type === 'ngoi_tn') return pick([1, 2, 4, 1, 2, 0, 3, 5], rnd); // du, er, ihr hay sai nhất
    if (type === 'thi_tro') return pick([0, 1, 2, 3, 4, 5], rnd);
    if ((type === 'thi_praet' || type === 'thi_perfekt') && stage === 2) return pick([0, 2], rnd);
    return pick([0, 1, 2, 3, 4, 5], rnd);
  }

  // person: giữ đúng ngôi này (hỏi lại câu vừa sai), bỏ trống thì chọn ngẫu nhiên.
  function build(v, type, stage, rnd, person) {
    var I = info(v), q = { type: type, verbId: v.id, stage: stage };
    if (type === 'dien_cau') {
      var c = findCloze(v);
      q.cloze = c; q.tense = c.tense; q.person = c.person;
      q.accept = [c.answer]; q.answer = c.answer;
      return q;
    }
    var i = person == null ? personFor(type, stage, rnd) : person;
    q.person = i;
    if (type === 'ngoi_tn' || type === 'ngoi_go') {
      q.tense = 'praesens'; q.accept = I.praes[i]; q.answer = I.praes[i][0];
      if (type === 'ngoi_tn') {
        var opts = [q.answer], seen = {}; seen[norm(q.answer)] = 1;
        var reg = regularForm(v, i);
        var pool = [reg].concat(shuffle(v.p.filter(function (_, k) { return k !== i; }), rnd));
        pool.forEach(function (o) { if (o && opts.length < 4 && !seen[norm(o)]) { seen[norm(o)] = 1; opts.push(o); } });
        // Thiếu đáp án nhiễu (vd. động từ chia đều): thêm dạng sai đuôi.
        ['st', 't', 'e', 'en'].forEach(function (e) {
          var f = tokens(q.answer); var base = regularForm(v, 0) ? tokens(regularForm(v, 0))[0].replace(/e$/, '') : '';
          if (!base) return; f[0] = base + e;
          var o = f.join(' ');
          if (opts.length < 4 && !seen[norm(o)]) { seen[norm(o)] = 1; opts.push(o); }
        });
        q.options = shuffle(opts, rnd);
      }
    } else if (type === 'thi_tro') {
      q.tense = 'perfekt';
      q.answer = (I.aux === 'sein' ? SEIN : HABEN)[i];
      q.accept = [q.answer];
      q.options = [HABEN[i], SEIN[i]];
      q.rest = (I.inf.refl && I.pron ? I.pron[i] + ' ' : '') + I.pii;
    } else if (type === 'thi_praet') {
      q.tense = 'praeteritum'; q.accept = I.praet[i]; q.answer = I.praet[i][0];
    } else if (type === 'thi_perfekt') {
      q.tense = 'perfekt'; q.accept = I.perf[i]; q.answer = I.perf[i][0];
    }
    return q;
  }

  function question(v, interval, last, rnd, forcedStage) {
    var stage = forcedStage || stageOf(interval || 0);
    var types = typesFor(v, stage);
    var pool = types.filter(function (t) { return t !== last; });
    return build(v, pick(pool.length ? pool : types, rnd), stage, rnd);
  }

  // Hỏi lại câu vừa sai: đúng ngôi và đúng thì đó.
  function again(v, q) { return build(v, q.type, q.stage, null, q.person); }

  // Lời nhắc cách gõ. Ví dụ lấy từ động từ khác và đúng thì đang hỏi, để không bao giờ trùng đáp án.
  function eg(v, list) {
    var I = info(v), all = I.praes.concat(I.praet, I.perf).reduce(function (a, l) { return a.concat(l.map(norm)); }, []);
    return list.filter(function (x) { return x[0] !== norm(I.inf.verb) && all.indexOf(norm(x[1])) < 0; })[0][1];
  }
  var EG = {
    praesens: [['an|kommen', 'komme an'], ['auf|raeumen', 'räume auf']], praeteritum: [['an|kommen', 'kam an'], ['auf|raeumen', 'räumte auf']],
    perfekt: [['lernen', 'habe gelernt'], ['kaufen', 'habe gekauft']], tach: [['auf|raeumen', 'habe aufgeräumt'], ['ein|kaufen', 'habe eingekauft']]
  };
  function tips(v, q) {
    if (q.type === 'ngoi_tn' || q.type === 'thi_tro' || q.type === 'dien_cau') return [];
    var I = info(v), out = [];
    if (q.type === 'thi_perfekt') out.push('gõ haben hoặc sein đã chia + Partizip II, vd. "' + eg(v, I.inf.prefix ? EG.tach : EG.perfekt) + '"');
    else if (I.inf.prefix) out.push('động từ tách: gõ cả tiền tố ở cuối, vd. "' + eg(v, EG[q.tense]) + '"');
    if (I.inf.refl) out.push('gõ cả đại từ phản thân (mich, dich…)');
    return out;
  }
  // Đuôi thêm vào dạng gốc Präteritum, đúng như praetForm chia.
  function praetNote(v) {
    var seen = {}, alts = String(v.pt || '').split(/\s+\/\s+/).filter(Boolean).map(function (a) { return tokens(a)[0]; });
    return alts.map(function (b) {
      var end = function (i) { return '+' + praetForm(b, i)[0].slice(b.length); };
      return 'du ' + end(1) + ' · wir/sie ' + end(3) + ' · ihr ' + end(4);
    }).filter(function (x) { if (seen[x]) return false; seen[x] = 1; return true; }).join(' hoặc ');
  }

  // Chấm câu trả lời: {ok, code}
  function check(v, q, given) {
    var ok = q.type === 'thi_tro' ? norm(given) === norm(q.answer) : matches(given, q.accept, q.person);
    if (ok) return { ok: true, code: null };
    if (q.type === 'thi_tro') return { ok: false, code: norm(given) ? 'TRO_DT' : 'KHONG_NHO' };
    if (q.type === 'dien_cau' && q.cloze && q.cloze.pii) return { ok: false, code: norm(given) ? 'PII' : 'KHONG_NHO' };
    return { ok: false, code: classify(v, q.tense, q.person, given) };
  }

  // ---------- Tra cứu: tìm động từ theo nguyên mẫu, dạng chia, nghĩa hoặc câu ví dụ ----------
  // Xếp hạng: trùng nguyên mẫu > nguyên mẫu bắt đầu bằng q > trùng 1 dạng chia > chứa trong nguyên mẫu > nghĩa/ví dụ.
  function noTone(s) { return norm(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd'); }
  function search(list, q, max) {
    var fb = noTone(q); // nghĩa tiếng Việt: gõ không dấu vẫn tìm được
    var f = norm(String(q || '').replace(/\|/g, ''));
    if (f.length < 2) return [];
    var out = [];
    (list || []).forEach(function (v) {
      var inf = norm(String(v.v || '').replace(/\|/g, '').replace(/\(.*?\)/g, ''));
      var bare = inf.replace(/^sich /, '');
      var forms = (v.p || []).concat([v.pt, v.pf]).map(function (x) { return norm(String(x || '').replace(/\|/g, '')); });
      var rank = inf === f || bare === f ? 0
        : inf.indexOf(f) === 0 || bare.indexOf(f) === 0 ? 1
        : forms.some(function (x) { return x === f || x.split(' ').indexOf(f) >= 0; }) ? 2
        : inf.indexOf(f) >= 0 ? 3
        : norm(v.m).indexOf(f) >= 0 || noTone(v.m).indexOf(fb) >= 0 || forms.some(function (x) { return x.indexOf(f) >= 0; }) || norm(v.ex).indexOf(f) >= 0 ? 4 : -1;
      if (rank >= 0) out.push({ v: v, r: rank });
    });
    out.sort(function (a, b) { return a.r - b.r || (a.v.v < b.v.v ? -1 : 1); });
    return out.slice(0, max || 20).map(function (x) { return x.v; });
  }

  var api = { PERSONS: PERSONS, HABEN: HABEN, SEIN: SEIN, GROUPS: GROUPS, TENSES: TENSES, ERRORS: ERRORS, KINDS: KINDS, FAST: FAST,
              norm: norm, fold: fold, parseInf: parseInf, info: info, praetForm: praetForm, regularForm: regularForm,
              irregular: irregular, classify: classify, findCloze: findCloze, stageOf: stageOf, typesFor: typesFor,
              build: build, again: again, tips: tips, praetNote: praetNote, question: question, check: check, shuffle: shuffle, search: search };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.TWVerb = api;
})(this);
