// shared/sidebar-nav.js
// Mengubah bagian "Content", "Admin Tools", dan "Operations" pada sidebar
// menjadi grup yang bisa dibuka/tutup (accordion), supaya menu admin yang
// panjang tidak mendorong info profil di bagian bawah keluar dari layar.
//
// - Grup yang berisi halaman yang sedang aktif otomatis terbuka.
// - Pilihan buka/tutup pengguna disimpan di localStorage supaya konsisten
//   antar halaman.
(function () {
  function storageKey(key) {
    return 'kava-nav-group-' + key;
  }

  function applyState(toggle, body, chevron, collapsed) {
    body.classList.toggle('hidden', collapsed);
    toggle.setAttribute('aria-expanded', collapsed ? 'false' : 'true');
    if (chevron) chevron.classList.toggle('rotate-90', !collapsed);
  }

  function init() {
    var toggles = document.querySelectorAll('[data-nav-toggle]');
    toggles.forEach(function (toggle) {
      var key = toggle.getAttribute('data-nav-toggle');
      var body = document.querySelector('[data-nav-body="' + key + '"]');
      if (!body) return;
      var chevron = toggle.querySelector('.nav-group-chevron');

      var hasActive = !!body.querySelector('.nav-item.active');
      var stored = localStorage.getItem(storageKey(key));
      var collapsed = stored === null ? !hasActive : stored === '1';
      applyState(toggle, body, chevron, collapsed);

      toggle.addEventListener('click', function () {
        var collapsedNow = !body.classList.contains('hidden');
        applyState(toggle, body, chevron, collapsedNow);
        localStorage.setItem(storageKey(key), collapsedNow ? '1' : '0');
      });
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
