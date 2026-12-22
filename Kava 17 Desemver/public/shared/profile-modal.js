/**
 * public/shared/profile-modal.js
 * ===============================
 * Popup "My Profile" — dibuka lewat area nama/avatar di footer sidebar
 * (bukan ikon logout-nya — itu tetap langsung logout, lihat markup di
 * setiap halaman). Isinya:
 *   1. Foto profil — bisa diganti, di-resize & di-compress di browser lalu
 *      dikirim ke /api/session?action=updateAvatar.
 *   2. Ubah password — /api/session?action=changePassword (perlu password
 *      saat ini, dicek di server lewat lib/user-store.js).
 *   3. Tombol Sign out (sama seperti ikon logout di sidebar).
 *
 * Mengikuti bahasa aktif dari shared/i18n.js (fungsi currentLang() dari
 * shared/settings-modal.js, yang harus dimuat SEBELUM file ini).
 *
 * Dipakai lewat: <script src="shared/profile-modal.js"></script>
 * Setiap halaman juga wajib panggil KAVA_PROFILE.applyAvatar(data) di auth
 * guard-nya (setelah fetch('/api/me')) supaya avatar kecil di sidebar ikut
 * ter-update.
 */

const PROFILE_TEXT = {
  en: {
    heading: 'My Profile',
    changePhoto: 'Change photo',
    passwordHeading: 'Change password',
    currentPassword: 'Current password',
    newPassword: 'New password (min. 6 characters)',
    confirmPassword: 'Confirm new password',
    savePassword: 'Update password',
    saving: 'Saving…',
    logout: 'Sign out',
    passwordMismatch: 'New password and confirmation do not match.',
    passwordTooShort: 'New password must be at least 6 characters.',
    passwordUpdated: 'Password updated successfully.',
    wrongCurrentPassword: 'Current password is incorrect.',
    avatarUpdated: 'Profile photo updated.',
    avatarInvalid: 'Please choose a valid image file.',
    avatarTooLarge: 'That photo is too large — please choose a smaller one.',
    genericError: 'Something went wrong. Please try again.',
  },
  id: {
    heading: 'Profil Saya',
    changePhoto: 'Ganti foto',
    passwordHeading: 'Ubah password',
    currentPassword: 'Password saat ini',
    newPassword: 'Password baru (min. 6 karakter)',
    confirmPassword: 'Konfirmasi password baru',
    savePassword: 'Perbarui password',
    saving: 'Menyimpan…',
    logout: 'Keluar',
    passwordMismatch: 'Password baru dan konfirmasi tidak cocok.',
    passwordTooShort: 'Password baru minimal 6 karakter.',
    passwordUpdated: 'Password berhasil diperbarui.',
    wrongCurrentPassword: 'Password saat ini salah.',
    avatarUpdated: 'Foto profil berhasil diperbarui.',
    avatarInvalid: 'Pilih file gambar yang valid.',
    avatarTooLarge: 'Ukuran foto terlalu besar — pilih foto yang lebih kecil.',
    genericError: 'Terjadi kesalahan. Silakan coba lagi.',
  },
};

function profileLang() {
  return (typeof currentLang === 'function') ? currentLang() : (window.KAVA_I18N ? window.KAVA_I18N.getLang() : 'en');
}

function profileInitials(name) {
  if (!name) return '?';
  return name.trim().split(/\s+/).slice(0, 2).map((p) => p[0]).join('').toUpperCase();
}

function paintAvatarEl(el, data) {
  if (!el) return;
  if (data && data.avatarDataUrl) {
    el.style.backgroundImage = `url(${data.avatarDataUrl})`;
    el.style.backgroundSize = 'cover';
    el.style.backgroundPosition = 'center';
    el.textContent = '';
  } else {
    el.style.backgroundImage = '';
    el.style.backgroundSize = '';
    el.style.backgroundPosition = '';
    el.textContent = profileInitials(data && data.name);
  }
}

/** Crop ke persegi (cover) + resize ke maksimal 256x256 + compress ke JPEG
 * supaya avatarDataUrl yang disimpan di users.json tetap kecil. */
