
/* ===== MENU KARTU + FORUM + KREDIT/DONASI ===== */
var GT_CONFIG = {
  devName: "Nicholas",                 // GANTI: nama Anda
  devTagline: "Developer GliderTree — dibuat untuk komunitas breeder Sugar Glider Indonesia.",
  donateUrl: "https://saweria.co/nicholaswilliamf",                       // ISI: link Saweria / Trakteer, mis. https://saweria.co/namaanda
  donateLabel: "Traktir Developer ☕",
  qrisImage: "qris.png",                       // ISI (opsional): nama file gambar QRIS di repo, mis. "qris.png"
  contactUrl: "https://wa.me/qr/7CKTGWBOSDBRA1",                      // ISI (opsional): link WhatsApp/Instagram
  contactLabel: "Hubungi Developer",
  contactEmail: "nicholaswilliamf@gmail.com"                     // ISI (opsional): email untuk urusan privasi/hapus data
};
(function () {
  document.addEventListener('click', function (e) {
    var btn = e.target.closest('.card-more-btn');
    document.querySelectorAll('.card-menu.open').forEach(function (m) { if (!btn || m !== btn.nextElementSibling) m.classList.remove('open'); });
    if (btn) { btn.nextElementSibling.classList.toggle('open'); return; }
    if (e.target.closest('.card-menu .btn')) setTimeout(function () { document.querySelectorAll('.card-menu.open').forEach(function (m) { m.classList.remove('open'); }); }, 0);
  });

  document.addEventListener('click', function (e) {
    var b = e.target.closest('.catalog-share'); if (!b) return;
    var url = location.origin + location.pathname + '?page=katalog' + (b.dataset.key ? '&joey=' + encodeURIComponent(b.dataset.key) : '');
    var text = 'Joey ' + b.dataset.name + ' (' + b.dataset.morph + ') dari ' + b.dataset.kennel + ' — lihat di katalog GliderTree';
    if (navigator.share) navigator.share({ title: 'GliderTree', text: text, url: url }).catch(function () {});
    else window.appCopyFallback(text + ' ' + url);
  });
  document.addEventListener('click', function (e) {
    var k = e.target.closest('.catalog-kennel'); if (!k || !k.dataset.kennel) return;
    var q = document.getElementById('catSearch'); q.value = k.dataset.kennel; q.dispatchEvent(new Event('input', { bubbles: true }));
    document.getElementById('catalogFilters').scrollIntoView({ behavior: 'smooth', block: 'start' });
  });
  (function () {
    var j = new URLSearchParams(location.search).get('joey'), g = document.getElementById('publicCatalogGrid'); if (!j || !g) return;
    var done = false;
    new MutationObserver(function () { if (done) return; var el = document.getElementById('joey-' + j); if (el) { done = true; el.scrollIntoView({ behavior: 'smooth', block: 'center' }); el.classList.add('joey-flash'); } }).observe(g, { childList: true });
  })();
  var C = GT_CONFIG, CATS = ['Umum', 'Tanya Pemula', 'Kesehatan', 'Genetika', 'Pakan & Kandang'];
  var $ = function (id) { return document.getElementById(id); };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var ago = function (d) { var s = (Date.now() - new Date(d)) / 1000; return s < 60 ? 'baru saja' : s < 3600 ? Math.floor(s / 60) + ' mnt lalu' : s < 86400 ? Math.floor(s / 3600) + ' jam lalu' : Math.floor(s / 86400) + ' hari lalu'; };
  var safeUrl = function (u) { return /^https?:\/\//i.test(u) ? u : ''; };

  var side = $('fSide');
  var donate = safeUrl(C.donateUrl), contact = safeUrl(C.contactUrl);
  side.innerHTML =
    '<div class="forum-card"><h3>📜 Aturan Singkat</h3><ul><li>Saling menghargai sesama breeder.</li><li>Untuk masalah kesehatan serius, tetap hubungi dokter hewan eksotis.</li><li>Dilarang spam dan penipuan.</li></ul></div>' +
    '<div class="forum-card"><h3>💚 Dukung GliderTree</h3><p>' + esc(C.devTagline) + '</p><p style="margin-top:6px;">Dikembangkan oleh <strong>' + esc(C.devName) + '</strong>. Aplikasi ini gratis. Dukunganmu membantu biaya server dan fitur baru.</p>' +
    '<div class="forum-row" style="margin-top:10px;">' + (donate ? '<a class="btn btn-primary btn-sm" target="_blank" rel="noopener" href="' + esc(donate) + '">' + esc(C.donateLabel) + '</a>' : '') +
    (contact ? '<a class="btn btn-secondary btn-sm" target="_blank" rel="noopener" href="' + esc(contact) + '">' + esc(C.contactLabel) + '</a>' : '') + '</div>' +
    (C.qrisImage ? '<img src="' + esc(C.qrisImage) + '" alt="QRIS donasi">' : '') +
    (!donate && !C.qrisImage ? '<p style="margin-top:8px;font-style:italic;">Link donasi belum diatur.</p>' : '') + '</div>';
  $('gtFootCredit').innerHTML = 'Dibuat dengan 💚 oleh <strong>' + esc(C.devName) + '</strong>' + ' · <a href="#" data-support>Dukung</a>' + ' · <a href="#" data-legal="terms">Syarat</a> · <a href="#" data-legal="privacy">Privasi</a> · <span title="Versi aplikasi">v2.1</span>';

  // Jendela dukungan (menu, footer, dan bawah sertifikat)
  document.body.insertAdjacentHTML('beforeend', '<div class="modal-backdrop" id="supportModal"><div class="modal-card" style="max-width:360px;text-align:center;">' +
    '<div class="modal-header"><h2>💚 Dukung GliderTree</h2><button type="button" class="close-btn" aria-label="Tutup">&times;</button></div>' +
    '<p style="font-size:.85rem;">Donasi sukarela untuk pengembang aplikasi (' + esc(C.devName) + '), <strong>bukan pembayaran glider</strong>.</p>' +
    (C.qrisImage ? '<img src="' + esc(C.qrisImage) + '" alt="QRIS donasi" style="width:100%;max-width:240px;margin:12px auto;display:block;border-radius:12px;">' : '') +
    (donate ? '<a class="btn btn-primary btn-sm" target="_blank" rel="noopener" href="' + esc(donate) + '">' + esc(C.donateLabel) + '</a>' : '') + '</div></div>');
  var support = $('supportModal');
  support.addEventListener('click', function (e) { if (e.target === support || e.target.closest('.close-btn')) support.classList.remove('open'); });
  document.addEventListener('click', function (e) {
    if (!e.target.closest('[data-support]')) return;
    e.preventDefault();
    document.body.classList.remove('drawer-open');
    var menu = $('accountDropdown'); if (menu) menu.classList.remove('open');
    support.classList.add('open');
  });

  var isAdmin = false, sb = null, user = null, cat = 'ALL', openId = null, loaded = false, timer = null;
  var SB_URL = 'https://affodfrwqlmwatvunndv.supabase.co', SB_KEY = 'sb_publishable_GnBdkVcKRkVZ8S6h1taV1Q_TsF4kAQP';
  var name = function () { var m = (user && user.user_metadata) || {}; return (m.kennel_name || m.full_name || m.name || (user && user.email ? user.email.split('@')[0] : 'Breeder')).slice(0, 60); };

  async function loadRegistry() {
    if (!sb) return;
    var r = await sb.from('morph_registry').select('label,mode').eq('status', 'verified'); if (r.error) return;
    var m = {}; (r.data || []).forEach(function (x) { m[x.label.toLowerCase()] = { label: x.label, mode: x.mode }; });
    window.GT_MORPH_REG = m; window.dispatchEvent(new Event('gt-registry'));
  }
  window.gtSuggestMorph = async function (label, mode) {
    if (!sb || !user) return window.gtToast('Masuk dulu untuk mengusulkan morph.');
    var r = await sb.from('morph_registry').insert({ label: label, mode: mode, status: 'pending' });
    window.gtToast(r.error ? (r.error.code === '23505' ? 'Morph itu sudah ada atau sedang diusulkan.' : /Terlalu banyak/.test(r.error.message || '') ? r.error.message : 'Gagal mengirim usulan.') : 'Usulan terkirim. Admin akan memeriksa dulu ya.');
  };
  async function showMorphs() {
    var r = await sb.from('morph_registry').select('*').in('status', ['pending', 'verified']).order('created_at', { ascending: false }).limit(100), rows = r.data || [];
    var row = function (x) {
      return '<article class="fp"><div class="fp-meta"><span class="fp-tag">' + (x.status === 'pending' ? 'Usulan' : 'Resmi') + '</span><b>' + esc(x.label) + '</b><span>' + (x.mode === 'rec' ? 'Resesif' : 'Dominan') + '</span><span>· ' + ago(x.created_at) + '</span></div><div class="forum-row" style="margin-top:8px;">' +
        (x.status === 'pending'
          ? '<button type="button" class="btn btn-primary btn-xs" data-morph="dom" data-id="' + esc(x.id) + '">✓ Dominan</button><button type="button" class="btn btn-primary btn-xs" data-morph="rec" data-id="' + esc(x.id) + '">✓ Resesif</button><button type="button" class="btn btn-secondary btn-xs" data-morph="no" data-id="' + esc(x.id) + '">Tolak</button>'
          : '<button type="button" class="btn btn-danger btn-xs" data-morph="del" data-id="' + esc(x.id) + '">Hapus</button>') + '</div></article>';
    };
    $('fList').innerHTML = '<div class="forum-note"><b>🧬 Daftar morph resmi</b><br>Morph di sini dikenali simulasi dengan pola pewarisan yang kamu tentukan. Usulan dari pengguna muncul sebagai “Usulan”.</div>' +
      '<form class="forum-compose" id="morphAdd"><input class="form-control" id="morphAddLabel" maxlength="40" required placeholder="Nama morph, mis. Melanistic"><div class="seg" id="morphAddMode"><button type="button" data-v="dom" class="active">Dominan</button><button type="button" data-v="rec">Resesif</button></div><button class="btn btn-primary btn-sm" type="submit">Tambah morph resmi</button></form>' +
      (rows.map(row).join('') || '<div class="forum-note">Belum ada morph atau usulan.</div>');
  }
  async function checkAdmin() { isAdmin = false; if (!user || !sb) return; try { var r = await sb.rpc('is_forum_admin'); isAdmin = r.data === true; } catch (e) {} }
  function pickReason() {
    return new Promise(function (res) {
      var w = document.createElement('div'); w.className = 'app-dialog-backdrop';
      w.innerHTML = '<div class="app-dialog"><p><b>Laporkan konten ini?</b><br>Pilih alasan:</p><div class="forum-row" style="flex-direction:column;">' +
        ['Spam', 'Kasar / menyinggung', 'Penipuan', 'Lainnya'].map(function (r) { return '<button type="button" class="btn btn-secondary btn-sm" data-r="' + r + '">' + r + '</button>'; }).join('') +
        '<button type="button" class="btn btn-ghost btn-sm" data-r="">Batal</button></div></div>';
      w.addEventListener('click', function (e) { var b = e.target.closest('[data-r]'); if (b || e.target === w) { w.remove(); res(b ? b.dataset.r : ''); } });
      document.body.appendChild(w);
    });
  }
  async function report(key) {
    var a = key.split(':'), reason = await pickReason(); if (!reason) return;
    var r = await sb.from('forum_reports').insert({ target_type: a[0], target_id: a[1], reason: reason });
    window.gtToast(r.error ? (r.error.code === '23505' ? 'Anda sudah melaporkan ini.' : 'Gagal mengirim laporan.') : 'Laporan terkirim. Terima kasih!');
  }
  async function showReports() {
    var r = await sb.from('forum_reports').select('*').order('created_at', { ascending: false }).limit(50), rows = r.data || [];
    var pid = rows.filter(function (x) { return x.target_type === 'post'; }).map(function (x) { return x.target_id; });
    var cid = rows.filter(function (x) { return x.target_type === 'comment'; }).map(function (x) { return x.target_id; });
    var P = pid.length ? (await sb.from('forum_posts').select('id,title,body,author_name').in('id', pid)).data || [] : [];
    var Cm = cid.length ? (await sb.from('forum_comments').select('id,body,author_name').in('id', cid)).data || [] : [];
    $('fList').innerHTML = '<div class="forum-note"><b>🛡️ Laporan masuk (' + rows.length + ')</b></div>' + (rows.map(function (x) {
      var t = (x.target_type === 'post' ? P : Cm).filter(function (y) { return y.id === x.target_id; })[0];
      return '<article class="fp"><div class="fp-meta"><span class="fp-tag">' + (x.target_type === 'post' ? 'Topik' : 'Komentar') + '</span><span>Alasan: <b>' + esc(x.reason) + '</b></span><span>· ' + ago(x.created_at) + '</span></div>' +
        '<div class="fp-body">' + (t ? esc((t.title ? t.title + ' — ' : '') + (t.author_name || '') + ': ' + t.body.slice(0, 160)) : '(konten sudah dihapus)') + '</div>' +
        '<div class="forum-row" style="margin-top:8px;">' + (t ? '<button type="button" class="btn btn-danger btn-xs" data-modact="del" data-type="' + esc(x.target_type) + '" data-id="' + esc(x.target_id) + '">Hapus konten</button>' : '') +
        '<button type="button" class="btn btn-secondary btn-xs" data-modact="ignore" data-rid="' + esc(x.id) + '">Abaikan</button></div></article>';
    }).join('') || '<div class="forum-note">Tidak ada laporan.</div>');
  }
  function chips() {
    $('fChips').innerHTML = ['ALL'].concat(CATS).map(function (c) { return '<button type="button" class="forum-chip' + (c === cat ? ' active' : '') + '" data-cat="' + esc(c) + '">' + (c === 'ALL' ? 'Semua' : esc(c)) + '</button>'; }).join('') + (isAdmin ? '<button type="button" class="forum-chip" id="fAdmin">🛡️ Laporan</button><button type="button" class="forum-chip" id="fMorph">🧬 Morph</button>' : '');
    $('fCat').innerHTML = CATS.map(function (c) { return '<option>' + esc(c) + '</option>'; }).join('');
  }
  function authUI() { $('fNewBtn').style.display = user ? '' : 'none'; $('fLogin').style.display = user ? 'none' : 'block'; if (!user) $('fCompose').style.display = 'none'; }

  async function load() {
    if (!sb) return;
    var q = sb.from('forum_posts').select('id,user_id,author_name,category,title,body,created_at,forum_comments(count)').order('created_at', { ascending: false }).limit(50);
    if (cat !== 'ALL') q = q.eq('category', cat);
    var r = await q;
    if (r.error) { $('fList').innerHTML = '<div class="forum-note">Forum belum bisa dimuat. Pastikan SQL forum sudah dijalankan di Supabase.</div>'; return; }
    $('fList').innerHTML = r.data.length ? r.data.map(function (p) {
      var n = p.forum_comments && p.forum_comments[0] ? p.forum_comments[0].count : 0;
      return '<article class="fp" data-id="' + esc(p.id) + '"><div class="fp-head"><div class="fp-meta"><span class="fp-tag">' + esc(p.category) + '</span><span>' + esc(p.author_name) + '</span><span>· ' + ago(p.created_at) + '</span><span>· 💬 ' + n + '</span>' +
        (user && (user.id === p.user_id || isAdmin) ? '<button type="button" class="fp-del" data-delpost="' + esc(p.id) + '">Hapus</button>' : '') + (user && user.id !== p.user_id ? '<button type="button" class="fp-del" data-rep="post:' + esc(p.id) + '">Laporkan</button>' : '') + '</div><div class="fp-title">' + esc(p.title) + '</div></div><div class="fp-detail" style="display:none;"><div class="fp-body">' + esc(p.body) + '</div><div class="fp-thread"></div></div></article>';
    }).join('') : '<div class="forum-note">Belum ada diskusi di kategori ini. Jadilah yang pertama membuat topik!</div>';
    if (openId) openThread(openId, true);
  }

  async function openThread(id, keep) {
    var art = document.querySelector('.fp[data-id="' + id + '"]'); if (!art) { openId = null; return; }
    var det = art.querySelector('.fp-detail');
    if (!keep && det.style.display === 'block') { det.style.display = 'none'; openId = null; return; }
    document.querySelectorAll('.fp-detail').forEach(function (d) { if (d !== det) d.style.display = 'none'; });
    det.style.display = 'block'; openId = id;
    var r = await sb.from('forum_comments').select('id,user_id,author_name,body,created_at').eq('post_id', id).order('created_at');
    var th = det.querySelector('.fp-thread');
    th.innerHTML = (r.data || []).map(function (c) {
      return '<div class="fc"><b>' + esc(c.author_name) + '</b><small>' + ago(c.created_at) + '</small>' + (user && (user.id === c.user_id || isAdmin) ? '<button type="button" class="fp-del" data-delcom="' + esc(c.id) + '">Hapus</button>' : '') + (user && user.id !== c.user_id ? '<button type="button" class="fp-del" data-rep="comment:' + esc(c.id) + '">Laporkan</button>' : '') + '<p>' + esc(c.body) + '</p></div>';
    }).join('') + (user ? '<form class="forum-row" data-comform="' + esc(id) + '"><input class="form-control" style="flex:1;min-width:0;" maxlength="1000" required placeholder="Tulis komentar…"><button class="btn btn-primary btn-sm" type="submit">Kirim</button></form>' : '<div class="forum-note">Masuk untuk berkomentar.</div>');
  }
  function refreshSoon() { clearTimeout(timer); timer = setTimeout(load, 600); }

  async function init() {
    if (sb || !window.supabase) return;
    sb = window.supabase.createClient(SB_URL, SB_KEY);
    var s = await sb.auth.getSession(); user = s.data.session ? s.data.session.user : null; await checkAdmin(); authUI();
    sb.auth.onAuthStateChange(function (_e, ses) { user = ses ? ses.user : null; checkAdmin().then(function () { authUI(); chips(); if (loaded) load(); }); loadRegistry(); });
    sb.channel('forum-live').on('postgres_changes', { event: '*', schema: 'public', table: 'forum_posts' }, refreshSoon)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'forum_comments' }, refreshSoon).subscribe();
  }
  setTimeout(function () { init().then(loadRegistry); }, 800);
  async function enter() { await init(); if (!loaded) { loaded = true; chips(); } authUI(); load(); }
  document.addEventListener('click', function (e) { if (e.target.closest('[data-tab="forum"],[data-go="forum"]')) setTimeout(enter, 50); });

  $('tab-forum').addEventListener('click', async function (e) {
    var t = e.target;
    var ch = t.closest('.forum-chip'); if (ch) { cat = ch.dataset.cat; chips(); load(); return; }
    if (t.id === 'fNewBtn') { $('fCompose').style.display = 'grid'; return; }
    if (t.id === 'fCancel') { $('fCompose').style.display = 'none'; return; }
    var dp = t.closest('[data-delpost]');
    if (dp) { if (await window.appConfirm('Hapus topik ini beserta komentarnya?')) { await sb.from('forum_posts').delete().eq('id', dp.dataset.delpost); load(); } return; }
    var dc = t.closest('[data-delcom]');
    if (dc) { await sb.from('forum_comments').delete().eq('id', dc.dataset.delcom); load(); return; }
    if (t.id === 'fMorph') { showMorphs(); return; }
    var sg = t.closest('#morphAddMode button'); if (sg) { sg.parentNode.querySelectorAll('button').forEach(function (x) { x.classList.toggle('active', x === sg); }); return; }
    var mo = t.closest('[data-morph]');
    if (mo) {
      var act = mo.dataset.morph, tb = sb.from('morph_registry');
      if (act === 'del') await tb.delete().eq('id', mo.dataset.id);
      else await tb.update(act === 'no' ? { status: 'rejected' } : { status: 'verified', mode: act }).eq('id', mo.dataset.id);
      await loadRegistry(); showMorphs(); return;
    }
    var rp = t.closest('[data-rep]'); if (rp) { report(rp.dataset.rep); return; }
    if (t.id === 'fAdmin') { showReports(); return; }
    var ma = t.closest('[data-modact]');
    if (ma) {
      if (ma.dataset.modact === 'del') { await sb.from(ma.dataset.type === 'post' ? 'forum_posts' : 'forum_comments').delete().eq('id', ma.dataset.id); await sb.from('forum_reports').delete().eq('target_id', ma.dataset.id); }
      else await sb.from('forum_reports').delete().eq('id', ma.dataset.rid);
      showReports(); return;
    }
    var head = t.closest('.fp-head'); if (head && !t.closest('.fp-del')) openThread(head.parentElement.dataset.id);
  });
  $('tab-forum').addEventListener('submit', async function (e) {
    if (e.target.id !== 'morphAdd') return; e.preventDefault();
    var label = $('morphAddLabel').value.trim(), mode = $('morphAddMode').querySelector('.active').dataset.v;
    var r = await sb.from('morph_registry').insert({ label: label, mode: mode, status: 'verified' });
    window.gtToast(r.error ? (r.error.code === '23505' ? 'Morph itu sudah ada.' : 'Gagal menambah morph.') : 'Morph resmi ditambahkan.');
    await loadRegistry(); showMorphs();
  });
  $('fCompose').addEventListener('submit', async function (e) {
    e.preventDefault(); if (!user) return;
    var r = await sb.from('forum_posts').insert({ author_name: name(), category: $('fCat').value, title: $('fTitle').value.trim(), body: $('fBody').value.trim() });
    if (r.error) return window.gtToast(/Terlalu banyak/.test(r.error.message || '') ? r.error.message : 'Gagal mengirim topik. Coba lagi.');
    $('fTitle').value = ''; $('fBody').value = ''; $('fCompose').style.display = 'none'; window.gtToast('Topik terkirim!'); load();
  });
  $('fList').addEventListener('submit', async function (e) {
    var f = e.target.closest('[data-comform]'); if (!f) return; e.preventDefault();
    var inp = f.querySelector('input'), v = inp.value.trim(); if (!v || !user) return;
    var r = await sb.from('forum_comments').insert({ post_id: f.dataset.comform, author_name: name(), body: v });
    if (r.error) return window.gtToast(/Terlalu banyak/.test(r.error.message || '') ? r.error.message : 'Gagal mengirim komentar.');
    inp.value = ''; openThread(f.dataset.comform, true);
  });
})();
