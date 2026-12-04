(function () {
'use strict';
var S = null, pollT = null, seq = 0, lastSig = '';
var ui = { view: 'dashboard', filter: 'all', jobId: null, sel: {}, pick: 'tutup', target: 'all', vals: {}, ids: {}, installGroup: '', detail: {}, detailSig: {}, thumbs: {}, thumbMiss: {}, thumbBusy: false, layarSig: '', layarTimer: null };

/* ---------- util ---------- */
var I = {
  dash: '<path d="M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z"/>',
  net: '<rect x="9" y="3" width="6" height="6" rx="1"/><rect x="3" y="15" width="6" height="6" rx="1"/><rect x="15" y="15" width="6" height="6" rx="1"/><path d="M12 9v3M6 15v-3h12v3"/>',
  mon: '<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/>',
  play: '<path d="M6 4l14 8-14 8z"/>',
  hist: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5M12 7v5l3 2"/>',
  code: '<path d="M8 8l-5 4 5 4M16 8l5 4-5 4"/>',
  dl: '<path d="M12 3v12M7 10l5 5 5-5M4 20h16"/>',
  set: '<path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0"/><circle cx="16" cy="6" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="18" cy="18" r="2"/>',
  book: '<path d="M4 4h12a4 4 0 0 1 4 4v12H8a4 4 0 0 1-4-4z"/><path d="M8 20V8"/>',
  lock: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>'
};
function ic(n, s) { return '<svg width="' + (s || 18) + '" height="' + (s || 18) + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">' + I[n] + '</svg>'; }
function $(id) { return document.getElementById(id); }
function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
var TZ = 'Asia/Makassar';
function hm(ms) { return ms ? new Intl.DateTimeFormat('id-ID', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: TZ }).format(new Date(ms)).replace('.', ':') : '–'; }
function toast(m) { var t = $('toast'); t.textContent = m; t.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(function () { t.hidden = true; }, 2800); }
function copyText(text) {
  function fallback() {
    var ta = document.createElement('textarea'); ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select();
    var ok = false; try { ok = document.execCommand('copy'); } catch (e) {}
    document.body.removeChild(ta); toast(ok ? 'Disalin' : 'Salin manual dari kotak teks');
  }
  if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(text).then(function () { toast('Disalin'); }, fallback); else fallback();
}
var CFG = window.PL_CONFIG || {};
function lsGet(k) { try { return localStorage.getItem(k) || ''; } catch (e) { return ''; } }
function lsSet(k, v) { try { if (v) localStorage.setItem(k, v); else localStorage.removeItem(k); } catch (e) {} }
function apiUrl() { return lsGet('pl_api') || CFG.api || ''; }
// Memetakan panggilan lama (metode + path) ke aksi Apps Script
function route(method, path, body) {
  var m;
  if (path === '/api/state') return ['state', {}];
  if (path === '/api/login') return ['login', body];
  if (path === '/api/logout') return ['logout', {}];
  if (path === '/api/groups') return ['groupAdd', body];
  if ((m = /^\/api\/groups\/(.+)$/.exec(path))) { var g = decodeURIComponent(m[1]); return method === 'PATCH' ? ['groupRename', { group: g, name: body.name }] : ['groupDelete', { group: g }]; }
  if (path === '/api/endpoints/move') return ['epMove', body];
  if ((m = /^\/api\/endpoints\/([A-Za-z0-9]+)$/.exec(path))) return method === 'PATCH' ? ['epUpdate', Object.assign({ id: m[1] }, body)] : ['epDelete', { ids: [m[1]] }];
  if (path === '/api/jobs') return ['jobCreate', body];
  if ((m = /^\/api\/jobs\/([A-Za-z0-9]+)\/cancel$/.exec(path))) return ['jobCancel', { id: m[1] }];
  if ((m = /^\/api\/jobdetail\/([A-Za-z0-9]+)$/.exec(path))) return ['job', { id: m[1] }];
  if (path === '/api/thumbs/request') return ['thumbReq', {}];
  if (path === '/api/thumbsget') return ['thumbs', body];
  if (path === '/api/settings') return ['settings', body];
  if (path === '/api/labcode/regenerate') return ['regen', {}];
  throw new Error('Rute tidak dikenal: ' + path);
}
var QUIET = ['state', 'job', 'thumbs', 'thumbReq', 'login', 'logout'];
function api(method, path, body) {
  var r; try { r = route(method, path, body || {}); } catch (e) { return Promise.reject(e); }
  var url = apiUrl();
  if (!url) return Promise.reject(new Error('Alamat API belum diisi.'));
  var payload = Object.assign({}, r[1], { a: r[0], t: lsGet('pl_tok') });
  // Tanpa header khusus: permintaan "sederhana" (text/plain) tidak memicu preflight CORS yang tidak didukung Apps Script.
  return fetch(url, { method: 'POST', body: JSON.stringify(payload) })
    .then(function (res) { return res.json().catch(function () { throw new Error('Balasan server tidak valid. Pastikan Web App di-deploy dengan akses "Anyone" dan alamatnya benar.'); }); },
      function () { throw new Error('Tidak bisa menghubungi server. Periksa koneksi internet dan alamat API.'); })
    .then(function (j) {
      if (!j || j.ok !== true) {
        if (j && j.code === 401 && r[0] !== 'login') { showLogin(); throw new Error('Sesi habis, masuk lagi.'); }
        throw new Error((j && j.error) || 'Terjadi kesalahan.');
      }
      if (QUIET.indexOf(r[0]) < 0) setTimeout(tickNow, 0);
      return j;
    });
}

function epById(id) { return S.endpoints.filter(function (e) { return e.id === id; })[0]; }
function scr(id) { return S.scripts.filter(function (s) { return s.id === id; })[0]; }
function inGroup(g) { return S.endpoints.filter(function (e) { return e.group === g; }); }
function unassigned() { return S.endpoints.filter(function (e) { return !e.group; }); }
function findJob(id) { return S.jobs.filter(function (j) { return j.id === id; })[0]; }
function cnt(j) { var c = { Berhasil: 0, Menunggu: 0, Dibatalkan: 0, Gagal: 0, Kedaluwarsa: 0 }, x = j.c || {}; Object.keys(x).forEach(function (k) { c[k] = x[k]; }); return c; }

function pillFor(s) { return s === 'Berhasil' || s === 'Selesai' ? 'p-ok' : s === 'Menunggu' || s === 'Berjalan' ? 'p-wait' : s === 'Gagal' ? 'p-bad' : 'p-mute'; }

/* ---------- login & koneksi ---------- */
function showLogin() {
  stopPoll(); stopLayarTimer(); lsSet('pl_tok', '');
  $('boot').hidden = true; $('app').hidden = true; $('login').hidden = false;
  $('apifield').hidden = !!(CFG.api && !lsGet('pl_api'));
  $('apiurl').value = lsGet('pl_api') || CFG.api || '';
  setTimeout(function () { $((!$('apifield').hidden && !$('apiurl').value) ? 'apiurl' : 'pw').focus(); }, 50);
}

function start() {
  if (!apiUrl() || !lsGet('pl_tok')) { showLogin(); return; }
  api('GET', '/api/state').then(function (s) {
    S = s; lastSig = ''; $('boot').hidden = true; $('login').hidden = true; $('app').hidden = false;
    var h = location.hash.slice(1); if (VIEWS[h]) ui.view = h;
    render(); schedule(5000);
  }).catch(function (e) { showLogin(); $('loginerr').textContent = e.message; $('loginerr').hidden = false; });
}

function stopPoll() { if (pollT) { clearTimeout(pollT); pollT = null; } }
function schedule(ms) { stopPoll(); pollT = setTimeout(tick, ms); }
function applyState(s) {
  var sig = JSON.stringify(s, function (k, v) { return k === 'serverTime' ? undefined : v; });
  S = s;
  if (sig !== lastSig) { lastSig = sig; refresh(); }
}
function tickNow() {
  if (!lsGet('pl_tok')) return Promise.resolve();
  var my = ++seq;
  return api('GET', '/api/state').then(function (s) { if (my === seq) applyState(s); return s; });
}
function tick() {
  if (!lsGet('pl_tok')) return;
  tickNow().then(afterState, function () {}).then(function () { schedule(document.hidden ? 20000 : (ui.view === 'layar' ? 4000 : 5000)); });
}
function afterState() {
  if (!S) return;
  if (ui.view === 'riwayat' && ui.jobId) loadDetail(ui.jobId);
  if (ui.view === 'layar') ensureThumbs();
}
function loadDetail(id) {
  return api('GET', '/api/jobdetail/' + id).then(function (r) {
    var sig = JSON.stringify(r.targets);
    ui.detail[id] = r.targets;
    if (ui.detailSig[id] !== sig) {
      ui.detailSig[id] = sig;
      if (ui.view === 'riwayat' && ui.jobId === id) $('view').innerHTML = vRiwayat();
    }
  }).catch(function () {});
}
$('loginform').addEventListener('submit', function (ev) {
  ev.preventDefault();
  var u = $('apiurl').value.trim();
  if (!$('apifield').hidden) {
    if (!/^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec$/.test(u)) { $('loginerr').textContent = 'Alamat API harus berbentuk https://script.google.com/macros/s/…/exec'; $('loginerr').hidden = false; return; }
    lsSet('pl_api', u);
  }
  var btn = $('loginbtn'); btn.disabled = true; btn.textContent = 'Masuk…';
  api('POST', '/api/login', { password: $('pw').value }).then(function (r) { lsSet('pl_tok', r.token); $('pw').value = ''; $('loginerr').hidden = true; start(); })
    .catch(function (e) { $('loginerr').textContent = e.message; $('loginerr').hidden = false; })
    .then(function () { btn.disabled = false; btn.textContent = 'Masuk'; });
});

/* ---------- dialog ---------- */
function openDialog(title, bodyHtml, okLabel, handler, opts) {
  var d = $('dlg'); $('dlgtitle').textContent = title; $('dlgbody').innerHTML = bodyHtml; $('dlgerr').hidden = true;
  var ok = $('dlgok'); ok.textContent = okLabel || 'OK'; ok.className = 'btn ' + (opts && opts.danger ? 'danger' : 'pri');
  $('dlgcancel').hidden = !!(opts && opts.noCancel);
  var f = $('dlgform');
  f.onsubmit = function (ev) {
    ev.preventDefault(); ok.disabled = true;
    Promise.resolve().then(function () { return handler ? handler() : null; })
      .then(function () { d.close(); }, function (e) { $('dlgerr').textContent = e.message; $('dlgerr').hidden = false; })
      .then(function () { ok.disabled = false; });
  };
  $('dlgcancel').onclick = function () { d.close(); };
  d.showModal();
  var first = d.querySelector('input,select'); if (first) first.focus();
}
function groupOptions(selected, withNew) {
  var h = withNew ? '<option value=""' + (!selected ? ' selected' : '') + '>Endpoint Baru (tanpa grup)</option>' : '';
  S.groups.forEach(function (g) { h += '<option value="' + esc(g) + '"' + (g === selected ? ' selected' : '') + '>' + esc(g) + '</option>'; });
  return h;
}
function newGroupDlg() {
  openDialog('Grup baru', '<div class="field"><label for="gname">Nama grup</label><input id="gname" class="in" maxlength="40" placeholder="Contoh: Lab 2 Kelas XI" required></div>', 'Buat grup', function () {
    return api('POST', '/api/groups', { name: $('gname').value }).then(function (r) { ui.filter = 'g:' + r.name; ui.installGroup = r.name; toast('Grup "' + r.name + '" dibuat'); go('endpoint'); });
  });
}
function renameGroupDlg(g) {
  openDialog('Ubah nama grup', '<div class="field"><label for="gname">Nama grup</label><input id="gname" class="in" maxlength="40" value="' + esc(g) + '" required></div>', 'Simpan', function () {
    return api('PATCH', '/api/groups/' + encodeURIComponent(g), { name: $('gname').value }).then(function () { ui.filter = 'g:' + $('gname').value.trim(); toast('Nama grup diubah'); });
  });
}
function deleteGroupDlg(g) {
  var n = inGroup(g).length;
  openDialog('Hapus grup "' + g + '"?', '<p>' + (n ? n + ' unit di grup ini tidak ikut dihapus. Unit dipindahkan ke <b>Endpoint Baru</b>.' : 'Grup ini kosong.') + '</p>', 'Hapus grup', function () {
    return api('DELETE', '/api/groups/' + encodeURIComponent(g)).then(function () { ui.filter = 'all'; toast('Grup dihapus'); });
  }, { danger: true });
}
function editEndpointDlg(id) {
  var e = epById(id); if (!e) return;
  openDialog('Ubah unit', '<div class="field"><label for="ename">Nama unit</label><input id="ename" class="in" maxlength="40" value="' + esc(e.name) + '" required></div><div class="field"><label for="egrp">Grup</label><select id="egrp" class="in">' + groupOptions(e.group, true) + '</select></div>', 'Simpan', function () {
    return api('PATCH', '/api/endpoints/' + id, { name: $('ename').value, group: $('egrp').value || null }).then(function () { toast('Unit diperbarui'); });
  });
}
function moveDlg(ids) {
  openDialog('Pindahkan ' + ids.length + ' unit', '<div class="field"><label for="mgrp">Ke grup</label><select id="mgrp" class="in">' + groupOptions('', true) + '</select></div>', 'Pindahkan', function () {
    return api('POST', '/api/endpoints/move', { ids: ids, group: $('mgrp').value || null }).then(function (r) { ui.sel = {}; toast(r.moved + ' unit dipindahkan'); });
  });
}
function deleteEndpointsDlg(ids) {
  var names = ids.map(function (id) { var e = epById(id); return e ? e.name : ''; }).filter(Boolean);
  openDialog('Hapus ' + ids.length + ' unit?', '<p>Unit <b>' + esc(names.slice(0, 6).join(', ')) + (names.length > 6 ? ', …' : '') + '</b> dihapus dari dasbor. Agen di komputernya perlu dicopot dengan uninstall.ps1, atau akan mendaftar lagi sebagai Endpoint Baru.</p>', 'Hapus unit', function () {
    return Promise.all(ids.map(function (id) { return api('DELETE', '/api/endpoints/' + id); })).then(function () { ui.sel = {}; toast('Unit dihapus'); });
  }, { danger: true });
}

/* ---------- chrome ---------- */
var TITLES = { dashboard: 'Dashboard', endpoint: 'Endpoint', layar: 'Layar Ujian', jalankan: 'Jalankan Skrip', riwayat: 'Riwayat', pustaka: 'Pustaka Skrip', agen: 'Pasang Agen', pengaturan: 'Pengaturan', panduan: 'Panduan & Kode' };
function sidebar() {
  function a(v, label, icon) { return '<a data-go="' + v + '" class="' + (ui.view === v ? 'on' : '') + '">' + ic(icon) + label + '</a>'; }
  var onEp = ui.view === 'endpoint';
  var h = '<div class="brand"><div class="logo">' + ic('mon', 18) + '</div><span>Proktor<em>Lab</em></span></div><nav class="nav">';
  h += a('dashboard', 'Dashboard', 'dash');
  h += '<a data-go="endpoint" data-filter="all" class="' + (onEp ? 'on' : '') + '">' + ic('net') + 'Endpoint</a><div class="sub">';
  h += '<a data-go="endpoint" data-filter="all" class="' + (onEp && ui.filter === 'all' ? 'on' : '') + '"><span>Semua endpoint</span><b>' + S.endpoints.length + '</b></a>';
  h += '<a data-go="endpoint" data-filter="new" class="' + (onEp && ui.filter === 'new' ? 'on' : '') + '"><span>Endpoint Baru</span><b>' + unassigned().length + '</b></a>';
  S.groups.forEach(function (g) { h += '<a data-go="endpoint" data-filter="g:' + esc(g) + '" class="' + (onEp && ui.filter === 'g:' + g ? 'on' : '') + '"><span>' + esc(g) + '</span><b>' + inGroup(g).length + '</b></a>'; });
  h += '<a data-act="newgroup" class="add"><span>+ Grup baru</span></a><a data-go="agen" class="add"><span>+ Tambah unit</span></a></div>';
  h += a('layar', 'Layar Ujian', 'mon');
  h += '<div class="nav-h">Otomasi</div>' + a('jalankan', 'Jalankan Skrip', 'play') + a('riwayat', 'Riwayat', 'hist');
  h += '<div class="nav-h">Konfigurasi</div>' + a('pustaka', 'Pustaka Skrip', 'code') + a('agen', 'Pasang Agen', 'dl') + a('pengaturan', 'Pengaturan', 'set') + a('panduan', 'Panduan &amp; Kode', 'book') + '</nav>';
  h += '<div class="side-foot"><strong>' + esc(S.labName) + '</strong><button data-act="logout">Keluar</button></div>';
  $('side').innerHTML = h;
}
function crumbs() {
  var h = '<a data-go="dashboard" aria-label="Dashboard">' + ic('dash', 16) + '</a><i>/</i>';
  if (ui.view === 'riwayat' && ui.jobId) { var j = findJob(ui.jobId); h += '<a data-go="riwayat">Riwayat</a><i>/</i><span>' + esc(j ? j.name : '') + '</span>'; }
  else h += '<span>' + TITLES[ui.view] + '</span>';
  $('crumbs').innerHTML = h;
}
function clock() {
  if (!S) return;
  var d = new Date();
  var s = new Intl.DateTimeFormat('id-ID', { weekday: 'long', day: 'numeric', month: 'short', year: 'numeric', timeZone: TZ }).format(d);
  var on = S.endpoints.filter(function (e) { return e.online; }).length;
  $('clock').innerHTML = '<span>' + s + ' · </span>' + hm(d.getTime()) + ' WITA<b>' + on + '/' + S.endpoints.length + ' online</b>';
}

/* ---------- tampilan ---------- */
function connCell(online) { return '<span class="dot' + (online ? ' on' : '') + '"></span>' + (online ? 'Terhubung' : 'Terputus'); }
function jobRow(j) {
  var c = cnt(j);
  return '<tr class="click" data-job="' + esc(j.id) + '"><td><b>' + esc(j.name) + '</b><div class="mono muted">' + esc(j.id) + '</div></td><td>' + hm(j.created) + '</td><td>' + c.Berhasil + '/' + j.n + '</td><td><span class="pill ' + pillFor(j.status) + '">' + esc(j.status) + '</span></td></tr>';
}

function vDashboard() {
  var on = S.endpoints.filter(function (e) { return e.online; }).length, tot = S.endpoints.length;
  var locked = S.endpoints.filter(function (e) { return e.online && e.locked; }).length;
  var run = S.jobs.filter(function (j) { return j.status === 'Berjalan'; }).length;
  var h = '<h1>Dashboard</h1><p class="lede">Ringkasan laboratorium: unit yang terhubung, layar yang terkunci, dan perintah yang masih berjalan.</p>';
  if (unassigned().length) h += '<div class="card pad" style="margin-bottom:14px;display:flex;gap:12px;align-items:center;flex-wrap:wrap"><span class="pill p-warn">' + unassigned().length + ' unit baru</span><span>Unit baru belum masuk grup mana pun.</span><button class="btn sm" data-go="endpoint" data-filter="new" style="margin-left:auto">Atur grup</button></div>';
  h += '<div class="stats"><div class="card stat"><small>Endpoint online</small><div class="n">' + on + '<sub>/' + tot + '</sub></div><div class="bar"><i style="width:' + (tot ? on / tot * 100 : 0) + '%"></i></div></div>';
  h += '<div class="card stat"><small>Situs terkunci terbuka</small><div class="n">' + locked + '</div></div>';
  h += '<div class="card stat"><small>Perintah berjalan</small><div class="n">' + run + '</div></div>';
  h += '<div class="card stat"><small>Endpoint offline</small><div class="n">' + (tot - on) + '</div></div></div>';
  h += '<div class="grid2"><div class="card"><div class="pad" style="padding-bottom:8px"><b>Perintah terbaru</b></div>';
  h += S.jobs.length ? '<div class="tbl"><table style="min-width:420px"><thead><tr><th>Skrip</th><th>Jam</th><th>Berhasil</th><th>Status</th></tr></thead><tbody>' + S.jobs.slice(0, 5).map(jobRow).join('') + '</tbody></table></div>' : '<div class="empty">Belum ada perintah. Buka Jalankan Skrip untuk mengirim yang pertama.</div>';
  h += '</div><div class="card pad"><b>Per kelompok</b><div style="display:flex;flex-direction:column;gap:14px;margin-top:14px">';
  var rows = S.groups.map(function (g) { return [g, inGroup(g)]; }); if (unassigned().length) rows.push(['Endpoint Baru', unassigned()]);
  if (!rows.length) h += '<span class="muted">Belum ada grup.</span>';
  rows.forEach(function (r) { var o = r[1].filter(function (e) { return e.online; }).length; h += '<div><div style="display:flex;justify-content:space-between"><span>' + esc(r[0]) + '</span><span class="muted">' + o + '/' + r[1].length + '</span></div><div class="bar"><i style="width:' + (r[1].length ? o / r[1].length * 100 : 0) + '%"></i></div></div>'; });
  return h + '</div></div></div>';
}
function vEndpoint() {
  var f = ui.filter, g = f.indexOf('g:') === 0 ? f.slice(2) : null;
  if (g && S.groups.indexOf(g) < 0) { ui.filter = f = 'all'; g = null; }
  var list = f === 'all' ? S.endpoints : f === 'new' ? unassigned() : inGroup(g);
  var title = f === 'all' ? 'Semua endpoint' : f === 'new' ? 'Endpoint Baru' : g;
  var h = '<div class="head"><div><h1>' + esc(title) + '</h1></div><div class="actions">';
  if (g) h += '<button class="btn" data-act="rengroup" data-g="' + esc(g) + '">Ubah nama grup</button><button class="btn danger" data-act="delgroup" data-g="' + esc(g) + '">Hapus grup</button>';
  h += '<button class="btn" data-act="newgroup">+ Grup baru</button><button class="btn pri" data-go="agen" data-ig="' + esc(g || '') + '">+ Tambah unit</button></div></div>';
  h += '<p class="lede">' + (f === 'new' ? 'Unit yang baru memasang agen. Pindahkan ke grup agar bisa menerima perintah per kelas atau lab.' : 'Komputer yang sudah memasang agen. Pilih beberapa unit untuk memindahkan atau menghapusnya sekaligus.') + '</p>';
  h += '<div class="tabs"><button class="tab' + (f === 'all' ? ' on' : '') + '" data-filter="all">Semua</button><button class="tab' + (f === 'new' ? ' on' : '') + '" data-filter="new">Endpoint Baru (' + unassigned().length + ')</button>' + S.groups.map(function (x) { return '<button class="tab' + (f === 'g:' + x ? ' on' : '') + '" data-filter="g:' + esc(x) + '">' + esc(x) + '</button>'; }).join('') + '</div>';
  var selIds = list.filter(function (e) { return ui.sel[e.id]; }).map(function (e) { return e.id; });
  if (selIds.length) h += '<div class="card pad" style="margin-bottom:12px;display:flex;gap:10px;align-items:center;flex-wrap:wrap;padding:10px 14px"><b>' + selIds.length + ' dipilih</b><button class="btn sm" data-act="move">Pindahkan ke grup…</button><button class="btn sm danger" data-act="delep">Hapus unit</button></div>';
  if (!list.length) {
    h += '<div class="card empty">' + (f === 'new' ? 'Tidak ada unit baru.' : 'Belum ada unit di sini.') + ' Pasang agen di komputer siswa lewat <a data-go="agen" style="color:var(--accent);cursor:pointer">Tambah unit</a>.</div>';
    return h;
  }
  var allSel = list.every(function (e) { return ui.sel[e.id]; });
  h += '<div class="card tbl"><table><thead><tr><th style="width:36px"><input type="checkbox" data-selall aria-label="Pilih semua"' + (allSel ? ' checked' : '') + '></th><th>Endpoint</th><th>Grup</th><th>Pengguna</th><th>Alamat IP</th><th>Koneksi</th><th>Situs terkunci</th><th></th></tr></thead><tbody>';
  h += list.map(function (e) {
    return '<tr><td><input type="checkbox" data-sel="' + e.id + '" aria-label="Pilih ' + esc(e.name) + '"' + (ui.sel[e.id] ? ' checked' : '') + '></td><td><b>' + esc(e.name) + '</b></td><td>' + (e.group ? esc(e.group) : '<span class="pill p-warn">Belum ada grup</span>') + '</td><td>' + (e.online && e.user ? esc(e.user) : '<span class="muted">–</span>') + '</td><td class="mono">' + esc(e.ip || '–') + '</td><td>' + connCell(e.online) + '</td><td>' + (e.online && e.locked ? '<span class="pill p-ok">Terkunci</span>' : '<span class="muted">tidak ada</span>') + '</td><td><button class="btn sm" data-act="edit" data-id="' + e.id + '">Ubah</button></td></tr>';
  }).join('') + '</tbody></table></div>';
  return h;
}
function layarTile(e) {
  var th = ui.thumbs[e.id], src = th ? 'data:image/jpeg;base64,' + th.data : '';
  return '<div class="scr" data-id="' + e.id + '" data-at="' + (th ? th.at : 0) + '" data-lock="' + (e.locked ? 1 : 0) + '"><div class="view">' + (src ? '<img alt="Layar ' + esc(e.name) + '" src="' + src + '">' : 'Menunggu tangkapan layar…') + (e.locked ? '<span class="lock pill p-ok" style="padding:2px 6px">' + ic('lock', 13) + '</span>' : '') + '</div><div class="cap"><span>' + esc(e.name) + '</span><span class="muted" style="font-weight:500">' + esc(e.user) + '</span></div></div>';
}

function vLayar() {
  var l = S.endpoints.filter(function (e) { return e.online; });
  ui.layarSig = l.map(function (e) { return e.id; }).join(',');
  var h = '<h1>Layar Ujian</h1><p class="lede">Pantauan layar siswa yang sedang online, diperbarui tiap beberapa detik. Gembok berarti situs terkunci layar penuh.</p>';
  if (!l.length) return h + '<div class="card empty">Belum ada unit online.</div>';
  return h + '<div class="screens" id="screens">' + l.map(layarTile).join('') + '</div>';
}
function patchLayar() {
  var l = S.endpoints.filter(function (e) { return e.online; });
  var sig = l.map(function (e) { return e.id; }).join(',');
  if (sig !== ui.layarSig) { $('view').innerHTML = vLayar(); return; }
  l.forEach(function (e) {
    var t = document.querySelector('.scr[data-id="' + e.id + '"]'), th = ui.thumbs[e.id];
    if (t && (t.dataset.at !== String(th ? th.at : 0) || t.dataset.lock !== (e.locked ? '1' : '0'))) { var n = document.createElement('div'); n.innerHTML = layarTile(e); t.replaceWith(n.firstChild); }
  });
}
function ensureThumbs() {
  if (ui.thumbBusy || !S) return;
  var need = S.endpoints.filter(function (e) {
    return e.online && e.thumbAt && ui.thumbMiss[e.id] !== e.thumbAt && (!ui.thumbs[e.id] || ui.thumbs[e.id].at < e.thumbAt);
  }).map(function (e) { return e.id; }).slice(0, 8);
  if (!need.length) return;
  ui.thumbBusy = true;
  api('POST', '/api/thumbsget', { ids: need }).then(function (r) {
    need.forEach(function (id) {
      if (r.thumbs[id]) ui.thumbs[id] = r.thumbs[id];
      else { var e = epById(id); ui.thumbMiss[id] = e ? e.thumbAt : 0; }
    });
  }).catch(function () {}).then(function () { ui.thumbBusy = false; if (ui.view === 'layar' && S) patchLayar(); });
}

function startLayarTimer() {
  stopLayarTimer();
  var go = function () { api('POST', '/api/thumbs/request', {}).catch(function () {}); };
  go(); ui.layarTimer = setInterval(go, 6000);
}

function stopLayarTimer() { if (ui.layarTimer) { clearInterval(ui.layarTimer); ui.layarTimer = null; } }

function vJalankan() {
  var s = scr(ui.pick) || S.scripts[0];
  var h = '<h1>Jalankan Skrip</h1><p class="lede">Pilih skrip, tentukan sasaran, lalu kirim. Unit yang sedang mati menjalankan perintah begitu online, selama belum melewati batas waktu (' + S.jobTimeoutMin + ' menit).</p>';
  h += '<div class="scripts" style="margin-bottom:20px">' + S.scripts.map(function (x) { return '<button class="sc' + (x.id === s.id ? ' on' : '') + '" data-pick="' + x.id + '"><b>' + esc(x.name) + '</b><span>' + esc(x.desc) + '</span></button>'; }).join('') + '</div>';
  h += '<div class="card pad" style="max-width:600px"><div class="field"><label for="tgt">Sasaran</label><select id="tgt" class="in"><option value="all"' + (ui.target === 'all' ? ' selected' : '') + '>Semua endpoint (' + S.endpoints.length + ')</option>';
  if (unassigned().length) h += '<option value="new"' + (ui.target === 'new' ? ' selected' : '') + '>Endpoint Baru (' + unassigned().length + ')</option>';
  S.groups.forEach(function (g) { h += '<option value="g:' + esc(g) + '"' + (ui.target === 'g:' + g ? ' selected' : '') + '>' + esc(g) + ' (' + inGroup(g).length + ')</option>'; });
  h += '<option value="ids"' + (ui.target === 'ids' ? ' selected' : '') + '>Pilih unit satu per satu…</option></select></div>';
  if (ui.target === 'ids') h += '<div class="field"><div class="picklist">' + S.endpoints.map(function (e) { return '<label><input type="checkbox" data-id="' + e.id + '"' + (ui.ids[e.id] ? ' checked' : '') + '>' + esc(e.name) + (e.online ? '' : ' <span class="muted">(mati)</span>') + '</label>'; }).join('') + '</div></div>';
  if (s.param) {
    var v = ui.vals[s.id] !== undefined ? ui.vals[s.id] : s.param.v;
    if (s.param.type === 'select') h += '<div class="field"><label for="prm">' + esc(s.param.l) + '</label><select id="prm" class="in">' + s.param.options.map(function (o) { return '<option value="' + esc(o[0]) + '"' + (o[0] === v ? ' selected' : '') + '>' + esc(o[1]) + '</option>'; }).join('') + '</select></div>';
    else h += '<div class="field"><label for="prm">' + esc(s.param.l) + '</label><input id="prm" class="in" value="' + esc(v) + '"' + (s.id === 'pesan' ? ' maxlength="200"' : '') + '></div>';
  }
  h += '<div id="runerr" class="err" hidden></div><button class="btn pri" id="run">' + ic('play', 15) + 'Jalankan ' + esc(s.name) + '</button></div>';
  return h;
}
function paramText(j) {
  if (j.sid === 'buka') return 'Situs ' + j.params.url;
  if (j.sid === 'pesan') return '“' + j.params.text + '”';
  if (j.sid === 'tutup') return j.params.mode === 'all' ? 'Semua browser' : 'Situs layar penuh terkunci';
  return 'Tanpa parameter';
}
function vRiwayat() {
  var j = ui.jobId && findJob(ui.jobId);
  if (j) return vJob(j);
  ui.jobId = null;
  var h = '<h1>Riwayat</h1><p class="lede">Semua perintah yang pernah dikirim, dari yang terbaru.</p>';
  if (!S.jobs.length) return h + '<div class="card empty">Belum ada perintah.</div>';
  return h + '<div class="card tbl"><table><thead><tr><th>Skrip</th><th>Dikirim</th><th>Berhasil</th><th>Status</th></tr></thead><tbody>' + S.jobs.map(jobRow).join('') + '</tbody></table></div>';
}
function vJob(j) {
  var c = cnt(j), n = j.n, pct = n ? c.Berhasil / n * 100 : 0, sc = scr(j.sid), tg = ui.detail[j.id];
  var h = '<h1>' + esc(j.name) + '</h1><p class="lede">' + esc(sc ? sc.desc : '') + '</p>';
  h += '<div class="card job"><dl class="kv"><dt>ID</dt><dd class="mono">' + esc(j.id) + '</dd><dt>Status</dt><dd><span class="pill ' + pillFor(j.status) + '">' + esc(j.status) + '</span></dd><dt>Dijadwalkan</dt><dd>' + dayText(j.created) + ', ' + hm(j.created) + ' WITA</dd><dt>Batas waktu</dt><dd>' + dayText(j.deadline) + ', ' + hm(j.deadline) + ' WITA</dd><dt>Parameter</dt><dd>' + esc(paramText(j)) + '</dd></dl>';
  h += '<div><div style="display:flex;align-items:flex-start;gap:12px;flex-wrap:wrap;justify-content:space-between"><div class="big">' + c.Berhasil + '<small>/' + n + '</small> <span style="font-size:15px;font-weight:600" class="muted">endpoint berhasil</span></div>' + (c.Menunggu ? '<button class="btn" data-act="cancel" data-id="' + esc(j.id) + '">✕ Batalkan yang belum jalan</button>' : '') + '</div>';
  h += '<div class="prog"><i style="width:' + pct + '%"></i></div><div style="display:flex;gap:8px;flex-wrap:wrap"><span class="pill p-ok">Berhasil ' + c.Berhasil + '</span>' + (c.Menunggu ? '<span class="pill p-wait">Menunggu ' + c.Menunggu + '</span>' : '') + (c.Gagal ? '<span class="pill p-bad">Gagal ' + c.Gagal + '</span>' : '') + (c.Dibatalkan ? '<span class="pill p-mute">Dibatalkan ' + c.Dibatalkan + '</span>' : '') + (c.Kedaluwarsa ? '<span class="pill p-mute">Kedaluwarsa ' + c.Kedaluwarsa + '</span>' : '') + '</div>';
  if (c.Menunggu) h += '<p class="muted" style="margin:12px 0 0;font-size:13px">Menunggu laporan dari endpoint… endpoint yang mati akan menjalankan perintah begitu online, selama belum lewat batas waktu.</p>';
  h += '</div></div><div class="card tbl" style="margin-top:16px"><table><thead><tr><th>Endpoint</th><th>Grup</th><th>Koneksi</th><th>Status</th><th>Keterangan</th><th>Diperbarui</th></tr></thead><tbody>';
  if (!tg) h += '<tr><td colspan="6" class="muted">Memuat rincian…</td></tr>';
  else h += tg.map(function (t) {
    var e = epById(t.epId);
    return '<tr><td><b>' + esc(e ? e.name : t.epName) + '</b></td><td>' + (e ? (e.group ? esc(e.group) : '<span class="muted">–</span>') : '<span class="muted">dihapus</span>') + '</td><td>' + (e ? connCell(e.online) : '<span class="muted">–</span>') + '</td><td><span class="pill ' + pillFor(t.state) + '">' + esc(t.state) + '</span></td><td>' + esc(t.note || '–') + '</td><td class="muted">' + hm(t.time) + '</td></tr>';
  }).join('');
  return h + '</tbody></table></div>';
}
function dayText(ms) {
  var f = function (d) { return new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(d); };
  return f(new Date(ms)) === f(new Date()) ? 'Hari ini' : new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', timeZone: TZ }).format(new Date(ms));
}

function vPustaka() {
  return '<h1>Pustaka Skrip</h1><p class="lede">Daftar perintah yang bisa dikirim ke endpoint. Agen hanya menjalankan perintah dari daftar ini, bukan perintah bebas.</p><div class="card tbl"><table><thead><tr><th>Skrip</th><th>Fungsi</th><th>Parameter</th></tr></thead><tbody>' + S.scripts.map(function (s) { return '<tr><td><b>' + esc(s.name) + '</b></td><td>' + esc(s.desc) + '</td><td>' + (s.param ? esc(s.param.l) : '<span class="muted">–</span>') + '</td></tr>'; }).join('') + '</tbody></table></div>';
}
function pagesBase() { return location.origin + location.pathname.replace(/[^\/]*$/, ''); }
function installCmd() {
  var b = pagesBase();
  return 'powershell -NoProfile -ExecutionPolicy Bypass -Command "[Net.ServicePointManager]::SecurityProtocol=[Net.SecurityProtocolType]::Tls12; iwr -UseBasicParsing \'' + b + 'agent/install.ps1\' -OutFile $env:TEMP\\pl-install.ps1; & $env:TEMP\\pl-install.ps1 -Api \'' + apiUrl() + '\' -Code \'' + S.labCode + '\' -Group \'' + ui.installGroup + '\' -Source \'' + b + 'agent/agent.ps1\'"';
}
function vAgen() {
  var h = '<h1>Pasang Agen</h1><p class="lede">Agen adalah program kecil di komputer siswa. Setelah terpasang, unit muncul otomatis di dasbor, lalu bisa diberi perintah dan dipindah antar grup. Komputer siswa perlu terhubung ke internet.</p>';
  h += '<div class="grid2"><div class="card pad"><h2>Tambah unit baru</h2><div class="field"><label for="ig">Masukkan unit ke grup</label><select id="ig" class="in"><option value="">Endpoint Baru (atur grup nanti)</option>' + groupOptions(ui.installGroup, false) + '</select></div>';
  h += '<ol class="steps"><li>Di komputer siswa, buka <b>Command Prompt</b> atau <b>PowerShell</b>. Pakai &quot;Run as administrator&quot; agar agen aktif untuk semua pengguna di PC itu.</li><li>Tempel perintah ini lalu tekan Enter.</li><li>Unit muncul di dasbor dalam setengah menit.</li></ol>';
  h += '<div class="code" id="cmdbox">' + esc(installCmd()) + '</div><button class="btn" data-act="copycmd">Salin perintah</button>';
  h += '<p class="muted" style="font-size:13px;margin:14px 0 0">Mencopot agen: jalankan <span class="mono">agent/uninstall.ps1</span> di komputer itu, lalu hapus unitnya dari dasbor.</p></div>';
  h += '<div class="card pad"><h2>Kode lab</h2><div class="code" style="font-size:20px;text-align:center">' + esc(S.labCode) + '</div><p class="muted" style="font-size:13px">Kode ini diminta agen saat mendaftar. Agen yang sudah terdaftar tetap jalan bila kode diganti.</p><button class="btn" data-act="regen">Buat kode baru</button>';
  var u = unassigned();
  h += '<h2 style="margin-top:22px">Menunggu grup (' + u.length + ')</h2>' + (u.length ? '<div style="display:flex;flex-direction:column;gap:8px">' + u.map(function (e) { return '<div style="display:flex;gap:10px;align-items:center"><span class="dot' + (e.online ? ' on' : '') + '"></span><b>' + esc(e.name) + '</b><button class="btn sm" data-act="edit" data-id="' + e.id + '" style="margin-left:auto">Atur grup</button></div>'; }).join('') + '</div>' : '<span class="muted">Tidak ada unit yang menunggu.</span>') + '</div></div>';
  return h;
}
function vPengaturan() {
  return '<h1>Pengaturan</h1><p class="lede">Atur nama lab dan batas waktu perintah.</p><div class="grid2"><div class="card pad"><div class="field"><label for="lab">Nama laboratorium</label><input id="lab" class="in" maxlength="60" value="' + esc(S.labName) + '"></div><div class="field"><label for="batas">Batas waktu perintah (menit)</label><input id="batas" class="in" type="number" min="1" max="1440" value="' + S.jobTimeoutMin + '"><span class="hint">Perintah untuk unit yang masih mati dibatalkan otomatis setelah batas ini.</span></div><div id="seterr" class="err" hidden></div><button class="btn pri" data-act="savecfg">Simpan</button></div>' +
    '<div class="card pad"><h2>Kata sandi &amp; alamat API</h2><p class="muted" style="margin-top:0">Kata sandi proktor diatur di Apps Script: Project Settings, Script properties, <span class="mono">ADMIN_PASSWORD</span>. Ubah nilainya di sana, lalu masuk lagi.</p><div class="field"><label>Alamat API yang dipakai</label><div class="code" style="margin:0">' + esc(apiUrl()) + '</div></div></div></div>';
}

function vPanduan() {
  return '<h1>Panduan &amp; Kode</h1><p class="lede">Alur singkat menjalankan ujian.</p><div class="card pad"><ol class="steps"><li>Tambah unit lewat <b>Pasang Agen</b>. Pilih grupnya langsung, atau atur nanti dari <b>Endpoint Baru</b>.</li><li>Buat grup baru kapan saja dengan <b>+ Grup baru</b>, misalnya untuk lab atau kelas yang baru.</li><li>Kirim <b>#Buka Situs</b> ke grup yang ujian agar LMS terbuka terkunci layar penuh.</li><li>Pantau di <b>Layar Ujian</b>.</li><li>Setelah selesai, kirim <b>#Tutup Browser</b>, lalu <b>#Matikan PC</b> bila perlu.</li><li>Hasil tiap unit ada di <b>Riwayat</b>.</li></ol></div>';
}
var VIEWS = { dashboard: vDashboard, endpoint: vEndpoint, layar: vLayar, jalankan: vJalankan, riwayat: vRiwayat, pustaka: vPustaka, agen: vAgen, pengaturan: vPengaturan, panduan: vPanduan };

function render() {
  sidebar(); crumbs(); clock();
  if (ui.view === 'layar') startLayarTimer(); else stopLayarTimer();
  $('view').innerHTML = VIEWS[ui.view]();
}
function refresh() {
  if (!S) return;
  if (ui.view === 'layar') { sidebar(); crumbs(); clock(); patchLayar(); return; }
  if (['dashboard', 'endpoint', 'riwayat'].indexOf(ui.view) > -1) render(); else { sidebar(); crumbs(); clock(); }
}
function go(v, o) {
  o = o || {};
  ui.view = v; ui.jobId = o.job || null;
  if (o.filter) ui.filter = o.filter;
  document.body.classList.remove('open');
  try { if (location.hash !== '#' + v) history.replaceState(null, '', '#' + v); } catch (e) {}
  render(); window.scrollTo(0, 0);
  if (v === 'riwayat' && ui.jobId) loadDetail(ui.jobId);
}

/* ---------- interaksi ---------- */
function done(msg) { return function () { if (msg) toast(msg); }; }
document.addEventListener('click', function (ev) {
  var el = ev.target.closest('[data-go],[data-filter],[data-job],[data-pick],[data-act],[data-sel],[data-selall],#run,#themebtn,#burger,#scrim');
  if (!el) return;
  var d = el.dataset;
  if (el.id === 'burger') { document.body.classList.add('open'); return; }
  if (el.id === 'scrim') { document.body.classList.remove('open'); return; }
  if (el.id === 'themebtn') { var r = document.documentElement, t = r.getAttribute('data-theme'); var dark = t ? t === 'dark' : !matchMedia('(prefers-color-scheme: light)').matches; r.setAttribute('data-theme', dark ? 'light' : 'dark'); return; }
  if (d.sel !== undefined) { if (el.checked) ui.sel[d.sel] = true; else delete ui.sel[d.sel]; render(); return; }
  if (d.selall !== undefined) {
    var f = ui.filter, g = f.indexOf('g:') === 0 ? f.slice(2) : null;
    var list = f === 'all' ? S.endpoints : f === 'new' ? unassigned() : inGroup(g);
    list.forEach(function (e) { if (el.checked) ui.sel[e.id] = true; else delete ui.sel[e.id]; }); render(); return;
  }
  if (d.act) { act(d.act, d, el); return; }
  if (d.pick) { snapshotForm(); ui.pick = d.pick; render(); return; }
  if (d.job) { go('riwayat', { job: d.job }); return; }
  if (d.go) { if (d.ig !== undefined) ui.installGroup = d.ig; go(d.go, { filter: d.filter }); return; }
  if (d.filter) { ui.filter = d.filter; render(); return; }
  if (el.id === 'run') runJob();
});
document.addEventListener('change', function (ev) {
  var el = ev.target;
  if (el.id === 'tgt') { snapshotForm(); ui.target = el.value; render(); }
  else if (el.id === 'ig') { ui.installGroup = el.value; $('cmdbox').textContent = installCmd(); }
});
function snapshotForm() {
  var p = $('prm'), s = scr(ui.pick);
  if (p && s) ui.vals[s.id] = p.value;
  var t = $('tgt'); if (t) ui.target = t.value;
  document.querySelectorAll('.picklist input[data-id]').forEach(function (c) { if (c.checked) ui.ids[c.dataset.id] = true; else delete ui.ids[c.dataset.id]; });
}
function runJob() {
  snapshotForm();
  var s = scr(ui.pick), tg = ui.target, target;
  if (tg === 'all') target = { type: 'all' };
  else if (tg === 'new') target = { type: 'group', group: '' };
  else if (tg === 'ids') target = { type: 'ids', ids: Object.keys(ui.ids).filter(function (k) { return epById(k); }) };
  else target = { type: 'group', group: tg.slice(2) };
  var params = {}; if (s.param) params[s.param.k] = ui.vals[s.id] !== undefined ? ui.vals[s.id] : s.param.v;
  var btn = $('run'); btn.disabled = true;
  api('POST', '/api/jobs', { sid: s.id, params: params, target: target }).then(function (r) {
    return api('GET', '/api/state').then(function (st) { S = st; toast('Perintah dikirim'); go('riwayat', { job: r.id }); });
  }).catch(function (e) { var b = $('runerr'); b.textContent = e.message; b.hidden = false; btn.disabled = false; });
}
function selectedIds() {
  var f = ui.filter, g = f.indexOf('g:') === 0 ? f.slice(2) : null;
  var list = f === 'all' ? S.endpoints : f === 'new' ? unassigned() : inGroup(g);
  return list.filter(function (e) { return ui.sel[e.id]; }).map(function (e) { return e.id; });
}
function act(a, d) {
  if (a === 'newgroup') return newGroupDlg();
  if (a === 'rengroup') return renameGroupDlg(d.g);
  if (a === 'delgroup') return deleteGroupDlg(d.g);
  if (a === 'edit') return editEndpointDlg(d.id);
  if (a === 'move') return moveDlg(selectedIds());
  if (a === 'delep') return deleteEndpointsDlg(selectedIds());
  if (a === 'copycmd') return copyText(installCmd());
  if (a === 'logout') return api('POST', '/api/logout', {}).then(showLogin);
  if (a === 'cancel') return api('POST', '/api/jobs/' + d.id + '/cancel', {}).then(done('Perintah yang belum jalan dibatalkan')).catch(function (e) { toast(e.message); });
  if (a === 'regen') return openDialog('Buat kode lab baru?', '<p>Agen baru harus memakai kode baru. Agen yang sudah terpasang tidak terpengaruh.</p>', 'Buat kode baru', function () { return api('POST', '/api/labcode/regenerate', {}).then(function () { return api('GET', '/api/state'); }).then(function (s) { S = s; render(); toast('Kode lab diganti'); }); });
  if (a === 'savecfg') return api('POST', '/api/settings', { labName: $('lab').value, jobTimeoutMin: $('batas').value }).then(function () { $('seterr').hidden = true; toast('Pengaturan disimpan'); }).catch(function (e) { $('seterr').textContent = e.message; $('seterr').hidden = false; });
}
window.addEventListener('hashchange', function () { var v = location.hash.slice(1); if (S && VIEWS[v] && v !== ui.view) go(v); });
setInterval(clock, 15000);
start();
})();
