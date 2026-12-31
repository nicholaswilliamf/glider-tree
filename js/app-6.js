
/* ===== v1.8: form ramah (pilihan tombol, chip morph, aturan RIP) ===== */
(function () {
  var $ = function (id) { return document.getElementById(id); };
  function seg(id, labels) {
    var sel = $(id); if (!sel || sel._seg) return;
    var box = document.createElement('div'); box.className = 'seg';
    Array.prototype.forEach.call(sel.options, function (o, i) { var b = document.createElement('button'); b.type = 'button'; b.dataset.v = o.value; b.textContent = labels[i] || o.textContent; box.appendChild(b); });
    sel.parentNode.insertBefore(box, sel); sel.classList.add('seg-hidden'); sel._seg = box;
    sel._sync = function () { box.querySelectorAll('button').forEach(function (b) { b.classList.toggle('active', b.dataset.v === sel.value); }); };
    box.addEventListener('click', function (e) { var b = e.target.closest('button'); if (!b || b.disabled) return; sel.value = b.dataset.v; sel.dispatchEvent(new Event('change', { bubbles: true })); sel._sync(); });
    sel.addEventListener('change', sel._sync);
  }
  seg('fieldSex', ['♂ Jantan', '♀ Betina', '? Belum tahu']);
  seg('fieldPublicStatus', ['Tidak dijual', 'Open Adopt', 'Booked']);

  var ms = $('fieldMorphSelect'), row = document.createElement('div'); row.className = 'chip-row';
  ['Classic Grey', 'Leucistic', 'Mosaic', 'Platinum', 'White Face', 'Albino'].forEach(function (m) {
    var b = document.createElement('button'); b.type = 'button'; b.className = 'mini-chip'; b.textContent = m; b.dataset.m = m; row.appendChild(b);
  });
  ms.parentNode.insertBefore(row, ms.nextSibling);
  function syncChips() { row.querySelectorAll('.mini-chip').forEach(function (b) { b.classList.toggle('active', b.dataset.m === ms.value); }); }
  row.addEventListener('click', function (e) { var b = e.target.closest('.mini-chip'); if (!b) return; ms.value = b.dataset.m; ms.dispatchEvent(new Event('change', { bubbles: true })); syncChips(); });
  ms.addEventListener('change', syncChips);

  function rip() {
    var dod = $('fieldDod').value, sel = $('fieldPublicStatus');
    if (dod && sel.value !== 'private') { sel.value = 'private'; sel.dispatchEvent(new Event('change', { bubbles: true })); }
    sel._seg.querySelectorAll('button').forEach(function (b) { b.disabled = !!dod && b.dataset.v !== 'private'; });
    $('ripHint').style.display = dod ? 'block' : 'none'; sel._sync();
  }
  $('fieldDod').addEventListener('input', rip); $('fieldDod').addEventListener('change', rip);
  var modal = $('gliderModal');
  new MutationObserver(function () { if (modal.classList.contains('open')) { $('fieldSex')._sync(); syncChips(); rip(); } }).observe(modal, { attributes: true, attributeFilter: ['class'] });
})();
