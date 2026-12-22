// lib/conversation-log.js
// Menyimpan setiap tanya-jawab di AI Chat supaya admin bisa:
//  - melihat conversation log (semua percakapan)
//  - melihat unanswered questions (pertanyaan yang sepertinya belum
//    terjawab dengan baik oleh AI, berdasarkan heuristik sederhana)
//  - memperbaiki jawaban AI (koreksi tersimpan & dipakai lagi oleh chat.js)
//
// Disimpan sebagai Collection NocoBase ("conversations") -- lihat
// lib/nocobase-client.js untuk cara panggilannya. Beda dengan versi Blob
// lama, di sini TIDAK ada batas 500 baris lagi -- database NocoBase bisa
// nyimpen semua riwayat percakapan tanpa batas.

const { ncRequest } = require('./nocobase-client');

const RESOURCE = 'conversations';

// Frasa penanda AI BENAR-BENAR tidak menemukan jawabannya sama sekali
// ("hard" -- dipakai untuk MENAHAN AI confidence score, lihat
// looksLikeNoAnswer() & computeConfidence() di api/chat.js).
const HARD_UNCERTAINTY_MARKERS = [
  'belum ada info pasti',
  'belum tersedia informasi',
  'tidak memiliki informasi pasti',
  'tidak menemukan informasi',
  'saya tidak yakin',
  'saya kurang yakin',
  'mohon maaf, saya tidak',
  'belum ada info pastinya',
  'belum tersedia informasi',
  'belum tersedia di sumber data',
];

// Frasa yang cuma menyarankan langkah lanjutan (kontak HR/IT, eskalasi,
// dsb). SENGAJA dipisah dari HARD_UNCERTAINTY_MARKERS: kalimat-kalimat ini
// SERING muncul di jawaban yang justru sudah didukung kuat oleh Knowledge
// Base (mis. dokumen kebijakan sudah menjelaskan aturan umumnya, tapi AI
// tetap menyarankan cek ke HR untuk detail angka per-kasus -- itu bukan
// berarti AI "tidak tahu jawabannya", jadi TIDAK boleh menahan confidence
// score (lihat looksLikeNoAnswer di bawah). Tetap dipakai untuk menandai
// percakapan "perlu ditinjau admin" (looksUnanswered, dipakai logTurn) --
// berguna buat nemuin celah Knowledge Base, terlepas dari confidence-nya.
const SOFT_ESCALATION_MARKERS = [
  'coba cek hris',
  'hubungi hr',
  'hubungi admin terkait',
  'menghubungi departemen terkait',
  'eskalasi ke admin',
  'eskalasi ke cs',
  'escalate to human',
  'hubungi pic kcu',
];

const UNCERTAINTY_MARKERS = [...HARD_UNCERTAINTY_MARKERS, ...SOFT_ESCALATION_MARKERS];

/** Dipakai admin-facing "Unanswered Questions": net LEBIH LEBAR (hard +
 * soft) supaya admin tetap bisa lihat percakapan yang berujung saran
 * eskalasi, walau jawabannya sendiri sudah cukup baik -- berguna buat
 * nemuin celah Knowledge Base yang perlu ditambah. */
function looksUnanswered(replyText) {
  const lower = (replyText || '').toLowerCase();
  return UNCERTAINTY_MARKERS.some((marker) => lower.includes(marker));
}

/** Dipakai KHUSUS untuk menahan AI confidence score (lihat
 * computeConfidence() di api/chat.js): net LEBIH SEMPIT, hanya marker
 * "hard" (AI benar-benar bilang tidak tahu / tidak ketemu informasinya).
 * Saran eskalasi/kontak (SOFT_ESCALATION_MARKERS) TIDAK menahan confidence
 * di sini -- itu cuma langkah lanjutan yang disarankan, bukan tanda
 * jawabannya tidak didukung Knowledge Base. */
function looksLikeNoAnswer(replyText) {
  const lower = (replyText || '').toLowerCase();
  return HARD_UNCERTAINTY_MARKERS.some((marker) => lower.includes(marker));
}

// Kategorisasi berbasis kata kunci — dipakai untuk widget "Accuracy by
// category" di Analytics. Ini heuristik sederhana (bukan klasifikasi AI),
// tapi dihitung dari pertanyaan asli, bukan angka karangan.
const CATEGORY_KEYWORDS = [
  { label: 'Payroll', keywords: ['gaji', 'payroll', 'slip gaji', 'potongan', 'lembur', 'tunjangan', 'reimburse', 'reimbursement', 'per-diem', 'perdiem'] },
  { label: 'HR Policy', keywords: ['cuti', 'izin', 'hr', 'karyawan', 'kontrak kerja', 'kebijakan', 'resign', 'onboarding', 'offboarding'] },
  { label: 'IT / SSO', keywords: ['sso', 'login', 'password', 'akun', 'it ', 'wifi', 'vpn', 'laptop', 'sistem error', 'aplikasi tidak bisa'] },
  { label: 'Training', keywords: ['training', 'pelatihan', 'sertifikasi', 'certification', 'kelas', 'kuota training', 'jadwal training'] },
  { label: 'Compliance', keywords: ['compliance', 'k3', 'safety', 'audit', 'regulasi', 'sop keselamatan'] },
  { label: 'Logistics SOP', keywords: ['sop', 'gudang', 'warehouse', 'pengiriman', 'armada', 'depot', 'forklift', 'logistik'] },
];

function categorize(question) {
  const lower = (question || '').toLowerCase();
  for (const cat of CATEGORY_KEYWORDS) {
    if (cat.keywords.some((k) => lower.includes(k))) return cat.label;
  }
  return 'Other';
}

