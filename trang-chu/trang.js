(function () {
  'use strict';
  var $ = function (s, r) { return (r || document).querySelector(s); }, $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var it = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* Đầu trang và thanh đăng ký trên điện thoại */
  var dau = $('.dau'), mo = $('#dau-trang'), ket = $('#dang-ky'), thanh = $('#thanh'), cho = false;
  function cuon() {
    cho = false;
    dau.classList.toggle('dac', !mo || scrollY > 24);
    if (thanh) thanh.classList.toggle('hien', mo.getBoundingClientRect().bottom < 80 && ket.getBoundingClientRect().top > innerHeight * 0.8);
  }
  addEventListener('scroll', function () { if (!cho) { cho = true; requestAnimationFrame(cuon); } }, { passive: true }); cuon();

  /* Chọn giao diện */
  var mn = $('.mau-nut'), mb = $('#mau-bang');
  function moMau(on) { mb.hidden = !on; mn.setAttribute('aria-expanded', on); }
  function danhDau() { $$('button', mb).forEach(function (b) { b.setAttribute('aria-pressed', b.dataset.mau === twMau.get()); }); }
  mn.onclick = function () { moMau(mb.hidden); };
  mb.onclick = function (e) { var b = e.target.closest('button'); if (!b) return; twMau.set(b.dataset.mau); danhDau(); moMau(false); mn.focus(); };
  document.addEventListener('click', function (e) { if (!e.target.closest('.mau')) moMau(false); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !mb.hidden) { moMau(false); mn.focus(); } });
  danhDau();

  /* 100 suất: chỉ hiện số thật từ máy chủ. Không hỏi được thì giữ nguyên câu chữ, không đoán số. */
  var API = 'https://efteykiahxaqcckvilvl.supabase.co/rest/v1/rpc/', KHOA = 'sb_publishable_UMTz4dwvjyAgw7tV2H1Z0Q_2q4Pck1F';
  function goi(ten, body) { return fetch(API + ten, { method: 'POST', headers: { apikey: KHOA, 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}) }); }
  function hienSuat(d) {
    if (!d || typeof d.left !== 'number' || !(d.total > 0)) return;
    $$('[data-con]').forEach(function (e) { e.hidden = false; e.textContent = d.left > 0 ? 'Còn ' + d.left + ' suất.' : 'Đã đủ ' + d.total + ' người.'; });
    $$('[data-so]').forEach(function (e) { e.innerHTML = d.left > 0 ? 'Còn <b>' + d.left + '</b> suất' : 'Đã đủ <b>' + d.total + '</b>'; });
    $$('[data-thanh]').forEach(function (e) { e.firstElementChild.style.transform = 'scaleX(' + Math.max(0, Math.min(1, d.left / d.total)) + ')'; });
    if (d.left > 0) return;
    $$('[data-dang-ky]').forEach(function (a) { a.classList.add('het'); a.removeAttribute('href'); a.setAttribute('role', 'link'); a.setAttribute('aria-disabled', 'true'); a.textContent = a.closest('.dau,.thanh') ? 'Đã đủ chỗ' : 'Đợt đầu tiên đã đủ chỗ'; });
    if (thanh) $('p', thanh).textContent = 'Đợt sau: nhận tin ở cuối trang';
    $$('.cho-email').forEach(function (f) { f.hidden = false; $('[aria-controls=' + f.id + ']').setAttribute('aria-expanded', 'true'); });
  }
  goi('signup_slots').then(function (r) { return r.ok ? r.json() : null; }).then(hienSuat).catch(function () {});

  if (!mo) return;

  /* Đom đóm bay từ ngọn đèn sang cây vàng */
  (function () {
    var c = $('canvas', mo), g = c.getContext('2d'), W, H, ds = [], chay = false, truoc = 0;
    if (!g || it) return;
    function do_() { var r = c.getBoundingClientRect(), k = Math.min(devicePixelRatio || 1, 2); W = r.width; H = r.height; c.width = W * k; c.height = H * k; g.setTransform(k, 0, 0, k, 0, 0); }
    function moi(d) { var hep = innerWidth <= 900; d.x0 = hep ? .25 : .339; d.y0 = hep ? .87 : .82; d.x1 = hep ? .8 : .73; d.y1 = hep ? .62 : .5; d.x1 += (Math.random() - .5) * .16; d.y1 += (Math.random() - .5) * .12; d.t = 0; d.v = 1 / (9 + Math.random() * 9); d.a = Math.random() * 6.28; d.r = 1.2 + Math.random() * 1.7; d.c = .06 + Math.random() * .16; return d; }
    for (var i = 0; i < 26; i++) { var d = moi({}); d.t = -Math.random() * 1.1; ds.push(d); }
    function ve(t) {
      if (!chay) return;
      var dt = Math.min(.05, (t - truoc) / 1000); truoc = t; g.clearRect(0, 0, W, H);
      ds.forEach(function (d) {
        d.t += d.v * dt; if (d.t >= 1) moi(d); if (d.t <= 0) return;
        var e = d.t, x = (d.x0 + (d.x1 - d.x0) * e + Math.sin(d.a + e * 9) * .012) * W, y = (d.y0 + (d.y1 - d.y0) * e - Math.sin(e * 3.14) * d.c + Math.cos(d.a + e * 7) * .008) * H, o = Math.min(1, e * 6, (1 - e) * 5);
        g.fillStyle = 'rgba(255,205,105,' + o * .22 + ')'; g.beginPath(); g.arc(x, y, d.r * 4, 0, 7); g.fill();
        g.fillStyle = 'rgba(255,244,205,' + o + ')'; g.beginPath(); g.arc(x, y, d.r, 0, 7); g.fill();
      });
      requestAnimationFrame(ve);
    }
    do_(); addEventListener('resize', do_);
    new IntersectionObserver(function (e) { var v = e[0].isIntersecting; if (v && !chay) { chay = true; truoc = performance.now(); requestAnimationFrame(ve); } else if (!v) chay = false; }).observe(mo);
  })();

  /* Cây Cửu Giới */
  var moc = $$('.moc'), thuTu = $$('#gioi article').map(function (a) { return a.id.slice(5); }), dangO = thuTu[0];
  function ghe(k) {
    dangO = k;
    moc.forEach(function (b) { b.setAttribute('aria-pressed', b.dataset.gioi === k); });
    $$('#gioi article').forEach(function (a) { a.classList.toggle('dang', a.id === 'gioi-' + k); });
  }
  moc.forEach(function (b) { b.onclick = function () { ghe(b.dataset.gioi); }; });
  $$('[data-qua]').forEach(function (b) { b.onclick = function () { ghe(thuTu[(thuTu.indexOf(dangO) + +b.dataset.qua + thuTu.length) % thuTu.length]); }; });

  /* Sơ đồ hành trình: chọn giới, rồi chọn huy hiệu của giới đó */
  (function () {
    var K = $('#hanh-trinh'), DL = JSON.parse($('#gioi-du-lieu').textContent), sd = $('.so-do', K), nay = '1', tr = $('.truyen', K), dau = tr.innerHTML;
    function the(tag, c, chu, lang) { var e = document.createElement(tag); if (c) e.className = c; if (lang) e.lang = lang; e.textContent = chu; tr.appendChild(e); }
    function huy(k) {
      var h = DL[nay].h[k];
      $$('[data-hh]', K).forEach(function (b) { b.setAttribute('aria-pressed', +b.dataset.hh === k); });
      if (nay === '1' && k === 0) { tr.innerHTML = dau; return; }
      tr.textContent = ''; the('h3', '', h[0]); the('p', 'duc', h[1], 'de'); the('p', 'nghia', h[2]);
      the('p', 'khoa', 'Câu chuyện của ' + h[0] + ' chỉ mở ra khi bạn giành được huy hiệu này.');
    }
    function gioi(n) {
      if (n === nay) return; nay = n; var d = DL[n];
      $$('[data-n]', sd).forEach(function (e) { var c = e.getAttribute('data-n') === n; if (e.tagName === 'BUTTON') e.setAttribute('aria-pressed', c); else e.setAttribute('class', (e.getAttribute('class') || '').replace(/ ?chon/, '') + (c ? ' chon' : '')); });
      $('.hanh-ten b', K).textContent = d.ten; $('.hanh-ten span', K).textContent = d.viec + (d.sap ? ', sắp mở ' + d.sap : '');
      $$('[data-hh]', K).forEach(function (b, k) { $('img', b).src = 'tai-san/hanh-trinh/hh/' + n + '-' + (k + 1) + '.webp'; $('span', b).textContent = d.h[k][0]; });
      $('.an-nhan img', K).src = 'tai-san/hanh-trinh/an/' + n + '.webp'; $('.an-nhan span', K).textContent = d.ten; $('.an-nhan b', K).textContent = d.an;
      huy(0);
    }
    sd.addEventListener('click', function (e) { var b = e.target.closest('[data-n]'); if (b) gioi(b.getAttribute('data-n')); });
    $$('[data-hh]', K).forEach(function (b) { b.onclick = function () { huy(+b.dataset.hh); }; });
    new IntersectionObserver(function (e, o) { if (e[0].isIntersecting) { sd.classList.add('ve'); o.disconnect(); } }, { rootMargin: '900px 0px' }).observe(sd);
  })();

  /* Cuộn trang thì hạt giống lớn thành cây vàng. Máy tắt chuyển động: bốn bức tranh xếp dọc. */
  (function () {
    var k = $('#hat-giong'), buc = $$('figure', k), vach = $$('.lon-vach i', k), nay = 0, doi = false;
    if (it) return;
    k.classList.add('cuon');
    function ve() {
      doi = false;
      var r = k.getBoundingClientRect(), n = Math.max(0, Math.min(3, Math.floor(-r.top / (r.height - innerHeight) * 4)));
      if (n === nay) return; nay = n;
      buc.forEach(function (b, x) { b.classList.toggle('hien', x === n); });
      vach.forEach(function (b, x) { b.classList.toggle('hien', x === n); });
    }
    addEventListener('scroll', function () { if (!doi) { doi = true; requestAnimationFrame(ve); } }, { passive: true }); ve();
  })();

  /* Để lại email chờ đợt sau */
  $$('.cho-email').forEach(function (f) {
  var nutMail = $('[aria-controls=' + f.id + ']');
  nutMail.onclick = function () { f.hidden = !f.hidden; nutMail.setAttribute('aria-expanded', !f.hidden); if (!f.hidden) f.email.focus(); };
  f.onsubmit = function (e) {
    e.preventDefault();
    var bao = $('p', f), nut = $('button', f), m = f.email.value.trim();
    function noi(t, c) { bao.textContent = t; bao.className = c; }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(m)) { f.email.focus(); return noi('Email chưa đúng định dạng.', 'loi'); }
    nut.disabled = true;
    goi('join_waitlist', { p_email: m }).then(function (r) {
      if (!r.ok) throw 0;
      noi('Đã lưu. Tageswort sẽ báo cho bạn khi mở đợt tiếp theo.', 'on'); f.email.value = '';
    }).catch(function () { noi('Chưa lưu được email. Bạn thử lại sau, hoặc theo dõi fanpage để nhận tin.', 'loi'); }).then(function () { nut.disabled = false; });
  };
  });
})();
