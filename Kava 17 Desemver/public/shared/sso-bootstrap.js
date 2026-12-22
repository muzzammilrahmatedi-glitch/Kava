// shared/sso-bootstrap.js
// Auto-login diam-diam kalau KAVA dibuka dari dalam iframe NocoBase, tanpa
// menampilkan form login KAVA sama sekali.
//
// Alurnya:
// 1. Saat blok custom di NocoBase membuka iframe KAVA, dia menyisipkan
//    token login user yang sedang aktif di NocoBase lewat query string,
//    mis. chat.html?nb_token=xxxxx (lihat panduan integrasi NocoBase).
// 2. window.KAVA_TRY_SSO() sekarang dipanggil di AWAL setiap halaman KAVA,
//    SELALU dicoba dulu (bukan cuma kalau belum login) -- supaya kalau ada
//    nb_token baru di URL, sesi KAVA selalu di-refresh mengikuti user
//    NocoBase yang sedang aktif, walaupun ada cookie sesi lama (7 hari)
//    dari user NocoBase lain yang login sebelumnya di browser yang sama.
// 3. Kalau berhasil (return true), pemanggil (auth-guard) WAJIB fetch
//    ulang /api/me untuk dapat data user yang baru saja ter-login.
// 4. Kalau tidak ada nb_token, atau verifikasinya gagal, function ini
//    return false — pemanggil lanjut redirect ke login.html seperti alur
//    lama (dipakai kalau KAVA dibuka langsung di luar NocoBase).
window.KAVA_TRY_SSO = async function tryKavaSso() {
  var params = new URLSearchParams(window.location.search);
  var token = params.get('nb_token');
  if (!token) return false;

  // Buang token dari address bar begitu dibaca, supaya tidak nempel di
  // history / bookmark / Referer header ke halaman lain.
  params.delete('nb_token');
  var query = params.toString();
  var cleanUrl = window.location.pathname + (query ? '?' + query : '') + window.location.hash;
  window.history.replaceState({}, '', cleanUrl);

  try {
    var res = await fetch('/api/session?action=ssoLogin', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: token }),
    });
    var data = await res.json();
    return res.ok && data && data.success === true;
  } catch (err) {
    return false;
  }
};