function mapRow(row) {
  if (!row) return null;
  return {
    id: row.id,
    timestamp: row.createdAt,
    userEmail: row.userEmail || null,
    userName: row.userName || null,
    question: row.question || '',
    answer: row.answer || '',
    category: row.category || 'Other',
    confidence: typeof row.confidence === 'number' ? row.confidence : null,
    sources: Array.isArray(row.sources) ? row.sources : [],
    needsReview: !!row.needsReview,
    reviewed: !!row.reviewed,
    correctedAnswer: row.correctedAnswer || null,
    correctedBy: row.correctedBy || null,
    correctedAt: row.correctedAt || null,
    rating: row.rating || null,
    ratedAt: row.ratedAt || null,
  };
}

async function logTurn({ userEmail, userName, question, answer, confidence, sources }) {
  const json = await ncRequest(RESOURCE, 'create', {
    body: {
      userEmail: userEmail || null,
      userName: userName || null,
      question: question || '',
      answer: answer || '',
      category: categorize(question),
      // Confidence score (0-100) & entri knowledge base yang dipakai AI untuk
      // menjawab — dihitung di api/chat.js (lib/retrieval.js + avgLogprobs
      // dari Gemini), disimpan di sini supaya konsisten kalau dilihat lagi
      // lewat Conversation Log / Analytics.
      confidence: typeof confidence === 'number' ? confidence : null,
      sources: Array.isArray(sources) ? sources : [],
      needsReview: looksUnanswered(answer),
      reviewed: false,
    },
  });
  return mapRow(json.data);
}

/** User menekan thumbs up/down di Chat pada jawaban tertentu (by log id). */
async function rateConversation(id, rating, userEmail) {
  if (rating !== 'up' && rating !== 'down') return null;

  const getJson = await ncRequest(RESOURCE, 'get', { params: { filterByTk: id } }).catch(() => null);
  const item = getJson && getJson.data;
  if (!item) return null;
  // Hanya pemilik percakapan yang boleh menilai jawabannya sendiri.
  if (userEmail && item.userEmail && item.userEmail !== userEmail) return null;

  const body = { rating, ratedAt: new Date().toISOString() };
  // Dislike dari user = sinyal kuat jawabannya bermasalah, jadi otomatis
  // ditandai perlu ditinjau admin (muncul di Unanswered Questions) meskipun
  // heuristik looksUnanswered() tidak mendeteksi apa-apa.
  if (rating === 'down') {
    body.needsReview = true;
    body.reviewed = false;
  }

  const updJson = await ncRequest(RESOURCE, 'update', { params: { filterByTk: id }, body });
  const row = Array.isArray(updJson.data) ? updJson.data[0] : updJson.data;
  return mapRow(row);
}

async function listConversations({ limit = 100, since = null } = {}) {
  const params = { sort: '-createdAt', pageSize: limit };
  // Filter tanggal dilakukan di database (bukan setelah semua baris ditarik),
  // supaya Analytics tidak melambat dan tidak terpotong saat riwayat membesar.
  if (since) params.filter = JSON.stringify({ createdAt: { $gte: new Date(since).toISOString() } });
  const json = await ncRequest(RESOURCE, 'list', { params });
  return (json.data || []).map(mapRow);
}

/** Retensi: hapus percakapan yang lebih lama dari N hari (minimal 30). */
async function purgeOlderThan(days) {
  const n = Math.floor(Number(days));
  if (!Number.isFinite(n) || n < 30) throw new Error('Minimum retention is 30 days.');
  const cutoff = new Date(Date.now() - n * 86400000).toISOString();
  const filter = JSON.stringify({ createdAt: { $lt: cutoff } });
  const before = await ncRequest(RESOURCE, 'list', { params: { pageSize: 1, filter } });
  const total = (before.meta && before.meta.count) || 0;
  await ncRequest(RESOURCE, 'destroy', { params: { filter } });
  return { deleted: total, cutoff };
}

async function listUnanswered() {
  const json = await ncRequest(RESOURCE, 'list', {
    params: {
      sort: '-createdAt',
      pageSize: 1000,
      filter: JSON.stringify({ needsReview: true, reviewed: false }),
    },
  });
  return (json.data || []).map(mapRow);
}

async function correctAnswer(id, correctedAnswer, adminEmail) {
  try {
    const json = await ncRequest(RESOURCE, 'update', {
      params: { filterByTk: id },
      body: {
        correctedAnswer,
        correctedBy: adminEmail || null,
        correctedAt: new Date().toISOString(),
        reviewed: true,
      },
    });
    const row = Array.isArray(json.data) ? json.data[0] : json.data;
    return mapRow(row);
  } catch (err) {
    return null;
  }
}

async function dismissUnanswered(id) {
  try {
    const json = await ncRequest(RESOURCE, 'update', {
      params: { filterByTk: id },
      body: { reviewed: true },
    });
    const row = Array.isArray(json.data) ? json.data[0] : json.data;
    return mapRow(row);
  } catch (err) {
    return null;
  }
}

/** Simpan kategori hasil klasifikasi (mis. dari AI) ke satu percakapan. */
async function setCategory(id, category) {
  try {
    await ncRequest(RESOURCE, 'update', { params: { filterByTk: id }, body: { category } });
    return true;
  } catch (err) {
    return false;
  }
}

module.exports = {
  setCategory,
  logTurn,
  listConversations,
  listUnanswered,
  correctAnswer,
  dismissUnanswered,
  rateConversation,
  categorize,
  CATEGORY_KEYWORDS,
  looksUnanswered,
  looksLikeNoAnswer, purgeOlderThan };
