
/* ===== v1.9: ilustrasi corak morph (gambar SVG kasar, bukan foto asli) ===== */
(function () {
  var esc = function (t) { return String(t == null ? '' : t).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  function mix(h, t, a) { var f = function (x) { return parseInt(x, 16); }, r = '#'; for (var i = 1; i < 7; i += 2) { var v = Math.round(f(h.substr(i, 2)) * (1 - a) + f(t.substr(i, 2)) * a); r += ('0' + v.toString(16)).slice(-2); } return r; }
  function profile(name) {
    var n = ' ' + String(name || '').toLowerCase().replace(/[-_]/g, ' ') + ' ';
    var has = function (w) { return n.indexOf(w) > -1; };
    var p = { body: '#8D9094', stripe: '#2F3033', op: 1, belly: '#D9D5CB', eye: '#141414', mosaic: false, wf: false, ring: false }, d = [];
    if (has('black beauty')) { p.body = '#3A3A3D'; p.stripe = '#161617'; p.op = .5; p.belly = '#55565A'; d.push('Hitam pekat (charcoal), garis punggung nyaris tidak terlihat.'); }
    else if (has('caramel')) { p.body = '#C9A06B'; p.stripe = '#7A5030'; p.belly = '#E8D3AE'; d.push('Warna karamel/coklat hangat dengan garis punggung coklat tua.'); }
    else if (has('cremino')) { p.body = '#EBDDBB'; p.op = 0; p.belly = '#CDBE9B'; d.push('Krem pucat tanpa garis punggung, mata merah/ruby.'); }
    else if (has('albino')) { p.body = '#F6F0EA'; p.op = 0; p.belly = '#D8CFC6'; d.push('Putih krem bersih tanpa garis punggung, mata merah.'); }
    else if (has('plat')) { p.body = '#BFC4C8'; p.stripe = '#8B9195'; p.op = .45; p.belly = '#A9AEB2'; d.push('Abu keperakan terang, garis punggung samar, mata hitam.'); }
    else if (has('leu')) { p.body = '#F3F0E8'; p.op = 0; p.belly = '#D8D3C6'; d.push('Putih bersih seluruh tubuh, tanpa garis punggung jelas, mata hitam.'); }
    else { d.push('Abu-abu dengan garis punggung hitam tegas dan perut krem terang.'); }
    if (has('albino') || has('cremino')) p.eye = '#B3261E';
    if (has('blonde')) { p.body = mix(p.body, '#F0DFB4', .45); d.push('Nuansa lebih terang/kuning pucat (blonde).'); }
    if (has('white face') || /\bwf\b/.test(n)) { p.wf = true; d.push('Muka putih (white face), badan mengikuti warna dasar.'); }
    if (has('mosaic')) { p.mosaic = true; d.push('Ada bercak terang tak beraturan di badan dan ujung ekor; polanya berbeda di tiap individu.'); }
    if (has('ringtail')) { p.ring = true; d.push('Pola cincin/ruas terang di ekor.'); }
    p.desc = d.join(' ');
    return p;
  }
  function svg(p, label) {
    var m = '#F4F0E6', o = '';
    o += '<svg viewBox="0 0 100 120" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Ilustrasi corak ' + esc(label) + '">';
    o += '<rect width="100" height="120" rx="14" style="fill:var(--bg-sand,#EFEBE1)"/>';
    o += '<path d="M44 74 Q38 100 50 117 Q62 100 56 74Z" fill="' + p.body + '"/>';
    if (p.ring) o += '<path d="M41.5 93 Q50 98 58.5 93 L57 99 Q50 104 43 99Z" fill="#F1EDE3" opacity=".9"/>';
    if (p.mosaic) o += '<path d="M45.5 106 Q50 120 54.5 106 Q50 111 45.5 106Z" fill="' + m + '"/>';
    var mem = 'M50 40 C28 42 8 58 7 80 C20 86 36 80 50 84 C64 80 80 86 93 80 C92 58 72 42 50 40Z';
    o += '<path d="' + mem + '" fill="' + p.body + '"/><path d="' + mem + '" fill="none" stroke="' + p.belly + '" stroke-width="2.2" opacity=".8"/>';
    if (p.mosaic) o += '<g fill="' + m + '" opacity=".93"><ellipse cx="26" cy="68" rx="8" ry="5" transform="rotate(-25 26 68)"/><ellipse cx="73" cy="63" rx="6" ry="9" transform="rotate(15 73 63)"/><ellipse cx="38" cy="52" rx="4.5" ry="3"/><ellipse cx="63" cy="77" rx="7" ry="4"/><ellipse cx="50" cy="62" rx="3" ry="5"/><ellipse cx="85" cy="78" rx="4" ry="3"/></g>';
    o += '<ellipse cx="35" cy="17" rx="8" ry="11" transform="rotate(-22 35 17)" fill="' + p.body + '"/><ellipse cx="65" cy="17" rx="8" ry="11" transform="rotate(22 65 17)" fill="' + p.body + '"/>';
    o += '<ellipse cx="35" cy="18" rx="4.4" ry="7" transform="rotate(-22 35 18)" fill="#E9B8B3"/><ellipse cx="65" cy="18" rx="4.4" ry="7" transform="rotate(22 65 18)" fill="#E9B8B3"/>';
    o += '<circle cx="50" cy="32" r="17" fill="' + p.body + '"/>';
    if (p.wf) o += '<ellipse cx="50" cy="37" rx="12" ry="13" fill="#F3F0EA"/>';
    if (p.mosaic) o += '<ellipse cx="60" cy="24" rx="4" ry="3" fill="' + m + '" opacity=".93"/>';
    if (p.op > 0) o += '<path d="M50 15 L50 80" stroke="' + p.stripe + '" stroke-width="3.4" stroke-linecap="round" opacity="' + p.op + '"/>';
    o += '<circle cx="43" cy="33" r="3.6" fill="' + p.eye + '"/><circle cx="57" cy="33" r="3.6" fill="' + p.eye + '"/><circle cx="44.2" cy="31.8" r="1" fill="#fff"/><circle cx="58.2" cy="31.8" r="1" fill="#fff"/>';
    o += '<ellipse cx="50" cy="43" rx="2.6" ry="2" fill="#D98E8A"/></svg>';
    return o;
  }
  window.gtMorphPattern = function (name) {
    var p = profile(name);
    return '<div class="morph-pattern"><div class="mp-art">' + svg(p, name) + '</div><div class="mp-text"><div><b>Perkiraan corak:</b> ' + esc(p.desc) + '</div>' +
      '<a href="https://www.google.com/search?tbm=isch&q=' + encodeURIComponent('sugar glider ' + name) + '" target="_blank" rel="noopener noreferrer">Lihat foto asli ↗</a>' +
      '<small>Ilustrasi kasar (tampak atas), bukan foto asli.</small></div></div>';
  };
})();
