
  /* ===== UPGRADE: helper UI (dialog konfirmasi, bottom nav, Esc, PWA) ===== */
  window.appConfirm = function (message, okLabel) {
    return new Promise(function (resolve) {
      var wrap = document.createElement('div');
      wrap.className = 'app-dialog-backdrop';
      wrap.innerHTML = '<div class="app-dialog" role="alertdialog" aria-modal="true"><p></p><div class="app-dialog-actions">' +
        '<button type="button" class="btn btn-secondary" data-r="0">Batal</button>' +
        '<button type="button" class="btn btn-danger" data-r="1"></button></div></div>';
      wrap.querySelector('p').textContent = message;
      wrap.querySelector('[data-r="1"]').textContent = okLabel || 'Ya, Hapus';
      function done(v) { document.removeEventListener('keydown', onKey, true); wrap.remove(); resolve(v); }
      function onKey(e) { if (e.key === 'Escape') { e.stopPropagation(); done(false); } }
      wrap.addEventListener('click', function (e) {
        if (e.target === wrap) return done(false);
        var b = e.target.closest('[data-r]'); if (b) done(b.dataset.r === '1');
      });
      document.addEventListener('keydown', onKey, true);
      document.body.appendChild(wrap);
      wrap.querySelector('[data-r="0"]').focus();
    });
  };
  window.appTypeConfirm = function (message, word) {
    return new Promise(function (resolve) {
      var w = document.createElement('div'); w.className = 'app-dialog-backdrop';
      w.innerHTML = '<div class="app-dialog" role="alertdialog" aria-modal="true"><p></p><p style="margin-bottom:8px;">Ketik <b></b> untuk melanjutkan:</p><input class="form-control" autocomplete="off" style="margin-bottom:14px;"><div class="app-dialog-actions"><button type="button" class="btn btn-secondary" data-r="0">Batal</button><button type="button" class="btn btn-danger" data-r="1" disabled>Hapus Permanen</button></div></div>';
      w.querySelectorAll('p')[0].textContent = message; w.querySelector('b').textContent = word;
      var inp = w.querySelector('input'), ok = w.querySelector('[data-r="1"]');
      inp.addEventListener('input', function () { ok.disabled = inp.value.trim().toUpperCase() !== word; });
      w.addEventListener('click', function (e) { if (e.target === w) { w.remove(); return resolve(false); } var b = e.target.closest('[data-r]'); if (b && !b.disabled) { w.remove(); resolve(b.dataset.r === '1'); } });
      document.body.appendChild(w); inp.focus();
    });
  };
  window.appCopyFallback = function (text) {
    var ta = document.createElement('textarea'); ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select();
    var ok = false; try { ok = document.execCommand('copy'); } catch (e) {}
    ta.remove();
    window.gtToast(ok ? 'Link katalog tersalin!' : 'Gagal menyalin: ' + text);
  };
  window.gtToast = function (m) { var t = document.createElement('div'); t.className = 'toast show'; t.textContent = m; document.body.appendChild(t); setTimeout(function () { t.remove(); }, 3200); };
  window.alert = function (msg) { window.gtToast(String(msg)); };
  window.gtUndoToast = function (m, fn) {
    var t = document.createElement('div'); t.className = 'toast show'; t.style.cssText = 'display:flex;gap:12px;align-items:center;pointer-events:auto;';
    var sp = document.createElement('span'); sp.textContent = m;
    var b = document.createElement('button'); b.textContent = 'Urungkan'; b.style.cssText = 'background:#fff;color:#3B4730;border:0;border-radius:999px;padding:5px 14px;font:inherit;font-weight:700;cursor:pointer;';
    b.onclick = function () { t.remove(); fn(); };
    t.appendChild(sp); t.appendChild(b); document.body.appendChild(t); setTimeout(function () { t.remove(); }, 8000);
  };

  (function () {
    var nav = document.getElementById('bottomNav');
    if (nav) {
      nav.addEventListener('click', function (e) {
        var b = e.target.closest('button'); if (!b) return;
        if (b.id === 'bnAdd') { var f = document.getElementById('btnAddGlider'); if (f) f.click(); return; }
        var t = document.querySelector('#mainTabs .tab-btn[data-tab="' + b.dataset.go + '"]');
        if (t) { t.click(); window.scrollTo({ top: 0, behavior: 'smooth' }); }
      });
      var sync = function () {
        var active = document.querySelector('#mainTabs .tab-btn.active');
        var cur = active ? active.dataset.tab : 'cards';
        nav.querySelectorAll('[data-go]').forEach(function (n) { n.classList.toggle('active', n.dataset.go === cur); });
      };
      var tabs = document.getElementById('mainTabs');
      if (tabs) new MutationObserver(sync).observe(tabs, { subtree: true, attributes: true, attributeFilter: ['class'] });
      sync();
      var hdr = document.getElementById('appHeader'), mt = document.getElementById('mainTabs');
      var vis = function () {
        var on = hdr && !hdr.classList.contains('app-locked') && mt && mt.style.display !== 'none';
        nav.classList.toggle('app-locked', !on);
      };
      [hdr, mt].forEach(function (el) { if (el) new MutationObserver(vis).observe(el, { attributes: true, attributeFilter: ['class', 'style'] }); });
      vis();
    }
    document.addEventListener('click', function (e) {
      if (e.target.classList && e.target.classList.contains('modal-backdrop')) e.target.classList.remove('open');
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') document.querySelectorAll('.modal-backdrop.open').forEach(function (m) { m.classList.remove('open'); });
    });
    if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
      window.addEventListener('load', function () { navigator.serviceWorker.register('sw.js').catch(function () {}); });
    }
  })();
  