function resizeImageFile(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('read failed'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('invalid image'));
      img.onload = () => {
        const size = 256;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        const minSide = Math.min(img.width, img.height);
        const sx = (img.width - minSide) / 2;
        const sy = (img.height - minSide) / 2;
        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
        resolve(canvas.toDataURL('image/jpeg', 0.85));
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

function ensureProfileModal() {
  if (document.getElementById('profileModalRoot')) return;

  const root = document.createElement('div');
  root.id = 'profileModalRoot';
  root.className = 'fixed inset-0 z-[999] hidden';
  root.innerHTML = `
    <div id="profileBackdrop" class="absolute inset-0 bg-slate-900/40 backdrop-blur-[2px]"></div>
    <div class="relative min-h-full flex items-center justify-center p-4">
      <div class="w-full max-w-md bg-white rounded-2xl shadow-2xl ring-1 ring-black/5 overflow-hidden animate-fadeUp">
        <div class="flex items-center justify-between px-5 pt-5">
          <h3 id="profileHeading" class="text-[15px] font-semibold text-ink">My Profile</h3>
          <button id="profileCloseBtn" class="w-8 h-8 rounded-full hover:bg-slate-100 flex items-center justify-center text-slate-400 hover:text-slate-600 transition-colors">
            <i data-lucide="x" class="w-4 h-4"></i>
          </button>
        </div>

        <div class="px-5 pt-4 flex items-center gap-4">
          <div class="relative shrink-0">
            <div id="profileModalAvatar" class="w-16 h-16 rounded-full bg-secondary/15 text-secondary flex items-center justify-center text-lg font-semibold overflow-hidden">?</div>
            <button id="profileChangePhotoBtn" title="Change photo" class="absolute -bottom-1 -right-1 w-6 h-6 rounded-full bg-primary text-white flex items-center justify-center shadow ring-2 ring-white hover:bg-primary/90 transition">
              <i data-lucide="camera" class="w-3 h-3"></i>
            </button>
            <input id="profileAvatarInput" type="file" accept="image/*" class="hidden" />
          </div>
          <div class="min-w-0 flex-1">
            <p id="profileModalName" class="text-[14px] font-semibold text-ink truncate">...</p>
            <p id="profileModalEmail" class="text-[12px] text-ink/50 truncate">...</p>
          </div>
        </div>
        <p id="profileAvatarMsg" class="px-5 mt-2 text-[11.5px] hidden"></p>

        <div class="px-5 py-4 mt-2 border-t border-slate-100">
          <p id="profilePasswordHeading" class="text-[12px] font-semibold text-ink/60 uppercase tracking-wide mb-2.5">Change password</p>
          <form id="profilePasswordForm" class="space-y-2" autocomplete="off">
            <input id="profileCurrentPassword" type="password" autocomplete="current-password"
              class="w-full h-9 px-3 rounded-lg bg-slate-50 border border-slate-200 text-[13px] focus:outline-none focus:ring-2 focus:ring-primary/30 transition" />
            <input id="profileNewPassword" type="password" autocomplete="new-password"
              class="w-full h-9 px-3 rounded-lg bg-slate-50 border border-slate-200 text-[13px] focus:outline-none focus:ring-2 focus:ring-primary/30 transition" />
            <input id="profileConfirmPassword" type="password" autocomplete="new-password"
              class="w-full h-9 px-3 rounded-lg bg-slate-50 border border-slate-200 text-[13px] focus:outline-none focus:ring-2 focus:ring-primary/30 transition" />
            <p id="profilePasswordMsg" class="text-[12px] min-h-[16px]"></p>
            <button id="profileSavePasswordBtn" type="submit"
              class="w-full h-9 rounded-xl2 bg-primary text-white text-[13px] font-medium hover:bg-primary/90 transition disabled:opacity-60">Update password</button>
          </form>
        </div>

        <div class="px-5 pb-5">
          <button id="profileLogoutBtn" class="w-full flex items-center justify-center gap-2 h-10 rounded-xl2 border border-danger/30 text-danger bg-danger/8 hover:bg-danger/14 text-[13px] font-medium transition">
            <i data-lucide="log-out" class="w-4 h-4"></i> <span id="profileLogoutLabel">Sign out</span>
          </button>
        </div>
      </div>
    </div>`;
  document.body.appendChild(root);

  root.querySelector('#profileBackdrop').addEventListener('click', closeProfileModal);
  root.querySelector('#profileCloseBtn').addEventListener('click', closeProfileModal);
  root.querySelector('#profileChangePhotoBtn').addEventListener('click', () => {
    root.querySelector('#profileAvatarInput').click();
  });
  root.querySelector('#profileAvatarInput').addEventListener('change', async (e) => {
    const file = e.target.files && e.target.files[0];
    e.target.value = ''; // biar bisa pilih file yang sama lagi kalau perlu
    if (file) await handleAvatarFile(file);
  });
  root.querySelector('#profilePasswordForm').addEventListener('submit', submitPasswordChange);
  root.querySelector('#profileLogoutBtn').addEventListener('click', () => {
    if (window.KAVA && typeof window.KAVA.logout === 'function') window.KAVA.logout();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !root.classList.contains('hidden')) closeProfileModal();
  });
}

function renderProfileModal() {
  const root = document.getElementById('profileModalRoot');
  if (!root) return;
  const t = PROFILE_TEXT[profileLang()];
  const data = KAVA_PROFILE._lastData || {};

  document.getElementById('profileHeading').textContent = t.heading;
  document.getElementById('profileChangePhotoBtn').title = t.changePhoto;
  document.getElementById('profilePasswordHeading').textContent = t.passwordHeading;
  document.getElementById('profileCurrentPassword').placeholder = t.currentPassword;
  document.getElementById('profileNewPassword').placeholder = t.newPassword;
  document.getElementById('profileConfirmPassword').placeholder = t.confirmPassword;
  document.getElementById('profileSavePasswordBtn').textContent = t.savePassword;
  document.getElementById('profileLogoutLabel').textContent = t.logout;

  document.getElementById('profileModalName').textContent = data.name || '...';
  document.getElementById('profileModalEmail').textContent = data.email || '';
  paintAvatarEl(document.getElementById('profileModalAvatar'), data);

  if (window.lucide) lucide.createIcons();
}

async function submitPasswordChange(e) {
  e.preventDefault();
  const t = PROFILE_TEXT[profileLang()];
  const msgEl = document.getElementById('profilePasswordMsg');
  const btn = document.getElementById('profileSavePasswordBtn');
  const cur = document.getElementById('profileCurrentPassword').value;
  const next = document.getElementById('profileNewPassword').value;
  const confirmVal = document.getElementById('profileConfirmPassword').value;

  msgEl.textContent = '';
  msgEl.classList.remove('text-danger', 'text-success');

  if (next.length < 6) {
    msgEl.textContent = t.passwordTooShort;
    msgEl.classList.add('text-danger');
    return;
  }
  if (next !== confirmVal) {
    msgEl.textContent = t.passwordMismatch;
    msgEl.classList.add('text-danger');
    return;
  }

  btn.disabled = true;
  const originalLabel = btn.textContent;
  btn.textContent = t.saving;
  try {
    const res = await fetch('/api/session?action=changePassword', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ currentPassword: cur, newPassword: next }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.success) {
      msgEl.textContent = data.code === 'WRONG_CURRENT_PASSWORD' ? t.wrongCurrentPassword : (data.error || t.genericError);
      msgEl.classList.add('text-danger');
      return;
    }
    msgEl.textContent = t.passwordUpdated;
    msgEl.classList.add('text-success');
    document.getElementById('profilePasswordForm').reset();
  } catch (err) {
    msgEl.textContent = t.genericError;
    msgEl.classList.add('text-danger');
  } finally {
    btn.disabled = false;
    btn.textContent = originalLabel;
  }
}

