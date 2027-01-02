// Trang tiến độ /chiendichramat: đọc cột mốc từ Supabase, đếm ngược, và cho chủ trang sửa tại chỗ.
// Quyền sửa do máy chủ quyết định (0045_campaign.sql). Mọi ngày giờ là giờ Việt Nam, không theo múi giờ của máy.
(function () {
  'use strict';
  var GOC = 'https://efteykiahxaqcckvilvl.supabase.co', KHOA = 'sb_publishable_UMTz4dwvjyAgw7tV2H1Z0Q_2q4Pck1F', CHO = 'tw-chien-dich';
  var $ = function (s, r) { return (r || document).querySelector(s); }, $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var trang = null, moc = [], chu = false, khach = false, phien = null, dich = null, NGAY = 864e5;

  function tao(the, lop, chu_) { var e = document.createElement(the); if (lop) e.className = lop; if (chu_ != null) e.textContent = chu_; return e; }
  function hai(n) { return (n < 10 ? '0' : '') + n; }

  /* Giờ Việt Nam */
  function vn(t) { var d = new Date(new Date(t).getTime() + 7 * 36e5); return { y: d.getUTCFullYear(), m: d.getUTCMonth() + 1, d: d.getUTCDate(), h: d.getUTCHours(), p: d.getUTCMinutes(), thu: d.getUTCDay() }; }
  function ngayChu(t) { var v = vn(t); return v.d + '/' + v.m + '/' + v.y; }
  function gioChu(t) { var v = vn(t); return v.h + ':' + hai(v.p); }
  function soNgay(t) { return Math.floor((new Date(t).getTime() + 7 * 36e5) / NGAY); }
  function thuChu(t) { return ['Chủ nhật', 'Thứ hai', 'Thứ ba', 'Thứ tư', 'Thứ năm', 'Thứ sáu', 'Thứ bảy'][vn(t).thu]; }
  // Mốc không ghi giờ thì cả ngày hôm đó vẫn là "hôm nay", hết ngày mới tính là đã qua.
  function daQua(m, n) { return m.has_time ? Date.parse(m.at) <= n : soNgay(m.at) < soNgay(n); }

  /* Máy chủ */
  function doc() { try { return JSON.parse(localStorage.getItem(CHO)); } catch (e) { return null; } }
  function giu(p) { phien = p; try { if (p) localStorage.setItem(CHO, JSON.stringify(p)); else localStorage.removeItem(CHO); } catch (e) {} }
  function xin(kieu, than) {
    return fetch(GOC + '/auth/v1/token?grant_type=' + kieu, { method: 'POST', headers: { apikey: KHOA, 'Content-Type': 'application/json' }, body: JSON.stringify(than) }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (d) {
        if (!r.ok) { var e = new Error(d.error_code || d.code || 'auth'); e.ma = r.status; throw e; }
        giu({ a: d.access_token, r: d.refresh_token, het: Date.now() + (d.expires_in - 60) * 1000 });
      });
    });
  }
  var dangDoi = null;
  function the_() {
    if (!phien) return Promise.resolve(null);
    if (Date.now() < phien.het) return Promise.resolve(phien.a);
    if (!dangDoi) dangDoi = xin('refresh_token', { refresh_token: phien.r }).then(function () { dangDoi = null; }, function (e) {
      dangDoi = null;
      if (e.ma >= 400 && e.ma < 500 && e.ma !== 429) { giu(null); e.hetPhien = true; }
      throw e;
    });
    return dangDoi.then(function () { return phien.a; });
  }
  function goi(cach, duong, than, khongThe) {
    return (khongThe ? Promise.resolve(null) : the_()).then(function (t) {
      var h = { apikey: KHOA, 'Content-Type': 'application/json' };
      if (t) h.Authorization = 'Bearer ' + t;
      if (cach !== 'GET') h.Prefer = 'return=representation';
      return fetch(GOC + '/rest/v1/' + duong, { method: cach, headers: h, body: than ? JSON.stringify(than) : undefined, cache: 'no-store' });
    }).then(function (r) {
      if (!r.ok) { var e = new Error('http ' + r.status); e.ma = r.status; throw e; }
      return r.json();
    });
  }
  // Máy chủ bỏ qua lệnh sửa của người không có quyền bằng cách trả về danh sách rỗng, nên phải kiểm tra.
  function ghi(cach, duong, than) { return goi(cach, duong, than).then(function (d) { if (!d.length) throw new Error('khong-luu'); return d[0]; }); }
  function loiChu(e) {
    if (e.hetPhien || e.ma === 401) return 'Phiên đăng nhập đã hết. Nội dung chưa được lưu: hãy chép lại rồi đăng nhập lần nữa.';
    if (e.message === 'khong-luu' || e.ma === 403) return 'Máy chủ không cho lưu: tài khoản này không có quyền, hoặc cột mốc đã bị xóa ở nơi khác.';
    return 'Chưa lưu được. Kiểm tra mạng rồi bấm lại.';
  }

  /* Vẽ trang */
  function so(c) { // "1.000" là một nghìn, "12,5" là mười hai phẩy năm, "40%" là bốn mươi
    c = String(c || '').trim().replace(/\s*%$/, '');
    if (!/^\d+([.,]\d+)*$/.test(c)) return NaN;
    return parseFloat(c.replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.'));
  }
  function veChiSo(ds) {
    var dl = tao('dl', 'cd-cs');
    ds.forEach(function (c) {
      var o = tao('div'), dd = tao('dd'), a = so(c.result), b = so(c.goal);
      o.append(tao('dt', '', c.name), dd);
      if (c.result) dd.append(tao('b', '', c.result)); else dd.append(tao('span', '', 'Chưa có kết quả'));
      if (c.goal) dd.append(tao('span', '', (c.result ? ' / ' : ', ') + 'mục tiêu ' + c.goal));
      if (a >= 0 && b > 0) { var v = tao('div', 'dong'), i = tao('i'); v.setAttribute('aria-hidden', 'true'); i.style.transform = 'scaleX(' + Math.min(1, a / b) + ')'; v.append(i); dd.append(v); }
      dl.append(o);
    });
    return dl;
  }
  function trangThai(m, n) {
    if (m.status === 'xong') return 'Đã xong';
    var c = soNgay(m.at) - soNgay(n), con = daQua(m, n) ? 'Đã tới ngày' : c === 0 ? 'Hôm nay' : c === 1 ? 'Ngày mai' : 'Còn ' + c + ' ngày';
    return m.status === 'dang' ? 'Đang làm, ' + con.charAt(0).toLowerCase() + con.slice(1) : con;
  }
  function chonDich(n) {
    var ds = moc.filter(function (m) { return m.status !== 'xong' && Date.parse(m.at) > n; });
    return ds.filter(function (m) { return m.is_main; })[0] || ds[0] || null;
  }
  function ve() {
    var n = Date.now(), sua = chu && !khach, ds = $('#cd-ds'), xong = moc.filter(function (m) { return m.status === 'xong'; }).length;
    moc.sort(function (a, b) { return Date.parse(a.at) - Date.parse(b.at) || (a.title < b.title ? -1 : 1); });
    dich = chonDich(n);
    $('#cd-ten').textContent = trang.title; document.title = trang.title;
    $('#cd-loi').textContent = trang.intro;
    $('#cd-quan').hidden = !chu; $('#cd-vao').hidden = $('#cd-vao-tren').hidden = chu;
    $$('#cd-quan .nut, #cd-sua-trang, #cd-copy').forEach(function (b) { b.hidden = khach; });
    $('#cd-khach').textContent = khach ? 'Quay lại sửa' : 'Xem như khách';
    $('#cd-tien').hidden = !moc.length;
    $('#cd-tien p').textContent = 'Đã xong ' + xong + '/' + moc.length + ' cột mốc';
    $('#cd-tien i').style.transform = 'scaleX(' + (moc.length ? xong / moc.length : 0) + ')';
    $('#cd-bao').textContent = moc.length ? '' : 'Chưa có cột mốc nào.';
    ds.textContent = '';
    moc.forEach(function (m, i) {
      var li = tao('li', m.status), ng = tao('div', 'cd-ngay'), nd = tao('div', 'cd-nd'), sau = moc[i + 1];
      if (m.is_main) li.classList.add('chinh');
      if (m === dich) { li.classList.add('ke-tiep'); li.setAttribute('aria-current', 'step'); }
      if (sau && daQua(sau, n)) li.classList.add('qua');
      ng.append(tao('b', '', ngayChu(m.at)), tao('span', '', thuChu(m.at) + (m.has_time ? ', ' + gioChu(m.at) : '')));
      nd.append(tao('h3', '', m.title), tao('p', 'cd-tt', trangThai(m, n)));
      if (m.note) nd.append(tao('p', 'cd-ghi', m.note));
      if (m.metrics.length) nd.append(veChiSo(m.metrics));
      if (sua) { var b = tao('button', 'cd-sua', 'Sửa'); b.type = 'button'; b.setAttribute('aria-label', 'Sửa cột mốc ' + m.title); b.onclick = function () { moMoc(m); }; nd.append(b); }
      li.append(ng, tao('span', 'cd-nut-moc'), nd); ds.append(li);
    });
    var moi = moc.concat(trang).reduce(function (a, m) { return Math.max(a, Date.parse(m.updated_at) || 0); }, 0);
    $('#cd-cap-nhat').textContent = moi ? 'Cập nhật lúc ' + gioChu(moi) + ' ngày ' + ngayChu(moi) + '. Giờ trên trang là giờ Việt Nam.' : '';
    $('#cd-dem').hidden = !dich;
    if (dich) { $('#cd-toi').textContent = 'Đếm ngược tới: ' + dich.title; $('#cd-luc').textContent = (dich.has_time ? gioChu(dich.at) + ' ' : '') + 'ngày ' + ngayChu(dich.at) + ', giờ Việt Nam'; dem(); }
  }
  var homNay = soNgay(Date.now());
  function dem() {
    if (!trang) return;
    var n = Date.now(), c = dich ? Math.floor((Date.parse(dich.at) - n) / 1000) : 0;
    if (dich && c < 0 || soNgay(n) !== homNay) { homNay = soNgay(n); ve(); return; }
    if (!dich) return;
    $('[data-d]').textContent = Math.floor(c / 86400); $('[data-h]').textContent = hai(Math.floor(c / 3600) % 24);
    $('[data-m]').textContent = hai(Math.floor(c / 60) % 60); $('[data-s]').textContent = hai(c % 60);
  }
  setInterval(dem, 1000);

  function tai() {
    $('#cd-lai').hidden = true;
    return Promise.all([goi('GET', 'campaign_page?select=*&id=eq.1', null, true), goi('GET', 'campaign_milestones?select=*', null, true)]).then(function (d) {
      if (!d[0][0]) throw new Error('trong');
      trang = d[0][0]; moc = d[1]; ve();
    }).catch(function () {
      if (trang) return;
      $('#cd-bao').textContent = 'Chưa tải được các cột mốc. Kiểm tra mạng rồi thử lại.'; $('#cd-lai').hidden = false;
    });
  }
  $('#cd-lai').onclick = function () { $('#cd-bao').textContent = 'Đang tải các cột mốc…'; tai(); };
  // Khách để trang mở lâu rồi quay lại thì lấy số liệu mới.
  document.addEventListener('visibilitychange', function () { if (!document.hidden && !$('dialog[open]')) tai(); });

  /* Hộp thoại dùng chung: đang sửa dở mà bấm Hủy hoặc Esc thì hỏi lại một lần */
  function hop(id, luu) {
    var h = $(id), f = $('form', h), huy = $('[data-huy]', h), loi = $('.loi', h), ban = false;
    var o = { h: h, f: f, dau: '', mo: function () { loi.textContent = ''; huy.textContent = 'Hủy'; h.showModal(); h.scrollTop = 0; o.dau = anh(); }, loi: function (t) { loi.textContent = t; loi.scrollIntoView({ block: 'nearest' }); }, lam: lam };
    function anh() { return JSON.stringify($$('input,textarea', f).map(function (e) { return /radio|checkbox/.test(e.type) ? e.checked : e.value; })); }
    function dong() { if (ban) return; if (id !== '#hop-vao' && anh() !== o.dau && huy.textContent === 'Hủy') { huy.textContent = 'Bỏ thay đổi?'; huy.focus(); return; } h.close(); }
    function lam(viec) {
      if (ban) return; ban = true; loi.textContent = '';
      var nut = $$('button', f); nut.forEach(function (b) { b.disabled = true; });
      return viec().then(function () { h.close(); }, function (e) { o.loi(e.noi || loiChu(e)); }).then(function () { ban = false; nut.forEach(function (b) { b.disabled = false; }); });
    }
    huy.onclick = dong;
    h.addEventListener('cancel', function (e) { e.preventDefault(); dong(); });
    f.addEventListener('input', function () { huy.textContent = 'Hủy'; });
    f.onsubmit = function (e) { e.preventDefault(); luu(o); };
    return o;
  }

  /* Đăng nhập */
  function laChu() { return goi('POST', 'rpc/is_app_owner', {}).then(function (d) { chu = d === true; return chu; }); }
  function ra() { var p = phien; giu(null); chu = khach = false; if (trang) ve(); if (p) fetch(GOC + '/auth/v1/logout?scope=local', { method: 'POST', headers: { apikey: KHOA, Authorization: 'Bearer ' + p.a } }).catch(function () {}); }
  var hVao = hop('#hop-vao', function (o) {
    var m = o.f.email.value.trim(), k = o.f.mk.value;
    if (!m || !k) return o.loi('Điền đủ email và mật khẩu.');
    o.lam(function () {
      return xin('password', { email: m, password: k }).then(laChu).then(function (dung) {
        o.f.mk.value = '';
        if (!dung) { ra(); throw { noi: 'Tài khoản này không có quyền sửa trang.' }; }
        if (trang) ve();
        setTimeout(function () { $('#cd-quan').scrollIntoView({ block: 'start' }); }, 50); // đăng nhập từ đầu trang thì đưa tới các nút sửa
      }).catch(function (e) { throw e.noi ? e : { noi: e.ma === 400 ? 'Email hoặc mật khẩu chưa đúng.' : 'Chưa đăng nhập được. Kiểm tra mạng rồi thử lại.' }; });
    });
  });
  $('#cd-vao').onclick = $('#cd-vao-tren').onclick = function () { hVao.mo(); };
  $('#cd-ra').onclick = ra;
  $('#cd-khach').onclick = function () { khach = !khach; ve(); };
  $('#cd-copy').onclick = function () {
    var b = this, l = 'https://tageswort.vn/chiendichramat';
    function xong(t) { b.textContent = t; setTimeout(function () { b.textContent = 'Copy link'; }, 2500); }
    try { navigator.clipboard.writeText(l).then(function () { xong('Đã copy'); }, function () { xong(l); }); } catch (e) { xong(l); }
  };

  /* Sửa tiêu đề */
  var hTrang = hop('#hop-trang', function (o) {
    var t = o.f.title.value.trim(); if (!t) return o.loi('Tiêu đề đang trống.');
    o.lam(function () { return ghi('PATCH', 'campaign_page?id=eq.1', { title: t, intro: o.f.intro.value.trim(), updated_at: new Date().toISOString() }).then(function (d) { trang = d; ve(); }); });
  });
  $('#cd-sua-trang').onclick = function () { hTrang.f.title.value = trang.title; hTrang.f.intro.value = trang.intro; hTrang.mo(); };

  /* Thêm, sửa, xóa cột mốc */
  var dangSua = null, oCs = $('#cd-chi-so'), nutXoa = $('[data-xoa]'), choXoa = null;
  function themCs(c) {
    var d = tao('div', 'cd-mot');
    [['name', 'Chỉ số', 'Ví dụ: Người đăng ký', 120], ['goal', 'Mục tiêu', '', 60], ['result', 'Kết quả', '', 60]].forEach(function (k) {
      var l = tao('label', '', k[1]), i = tao('input'); i.dataset.k = k[0]; i.placeholder = k[2]; i.maxLength = k[3]; i.value = c && c[k[0]] || ''; l.append(i); d.append(l);
    });
    var x = tao('button', '', '×'); x.type = 'button'; x.setAttribute('aria-label', 'Bỏ chỉ số này'); x.onclick = function () { d.remove(); hienThem(); }; d.append(x);
    oCs.append(d); hienThem(); return d;
  }
  function hienThem() { $('#cd-them-cs').hidden = oCs.children.length >= 20; }
  $('#cd-them-cs').onclick = function () { $('input', themCs()).focus(); };
  function moMoc(m) {
    var f = hMoc.f, v = m && vn(m.at);
    dangSua = m || null; $('#hop-moc-ten').textContent = m ? 'Sửa cột mốc' : 'Thêm cột mốc';
    f.title.value = m ? m.title : ''; f.ngay.value = v ? v.y + '-' + hai(v.m) + '-' + hai(v.d) : ''; f.gio.value = m && m.has_time ? hai(v.h) + ':' + hai(v.p) : '';
    f.status.value = m ? m.status : 'chua'; f.main.checked = !!m && m.is_main; f.note.value = m ? m.note : '';
    oCs.textContent = ''; hienThem(); (m ? m.metrics : []).forEach(themCs);
    nutXoa.hidden = !m; thoiXoa(); hMoc.mo();
  }
  var hMoc = hop('#hop-moc', function (o) {
    var f = o.f, t = f.title.value.trim(), cs = $$('.cd-mot', oCs).map(function (d) { var c = {}; $$('input', d).forEach(function (i) { c[i.dataset.k] = i.value.trim(); }); return c; }).filter(function (c) { return c.name || c.goal || c.result; });
    if (!t) { f.title.focus(); return o.loi('Cột mốc chưa có tên.'); }
    if (!/^\d{4}-\d\d-\d\d$/.test(f.ngay.value)) { f.ngay.focus(); return o.loi('Chọn ngày cho cột mốc.'); }
    if (cs.some(function (c) { return !c.name; })) return o.loi('Có chỉ số chưa đặt tên.');
    var d = { title: t, note: f.note.value.trim(), at: f.ngay.value + 'T' + (f.gio.value || '00:00').slice(0, 5) + ':00+07:00', has_time: !!f.gio.value, is_main: f.main.checked, status: f.status.value, metrics: cs, updated_at: new Date().toISOString() };
    o.lam(function () {
      return ghi(dangSua ? 'PATCH' : 'POST', 'campaign_milestones' + (dangSua ? '?id=eq.' + dangSua.id : ''), d).then(function (r) {
        moc = moc.filter(function (m) { return m.id !== r.id; }).concat(r); ve();
      });
    });
  });
  $('#cd-them').onclick = function () { moMoc(null); };
  function thoiXoa() { clearTimeout(choXoa); choXoa = null; nutXoa.textContent = 'Xóa cột mốc'; }
  nutXoa.onclick = function () {
    if (!choXoa) { nutXoa.textContent = 'Bấm lần nữa để xóa'; choXoa = setTimeout(thoiXoa, 4000); return; }
    thoiXoa(); var id = dangSua.id;
    hMoc.lam(function () { return ghi('DELETE', 'campaign_milestones?id=eq.' + id).then(function () { moc = moc.filter(function (m) { return m.id !== id; }); ve(); }); });
  };

  /* Bắt đầu */
  tai();
  phien = doc();
  if (phien) laChu().then(function (d) { if (d && trang) ve(); }).catch(function () {});
})();
