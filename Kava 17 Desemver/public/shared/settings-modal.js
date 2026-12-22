/**
 * public/shared/settings-modal.js
 * ================================
 * Popup "Settings" — dipanggil lewat item sidebar "Settings" di semua
 * halaman (onclick="openSettingsModal(); return false;"). Berisi 2 tab:
 *   1. About  — info singkat tentang KAVA (versi, deskripsi, kontak admin)
 *   2. Bahasa — pilih Bahasa Indonesia atau English, tersimpan di
 *      localStorage ('kava-lang') dan langsung diterapkan ke label sidebar
 *      lewat shared/i18n.js (harus dimuat sebelum file ini).
 *
 * Dipakai lewat: <script src="shared/settings-modal.js"></script>
 */

const SETTINGS_ABOUT = {
  en: {
    title: 'About KAVA',
    version: 'Version 2.0',
    body: 'KAVA (Kamadjaja Logistics AI Assistant) is an internal AI assistant that helps Kamadjaja Logistics employees quickly find company information, answers to frequently asked questions, and training materials — with an admin dashboard to monitor usage and improve the knowledge base.',
    contact: 'Need help? Use the "Escalations" menu to reach an HR/IT admin.',
  },
  id: {
    title: 'Tentang KAVA',
    version: 'Versi 2.0',
    body: 'KAVA (Kamadjaja Logistics AI Assistant) adalah asisten AI internal yang membantu karyawan Kamadjaja Logistics menemukan informasi perusahaan, jawaban FAQ, dan materi pelatihan dengan cepat — dilengkapi dashboard admin untuk memantau penggunaan dan menyempurnakan basis pengetahuan.',
    contact: 'Butuh bantuan? Gunakan menu "Escalations" untuk menghubungi admin HR/IT.',
  },
};

let settingsActiveTab = 'about';

function ensureSettingsModal() {
  if (document.getElementById('settingsModalRoot')) return;

  const root = document.createElement('div');
  root.id = 'settingsModalRoot';
  root.className = 'fixed inset-0 z-[999] hidden';
  root.innerHTML = `
    <div id="settingsBackdrop" class="absolute inset-0 bg-slate-900/40 backdrop-blur-[2px]"></div>
    <div class="relative min-h-full flex items-center justify-center p-4">
      <div class="w-full max-w-md bg-white rounded-2xl shadow-2xl ring-1 ring-black/5 overflow-hidden animate-fadeUp">
        <div class="flex items-center justify-between px-5 pt-5">
          <div class="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center">
            <i data-lucide="settings" class="w-5 h-5 text-primary"></i>
          </div>
          <button id="settingsCloseBtn" class="w-8 h-8 rounded-full hover:bg-slate-100 flex items-center justify-center text-slate-400 hover:text-slate-600 transition-colors">
            <i data-lucide="x" class="w-4 h-4"></i>
          </button>
        </div>
        <div class="px-5 pt-3">
          <h3 id="settingsHeading" class="text-[15px] font-semibold text-ink">Settings</h3>
        </div>

        <div class="px-5 mt-3">
          <div class="flex items-center gap-1 bg-slate-100 rounded-xl2 p-1">
            <button id="settingsTabAboutBtn" class="flex-1 px-3 py-1.5 rounded-lg text-[12.5px] font-medium transition"></button>
            <button id="settingsTabLangBtn" class="flex-1 px-3 py-1.5 rounded-lg text-[12.5px] font-medium transition"></button>
          </div>
        </div>

        <div class="px-5 py-5">
          <div id="settingsPanelAbout">
            <p id="settingsAboutVersion" class="text-[11px] font-semibold text-primary/70 uppercase tracking-wide mb-1"></p>
            <p id="settingsAboutBody" class="text-[13px] text-ink/65 leading-relaxed"></p>
            <p id="settingsAboutContact" class="text-[12.5px] text-ink/50 mt-3 pt-3 border-t border-slate-100"></p>
          </div>

          <div id="settingsPanelLang" class="hidden space-y-2.5">
            <button id="settingsLangId" data-lang="id" class="settings-lang-btn group w-full flex items-center gap-3 bg-slate-50 hover:bg-primary/8 border border-slate-200 hover:border-primary/30 rounded-xl2 px-3.5 py-3 transition-colors text-left">
              <div class="w-9 h-9 rounded-full bg-primary/10 flex items-center justify-center shrink-0 text-[15px]">🇮🇩</div>
              <div class="min-w-0 flex-1">
                <p class="text-[13.5px] font-semibold text-ink">Bahasa Indonesia</p>
                <p class="text-[11.5px] text-ink/50">Gunakan tampilan berbahasa Indonesia</p>
              </div>
              <i data-lucide="check" class="settings-lang-check w-4 h-4 text-primary shrink-0 hidden"></i>
            </button>
            <button id="settingsLangEn" data-lang="en" class="settings-lang-btn group w-full flex items-center gap-3 bg-slate-50 hover:bg-primary/8 border border-slate-200 hover:border-primary/30 rounded-xl2 px-3.5 py-3 transition-colors text-left">
              <div class="w-9 h-9 rounded-full bg-primary/10 flex items-center justify-center shrink-0 text-[15px]">🇬🇧</div>
              <div class="min-w-0 flex-1">
                <p class="text-[13.5px] font-semibold text-ink">English</p>
                <p class="text-[11.5px] text-ink/50">Use the English interface</p>
              </div>
              <i data-lucide="check" class="settings-lang-check w-4 h-4 text-primary shrink-0 hidden"></i>
            </button>
          </div>
        </div>
      </div>
    </div>`;
  document.body.appendChild(root);

  root.querySelector('#settingsBackdrop').addEventListener('click', closeSettingsModal);
  root.querySelector('#settingsCloseBtn').addEventListener('click', closeSettingsModal);
  root.querySelector('#settingsTabAboutBtn').addEventListener('click', () => setSettingsTab('about'));
  root.querySelector('#settingsTabLangBtn').addEventListener('click', () => setSettingsTab('lang'));
  root.querySelectorAll('.settings-lang-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const lang = btn.getAttribute('data-lang');
      if (window.KAVA_I18N) window.KAVA_I18N.setLang(lang);
      renderSettingsModal();
    });
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeSettingsModal();
  });
}

