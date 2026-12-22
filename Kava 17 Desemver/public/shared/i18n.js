/**
 * public/shared/i18n.js
 * =====================
 * Terjemahan sederhana untuk label sidebar (English <-> Bahasa Indonesia).
 * Dipilih lewat popup Settings (lihat shared/settings-modal.js) dan
 * disimpan di localStorage supaya konsisten di semua halaman.
 *
 * CARA PAKAI DI HTML:
 *   <span data-i18n="nav.dashboard">Dashboard</span>
 * KAVA_I18N.apply() akan mengganti isi teksnya sesuai bahasa aktif.
 */
window.KAVA_I18N = {
  dict: {
    'nav.dashboard':   { en: 'Dashboard',              id: 'Dasbor' },
    'nav.aichat':      { en: 'AI Chat',                id: 'Chat AI' },
    'nav.analytics':   { en: 'Analytics',               id: 'Analitik' },
    'nav.kb':          { en: 'Knowledge Base',          id: 'Basis Pengetahuan' },
    'nav.training':    { en: 'Programs & Events',         id: 'Program & Event' },
    'nav.faq':         { en: 'FAQ',                     id: 'FAQ' },
    'nav.convlog':     { en: 'Conversation Log',        id: 'Log Percakapan' },
    'nav.unanswered':  { en: 'Unanswered Questions',    id: 'Pertanyaan Belum Terjawab' },
    'nav.broadcast':   { en: 'Broadcast Info',          id: 'Info Broadcast' },
    'nav.administrations': { en: 'Administrations',     id: 'Administrasi' },
    'nav.escalations': { en: 'Escalations',             id: 'Eskalasi' },
    'nav.settings':    { en: 'Settings',                id: 'Pengaturan' },
    'nav.overview':    { en: 'Overview',                id: 'Ringkasan' },
    'nav.content':     { en: 'Content',                 id: 'Konten' },
    'nav.admintools':  { en: 'Admin Tools',             id: 'Alat Admin' },
    'nav.operations':  { en: 'Operations',              id: 'Operasional' },
  },

  getLang() {
    try { return localStorage.getItem('kava-lang') || 'en'; } catch (e) { return 'en'; }
  },

  setLang(lang) {
    try { localStorage.setItem('kava-lang', lang); } catch (e) {}
    this.apply(lang);
  },

  apply(lang) {
    lang = lang || this.getLang();

    document.querySelectorAll('[data-i18n]').forEach((el) => {
      const entry = this.dict[el.getAttribute('data-i18n')];
      if (entry && entry[lang]) el.textContent = entry[lang];
    });

    // Tooltip tombol "Sign out" di footer sidebar.
    const logoutBtn = document.querySelector('aside button[onclick*="logout"]');
    if (logoutBtn) logoutBtn.title = lang === 'id' ? 'Keluar' : 'Sign out';
  },
};

document.addEventListener('DOMContentLoaded', () => {
  window.KAVA_I18N.apply();
});
