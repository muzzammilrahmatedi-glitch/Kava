// shared/embed-mode.js
// Mendeteksi apakah KAVA sedang dibuka di dalam iframe (mis. di-embed di
// NocoBase). Kalau ya, sembunyikan sidebar navigasi KAVA sendiri (elemen
// dengan class "kava-nav-sidebar") supaya tidak dobel dengan sidebar
// NocoBase yang jadi satu-satunya navigasi utama.
//
// Kalau halaman ini dibuka LANGSUNG (bukan di iframe) — misalnya untuk
// keperluan development/maintenance — sidebar KAVA tetap tampil normal
// seperti biasa, supaya tetap bisa pindah halaman tanpa NocoBase.
(function () {
  var isEmbedded = false;
  try {
    isEmbedded = window.self !== window.top;
  } catch (err) {
    // Akses window.top bisa dilempar error kalau browser menerapkan
    // isolasi cross-origin yang ketat — kalau itu terjadi, anggap saja
    // sedang di-iframe (kondisi ini normalnya cuma muncul saat di-iframe).
    isEmbedded = true;
  }

  if (!isEmbedded) return;

  document.documentElement.classList.add('kava-embedded');

  var style = document.createElement('style');
  style.textContent =
    '.kava-embedded .kava-nav-sidebar { display: none !important; }';
  document.head.appendChild(style);
})();
