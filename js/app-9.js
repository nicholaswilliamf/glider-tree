
/* ===== v2.1: UI morph kustom + ikon SVG ===== */
(function () {
  var $ = function (id) { return document.getElementById(id); };
  ['A', 'B'].forEach(function (X) {
    var inp = $('sbMorphCustom' + X), box = $('sbModeBox' + X), seg = $('sbMode' + X), note = $('sbModeNote' + X), sug = $('sbSuggest' + X);
    function update() {
      var name = (inp.value || '').trim(), reg = (window.GT_MORPH_REG || {})[name.toLowerCase()];
      box.style.display = inp.style.display === 'none' ? 'none' : 'grid';
      seg.querySelectorAll('button').forEach(function (b) { b.disabled = !!reg; if (reg) b.classList.toggle('active', b.dataset.v === reg.mode); });
      if (reg) { note.innerHTML = '✓ Terverifikasi admin: <b>' + (reg.mode === 'rec' ? 'Resesif' : 'Dominan') + '</b>'; note.className = 'mode-note ok'; sug.style.display = 'none'; }
      else { note.textContent = name ? '⚠ Belum terverifikasi: hasil mengikuti pilihanmu di atas.' : 'Ketik nama morph dulu.'; note.className = 'mode-note warn'; sug.style.display = name.length >= 2 ? '' : 'none'; }
    }
    inp.addEventListener('input', update);
    new MutationObserver(update).observe(inp, { attributes: true, attributeFilter: ['style'] });
    window.addEventListener('gt-registry', function () { update(); inp.dispatchEvent(new Event('input', { bubbles: true })); });
    seg.addEventListener('click', function (e) { var b = e.target.closest('button'); if (!b || b.disabled) return; seg.querySelectorAll('button').forEach(function (x) { x.classList.toggle('active', x === b); }); inp.dispatchEvent(new Event('input', { bubbles: true })); });
    sug.addEventListener('click', function () { if (window.gtSuggestMorph) window.gtSuggestMorph(inp.value.trim(), seg.querySelector('.active').dataset.v); });
    update();
  });

  var P = {
    paw: '<circle cx="7.5" cy="9" r="1.7"/><circle cx="12" cy="6.5" r="1.7"/><circle cx="16.5" cy="9" r="1.7"/><circle cx="4.5" cy="13.5" r="1.5"/><path d="M12 11.5c-3 0-5.5 3-5.5 5.2 0 1.6 1.3 2.3 2.8 2.3 1 0 1.8-.5 2.7-.5s1.7.5 2.7.5c1.5 0 2.8-.7 2.8-2.3 0-2.2-2.5-5.2-5.5-5.2z"/>',
    dna: '<path d="M8 3c0 5 8 5 8 9s-8 4-8 9"/><path d="M16 3c0 5-8 5-8 9s8 4 8 9"/><path d="M9.2 6.5h5.6M9.2 17.5h5.6M8.5 12h7"/>',
    home: '<path d="M3 11l9-8 9 8"/><path d="M5 10v10h14V10"/><path d="M10 20v-6h4v6"/>',
    tree: '<circle cx="12" cy="5" r="2"/><circle cx="6" cy="18" r="2"/><circle cx="18" cy="18" r="2"/><path d="M12 7v4M12 11H6v5M12 11h6v5"/>',
    globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18"/>',
    chat: '<path d="M21 12a8 8 0 0 1-11.5 7.2L4 20l1-4.5A8 8 0 1 1 21 12z"/>',
    cal: '<rect x="3.5" y="5" width="17" height="16" rx="2"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
    scale: '<path d="M12 4v16M6 20h12M5 7h14"/><path d="M5 7l-3 6a3.2 3.2 0 0 0 6 0zM19 7l-3 6a3.2 3.2 0 0 0 6 0z"/>',
    doc: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h6"/>',
    pencil: '<path d="M4 20l1-4L16 5l3 3L8 19z"/><path d="M14 7l3 3"/>',
    trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6"/>',
    swap: '<path d="M4 8h14M14 4l4 4-4 4M20 16H6M10 12l-4 4 4 4"/>',
    bell: '<path d="M6 16v-5a6 6 0 0 1 12 0v5l2 2H4z"/><path d="M10 21h4"/>',
    moon: '<path d="M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5z"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5L19 19M5 19l1.5-1.5M17.5 6.5L19 5"/>',
    compass: '<circle cx="12" cy="12" r="9"/><path d="M15.5 8.5l-2 5-5 2 2-5z"/>',
    check: '<path d="M5 12.5l4.5 4.5L19 7"/>',
    warn: '<path d="M12 3l10 18H2z"/><path d="M12 10v5M12 18v.01"/>',
    lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
    leaf: '<path d="M5 19c0-9 5-14 15-15 0 10-5 15-14 15z"/><path d="M5 19l8-8"/>',
    heart: '<path d="M12 20s-8-5-8-11a4.5 4.5 0 0 1 8-2.5A4.5 4.5 0 0 1 20 9c0 6-8 11-8 11z"/>',
    save: '<path d="M5 3h11l3 3v15H5z"/><path d="M8 3v5h7V3M8 21v-7h8v7"/>',
    camera: '<path d="M4 8h3l2-3h6l2 3h3v12H4z"/><circle cx="12" cy="13" r="3.5"/>',
    scissors: '<circle cx="6" cy="6" r="2.5"/><circle cx="6" cy="18" r="2.5"/><path d="M8 7.5L20 18M8 16.5L20 6"/>',
    link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
    shield: '<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/>',
    door: '<path d="M14 4h5v16h-5M4 12h10M10 8l4 4-4 4"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 4-6 8-6s8 2 8 6"/>',
    gift: '<rect x="3.5" y="9" width="17" height="11" rx="1.5"/><path d="M3.5 13h17M12 9v11M12 9c-3 0-4-4-1-4 2 0 1 4 1 4zm0 0c3 0 4-4 1-4-2 0-1 4-1 4z"/>',
    search: '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    mega: '<path d="M4 10v4h3l8 4V6L7 10z"/><path d="M18 9c1.3.8 2 2 2 3s-.7 2.2-2 3"/>'
  };
  var M = { '🐾': 'paw', '🧬': 'dna', '🏠': 'home', '🌳': 'tree', '🌐': 'globe', '💬': 'chat', '📅': 'cal', '⚖': 'scale', '📜': 'doc', '📄': 'doc', '✏': 'pencil', '🗑': 'trash', '🤝': 'swap', '🔔': 'bell', '🌙': 'moon', '☀': 'sun', '🧭': 'compass', '✓': 'check', '⚠': 'warn', '🔒': 'lock', '🕊': 'leaf', '🌿': 'leaf', '💚': 'heart', '💾': 'save', '📷': 'camera', '✂': 'scissors', '🔗': 'link', '🛡': 'shield', '🚪': 'door', '👤': 'user', '🎂': 'gift', '🔍': 'search', '➕': 'plus', '📣': 'mega' };
  var RE = new RegExp('(' + Object.keys(M).map(function (k) { return k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }).join('|') + ')\uFE0F?', 'g');
  var SKIP = { SCRIPT: 1, STYLE: 1, TEXTAREA: 1, OPTION: 1, SELECT: 1, INPUT: 1, CANVAS: 1, TITLE: 1, NOSCRIPT: 1 };
  function icon(n) { var s = document.createElement('span'); s.className = 'ico'; s.setAttribute('aria-hidden', 'true'); s.innerHTML = '<svg viewBox="0 0 24 24">' + P[n] + '</svg>'; return s; }
  function proc(root) {
    var w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, { acceptNode: function (n) {
      var p = n.parentNode; if (!p || SKIP[p.nodeName] || (p.closest && p.closest('.ico,svg,option,select,textarea,.no-ico'))) return NodeFilter.FILTER_REJECT;
      RE.lastIndex = 0; return RE.test(n.nodeValue) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT; } });
    var list = [], n; while ((n = w.nextNode())) list.push(n);
    list.forEach(function (t) {
      var txt = t.nodeValue, frag = document.createDocumentFragment(), last = 0, m; RE.lastIndex = 0;
      while ((m = RE.exec(txt))) { if (m.index > last) frag.appendChild(document.createTextNode(txt.slice(last, m.index))); frag.appendChild(icon(M[m[1]])); last = m.index + m[0].length; }
      if (last < txt.length) frag.appendChild(document.createTextNode(txt.slice(last)));
      t.parentNode.replaceChild(frag, t);
    });
  }
  var pend = false;
  new MutationObserver(function () { if (pend) return; pend = true; requestAnimationFrame(function () { pend = false; proc(document.body); }); }).observe(document.body, { childList: true, subtree: true, characterData: true });
  proc(document.body);
})();
