
/* ===== v2.0: crop foto (geser + zoom, atau pakai foto utuh) ===== */
(function () {
  var ASP = { sq: 1, l: 4 / 3, p: 3 / 4 };
  window.gtCrop = function (file, opts) {
    opts = opts || {};
    return new Promise(function (resolve) {
      var url = URL.createObjectURL(file), img = new Image();
      img.onerror = function () { URL.revokeObjectURL(url); resolve(file); };
      img.onload = open; img.src = url;
      function open() {
        var w = document.createElement('div'); w.className = 'app-dialog-backdrop';
        w.innerHTML = '<div class="app-dialog crop-dialog" role="dialog" aria-modal="true"><h3 class="crop-title">Atur foto</h3>' +
          (opts.square ? '' : '<div class="seg crop-seg"><button type="button" data-a="sq" class="active">Kotak</button><button type="button" data-a="l">4:3</button><button type="button" data-a="p">3:4</button></div>') +
          '<canvas class="crop-stage"></canvas><label class="crop-zoom">Zoom <input type="range" min="1" max="3" step="0.01" value="1"></label><p class="crop-tip">Geser foto untuk pilih bagian yang dipakai.</p>' +
          '<div class="crop-actions"><button type="button" class="btn btn-secondary" data-x="cancel">Batal</button><button type="button" class="btn btn-secondary" data-x="full">Foto utuh</button><button type="button" class="btn btn-primary" data-x="ok">✂️ Pakai</button></div></div>';
        document.body.appendChild(w);
        var cv = w.querySelector('canvas'), ctx = cv.getContext('2d'), zoom = w.querySelector('input[type=range]'), a = 1;
        var S = Math.max(220, Math.min(340, window.innerWidth - 56)), dpr = window.devicePixelRatio || 1;
        cv.width = S * dpr; cv.height = S * dpr; cv.style.width = S + 'px'; cv.style.height = S + 'px';
        var ox = 0, oy = 0, z = 1, fw, fh, fx, fy;
        function sc() { return Math.max(fw / img.naturalWidth, fh / img.naturalHeight) * z; }
        function clamp() { var s = sc(), mx = Math.max(0, (img.naturalWidth * s - fw) / 2), my = Math.max(0, (img.naturalHeight * s - fh) / 2); ox = Math.max(-mx, Math.min(mx, ox)); oy = Math.max(-my, Math.min(my, oy)); }
        function draw() {
          var s = sc(), iw = img.naturalWidth * s, ih = img.naturalHeight * s;
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.fillStyle = '#222'; ctx.fillRect(0, 0, S, S);
          ctx.drawImage(img, S / 2 + ox - iw / 2, S / 2 + oy - ih / 2, iw, ih);
          ctx.fillStyle = 'rgba(0,0,0,.55)'; ctx.beginPath(); ctx.rect(0, 0, S, S); ctx.rect(fx, fy, fw, fh); ctx.fill('evenodd');
          ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.strokeRect(fx, fy, fw, fh);
        }
        function layout() { var pad = 10; if (a >= 1) { fw = S - 2 * pad; fh = fw / a; } else { fh = S - 2 * pad; fw = fh * a; } fx = (S - fw) / 2; fy = (S - fh) / 2; clamp(); draw(); }
        var drag = null;
        cv.addEventListener('pointerdown', function (e) { drag = { x: e.clientX, y: e.clientY, ox: ox, oy: oy }; cv.setPointerCapture(e.pointerId); });
        cv.addEventListener('pointermove', function (e) { if (!drag) return; ox = drag.ox + (e.clientX - drag.x); oy = drag.oy + (e.clientY - drag.y); clamp(); draw(); });
        cv.addEventListener('pointerup', function () { drag = null; }); cv.addEventListener('pointercancel', function () { drag = null; });
        zoom.addEventListener('input', function () { z = parseFloat(zoom.value); clamp(); draw(); });
        function close(v) { URL.revokeObjectURL(url); w.remove(); resolve(v); }
        function result() {
          var s = sc(), sx = (fx - (S / 2 + ox - img.naturalWidth * s / 2)) / s, sy = (fy - (S / 2 + oy - img.naturalHeight * s / 2)) / s, sw = fw / s, sh = fh / s;
          var ow = Math.min(1200, Math.round(sw)), oh = Math.round(ow * sh / sw), oc = document.createElement('canvas'); oc.width = ow; oc.height = oh;
          oc.getContext('2d').drawImage(img, sx, sy, sw, sh, 0, 0, ow, oh);
          oc.toBlob(function (b) { close(b || file); }, 'image/jpeg', 0.92);
        }
        w.addEventListener('click', function (e) {
          var b = e.target.closest('button'); if (!b) return;
          if (b.dataset.a) { a = ASP[b.dataset.a]; w.querySelectorAll('.crop-seg button').forEach(function (x) { x.classList.toggle('active', x === b); }); ox = oy = 0; layout(); return; }
          if (b.dataset.x === 'cancel') close(null); else if (b.dataset.x === 'full') close(file); else if (b.dataset.x === 'ok') result();
        });
        layout();
      }
    });
  };
})();
