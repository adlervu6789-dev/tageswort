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
    $$('[data-thanh]').forEach(function (e) { e.hidden = false; e.firstElementChild.style.transform = 'scaleX(' + Math.max(0, Math.min(1, d.left / d.total)) + ')'; });
    if (d.left > 0) return;
    $$('[data-dang-ky]').forEach(function (a) { a.classList.add('het'); a.removeAttribute('href'); a.setAttribute('role', 'link'); a.setAttribute('aria-disabled', 'true'); a.textContent = a.closest('.dau,.thanh') ? 'Đã đủ chỗ' : 'Đợt đầu tiên đã đủ chỗ'; });
    if (thanh) $('p', thanh).textContent = 'Đợt sau: nhận tin ở cuối trang';
    var f = $('#form-email'); if (f) { f.hidden = false; $('#mo-email').setAttribute('aria-expanded', 'true'); }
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

  /* Huy hiệu */
  $$('[data-hh]').forEach(function (b) {
    b.onclick = function () {
      $$('[data-hh]').forEach(function (x) { x.setAttribute('aria-pressed', x === b); });
      $$('[data-truyen]').forEach(function (t) { t.hidden = t.dataset.truyen !== b.dataset.hh; });
    };
  });

  /* Thử gieo: 3 giây để nhớ, 3 giây để chọn nghĩa, giống phần Phản xạ trong app */
  (function () {
    var o = $('#thu-o'), dauTien = o.innerHTML, LOI = JSON.parse(o.dataset.loi), anh = $$('.thu-canh img'), loi = $('#thu-loi');
    var TU = [['der Tag', 'ngày', ['từ', 'đêm']], ['das Wort', 'từ', ['đích đến', 'câu hỏi']], ['der Schritt', 'bước chân', ['ngày', 'con đường']], ['das Ziel', 'đích đến', ['bước chân', 'khởi đầu']]];
    var hang, nho, hen, khongGio = false;
    function canh(n) { anh.forEach(function (a, i) { a.classList.toggle('hien', i === n); }); loi.textContent = LOI[n]; }
    function dem(giay, xong) {
      var i = $('.dong i', o), bd = performance.now(); clearTimeout(hen); cancelAnimationFrame(dem.f);
      if (khongGio) { i.style.transform = 'scaleX(1)'; return; }
      (function v(t) { i.style.transform = 'scaleX(' + Math.max(0, 1 - (Math.max(t, bd) - bd) / (giay * 1000)) + ')'; dem.f = requestAnimationFrame(v); })(bd);
      hen = setTimeout(function () { cancelAnimationFrame(dem.f); i.style.transform = 'scaleX(0)'; xong(); }, giay * 1000);
    }
    function dung() { clearTimeout(hen); cancelAnimationFrame(dem.f); }
    function tron(a) { for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
    function hoi() {
      if (!hang.length) return ket_();
      var w = hang[0];
      o.innerHTML = '<div class="hoi-dau"><span id="h-loi">Nhớ nghĩa trong đầu</span><span>' + nho + ' / 4 hạt đã gieo</span></div><p class="hoi-tu" lang="de" tabindex="-1"></p><div class="dong"><i></i></div><div class="chon"></div><p class="bao" role="status"></p><label class="khong-gio"><input type="checkbox">Không tính giờ</label>';
      $('.hoi-tu', o).textContent = w[0]; $('.hoi-tu', o).focus({ preventScroll: true });
      var cb = $('.khong-gio input', o); cb.checked = khongGio;
      cb.onchange = function () { khongGio = cb.checked; if (khongGio) { dung(); $('.dong i', o).style.transform = 'scaleX(1)'; if (!$('.chon button', o)) chon(w); } };
      if (khongGio) chon(w); else dem(3, function () { chon(w); });
    }
    function chon(w) {
      $('#h-loi', o).textContent = 'Chọn nghĩa đúng';
      var c = $('.chon', o), xong = false;
      function tra(b) {
        if (xong) return; xong = true; dung();
        var dungRoi = b && b.textContent === w[1], bao = $('.bao', o);
        $$('button', c).forEach(function (x) { x.disabled = true; if (x.textContent === w[1]) x.className = 'dung'; }); if (b && !dungRoi) b.className = 'sai';
        hang.shift();
        if (dungRoi) { canh(nho); nho++; bao.textContent = nho < 4 ? 'Đúng rồi. Cây của bạn đang lớn.' : 'Đúng rồi. Cây của bạn đã ngả vàng.'; }
        else { hang.push(w); bao.textContent = (b ? 'Chưa đúng. ' : 'Hết giờ. ') + w[0] + ' là ' + w[1] + '. Từ này sẽ quay lại.'; }
        hen = setTimeout(hoi, dungRoi ? 1500 : 2600);
      }
      tron([w[1]].concat(w[2])).forEach(function (n) { var b = document.createElement('button'); b.type = 'button'; b.textContent = n; b.onclick = function () { tra(b); }; c.appendChild(b); });
      dem(3, function () { tra(null); });
    }
    function ket_() {
      var nut = $('.mo .nut[data-dang-ky]').cloneNode(true);
      o.innerHTML = '<div class="xong"><h3 tabindex="-1">Bạn vừa gieo xong bốn hạt giống.</h3><p>Ghép hai hạt đầu tiên lại, <b lang="de">Tag</b> và <b lang="de">Wort</b>, bạn có <b lang="de">Tageswort</b>: từ của mỗi ngày.</p><p>Hạt mới gieo rất dễ quên. Trong Tageswort, bạn viết câu của riêng mình với từng từ, và được hẹn ngày ôn lại để từ ở lại lâu dài.</p><div class="mo-nut"></div></div>';
      if (nut.hasAttribute('href')) nut.textContent = 'Gieo tiếp trong Tageswort';
      var l = document.createElement('button'); l.type = 'button'; l.className = 'nut2'; l.textContent = 'Chơi lại'; l.onclick = batDau;
      var k = $('.mo-nut', o); k.appendChild(nut); k.appendChild(l); $('h3', o).focus({ preventScroll: true });
    }
    function batDau() { var khu = $('#hat-giong'); khu.classList.add('choi'); if (innerWidth <= 860) khu.scrollIntoView(); hang = TU.slice(); nho = 0; canh(0); hoi(); }
    function gan() { $('#thu-bat').onclick = batDau; }
    gan();
  })();

  /* Để lại email chờ đợt sau */
  var f = $('#form-email'), nutMail = $('#mo-email');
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
})();
