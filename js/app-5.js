
/* ===== MENU SAMPING ===== */
(function () {
  var $ = function (id) { return document.getElementById(id); };
  var body = document.body;
  function open() {
    $('drawerKennel').textContent = ($('headerKennelBadge') || {}).textContent || '';
    $('drawerUser').textContent = ($('activeUserLabel') || {}).textContent.replace('▾', '').trim();
    var C = window.GT_CONFIG || {}, url = /^https?:\/\//i.test(C.donateUrl || '') ? C.donateUrl : '';
    $('drawerSupport').innerHTML = '';
    if (url) { var a = document.createElement('a'); a.className = 'drawer-item'; a.href = url; a.target = '_blank'; a.rel = 'noopener'; a.textContent = '💚 Dukung Developer'; $('drawerSupport').appendChild(a); }
    body.classList.add('drawer-open'); $('sideDrawer').setAttribute('aria-hidden', 'false');
  }
  function close() { body.classList.remove('drawer-open'); $('sideDrawer').setAttribute('aria-hidden', 'true'); }
  $('btnDrawer').addEventListener('click', open);
  $('drawerClose').addEventListener('click', close);
  $('drawerOverlay').addEventListener('click', close);
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') close(); });
  $('sideDrawer').addEventListener('click', function (e) {
    var b = e.target.closest('.drawer-item'); if (!b) return;
    if (b.dataset.go) {
      var t = document.querySelector('#mainTabs .tab-btn[data-tab="' + b.dataset.go + '"]');
      if (t) { t.click(); window.scrollTo({ top: 0, behavior: 'smooth' }); }
      close();
    } else if (b.dataset.click) {
      close(); var el = $(b.dataset.click); if (el) setTimeout(function () { el.click(); }, 120);
    } else if (b.tagName === 'A') close();
  });
})();