async function handleAvatarFile(file) {
  const t = PROFILE_TEXT[profileLang()];
  const msgEl = document.getElementById('profileAvatarMsg');
  msgEl.classList.remove('hidden', 'text-danger', 'text-success');

  if (!file.type || !file.type.startsWith('image/')) {
    msgEl.textContent = t.avatarInvalid;
    msgEl.classList.add('text-danger');
    return;
  }

  let dataUrl;
  try {
    dataUrl = await resizeImageFile(file);
  } catch (err) {
    msgEl.textContent = t.avatarInvalid;
    msgEl.classList.add('text-danger');
    return;
  }
  if (dataUrl.length > 1500000) {
    msgEl.textContent = t.avatarTooLarge;
    msgEl.classList.add('text-danger');
    return;
  }

  try {
    const res = await fetch('/api/session?action=updateAvatar', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ avatarDataUrl: dataUrl }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.success) throw new Error(data.error || 'failed');
    KAVA_PROFILE.applyAvatar({ avatarDataUrl: dataUrl });
    msgEl.textContent = t.avatarUpdated;
    msgEl.classList.add('text-success');
  } catch (err) {
    msgEl.textContent = t.genericError;
    msgEl.classList.add('text-danger');
  }
}

function openProfileModal() {
  ensureProfileModal();
  renderProfileModal();
  document.getElementById('profileModalRoot').classList.remove('hidden');
  document.body.style.overflow = 'hidden';
  if (window.lucide) lucide.createIcons();

  // Ambil data terbaru dari server (misal foto/role baru saja diubah admin
  // atau dari device lain) supaya popup tidak menampilkan data basi.
  fetch('/api/me').then((r) => r.json()).then((data) => {
    if (data && data.authenticated) {
      KAVA_PROFILE.applyAvatar(data);
      renderProfileModal();
    }
  }).catch(() => {});
}

function closeProfileModal() {
  const root = document.getElementById('profileModalRoot');
  if (root) root.classList.add('hidden');
  document.body.style.overflow = '';
}

window.KAVA_PROFILE = {
  _lastData: null,
  /** Dipanggil dari auth guard tiap halaman (setelah fetch('/api/me')) supaya
   * avatar kecil di sidebar & popup profil selalu sinkron dengan data terbaru. */
  applyAvatar(data) {
    this._lastData = Object.assign({}, this._lastData, data);
    paintAvatarEl(document.getElementById('profileAvatar'), this._lastData);
    paintAvatarEl(document.getElementById('profileModalAvatar'), this._lastData);
  },
};
