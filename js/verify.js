// Halaman verifikasi sertifikat: ?verify=KODE
(async function () {
  const code = new URLSearchParams(location.search).get('verify');
  if (!code) return;
  const box = document.createElement('div');
  box.style.cssText = 'position:fixed;inset:0;z-index:99999;overflow:auto;background:#f6f5ef;color:#222;padding:24px;font-family:sans-serif';
  const esc = v => String(v || '-').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
  const show = html => { box.innerHTML = `<div style="max-width:520px;margin:auto">${html}<p><a href="${location.pathname}">Buka GliderTree</a></p></div>`; };
  document.body.appendChild(box);
  show('Memeriksa sertifikat...');
  const tree = (g, role) => g ? `<li>${role}: <strong>${esc(g.name)}</strong> (${esc(g.sex)}), ${esc(g.morph)}, het: ${esc(g.het)}${g.dob ? ', OOP ' + esc(g.dob) : ''}<br><small>${esc(g.code)}</small>${g.sire || g.dam ? `<ul>${tree(g.sire, 'Bapak')}${tree(g.dam, 'Ibu')}</ul>` : ''}</li>` : '';
  try {
    const sb = window.supabase.createClient('https://affodfrwqlmwatvunndv.supabase.co', 'sb_publishable_GnBdkVcKRkVZ8S6h1taV1Q_TsF4kAQP', { auth: { persistSession: false, storageKey: 'gt-verify' } });
    const { data, error } = await sb.from('pedigree_certificates').select('kennel_name,snapshot,updated_at').eq('cert_code', code).eq('is_active', true).maybeSingle();
    if (error) throw error;
    if (!data) return show('<h2>❌ Sertifikat tidak ditemukan atau sudah tidak berlaku</h2>');
    show(`<h2>✅ Sertifikat terdaftar di GliderTree</h2><p>Diterbitkan oleh <strong>${esc(data.kennel_name)}</strong>, diperbarui ${new Date(data.updated_at).toLocaleDateString('id-ID')}.<br><small>Data diisi oleh penerbit.</small></p><ul>${tree(data.snapshot, 'Glider')}</ul>`);
  } catch (e) {
    show('<h2>Gagal memeriksa sertifikat. Cek koneksi lalu muat ulang.</h2>');
  }
})();
