// Lõi ôn tập: SM-2, so khớp câu trả lời gõ, tìm từ trong câu để đục lỗ. Kiểm thử được bằng Node.
(function (root) {
  'use strict';

  function localDate(offsetDays, from) {
    var d = from ? new Date(from) : new Date();
    d.setDate(d.getDate() + (offsetDays || 0));
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }

  // Chất lượng trả lời: sai = 1, đúng chậm = 4, đúng nhanh = 5, gần đúng (lỗi gõ 1 chữ) = 3.
  function quality(correct, seconds, fastLimit, nearly) {
    if (!correct) return 1;
    if (nearly) return 3;
    return seconds <= fastLimit ? 5 : 4;
  }

  // SM-2: trả về trạng thái mới của từ.
  function sm2(w, q, today) {
    var ease = w.ease || 2.5, reps = w.reps || 0, interval = w.interval_days || 0, lapses = w.lapses || 0;
    if (q < 3) {
      reps = 0; interval = 1; lapses += 1;
      ease = Math.max(1.3, ease - 0.2);
    } else {
      reps += 1;
      interval = reps === 1 ? 1 : reps === 2 ? 6 : Math.max(1, Math.round(interval * ease));
      ease = Math.max(1.3, ease + (0.1 - (5 - q) * (0.08 + (5 - q) * 0.02)));
    }
    return {
      ease: Math.round(ease * 100) / 100, reps: reps, interval_days: interval, lapses: lapses,
      due_date: localDate(interval, today),
      status: interval > 30 ? 'da_thuoc' : 'dang_hoc'
    };
  }

  // Bỏ phần số nhiều, dấu |, khoảng trắng thừa; chữ thường.
  function norm(s) {
    return String(s || '').toLowerCase().split(',')[0].replace(/\|/g, '').replace(/…/g, ' ').replace(/[.!?;:"„“]/g, '')
      .replace(/\s+/g, ' ').trim();
  }
  function umlautFold(s) {
    return s.replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss');
  }
  function lev(a, b) {
    var m = a.length, n = b.length, d = [], i, j;
    for (i = 0; i <= m; i++) d[i] = [i];
    for (j = 0; j <= n; j++) d[0][j] = j;
    for (i = 1; i <= m; i++) for (j = 1; j <= n; j++)
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    return d[m][n];
  }
  var ARTS = ['der', 'die', 'das'];
  function splitArticle(s) {
    var p = norm(s).split(' ');
    if (ARTS.indexOf(p[0]) >= 0) return { art: p[0], rest: p.slice(1).join(' ') };
    return { art: '', rest: p.join(' ') };
  }

  // So câu gõ với đáp án. Trả về {ok, nearly, articleWrong, missingArticle}.
  function checkTyped(answer, target) {
    var a = splitArticle(answer), t = splitArticle(target);
    var restSame = umlautFold(a.rest) === umlautFold(t.rest);
    var restNear = !restSame && lev(umlautFold(a.rest), umlautFold(t.rest)) <= (t.rest.length >= 6 ? 1 : 0);
    var artOk = !t.art || a.art === t.art;
    return {
      ok: (restSame || restNear) && artOk,
      nearly: restNear && artOk,
      articleWrong: !!t.art && !!a.art && a.art !== t.art && (restSame || restNear),
      missingArticle: !!t.art && !a.art && (restSame || restNear)
    };
  }

  // Lấy "gốc" của từ để tìm dạng chia trong câu: bỏ mạo từ, sich, tiền tố tách, đuôi -en/-n/-e.
  function stemOf(word) {
    var s = norm(word).replace(/^(der|die|das)\s+/, '').replace(/^sich\s+/, '');
    var raw = String(word || '').split(',')[0];
    var sep = raw.indexOf('|') >= 0 ? raw.replace(/^(sich\s+)/i, '').split('|') : null;
    if (sep) s = sep[1].toLowerCase().trim();
    s = s.split(' ')[0];
    if (s.length > 4) s = s.replace(/(en|ern|eln|n|e)$/, '');
    return s;
  }

  // Tìm chữ trong câu chứa gốc của từ. Trả về {before, answer, after} hoặc null.
  function findCloze(sentence, word) {
    var stem = stemOf(word);
    if (!sentence || stem.length < 3) return null;
    var re = /[A-Za-zÄÖÜäöüß]+/g, m, best = null;
    while ((m = re.exec(sentence))) {
      var tok = m[0].toLowerCase();
      if (tok.indexOf(stem) === 0 || (stem.length >= 5 && tok.indexOf(stem) >= 0)) {
        if (!best || m[0].length > best.tok.length) best = { tok: m[0], i: m.index };
      }
    }
    if (!best) return null;
    return { before: sentence.slice(0, best.i), answer: best.tok, after: sentence.slice(best.i + best.tok.length) };
  }

  function shuffle(a) {
    a = a.slice();
    for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  }

  var api = { localDate: localDate, quality: quality, sm2: sm2, norm: norm, checkTyped: checkTyped,
              splitArticle: splitArticle, stemOf: stemOf, findCloze: findCloze, shuffle: shuffle, lev: lev };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.TWSrs = api;
})(this);
