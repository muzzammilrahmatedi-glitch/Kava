// lib/llm-client.js
// Pintu tunggal KAVA ke model AI. Memilih provider lewat env LLM_PROVIDER:
//   gemini (default) : seperti sebelumnya
//   groq             : Groq lebih dulu; kalau gagal (limit/timeout/error) otomatis
//                      jatuh ke Gemini bila GEMINI_API_KEYS terisi.
// Permintaan yang Groq (model teks) tidak bisa tangani langsung dialihkan ke Gemini:
//   - lampiran gambar/PDF (inlineData)
//   - Google Search grounding (tools)

const gemini = require('./gemini-client');
const groq = require('./groq-client');

const PROVIDER = (process.env.LLM_PROVIDER || 'gemini').trim().toLowerCase();
const TOTAL_BUDGET_MS = Number(process.env.GEMINI_TOTAL_BUDGET_MS) || 50000;

function needsGemini({ contents, tools }) {
  if (tools && tools.length) return true;
  return (contents || []).some((c) => (c.parts || []).some((p) => p.inlineData || p.inline_data));
}

function hasKeys() {
  return PROVIDER === 'groq' ? groq.hasKeys() || gemini.hasKeys() : gemini.hasKeys();
}

function missingKeysMessage() {
  return PROVIDER === 'groq'
    ? 'GROQ_API_KEYS belum diset di file .env server. Isi 1 atau lebih API key Groq (dipisah koma), lalu restart KAVA.'
    : 'GEMINI_API_KEYS belum diset di file .env server. Isi 1 atau lebih API key Gemini (dipisah koma), lalu restart KAVA.';
}

function modelLabel() {
  return PROVIDER === 'groq' ? groq.MODEL : gemini.PRIMARY_MODEL;
}

async function generate(opts) {
  const startedAt = Date.now();
  const total = opts.budgetMs || TOTAL_BUDGET_MS;

  if (PROVIDER !== 'groq' || !groq.hasKeys()) {
    const r = await gemini.generate(opts);
    return { ...r, provider: 'gemini' };
  }

  if (needsGemini(opts)) {
    if (!gemini.hasKeys()) {
      return {
        ok: false,
        status: 400,
        unsupported: true,
        errText: 'Lampiran gambar/PDF atau pencarian web membutuhkan Gemini, tetapi GEMINI_API_KEYS belum diset.',
        provider: 'groq',
      };
    }
    const r = await gemini.generate(opts);
    return { ...r, provider: 'gemini' };
  }

  const g = await groq.generate({ ...opts, budgetMs: total });
  if (g.ok) return { ...g, provider: 'groq' };

  if (!gemini.hasKeys()) return { ...g, provider: 'groq' };

  console.warn(`[llm] Groq gagal (status ${g.status}); mencoba Gemini sebagai cadangan.`);
  const remaining = Math.max(total - (Date.now() - startedAt), 10000);
  const r = await gemini.generate({ ...opts, budgetMs: remaining });
  if (r.ok) return { ...r, provider: 'gemini', usedFallback: true, groqStatus: g.status };
  // Dua-duanya gagal: laporkan kegagalan Groq (provider utama) beserta status Gemini.
  return { ...g, provider: 'groq', fallbackStatus: r.status };
}

const extractReply = gemini.extractReply;

function friendlyError(result) {
  if (result.unsupported) {
    return 'Maaf, lampiran gambar/PDF belum bisa dibaca pada konfigurasi AI saat ini. Gunakan lampiran DOCX, XLSX, TXT, atau tempel teksnya langsung.';
  }
  if (result.status === 429) {
    return 'Maaf, kuota layanan AI untuk saat ini sudah habis. Coba lagi dalam beberapa saat atau hubungi admin.';
  }
  if (result.status === 503) {
    return 'Maaf, layanan AI sedang sibuk. Silakan kirim pesan lagi sebentar lagi.';
  }
  if (result.status === 408 || result.timedOut) {
    return 'Maaf, AI membutuhkan waktu terlalu lama untuk menjawab. Silakan coba kirim ulang pertanyaan Anda.';
  }
  return 'Maaf, KAVA sedang tidak bisa menjangkau layanan AI. Silakan coba lagi sebentar lagi.';
}

function keyCount() {
  return PROVIDER === 'groq' ? groq.keyCount() : gemini.keyCount();
}

module.exports = { generate, extractReply, friendlyError, hasKeys, keyCount, missingKeysMessage, modelLabel, PROVIDER };
