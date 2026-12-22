// shared/role-guard.js
// Dipakai setelah fetch('/api/me') berhasil di setiap halaman.
//   window.KAVA_ROLE_GUARD(role, requireAdmin)
// - Set window.KAVA_IS_ADMIN, dipakai kode halaman untuk menampilkan
//   tombol/aksi admin yang dirender secara dinamis lewat JS (mis. tombol
//   Edit/Hapus di baris tabel atau kartu yang di-generate lewat innerHTML —
//   atribut data-role="admin" statis di HTML saja tidak cukup untuk itu).
// - Menyembunyikan semua elemen dengan atribut data-role="admin" yang SUDAH
//   ada di DOM saat halaman dimuat kalau role BUKAN admin (dipakai untuk
//   item menu sidebar & tombol/blok statis lain).
// - Kalau requireAdmin === true dan role BUKAN admin, redirect ke chat.html
//   (dipakai di halaman yang seluruhnya khusus admin, mis. Analytics,
//   Conversation Log, Unanswered Questions, Broadcast Info).
// - Mengembalikan true kalau terjadi redirect (supaya pemanggil tahu untuk
//   TIDAK menampilkan body — mencegah "flash" konten yang seharusnya tidak
//   boleh terlihat, walau hanya sepersekian detik).
// Label yang ditampilkan ke pengguna untuk tiap kode role internal.
// Kode role di data/database tetap "admin" / "demo", tapi yang tampil di
// UI (mis. di bawah nama pengguna pada sidebar) memakai label ini supaya
// kata "demo" tidak lagi terlihat oleh pengguna.
window.KAVA_ROLE_LABEL = function roleLabel(role) {
  return role === 'admin' ? 'Admin' : 'User';
};

window.KAVA_ROLE_GUARD = function applyRoleGuard(role, requireAdmin, denyRoles) {
  var isAdmin = role === 'admin';
  window.KAVA_IS_ADMIN = isAdmin;

  document.querySelectorAll('[data-role="admin"]').forEach(function (el) {
    if (!isAdmin) el.remove();
  });

  // Sembunyikan elemen (mis. link sidebar) untuk role tertentu lewat
  // atribut data-hide-for="demo" atau data-hide-for="demo,other-role".
  document.querySelectorAll('[data-hide-for]').forEach(function (el) {
    var hideRoles = el.getAttribute('data-hide-for').split(',').map(function (r) { return r.trim(); });
    if (hideRoles.indexOf(role) !== -1) el.remove();
  });

  if (requireAdmin && !isAdmin) {
    window.location.href = 'chat.html';
    return true;
  }

  // Kalau halaman ini sepenuhnya tidak boleh diakses role tertentu (mis.
  // Dashboard untuk akun demo), redirect ke chat.html.
  if (denyRoles && denyRoles.indexOf(role) !== -1) {
    window.location.href = 'chat.html';
    return true;
  }

  // Halaman ini boleh ditampilkan — batalkan penyembunyian awal yang
  // dipasang lewat class "auth-pending" di <html> (lihat inline script di
  // setiap halaman, dipasang sebelum render pertama supaya tidak ada flash).
  document.documentElement.classList.remove('auth-pending');
  return false;
};
