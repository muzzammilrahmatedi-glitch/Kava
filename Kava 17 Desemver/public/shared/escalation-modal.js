/**
 * public/shared/escalation-modal.js
 * ===================================
 * Popup "Escalation" — user pilih salah satu dari 3 cara untuk menghubungi
 * admin: Create Ticket Helpdesk, Eskalasi via Email, atau Eskalasi via
 * Telegram. Setiap klik salah satu tombol dicatat ke /api/interactions
 * (data asli, dipakai Dashboard & Analytics — escalation rate). Dipakai di
 * chat.html, dashboard.html, knowledge-base.html, login.html, dan
 * index.html lewat <script src="shared/escalation-modal.js"></script>
 * (di login.html & index.html pathnya "shared/escalation-modal.js" juga
 * karena file-file itu ada di folder public/ yang sama).
 *
 * CARA EDIT LINK TIKET / EMAIL / TELEGRAM:
 * Ubah nilai di ESCALATION_CONFIG di bawah ini saja — tidak perlu sentuh
 * bagian lain di file ini.
 */

const ESCALATION_CONFIG = {
  // Link sistem ticketing helpdesk (mis. Jira Service Desk, Freshdesk, dll).
  ticketUrl: 'https://helpdesk.kamadjaja.com/front/ticket.form.php',

  // Link/alamat untuk eskalasi via email. Bisa pakai "mailto:alamat@domain.com"
  // supaya langsung buka aplikasi email, atau link biasa (mis. form Google Form).
  emailUrl: 'mailto:ludfiyanti@kamadjaja.com?subject=Pertanyaan&body=Halo,%0A%0ASaya%20ingin%20bertanya%20mengenai...',

  // Link chat Telegram admin/bot. Kalau punya username bot Telegram, isi
  // dengan format lengkap: https://t.me/nama_bot_atau_admin
  telegramUrl: 'https://t.me/Ludfiyanti',
};

let escalationContext = null; // { question } — diisi tiap kali modal dibuka
let escalationLogged = false;

