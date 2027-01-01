// Lần đầu vào Cửu Giới: đặt tên → chọn avatar → hướng dẫn (tự tay gieo hạt đầu tiên) → Lữ Khách.
// Tự mở khi tài khoản chưa có tên hiển thị. Đang dở mà tải lại trang thì mở tiếp đúng bước (tw_first_<id> trên máy).
// Cũng dùng cho: xem lại từ trang Hướng dẫn ('replay'), chọn con vật trong Cài đặt ('pick'), gieo hạt đầu tiên từ Cửu Giới ('sow').
(function (root) {
  'use strict';
  // ---------- Tên gợi ý (nút xúc sắc): tên|nghĩa. Dài nhất 22 ký tự để còn chỗ thêm số khi trùng ----------
  var NAMES = (
    'Leif Morgenlicht|Người kế thừa, ánh ban mai;Liv Abendrot|Cuộc sống, ráng chiều;Alva Sternenhimmel|Tiên, bầu trời đầy sao;Eira Goldblatt|Lòng nhân từ, lá vàng;' +
    'Sven Waldpfad|Chàng trai trẻ, lối mòn trong rừng;Sten Bergsee|Đá, hồ trên núi;Linn Lindenblatt|Cây đoạn, lá cây đoạn;Dag Sonnenstrahl|Ban ngày, tia nắng;' +
    'Saga Mondschein|Câu chuyện, ánh trăng;Tove Blütenmeer|Tên Bắc Âu cổ, biển hoa;Astrid Morgentau|Vẻ đẹp thần thánh, sương mai;Erik Silbermond|Người cai trị muôn đời, trăng bạc;' +
    'Ingrid Abendlicht|Vẻ đẹp của thần Ing, ánh chiều;Asta Sternenlicht|Tên gọi ngắn của Astrid, ánh sao;Rasmus Sommerregen|Người đáng yêu, mưa mùa hè;Viggo Bergquelle|Chiến binh, suối nguồn trên núi;' +
    'Kari Nordlicht|Cơn gió, ánh cực quang;Tuva Waldwiese|Búi cỏ, đồng cỏ trong rừng;Svea Sonnenaufgang|Thụy Điển, bình minh;Siv Regenbogen|Tình thân, cầu vồng;' +
    'Mutiger Fuchs|Chú cáo dũng cảm;Kluger Rabe|Chú quạ thông minh;Fleißiges Eichhörnchen|Chú sóc chăm chỉ;Weise Eule|Cô cú uyên bác;' +
    'Fröhlicher Hase|Chú thỏ vui vẻ;Sanftes Reh|Chú hoẵng hiền hòa;Neugieriger Igel|Chú nhím tò mò;Tapferer Bär|Chú gấu can đảm;' +
    'Flotter Marder|Chú chồn nhanh nhẹn;Geduldiger Dachs|Chú lửng kiên nhẫn;Wachsamer Luchs|Chú linh miêu cảnh giác;Flinkes Wiesel|Chú chồn nhỏ lanh lợi;' +
    'Kreativer Specht|Chú chim gõ kiến sáng tạo;Friedliche Taube|Cô bồ câu hiền hòa;Singende Amsel|Cô chim hoét đang hót;Bücherwurm|Mọt sách;' +
    'Glückspilz|Người gặp nhiều may mắn;Sonnenschein|Ánh nắng, người mang đến niềm vui;Goldstück|Người đáng quý;Wunderkind|Thần đồng;' +
    'Nachtschwärmer|Người thích thức khuya;Frühaufsteher|Người thích dậy sớm;Naschkatze|Người hảo ngọt;Schleckermäulchen|Người mê đồ ngọt;' +
    'Tausendsassa|Người đa tài;Naturfreund|Người yêu thiên nhiên;Weltenbummler|Người thích chu du thế giới;Albin Silbersee|Trắng sáng, hồ bạc;' +
    'Sigrid Morgenstern|Chiến thắng và vẻ đẹp, sao mai;Einar Tannenwald|Chiến binh độc hành, rừng linh sam;Inga Frühlingswind|Tên gắn với thần Ing, gió xuân;Arvid Wolkenmeer|Cây đại bàng, biển mây;' +
    'Agnar Wintersonne|Chiến binh, nắng đông;Signe Abendstern|Chiến thắng mới, sao hôm;Runa Blumenwiese|Bí mật, đồng cỏ hoa;Birk Waldlichtung|Cây bạch dương, khoảng rừng quang;' +
    'Gunnar Bergwind|Chiến binh, gió núi;Ragnhild Schneeflocke|Lời khuyên và chiến trận, bông tuyết;Halvar Himmelsblau|Người canh giữ núi đá, sắc xanh trời;Alf Sommernacht|Tiên, đêm mùa hè;' +
    'Yrsa Herbstlaub|Có thể là gấu cái, lá mùa thu;Hilda Rosenblüte|Chiến trận, hoa hồng nở;Solveig Meeresbrise|Sức mạnh của ngôi nhà, gió biển;Sune Birkenhain|Người con trai, rặng bạch dương;' +
    'Unn Sternennacht|Tình yêu, đêm đầy sao;Trygve Wasserfall|Người đáng tin cậy, thác nước;Ebbe Frühlingsregen|Tên Bắc Âu cổ, mưa xuân;Neugieriges Frettchen|Chú chồn sương tò mò;' +
    'Munteres Rotkehlchen|Chú chim cổ đỏ hoạt bát;Fleißige Biene|Cô ong chăm chỉ;Sanfter Hirsch|Chú hươu hiền hòa;Fröhliche Meise|Cô chim bạc má vui vẻ;' +
    'Kluger Biber|Chú hải ly thông minh;Verspielter Fischotter|Chú rái cá tinh nghịch;Ruhiger Elch|Chú nai sừng tấm điềm tĩnh;Flinke Waldmaus|Cô chuột rừng nhanh nhẹn;' +
    'Tapferes Wildschwein|Chú lợn rừng can đảm;Freundlicher Waschbär|Chú gấu mèo thân thiện;Neugierige Wildkatze|Cô mèo rừng tò mò;Anmutiger Schwan|Thiên nga duyên dáng;' +
    'Lebhafter Fink|Chú chim sẻ thông hoạt bát;Bunter Schmetterling|Bướm nhiều màu sắc;Leseratte|Người mê đọc sách;Nachteule|Cú đêm, người hay thức khuya;' +
    'Feinschmecker|Người sành ăn;Freigeist|Người có tư tưởng tự do;Frohnatur|Người có tính cách vui vẻ;Optimist|Người lạc quan;' +
    'Alleskönner|Người giỏi nhiều việc;Weltentdecker|Người khám phá thế giới;Honigbienchen|Chú ong mật bé nhỏ').split(';').map(function (x) { return x.split('|'); });
  // ---------- Avatar: 30 con vật 3D của Microsoft (Fluent Emoji, giấy phép MIT) x 8 màu nền ----------
  // Thứ tự khớp với các ô 6 x 5 trong img/cuu-gioi/con-vat.webp. 12 con đầu là 12 con giáp.
  var ANIMALS = ['Tý, chuột', 'Sửu, trâu', 'Dần, hổ', 'Mão, mèo', 'Thìn, rồng', 'Tỵ, rắn', 'Ngọ, ngựa', 'Mùi, dê', 'Thân, khỉ', 'Dậu, gà', 'Tuất, chó', 'Hợi, lợn',
    'Cáo', 'Cú', 'Nhím', 'Gấu', 'Gấu trúc', 'Cánh cụt', 'Thỏ', 'Hamster', 'Koala', 'Sư tử', 'Gấu mèo', 'Ếch', 'Hươu', 'Rái cá', 'Rùa', 'Vịt', 'Kỳ lân', 'Bạch tuộc'];
  var COLORS = [['Xanh rừng', '#2F7D5B'], ['Vàng nắng', '#F2C14E'], ['Cam đào', '#F4A07A'], ['Đỏ dâu', '#C8505A'], ['Tím', '#8C7BD6'], ['Xanh biển', '#3F7FBF'], ['Xanh mây', '#8CC4E8'], ['Xanh đêm', '#2C3E6B']];
  // ---------- Hạt giống đầu tiên: app tự so đáp án, không cần AI. ok[0] là câu mẫu ----------
  var WORDS = [
    { w: 'die Reise, -n', say: 'die Reise', type: 'Nomen', ipa: '[ˈʁaɪ̯zə]', vi: 'chuyến đi', ex: 'Die Reise war schön.', exVi: 'Chuyến đi rất đẹp.', ask: 'Chuyến đi của tôi bắt đầu hôm nay.', hint: [['của tôi', 'mein / meine'], ['bắt đầu', 'beginnt'], ['hôm nay', 'heute']], ok: ['Meine Reise beginnt heute.', 'Heute beginnt meine Reise.', 'Meine Reise fängt heute an.', 'Heute fängt meine Reise an.', 'Meine Reise startet heute.', 'Heute startet meine Reise.'] },
    { w: 'der Weg, -e', say: 'der Weg', type: 'Nomen', ipa: '[veːk]', vi: 'con đường', ex: 'Der Weg ist lang.', exVi: 'Con đường dài.', ask: 'Tôi không biết đường.', hint: [['biết (đường)', 'kenne'], ['không', 'nicht'], ['con đường (Akk.)', 'den Weg']], ok: ['Ich kenne den Weg nicht.', 'Ich weiß den Weg nicht.', 'Den Weg kenne ich nicht.'] },
    { w: 'der Baum, -¨e', say: 'der Baum', type: 'Nomen', ipa: '[baʊ̯m]', vi: 'cái cây', ex: 'Der Baum ist alt.', exVi: 'Cái cây già rồi.', ask: 'Cái cây này rất to.', hint: [['này', 'dieser'], ['rất', 'sehr'], ['to', 'groß']], ok: ['Dieser Baum ist sehr groß.', 'Der Baum ist sehr groß.', 'Der Baum hier ist sehr groß.', 'Dieser Baum hier ist sehr groß.'] }
  ];
  function flat(s) { return String(s).normalize('NFC').replace(/[.,!?"„“”]/g, '').replace(/\s+/g, ' ').trim(); }
  // So câu: bỏ qua viết hoa và dấu câu. caps: đúng câu nhưng viết hoa chưa đúng.
  function judge(w, text) {
    var t = flat(text), hit = w.ok.filter(function (o) { return flat(o).toLowerCase() === t.toLowerCase(); })[0];
    return hit ? { ok: true, caps: flat(hit) !== t, best: hit } : { ok: false, caps: false, best: w.ok[0] };
  }
  // ---------- Tên bị trùng: thêm số ----------
  function clean(n) { return String(n).normalize('NFC').replace(/\s+/g, ' ').trim(); }
  function key(n) { return clean(n).toLowerCase(); }
  function stem(n) { return clean(n).replace(/ \d+$/, ''); }
  // Ba tên còn trống: số nhỏ nhất chưa ai dùng, rồi hai số bất kỳ. used: các tên đã có người dùng.
  function suggest(name, used, rnd) {
    var taken = {}, base = stem(name), out = [], k = 2, n;
    used.forEach(function (u) { taken[key(u)] = 1; });
    function plus(i) { return base.slice(0, 23 - String(i).length).trim() + ' ' + i; }
    function free(x) { return !taken[key(x)] && out.indexOf(x) < 0; }
    while (!free(plus(k))) k += 1;
    out.push(plus(k));
    for (n = 0; out.length < 3; n++) { k = n < 40 ? 10 + Math.floor((rnd || Math.random)() * 90) : k + 1; if (free(plus(k))) out.push(plus(k)); }
    return out;
  }
  var GUIDE = ['map', 'pick', 'write', 'sown', 'seeds', 'ai', 'where'];
  // Mở phần đầu hay không, và mở ở bước nào. st: dấu đã lưu trên máy, name: tên hiển thị trên máy chủ.
  function entry(st, name) {
    if (!name) return 'name';
    if (!st || st.end || !st.at) return '';
    return st.at === 'write' ? 'pick' : st.at === 'gate' ? 'cover' : GUIDE.indexOf(st.at) >= 0 || st.at === 'cover' ? st.at : 'map';
  }
  var api = { NAMES: NAMES, ANIMALS: ANIMALS, COLORS: COLORS, WORDS: WORDS, judge: judge, entry: entry, suggest: suggest, clean: clean };
  if (typeof module !== 'undefined' && module.exports) { module.exports = api; return; }

  var A = root.TWApp, $ = function (id) { return document.getElementById(id); };
  var box = $('first'), S = null, held = false, run = 0, busy = false;
  function esc(s) { return A.esc(s); }
  function ic(n) { return '<svg class="ic" aria-hidden="true"><use href="#i-' + n + '"/></svg>'; }
  function pl(n) { return '<svg class="pl" aria-hidden="true"><use href="#p-' + n + '"/></svg>'; }
  function dice(n) { return Math.floor(Math.random() * n); }
  function uid() { var s = A.session(); return s && s.user.id; }
  function read(id) { try { return JSON.parse(localStorage.getItem('tw_first_' + id) || 'null') || {}; } catch (e) { return {}; } }
  function write(id, o) { try { localStorage.setItem('tw_first_' + id, JSON.stringify(Object.assign(read(id), o))); } catch (e) { /* trình duyệt chặn lưu tạm: bỏ qua */ } }

  function pic(n, c) { return '<span class="fa"' + (c ? ' style="--c:' + c + '"' : '') + '><i style="background-position:' + n % 6 * 20 + '% ' + Math.floor(n / 6) * 25 + '%"></i></span>'; }
  // Hình đang chọn: ảnh riêng vừa chọn, con vật, hoặc ảnh đại diện đang có (av = -1).
  function av() {
    var u = S.photo || (S.av < 0 && root.TWProfile.mine().url);
    return u ? '<span class="fa"><img src="' + esc(u) + '" alt=""></span>' : pic(Math.max(0, S.av), COLORS[S.bg][1]);
  }
  function tiles(a, b) {
    return '<div class="fe-grid">' + ANIMALS.slice(a, b).map(function (x, k) {
      return '<button type="button" class="fe-pick" data-av="' + (a + k) + '" aria-label="' + x + '" aria-pressed="' + (!S.photo && a + k === S.av) + '">' + pic(a + k) + '<span>' + x.split(', ')[0] + '</span></button>';
    }).join('') + '</div>';
  }

  // ---------- Các cách thu thập hạt giống: cùng tên và thứ tự với các nút ở đầu Midgard ----------
  function chips(list, on) { return list.map(function (x, i) { return '<span' + (on.indexOf(i) >= 0 ? ' class="on"' : '') + ' lang="de">' + x + '</span>'; }).join(''); }
  var ARROW = '<i aria-hidden="true">' + ic('arrow-down') + '</i>';
  var WAYS = [
    { name: 'Gõ từ', icon: 'keyboard', tone: 'b', how: 'Gõ mỗi từ một dòng, tiếng Đức hay tiếng Việt đều được.', eg: '<span lang="de">Antrag</span><span lang="de">anrufen</span><span>cái cửa sổ</span>' },
    { name: 'Chụp chữ', icon: 'scan-text', tone: 'o', how: 'Chụp thực đơn, biển báo hoặc trang sách. App đọc chữ, bạn chạm vào từ muốn học.', eg: chips(['Suppe', 'mit', 'Brot', 'und', 'Käse'], [0, 2]) },
    { name: 'Chụp đồ vật', icon: 'camera', tone: 'o', how: 'Chụp một món đồ quanh bạn rồi gõ tên tiếng Việt. AI cho bạn từ tiếng Đức.', eg: '<span>cái đèn</span>' + ARROW + '<span class="on" lang="de">die Lampe, -n</span>' },
    { name: 'Tra cứu', icon: 'search', tone: 'g', how: 'Tra một từ bạn vừa gặp. Từ chưa có trong kho thì bấm thêm là xong.', eg: '<span lang="de">Quittung</span>' + ARROW + '<span class="on">Thêm vào danh sách chuẩn bị</span>' },
    { name: 'Động từ', icon: 'zap', tone: 'p', how: 'Có sẵn 461 động từ với cách chia. Mở một động từ rồi đưa vào Kho từ.', eg: '<span lang="de">sprechen</span>' + ARROW + '<span class="on">Đưa vào Kho từ</span>' },
    { name: 'Kho Tageswort', icon: 'book-a', tone: 'b', how: 'Từ có sẵn theo từng bậc. Chưa biết học từ gì thì chọn ở đây.', eg: chips(['A1', 'A2', 'B1'], [0]) }
  ];

  // ---------- Các màn ----------
  var FOUR = [[1, 'Midgard', 'Từ vựng: gieo từ mới, chăm cho từ lớn'], [2, 'Svartalfheim', 'Ngữ pháp: lộ trình 14 ngày, A1 đến B1'], [3, 'Jötunheim', 'Động từ: chia và ôn 461 động từ'], [4, 'Hel', 'Sổ lỗi: sửa đúng lỗi bạn hay mắc']];
  var SHORT = { 5: 'Đọc', 6: 'Nghe', 7: 'Viết', 8: 'Nói', 9: 'Luyện thi' };
  function rimg(n) { return '<img src="img/cuu-gioi/gioi-' + n + '-144.webp" width="50" height="50" alt="">'; }
  function bar() {
    if (S.mode === 'sow') return '<div class="fe-top"><button type="button" data-fe="leave">Để sau</button></div>';
    var i = GUIDE.indexOf(S.at);
    return '<div class="fe-top"><div class="fe-bar" role="img" aria-label="Bước ' + (i + 1) + ' trên ' + GUIDE.length + '">' + GUIDE.map(function (x, k) { return '<i class="' + (k <= i ? 'on' : '') + '"></i>'; }).join('') + '</div><button type="button" data-go="cover">Bỏ qua</button></div>';
  }
  function out() { return S.mode === 'replay' ? '<div class="fe-top fe-over"><button type="button" data-fe="leave">Đóng</button></div>' : ''; }
  function page(body, foot) { return '<div class="fe-body">' + body + '</div>' + (foot ? '<div class="fe-foot"><div id="fe-msg" class="msg" role="status"></div>' + foot + '</div>' : ''); }
  function btn(attr, text, icon) { return '<button type="button" class="btn" ' + attr + '>' + (icon ? ic(icon) : '') + text + '</button>'; }
  function rows(list) { return '<div class="card fe-rl">' + list.map(function (x) { return '<div>' + x[0] + '<span><b>' + x[1] + '</b><small>' + x[2] + '</small></span></div>'; }).join('') + '</div>'; }
  function tile(n) { return '<span class="tile">' + ic(n) + '</span>'; }

  var V = {
    wait: function () { return '<div class="fe-wait"><span class="logo-h" role="img" aria-label="Tageswort"></span></div>'; },
    name: function () {
      return out() + '<div class="fe-hero"></div>' + page('<h1 tabindex="-1">Bạn muốn được gọi là…?</h1><p class="muted">Đây là tên gọi của bạn trên hành trình chinh phục cửu giới.</p>' +
        '<label class="fe-lab" for="fe-nm">Tên nhân vật</label><div class="fe-nm"><input id="fe-nm" maxlength="24" autocomplete="off" autocapitalize="words" spellcheck="false" placeholder="Tự đặt tên của bạn" value="' + esc(S.name) + '">' +
        '<button type="button" data-fe="roll" aria-label="Tên ngẫu nhiên" title="Tên ngẫu nhiên">' + ic('dices') + '</button></div><p class="fe-mean" id="fe-mean" aria-live="polite">' + esc(S.mean) + '</p><div class="fe-sug" id="fe-sug"></div>' +
        '<p class="muted">Bạn hoàn toàn có thể đổi tên bất cứ lúc nào trong phần Cài đặt.</p>', btn('data-fe="name"', 'Tiếp tục'));
    },
    avatar: function () {
      var pick = S.mode === 'pick';
      return page('<div class="fe-pre"><div id="fe-big">' + av() + '</div><div><h1 tabindex="-1">' + esc(S.name) + '</h1><button type="button" class="fe-mini" data-fe="dice">' + ic('dices') + 'Ngẫu nhiên</button></div>' +
        '<div class="fe-sw" role="group" aria-label="Màu nền">' + COLORS.map(function (c, i) { return '<button type="button" data-bg="' + i + '" aria-label="' + c[0] + '" aria-pressed="' + (i === S.bg) + '" style="--c:' + c[1] + '"></button>'; }).join('') + '</div></div>' +
        '<div id="fe-tiles" style="--c:' + COLORS[S.bg][1] + '"><p class="fe-lab">12 con giáp</p>' + tiles(0, 12) + '<p class="fe-lab fe-gap">Bạn đường khác</p>' + tiles(12, 30) + '</div>' +
        '<label class="fe-own">' + ic('image') + 'Dùng ảnh của bạn<input type="file" id="fe-ph" accept="image/*" aria-label="Dùng ảnh của bạn"></label>' +
        '<p class="muted small fe-c">Người học khác sẽ thấy tên và hình này ở bảng xếp hạng và Valkyrie.</p>',
        btn('data-fe="avatar"', pick ? 'Lưu hình này' : 'Bước vào Cửu Giới') + (pick ? '<button type="button" class="fe-link" data-fe="leave">Huỷ</button>' : '<button type="button" class="fe-link" data-go="name">Đổi tên</button>'));
    },
    map: function () {
      var O = root.TWOpen;
      return bar() + page('<h1 tabindex="-1">Chín giới, mỗi giới là một phần học</h1><p class="muted">Bốn giới nền tảng đang mở. Bắt đầu từ Midgard nhé.</p>' +
        '<div class="card fe-rl">' + FOUR.map(function (r, i) {
          var t = rimg(r[0]) + '<span><b>' + r[1] + '</b><small>' + r[2] + '</small></span>';
          return i ? '<div>' + t + '</div>' : '<button type="button" class="fe-first" data-go="pick">' + t + ic('chevron-right') + '</button>';
        }).join('') + '</div><p class="fe-lab fe-gap">Năm giới tiếp theo</p><div class="fe-lock-g">' + O.PLAN.map(function (p) {
          var on = O.pub(p.n);
          return '<span class="' + (on ? 'on' : '') + '">' + rimg(p.n) + '<b>' + SHORT[p.n] + '</b>' + (on ? 'Đang mở' : O.label(p.n)) + '</span>';
        }).join('') + '</div>', btn('data-go="pick"', 'Vào Midgard'));
    },
    pick: function () {
      return bar() + page('<h1 tabindex="-1">Mỗi từ là một hạt giống</h1><p class="muted">Muốn gieo một hạt, bạn đặt một câu với từ đó. Chọn hạt đầu tiên của bạn:</p>' +
        WORDS.map(function (w, i) { return '<button type="button" class="card fe-seed" data-first-word="' + i + '">' + pl('seed') + '<span><b lang="de">' + w.w + '</b><span class="muted">' + w.vi + '</span></span></button>'; }).join(''));
    },
    write: function () {
      var w = WORDS[S.word];
      return bar() + page('<div class="fe-word"><div><b lang="de">' + w.w + '</b><span class="muted">' + w.vi + '</span><p class="small"><span lang="de">' + w.ex + '</span> <span class="muted">' + w.exVi + '</span></p></div><button type="button" class="icon-round" data-fe="say" aria-label="Nghe phát âm">' + ic('volume-2') + '</button></div>' +
        '<p class="fe-k">Nói câu này bằng tiếng Đức</p><h1 class="fe-ask" tabindex="-1">' + w.ask + '</h1><ul class="fe-hints">' + w.hint.map(function (h) { return '<li>' + h[0] + ' = <b lang="de">' + h[1] + '</b></li>'; }).join('') + '</ul>' +
        '<input id="fe-sen" lang="de" autocomplete="off" autocapitalize="sentences" autocorrect="off" spellcheck="false" aria-label="Câu của bạn" placeholder="Câu của bạn" value="' + esc(S.text) + '"><div id="fe-res" aria-live="polite"></div>',
        btn('data-fe="check" id="fe-chk"' + (flat(S.text) ? '' : ' disabled'), 'Kiểm tra câu'));
    },
    sown: function () {
      return bar() + page('<div class="fe-c"><div class="fe-halo">' + pl('sown') + '</div><h1 tabindex="-1">Hạt đầu tiên đã nằm trong vườn</h1><p class="muted">Bạn vừa làm xong việc quan trọng nhất ở Tageswort: học một từ và dùng ngay trong câu của mình.</p>' +
        '<div class="card"><b>Chăm cây là ôn lại từ</b><div class="fe-st">' + [['sown', 'Hạt'], ['sprout', 'Mầm'], ['flower', 'Hoa'], ['ripe', 'Quả chín']].map(function (x, i) { return '<span class="' + (i ? '' : 'on') + '">' + pl(x[0]) + x[1] + '</span>'; }).join('') +
        '</div><p class="muted small">Mai quay lại, app sẽ hỏi bạn từ này. Trả lời sai cũng không mất cây.</p></div></div>', S.mode === 'sow' ? btn('data-fe="leave"', 'Về Cửu Giới') : btn('data-go="seeds"', 'Tiếp tục'));
    },
    seeds: function () {
      var w = WAYS[S.way];
      return bar() + page('<h1 tabindex="-1">Thu thập hạt giống</h1><p class="muted">Có nhiều cách lấy từ mới. Chạm vào từng cách để xem thử:</p><div class="mg-fs fe-ways" role="group" aria-label="Các cách thu thập">' + WAYS.map(function (x, i) {
        return '<button type="button" class="mg-f" data-seed="' + i + '" aria-pressed="' + (i === S.way) + '"><span class="tile hc-' + x.tone + '">' + ic(x.icon) + '</span><b>' + x.name + '</b></button>';
      }).join('') + '</div><div class="card fe-way" aria-live="polite"><h2>' + w.name + '</h2><p>' + w.how + '</p><div class="fe-eg">' + w.eg + '</div></div>' +
        '<p class="muted small fe-c">Các nút này nằm ngay đầu Midgard.</p>', btn('data-go="ai"', 'Tiếp tục'));
    },
    ai: function () {
      return bar() + page('<h1 tabindex="-1">Nhờ AI tra từ giúp bạn</h1><p class="muted">Tageswort soạn sẵn câu hỏi, Gemini hoặc ChatGPT trả lời. Bạn chỉ copy và dán. Làm thử với hai từ nhé:</p>' + sim(), S.sim > 2 ? btn('data-go="where"', 'Tôi hiểu rồi') : '');
    },
    where: function () {
      return bar() + page('<h1 tabindex="-1">Mỗi ngày chỉ cần hai việc</h1>' + rows([[pl('sown'), 'Gieo hạt', 'Đặt câu với vài từ mới'], [pl('sprout'), 'Chăm cây', 'Ôn lại những từ đã gieo']]) + '<p class="fe-lab fe-gap">Khi cần, bạn tìm ở đây</p>' +
        rows([[tile('circle-help'), 'Hướng dẫn', 'Cách dùng từng phần, xem lại bất cứ lúc nào'], [tile('users'), 'Valkyrie', 'Hỏi bài và trò chuyện với người học khác'], [tile('chart-column'), 'Hồ sơ năng lực', 'Bạn vững gì, nên luyện gì trước'], [tile('trophy'), 'Walhalla', 'Bảng những người đi xa nhất']]),
        btn('data-go="cover"', 'Xong phần hướng dẫn'));
    },
    cover: function () { return '<button type="button" class="fe-cover-b" data-go="gate"><span class="fe-ct">' + esc(S.name) + ', cánh cổng chín giới đang mở ra…</span><small>Chạm để bước tới</small></button>'; },
    // Lời kể lấy từ js/journey.js, giống màn mở khóa mức Lữ Khách.
    gate: function () {
      var J = root.TWJourney, t = J.start(1);
      return page('<img class="fe-medal" src="' + J.rankSrc(1, 384) + '" width="176" height="176" alt=""><p class="fe-k">Mức 1 trên 7</p><h1 tabindex="-1">' + esc(J.title(1)) + '</h1><p>' + esc(t[0]) + '</p><div class="fe-who">' + av() + '<span>' + esc(S.name) + '</span></div><p class="fe-q">' + esc(t[1]) + '</p>', btn('data-fe="end"', 'Lên đường'));
    }
  };
  // Tập với AI: ba khung đánh số, cùng thứ tự và cùng tên nút với màn Chuẩn bị hạt giống (#prep-view).
  function sim() {
    function step(n, title, state, body) {
      return '<div class="step fe-step ' + state + '"' + (state === 'on' ? ' aria-current="step"' : '') + '><div class="step-h"><span class="num">' + n + '</span>' + title + (state === 'ok' ? ic('check') : '') + '</div>' + (body ? '<div class="fe-si">' + body + '</div>' : '') + '</div>';
    }
    var k = S.sim, two, three = '';
    if (k === 0) two = '<p>Prompt là lời nhắn soạn sẵn, nhờ AI tra hai từ ở trên. Bạn không phải tự viết gì.</p>' + btn('data-fe="sim"', 'Copy Prompt 1', 'clipboard-copy');
    if (k === 1) two = '<p>Mở Gemini hoặc ChatGPT, dán vào ô chat rồi gửi. AI sẽ trả lời như thế này:</p><div class="fe-ai"><small>' + ic('message-circle') + 'Gemini, ChatGPT…</small><span class="fe-bub">Prompt 1 bạn vừa dán</span><div class="fe-code" lang="de">WORT: der Bahnhof, -¨e<br>BEDEUTUNG: nhà ga<br>WORT: die Fahrkarte, -n<br>BEDEUTUNG: vé tàu xe …</div></div>' + btn('data-fe="sim"', 'Copy câu trả lời', 'clipboard-copy');
    if (k === 2) three = '<p>Quay lại Tageswort rồi bấm nút này. App tự đọc câu trả lời.</p>' + btn('data-fe="sim"', 'Dán kết quả', 'clipboard-paste');
    if (k > 2) three = '<p><b>Xong! Hai hạt mới đã sẵn sàng để gieo.</b></p>' + [['der Bahnhof, -¨e', 'nhà ga'], ['die Fahrkarte, -n', 'vé tàu xe']].map(function (x) { return '<div class="fe-w">' + pl('seed') + '<span><b lang="de">' + x[0] + '</b><small class="muted">' + x[1] + '</small></span></div>'; }).join('') + '<p class="muted small">Đây chỉ là tập thử, hai từ này chưa vào vườn của bạn.</p>';
    return step(1, 'Từ đang chuẩn bị <span class="count">2 từ</span>', 'ok', '<div class="fe-eg" lang="de"><span>Bahnhof</span><span>Fahrkarte</span></div>') +
      step(2, 'Copy prompt, dán vào AI', k < 2 ? 'on' : 'ok', two) +
      step(3, 'Dán câu trả lời của AI', k < 2 ? 'off' : k > 2 ? 'ok' : 'on', three);
  }

  // ---------- Mở, đóng, chuyển bước ----------
  function lift(on) {
    held = on; box.hidden = !on;
    $('main').inert = on; $('tabbar').inert = on;
    document.documentElement.classList.toggle('fe-lock', on);
  }
  function show(at, same) {
    if (at === 'ai' && !same) S.sim = 0;
    S.at = at;
    if (S.mode === 'new' && at !== 'wait' && at !== 'name' && at !== 'avatar') write(S.uid, { at: at, word: S.word, sown: S.sown });
    box.className = 'fe at-' + at;
    box.innerHTML = '<div class="fe-in">' + V[at]() + '</div>';
    if (!same) { box.scrollTop = 0; var h = box.querySelector('h1'); if (h) h.focus({ preventScroll: true }); }
  }
  function fresh(mode) {
    var m = root.TWProfile.mine();
    return { uid: uid(), mode: mode, name: m.name || '', mean: '', av: m.path && mode !== 'pick' ? -1 : dice(ANIMALS.length), bg: dice(COLORS.length), photo: '', blob: null, word: 0, text: '', sown: false, way: 0, sim: 0 };
  }
  function open(mode) {
    if (held || !uid()) return;
    S = fresh(mode); lift(true);
    show(mode === 'pick' ? 'avatar' : mode === 'sow' ? 'pick' : 'name');
  }
  function close() { run += 1; if (!held) return; if (S && S.photo) URL.revokeObjectURL(S.photo); S = null; busy = false; box.innerHTML = ''; lift(false); }
  // Gọi khi vừa đăng nhập. Chưa biết tài khoản đã có tên chưa thì che màn hình bằng logo, tối đa 5 giây.
  async function check() {
    close();
    var id = uid(), my = run, st = read(id), at = '';
    if (st.end) { paintNext(); return; }
    S = { mode: 'wait' }; lift(true); show('wait');
    var late = setTimeout(function () { if (my === run) { close(); root.TWJourney.unlock(); } }, 5000);
    try {
      var r = await A.db().from('profiles').select('nickname').eq('user_id', id).maybeSingle();
      if (r.error) throw r.error;
      at = entry(st, r.data && r.data.nickname);
      if (at) await root.TWProfile.loadMine();
      else write(id, { end: 1 });
    } catch (e) { at = ''; /* mất mạng: vào app như thường, lần sau hỏi lại */ }
    clearTimeout(late);
    if (my !== run || id !== uid()) return;
    if (!at) { close(); paintNext(); root.TWJourney.unlock(); return; }
    S = fresh('new'); S.word = WORDS[st.word] ? st.word : 0; S.sown = !!st.sown;
    show(restore() && at === 'name' ? 'avatar' : at);
  }
  function leave() {
    var mode = S.mode, sown = S.sown, word = S.word;
    if (mode === 'sow' && sown) write(uid(), { sown: true, word: word });
    close(); paintNext();
    if (mode === 'sow' && sown) A.home();
    root.TWJourney.unlock();
  }
  function end() {
    var mode = S.mode, id = S.uid, o = { end: 1 };
    if (mode === 'new') { o.next = 1; o.sown = S.sown; o.word = S.word; }
    write(id, o);
    root.TWJourney.met('m-1');
    close(); paintNext();
    if (mode === 'new' || o.sown) A.home();
  }
  // Ô "Hôm nay làm gì?" ở Cửu Giới cho người vừa xong phần đầu; bấm vào hoặc đã có từ thứ hai thì thôi hiện.
  function paintNext() {
    var id = uid(), st = id ? read(id) : {}, el = $('fe-next');
    el.hidden = !st.next;
    if (!st.next) return;
    var n = esc(root.TWProfile.mine().name || 'bạn'), w = WORDS[st.word] || WORDS[0];
    el.innerHTML = '<h2>Hôm nay làm gì?</h2><div class="mg-first">' + pl(st.sown ? 'sown' : 'seed') + '<p>' + (st.sown ? 'Hạt <b lang="de">' + w.say + '</b> đã nằm trong vườn của ' + n + '. Thêm vài từ bạn vừa gặp nhé.' : 'Vườn của ' + n + ' còn trống. Gieo hạt đầu tiên nhé.') + '</p></div>' +
      '<button type="button" class="btn" id="fe-next-go">' + (st.sown ? 'Chuẩn bị hạt giống' : 'Gieo hạt đầu tiên') + '</button>';
    $('fe-next-go').onclick = function () {
      if (!st.sown) return open('sow');
      write(id, { next: 0 }); paintNext(); A.openRealm(1); A.openPrep();
    };
  }
  function count(n) { var id = uid(); if (id && n > 1 && read(id).next) { write(id, { next: 0 }); paintNext(); } }

  // ---------- Lưu ----------
  function say(t) { var m = $('fe-msg'); if (m) { m.textContent = t || ''; m.className = 'msg' + (t ? ' err' : ''); } }
  // Chạy một việc lưu: khoá nút, lỗi thì báo ngay trên màn và ở lại bước này.
  async function task(b, fn, then) {
    if (busy) return;
    var my = run; busy = true; b.disabled = true; say('');
    try { await fn(); if (my === run) { busy = false; then(); } } catch (e) { if (my === run && !(await again())) { b.disabled = false; say(A.err(e)); } }
    if (my === run) busy = false;
  }
  // Lưu không được vì phiên đăng nhập đã mất: về màn đăng nhập, giữ tên và hình đang chọn để đăng nhập xong là làm tiếp.
  var kept = null;
  async function again() {
    var mine = { uid: S.uid, name: S.name, av: S.av, bg: S.bg, blob: S.blob }, pickHere = S.mode === 'new' && S.at === 'avatar';
    try {
      if (!(await root.twSignInAgain(A.session().user, 'Phiên đăng nhập trên máy này đã mất. Bạn đăng nhập lại nhé' + (pickHere ? ', tên và hình bạn vừa chọn vẫn còn.' : '.')))) return false;
    } catch (e) { return false; }
    if (pickHere) kept = mine;
    return true;
  }
  function restore() {
    var k = kept; kept = null;
    if (!k || k.uid !== S.uid) return false;
    S.name = k.name; S.av = k.av; S.bg = k.bg; S.blob = k.blob;
    if (k.blob) S.photo = URL.createObjectURL(k.blob);
    return true;
  }
  function sheet() { return new Promise(function (ok, no) { var i = new Image(); i.onload = function () { ok(i); }; i.onerror = function () { no(new Error('Chưa tải được hình. Bạn thử lại nhé.')); }; i.src = 'img/cuu-gioi/con-vat.webp'; }); }
  // Vẽ con vật lên màu nền thành một ảnh 320 x 320, lưu như ảnh đại diện thường.
  async function draw(n, bg) {
    var img = await sheet(), N = 320, c = document.createElement('canvas'), g, x; c.width = c.height = N; x = c.getContext('2d');
    x.fillStyle = COLORS[bg][1]; x.fillRect(0, 0, N, N);
    g = x.createRadialGradient(N / 2, N * .28, 0, N / 2, N * .28, N * .62); g.addColorStop(0, 'rgba(255,255,255,.26)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g; x.fillRect(0, 0, N, N);
    x.drawImage(img, n % 6 * 256, Math.floor(n / 6) * 256, 256, 256, 0, 0, N, N);
    return new Promise(function (ok, no) { c.toBlob(function (b) { b ? ok(b) : no(new Error('Chưa tạo được hình.')); }, 'image/jpeg', .9); });
  }
  async function saveMe() {
    if (S.mode !== 'pick') {
      if (await clash(S.name)) throw new Error('Tên này vừa có người chọn. Bạn bấm Đổi tên để chọn tên khác nhé.');
      await root.TWProfile.saveName(S.name);
    }
    if (S.photo) await root.TWProfile.saveAvatar(S.blob);
    else if (S.av >= 0) await root.TWProfile.saveAvatar(await draw(S.av, S.bg));
  }
  // Hạt đầu tiên là từ thật trong vườn: từ, câu đã đúng, hẹn ôn từ ngày mai (như nút Ghi nhận ở js/learn.js).
  // Vào túi hạt giống trước rồi mới gieo, nên đứt mạng giữa chừng thì bấm lại là làm tiếp, không tạo từ trùng.
  async function sow() {
    var db = A.db(), w = WORDS[S.word], best = judge(w, S.text).best, r = await db.from('words').select('id, status').eq('word', w.w).limit(1);
    if (r.error) throw r.error;
    var old = r.data[0];
    if (old && old.status !== 'moi') return; // đã gieo từ trước
    if (!old) {
      r = await db.from('words').insert({ word_type: w.type, word: w.w, ipa: w.ipa, meaning: w.vi, example: w.ex, example_vi: w.exVi,
        suggest_vi: root.TWPrompts.packSuggest(w.ask, w.hint.map(function (h) { return h[0] + ' = ' + h[1]; }).join('; ')) || null }).select('id').single();
      if (r.error) throw r.error;
      old = r.data;
    }
    r = await db.from('sentences').insert({ word_id: old.id, context: 'nap', sentence: best, result: 'dung', error_codes: [] });
    if (r.error) throw r.error;
    r = await db.from('words').update({ status: 'dang_hoc', due_date: root.TWSrs.localDate(1) }).eq('id', old.id);
    if (r.error) throw r.error;
  }

  // Hỏi máy chủ tên này đã có ai dùng chưa. Còn trống: null, đã có người dùng: ba tên gợi ý.
  async function clash(name) {
    var r = await A.db().from('profiles').select('user_id, nickname').ilike('nickname', stem(name).slice(0, 20).replace(/[\\%_]/g, '\\$&') + '%').limit(1000);
    if (r.error) throw r.error;
    var used = r.data.filter(function (x) { return x.user_id !== uid(); }).map(function (x) { return x.nickname; });
    return used.some(function (u) { return key(u) === key(name); }) ? suggest(name, used) : null;
  }
  function sugHtml(list) { return list.map(function (n) { return '<button type="button" data-use="' + esc(n) + '">' + esc(n) + '</button>'; }).join(''); }

  // ---------- Thao tác ----------
  function paintAv() {
    $('fe-big').innerHTML = av(); $('fe-tiles').style.setProperty('--c', COLORS[S.bg][1]);
    box.querySelectorAll('[data-av]').forEach(function (x) { x.setAttribute('aria-pressed', !S.photo && +x.getAttribute('data-av') === S.av); });
    box.querySelectorAll('[data-bg]').forEach(function (x) { x.setAttribute('aria-pressed', !S.photo && +x.getAttribute('data-bg') === S.bg); });
  }
  function drop() { if (S.photo) URL.revokeObjectURL(S.photo); S.photo = ''; S.blob = null; }
  function mean(t, bad) { $('fe-sug').innerHTML = ''; S.mean = bad ? '' : t; $('fe-mean').textContent = t; $('fe-mean').className = 'fe-mean' + (bad ? ' bad' : ''); }
  function foot(html) { box.querySelector('.fe-foot').innerHTML = '<div id="fe-msg" class="msg" role="status"></div>' + html; }
  function typed() { S.text = $('fe-sen').value; $('fe-res').innerHTML = ''; foot(btn('data-fe="check" id="fe-chk"' + (flat(S.text) ? '' : ' disabled'), 'Kiểm tra câu')); }
  function check1() {
    var r = judge(WORDS[S.word], S.text);
    $('fe-res').innerHTML = r.ok
      ? '<div class="fe-r"><b>Đúng rồi!</b>' + (r.caps ? '<b class="fe-de" lang="de">' + r.best + '</b><p class="small">Nhớ viết hoa đầu câu và viết hoa danh từ.</p>' : '<p class="small">Bạn vừa nói được một câu tiếng Đức có nghĩa thật.</p>') + '</div>'
      : '<div class="fe-r no"><b>Một cách nói đúng là:</b><b class="fe-de" lang="de">' + r.best + '</b><p class="small">Câu của bạn khác câu này, sửa lại rồi gieo nhé.</p></div>';
    foot(r.ok ? btn('data-fe="sow"', 'Gieo hạt này') : btn('data-fe="fix"', 'Sửa theo câu này'));
    root.TWUi.haptic(r.ok ? 'ok' : 'bad');
    $('fe-res').scrollIntoView({ block: 'center' });
  }
  var DO = {
    leave: leave, end: end, check: check1,
    say: function () { root.twSpeak(WORDS[S.word].say); },
    sim: function () { S.sim += 1; show('ai', true); var e = box.querySelectorAll('.fe-step')[S.sim < 2 ? 1 : 2]; e.scrollIntoView({ block: 'nearest' }); var b = box.querySelector(S.sim > 2 ? '.fe-foot .btn' : '.fe-si .btn'); if (b) b.focus({ preventScroll: true }); },
    fix: function () { S.text = $('fe-sen').value = WORDS[S.word].ok[0]; check1(); },
    roll: function (b) {
      var n; do n = NAMES[dice(NAMES.length)]; while (n[0] === S.name);
      S.name = $('fe-nm').value = n[0]; mean(n[1]);
      // Tên vừa đổ ra đã có người dùng: tự thêm số. Không hỏi được máy chủ thì để nút Tiếp tục hỏi lại.
      var my = run;
      clash(n[0]).then(function (s) { if (s && my === run && S && S.at === 'name' && S.name === n[0]) S.name = $('fe-nm').value = s[0]; }).catch(function () {});
      b.classList.remove('spin'); void b.offsetWidth; b.classList.add('spin');
    },
    dice: function () { var n; do n = dice(ANIMALS.length); while (n === S.av); drop(); S.av = n; S.bg = (S.bg + 1 + dice(COLORS.length - 1)) % COLORS.length; paintAv(); },
    name: function (b) {
      var n = clean($('fe-nm').value), s;
      if (n.length < 2 || n.length > 24) { mean('Tên cần từ 2 đến 24 ký tự. Bạn cũng có thể bấm xúc sắc.', true); return $('fe-nm').focus(); }
      task(b, async function () { s = await clash(n); }, function () {
        S.name = $('fe-nm').value = n;
        if (!s) return show('avatar');
        b.disabled = false; mean('Tên ' + n + ' đã có người dùng. Bạn chọn một tên còn trống nhé:'); S.mean = '';
        $('fe-sug').innerHTML = sugHtml(s); $('fe-sug').scrollIntoView({ block: 'nearest' });
      });
    },
    avatar: function (b) { task(b, saveMe, function () { if (S.mode !== 'pick') return show('map'); close(); root.TWUi.toast('Đã đổi ảnh đại diện'); }); },
    sow: function (b) { task(b, sow, function () { S.sown = true; show('sown'); }); }
  };
  box.addEventListener('click', function (e) {
    e.stopPropagation(); // các màn bên dưới cũng nghe cú bấm trên cả trang (js/bank.js mở từ khi gặp data-word), không để lọt xuống
    var b = e.target.closest('button'); if (!b || b.disabled || !S || busy) return;
    var g = function (k) { return b.getAttribute('data-' + k); };
    if (g('go')) return show(g('go'));
    if (g('av')) { drop(); S.av = +g('av'); return paintAv(); }
    if (g('bg')) { drop(); S.bg = +g('bg'); if (S.av < 0) S.av = dice(ANIMALS.length); return paintAv(); }
    if (g('seed')) { S.way = +g('seed'); show('seeds', true); return box.querySelector('[data-seed="' + S.way + '"]').focus({ preventScroll: true }); }
    if (g('first-word')) { S.word = +g('first-word'); S.text = ''; return show('write'); }
    if (g('use')) { S.name = $('fe-nm').value = g('use'); return mean('Tên này còn trống.'); }
    if (g('fe')) DO[g('fe')](b);
  });
  box.addEventListener('input', function (e) {
    if (e.target.id === 'fe-nm') { S.name = clean(e.target.value); mean(''); }
    if (e.target.id === 'fe-sen') typed();
  });
  box.addEventListener('keydown', function (e) {
    if (e.key !== 'Enter' || (e.target.id !== 'fe-nm' && e.target.id !== 'fe-sen')) return;
    e.preventDefault(); var b = box.querySelector('.fe-foot .btn'); if (b) b.click();
  });
  box.addEventListener('change', async function (e) {
    var f = e.target.id === 'fe-ph' && e.target.files[0]; if (!f) return;
    e.target.value = ''; var my = run;
    try { var b = await root.TWProfile.crop(f); if (my !== run || !S || S.at !== 'avatar') return; drop(); S.blob = b; S.photo = URL.createObjectURL(b); say(''); paintAv(); } catch (x) { if (my === run) say(x.message); }
  });
  $('guide-again').onclick = function () { open('replay'); };
  $('pf-animal').onclick = function () { open('pick'); };

  root.TWFirst = { clash: clash, sugHtml: sugHtml, clean: clean, check: check, close: close, count: count, paintNext: paintNext, isOpen: function () { return held; } };
})(typeof window !== 'undefined' ? window : globalThis);