function currentLang() {
  return window.KAVA_I18N ? window.KAVA_I18N.getLang() : 'en';
}

function setSettingsTab(tab) {
  settingsActiveTab = tab;
  renderSettingsModal();
}

function renderSettingsModal() {
  const root = document.getElementById('settingsModalRoot');
  if (!root) return;
  const lang = currentLang();
  const t = SETTINGS_ABOUT[lang];

  document.getElementById('settingsHeading').textContent = lang === 'id' ? 'Pengaturan' : 'Settings';

  const aboutBtn = document.getElementById('settingsTabAboutBtn');
  const langBtn = document.getElementById('settingsTabLangBtn');
  aboutBtn.textContent = lang === 'id' ? 'Tentang' : 'About';
  langBtn.textContent = lang === 'id' ? 'Bahasa' : 'Language';

  const aboutActive = settingsActiveTab === 'about';
  aboutBtn.classList.toggle('bg-white', aboutActive);
  aboutBtn.classList.toggle('shadow-softer', aboutActive);
  aboutBtn.classList.toggle('text-primary', aboutActive);
  aboutBtn.classList.toggle('text-ink/50', !aboutActive);
  langBtn.classList.toggle('bg-white', !aboutActive);
  langBtn.classList.toggle('shadow-softer', !aboutActive);
  langBtn.classList.toggle('text-primary', !aboutActive);
  langBtn.classList.toggle('text-ink/50', aboutActive);

  document.getElementById('settingsPanelAbout').classList.toggle('hidden', !aboutActive);
  document.getElementById('settingsPanelLang').classList.toggle('hidden', aboutActive);

  document.getElementById('settingsAboutVersion').textContent = t.version;
  document.getElementById('settingsAboutBody').textContent = t.body;
  document.getElementById('settingsAboutContact').textContent = t.contact;

  document.querySelectorAll('.settings-lang-btn').forEach((btn) => {
    const isActive = btn.getAttribute('data-lang') === lang;
    btn.classList.toggle('border-primary/40', isActive);
    btn.classList.toggle('bg-primary/8', isActive);
    btn.querySelector('.settings-lang-check').classList.toggle('hidden', !isActive);
  });

  if (window.lucide) lucide.createIcons();
}

function openSettingsModal() {
  ensureSettingsModal();
  settingsActiveTab = 'about';
  renderSettingsModal();
  document.getElementById('settingsModalRoot').classList.remove('hidden');
  document.body.style.overflow = 'hidden';
  if (window.lucide) lucide.createIcons();
}

function closeSettingsModal() {
  const root = document.getElementById('settingsModalRoot');
  if (root) root.classList.add('hidden');
  document.body.style.overflow = '';
}