function ensureEscalationModal() {
  if (document.getElementById('escalationModalRoot')) return;

  const root = document.createElement('div');
  root.id = 'escalationModalRoot';
  root.className = 'fixed inset-0 z-[999] hidden';
  root.innerHTML = `
    <div id="escalationBackdrop" class="absolute inset-0 bg-slate-900/40 backdrop-blur-[2px]"></div>
    <div class="relative min-h-full flex items-center justify-center p-4">
      <div class="w-full max-w-sm bg-white rounded-2xl shadow-2xl ring-1 ring-black/5 overflow-hidden animate-fadeUp">
        <div class="flex items-center justify-between px-5 pt-5">
          <div class="w-10 h-10 rounded-full bg-danger/10 flex items-center justify-center">
            <i data-lucide="life-buoy" class="w-5 h-5 text-danger"></i>
          </div>
          <button id="escalationCloseBtn" class="w-8 h-8 rounded-full hover:bg-slate-100 flex items-center justify-center text-slate-400 hover:text-slate-600 transition-colors">
            <i data-lucide="x" class="w-4 h-4"></i>
          </button>
        </div>
        <div class="px-5 pt-3">
          <p class="text-[10.5px] font-semibold text-danger/70 uppercase tracking-wide mb-0.5">Escalation</p>
          <h3 class="text-[15px] font-semibold text-ink">Butuh bantuan admin?</h3>
          <p class="text-[13px] text-ink/55 mt-1">Pilih salah satu cara di bawah untuk menghubungi HR/IT admin.</p>
        </div>
        <div class="px-5 mt-4 mb-5 space-y-2.5">
          <a id="escalationTicketBtn" href="#" target="_blank" rel="noopener"
             class="group w-full flex items-center gap-3 bg-slate-50 hover:bg-primary/8 border border-slate-200 hover:border-primary/30 rounded-xl2 px-3.5 py-3 transition-colors">
            <div class="w-9 h-9 rounded-full bg-primary/10 flex items-center justify-center shrink-0">
              <i data-lucide="ticket" class="w-4 h-4 text-primary"></i>
            </div>
            <div class="min-w-0 text-left">
              <p class="text-[13.5px] font-semibold text-ink">Create Ticket Helpdesk</p>
              <p class="text-[11.5px] text-ink/50">Buat tiket lewat sistem helpdesk</p>
            </div>
            <i data-lucide="chevron-right" class="w-4 h-4 text-ink/30 ml-auto shrink-0 group-hover:text-primary transition-colors"></i>
          </a>

          <a id="escalationEmailBtn" href="#" target="_blank" rel="noopener"
             class="group w-full flex items-center gap-3 bg-slate-50 hover:bg-primary/8 border border-slate-200 hover:border-primary/30 rounded-xl2 px-3.5 py-3 transition-colors">
            <div class="w-9 h-9 rounded-full bg-primary/10 flex items-center justify-center shrink-0">
              <i data-lucide="mail" class="w-4 h-4 text-primary"></i>
            </div>
            <div class="min-w-0 text-left">
              <p class="text-[13.5px] font-semibold text-ink">Eskalasi via Email</p>
              <p class="text-[11.5px] text-ink/50">Kirim email ke admin HR/IT</p>
            </div>
            <i data-lucide="chevron-right" class="w-4 h-4 text-ink/30 ml-auto shrink-0 group-hover:text-primary transition-colors"></i>
          </a>

          <a id="escalationTelegramBtn" href="#" target="_blank" rel="noopener"
             class="group w-full flex items-center gap-3 bg-[#26A5E4]/8 hover:bg-[#26A5E4]/14 border border-[#26A5E4]/25 hover:border-[#26A5E4]/50 rounded-xl2 px-3.5 py-3 transition-colors">
            <div class="w-9 h-9 rounded-full bg-[#26A5E4]/15 flex items-center justify-center shrink-0">
              <i data-lucide="send" class="w-4 h-4 text-[#26A5E4]"></i>
            </div>
            <div class="min-w-0 text-left">
              <p class="text-[13.5px] font-semibold text-ink">Eskalasi via Telegram</p>
              <p class="text-[11.5px] text-ink/50">Chat langsung dengan admin</p>
            </div>
            <i data-lucide="chevron-right" class="w-4 h-4 text-[#26A5E4]/50 ml-auto shrink-0"></i>
          </a>
        </div>
      </div>
    </div>`;
  document.body.appendChild(root);

  const ticketBtn = root.querySelector('#escalationTicketBtn');
  const emailBtn = root.querySelector('#escalationEmailBtn');
  const telegramBtn = root.querySelector('#escalationTelegramBtn');

  ticketBtn.href = ESCALATION_CONFIG.ticketUrl;
  emailBtn.href = ESCALATION_CONFIG.emailUrl;
  telegramBtn.href = ESCALATION_CONFIG.telegramUrl;

  [ticketBtn, emailBtn, telegramBtn].forEach((btn) => {
    btn.addEventListener('click', () => {
      logEscalation();
      // Biarkan navigasi ke link masing-masing tetap berjalan normal (target="_blank").
    });
  });

  root.querySelector('#escalationBackdrop').addEventListener('click', closeEscalationModal);
  root.querySelector('#escalationCloseBtn').addEventListener('click', closeEscalationModal);
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeEscalationModal();
  });

  if (window.lucide) lucide.createIcons();
}

async function logEscalation() {
  if (escalationLogged) return; // hindari double-log kalau user klik dua tombol
  escalationLogged = true;
  try {
    await fetch('/api/interactions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        type: 'escalation',
        question: escalationContext && escalationContext.question ? escalationContext.question : null,
      }),
    });
  } catch (e) {
    // Diam-diam gagal — jangan sampai memblokir user menghubungi admin.
    // (Di halaman sebelum login seperti login.html/index.html, ini memang
    // akan gagal karena belum ada sesi — itu wajar dan tidak masalah.)
  }
}

/**
 * @param {{question?: string}} [context] — pertanyaan yang sedang dieskalasi,
 * kalau ada (dari tombol "Escalate to human" di bawah jawaban AI tertentu).
 */
function openEscalationModal(context) {
  ensureEscalationModal();
  escalationContext = context || null;
  escalationLogged = false;
  document.getElementById('escalationModalRoot').classList.remove('hidden');
  document.body.style.overflow = 'hidden';
  if (window.lucide) lucide.createIcons();
}

function closeEscalationModal() {
  const root = document.getElementById('escalationModalRoot');
  if (root) root.classList.add('hidden');
  document.body.style.overflow = '';
}
