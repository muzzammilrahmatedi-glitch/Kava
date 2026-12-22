// lib/retrieval.js
// Pencarian relevansi berbasis kata kunci untuk menemukan entri knowledge
// base (Training Programs, FAQ, kontak, entri dinamis admin, dokumen,
// broadcast) yang paling relevan dengan pertanyaan user -- DAN verifikasi
// terpisah dengan menyisir JAWABAN AI itu sendiri untuk entri yang namanya
// disebut eksplisit (lihat replyMentionsTitle).
//
// Dipakai oleh api/chat.js untuk dua hal:
//  1. Menampilkan "Sources referenced" yang SEBENARNYA di panel kanan chat
//     (bukan data statis/mock).
//  2. Sinyal utama untuk menghitung confidence score jawaban AI — kalau
//     jawabannya benar-benar didukung entri knowledge base yang sangat
//     relevan, confidence score harus tinggi; kalau cuma nyerempet
//     (overlap kata yang kebetulan/umum), jangan ditampilkan seolah itu
//     sumber yang dipakai.
//
// Ini BUKAN semantic search / embedding — hanya overlap kata literal + bobot
// frasa. Untuk knowledge base kecil seperti punya Kamadjaja Logistics saat
// ini itu cukup asal skor overlap-nya dihitung dengan benar (precision DAN
// recall, bukan cuma "berapa persen kata pertanyaan yang nyangkut di suatu
// tempat") — kalau datanya membengkak, ganti dengan vector search.

const KNOWLEDGE = require('../data/company-knowledge');
const { chunkText } = require('./chunk-text');

const STOPWORDS = new Set([
  'yang', 'untuk', 'dengan', 'dan', 'atau', 'di', 'ke', 'dari', 'ini', 'itu',
  'apa', 'apakah', 'bagaimana', 'saya', 'kamu', 'anda', 'adalah', 'pada',
  'akan', 'bisa', 'ada', 'tidak', 'juga', 'saat', 'kalau', 'harus', 'lagi',
  'saja', 'dimana', 'kapan', 'siapa', 'kenapa', 'mengapa', 'gimana', 'kok',
  'the', 'a', 'an', 'is', 'are', 'to', 'of', 'for', 'and', 'or', 'how',
  'what', 'do', 'does', 'my', 'me', 'you', 'can', 'i', 'in', 'on', 'this',
  'when', 'where', 'who', 'why',
]);

function normalize(text) {
  return (text || '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

// Kata tanya/perintah yang tidak membawa topik (khusus untuk memilih dokumen
// yang dikirim ke AI). "perhitungan saat menggunakan cuti" cukup dicari lewat
// "hitung" + "cuti", bukan "menggunakan".
const QUERY_STOPWORDS = new Set([
  'menggunakan', 'digunakan', 'penggunaan', 'gunakan', 'cara', 'berapa', 'tentang',
  'mengenai', 'terkait', 'info', 'informasi', 'tolong', 'mohon', 'jelaskan',
  'dong', 'sih', 'ya', 'coba', 'cek', 'cari', 'tampilkan', 'tolong', 'minta',
  'boleh', 'bisakah', 'ingin', 'mau', 'tahu', 'jika', 'kalau', 'bila', 'sebagai',
]);

// Stemmer ringan bahasa Indonesia (buang awalan/akhiran umum) supaya
// "perhitungan", "dihitung" dan "menghitung" dianggap kata yang sama ("hitung"),
// begitu juga "penggunaan"/"menggunakan"/"gunakan". Dipakai di kedua sisi
// (pertanyaan & dokumen), jadi konsisten walau hasilnya bukan kata baku.
const PREFIXES = ['meng', 'meny', 'peng', 'peny', 'mem', 'men', 'pem', 'pen', 'ber', 'per', 'ter', 'di', 'ke', 'se', 'me', 'pe'];
const SUFFIXES = ['kan', 'nya', 'lah', 'kah', 'an', 'i'];
function stem(word) {
  let w = word;
  if (w.length <= 4 || !/^[a-z]+$/.test(w)) return w;
  for (const sfx of SUFFIXES) {
    if (w.endsWith(sfx) && w.length - sfx.length >= 4) { w = w.slice(0, -sfx.length); break; }
  }
  // Dua putaran awalan: "diperhitungkan" -> "perhitung" -> "hitung".
  for (let pass = 0; pass < 2; pass += 1) {
    for (const pfx of PREFIXES) {
      if (w.startsWith(pfx) && w.length - pfx.length >= 4) { w = w.slice(pfx.length); break; }
    }
  }
  return w;
}

function tokenize(text) {
  return normalize(text)
    .split(' ')
    .filter((t) => t.length >= 2 && !STOPWORDS.has(t));
}

/** Bigram (2 kata berurutan) dari daftar token — dipakai untuk mendeteksi
 * kecocokan FRASA, bukan cuma kata lepas-lepas. Kalau pertanyaan menyebut
 * "training critical thinking" dan sebuah entri judulnya persis itu, ini
 * jauh lebih meyakinkan daripada sekadar kata "training" nyangkut di mana-
 * mana. */
function bigrams(tokens) {
  const out = [];
  for (let i = 0; i < tokens.length - 1; i += 1) {
    out.push(tokens[i] + ' ' + tokens[i + 1]);
  }
  return out;
}

/**
 * Skor relevansi (0..1) antara token pertanyaan dan satu sumber, gabungan:
 *  - recall: seberapa besar porsi pertanyaan yang tercakup sumber ini
 *  - precision: seberapa "padat"/fokus sumber ini terhadap pertanyaan
 *    (sumber panjang & umum yang cuma nyangkut 1 kata dihukum di sini)
 *  - bonus frasa: kalau ada 2 kata berurutan di pertanyaan yang juga
 *    berurutan persis di sumber, itu sinyal kuat topik yang sama — bukan
 *    cuma kebetulan kata umum.
 *  - bonus containment: kalau judul/pertanyaan sumber (dinormalisasi)
 *    termuat utuh di dalam pertanyaan atau sebaliknya, itu nyaris pasti
 *    entri yang dimaksud user.
 */
function scoreRelevance(questionTokens, sourceText, sourceTitle) {
  if (!questionTokens.length) return 0;
  const sourceTokens = tokenize(sourceText).map(stem);
  const sourceSet = new Set(sourceTokens);
  if (!sourceSet.size) return 0;

  const qStems = Array.from(new Set(questionTokens.map(stem)));
  let hits = 0;
  qStems.forEach((t) => {
    if (sourceSet.has(t)) hits += 1;
  });
  if (!hits) return 0;

  const recall = hits / qStems.length;
  const precision = hits / sourceSet.size;
  let score = recall + precision > 0 ? (2 * recall * precision) / (recall + precision) : 0;

  // Butuh minimal 2 kata nyambung, KECUALI kalau 1 kata itu sudah menutup
  // hampir seluruh pertanyaan (pertanyaan pendek, mis. "training excel?").
  if (hits < 2 && recall < 0.6) return 0;

  const qBigrams = bigrams(questionTokens.map(stem));
  const sBigrams = new Set(bigrams(sourceTokens));
  if (qBigrams.some((bg) => sBigrams.has(bg))) {
    score = Math.min(1, score + 0.3);
  }

  const qNorm = normalize(questionTokens.join(' '));
  const titleNorm = normalize(sourceTitle);
  if (
    qNorm.length >= 6 &&
    questionTokens.length >= 2 &&
    titleNorm &&
    (qNorm.includes(titleNorm) || titleNorm.includes(qNorm))
  ) {
    score = Math.max(score, 0.9);
  }

  return Math.min(1, score);
}

// Ambang minimum supaya entri yang cuma "nyerempet" (1-2 kata umum yang
// kebetulan sama) tidak ikut muncul di "Sources referenced" seolah-olah itu
// yang dipakai AI menjawab.
const MIN_RELEVANCE = 0.32;

/**
 * Skor yang dipakai kalau sebuah entri terbukti DISEBUT LANGSUNG di jawaban
 * AI (lihat replyMentionsTitle) -- ini sinyal yang JAUH lebih kuat daripada
 * overlap kata di PERTANYAAN user, karena bukan tebakan lagi: jawabannya
 * sendiri menyebut nama persis entri itu. Dipatok tinggi (masuk kategori
 * "match kuat" di computeConfidence, lib/../api/chat.js) tapi tidak 100,
 * supaya tetap kalah dari kecocokan pertanyaan yang benar-benar sempurna.
 */
const REPLY_MENTION_SCORE = 0.92;

// Judul yang lebih pendek dari ini terlalu generik untuk dicek "disebut di
// jawaban" (mis. kontak departemen "IT", "AR") -- kalau tetap dicek, hampir
// semua jawaban yang kebetulan menyebut kata itu akan salah dianggap
// "mengutip" entri tersebut.
const MIN_MENTION_TITLE_LENGTH = 8;

function normalizeForMention(text) {
  return (text || '')
    .toLowerCase()
    .normalize('NFKD')
    // Buang markup Markdown yang sering dipakai Gemini (bold/italic/code)
    // supaya "**Effective Presentation Skills Advanced**" tetap cocok
    // dengan judul polosnya.
    .replace(/[*_`]/g, '')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

// Nama dokumen di Knowledge Base (lihat lib/document-store.js) selalu
// menyertakan ekstensi file (mis. "KD-ICT-17 Kebijakan Inventarisasi
// Aset.pdf"), tapi orang -- termasuk AI-nya sendiri di jawaban -- hampir
// tidak pernah menyebut ".pdf"/".docx" pas mengacu ke dokumen itu dalam
// kalimat biasa. Tanpa ini, replyMentionsTitle gagal cocok walau AI
// menyebut nama dokumennya persis, karena kata "pdf" di akhir judul
// (setelah dinormalisasi) tidak pernah muncul di jawaban.
function stripFileExtension(name) {
  return (name || '').replace(/\.[a-z0-9]{2,5}$/i, '');
}

function tokenizeForMention(text) {
  return normalizeForMention(text).split(' ').filter(Boolean);
}

/**
 * Apakah `title` (judul training program / broadcast / dokumen / entri KB)
 * disebut hampir persis di dalam `reply` (jawaban AI)? Dipakai sebagai
 * sinyal sourcing terpisah dari kecocokan kata di PERTANYAAN user -- supaya
 * pertanyaan generik (mis. "saya mau daftar training minggu depan") yang
 * jawabannya menyebut nama program spesifik tetap terdeteksi sumbernya.
 *
 * Dua tahap:
 *  1. Substring persis (paling umum & paling aman dari false-positive) --
 *     judul (tanpa ekstensi file) muncul utuh berurutan di jawaban.
 *  2. Fallback berbasis kata (tidak peduli urutan): AI kadang menyusun
 *     ulang urutan kata atau menyisipkan keterangan di tengah, mis. jawaban
 *     bilang "Kebijakan Inventarisasi Aset (No. Dok: KD-ICT-17)" padahal
 *     judul aslinya "KD-ICT-17 Kebijakan Inventarisasi Aset" (kode di
 *     depan) -- exact substring gagal walau jelas dokumen yang sama.
 *     Fallback ini butuh HAMPIR SEMUA kata bermakna di judul (>=80%, bukan
 *     cuma sebagian kecil yang kebetulan umum) muncul di jawaban, supaya
 *     tetap ketat & tidak salah tangkap dokumen lain yang cuma berbagi
 *     satu-dua kata umum.
 */
function replyMentionsTitle(reply, title) {
  if (!reply || !title) return false;
  const cleanTitle = stripFileExtension(title);
  const normTitle = normalizeForMention(cleanTitle);
  if (normTitle.length < MIN_MENTION_TITLE_LENGTH) return false;

  const normReply = normalizeForMention(reply);
  if (normReply.includes(normTitle)) return true;

  const titleTokens = tokenizeForMention(cleanTitle).filter((t) => t.length >= 2 && !STOPWORDS.has(t));
  // Fallback berbasis kata ini butuh judul dengan MINIMAL 4 kata bermakna --
  // judul pendek/generik (mis. "Kebijakan Aset Perusahaan", 3 kata) terlalu
  // gampang "kebetulan" seluruh katanya muncul di jawaban yang sebenarnya
  // tidak spesifik membahas dokumen itu. Untuk judul sependek itu, cuma
  // exact substring (di atas) yang dipakai -- lebih ketat tapi aman.
  if (titleTokens.length < 4) return false;
  const replyTokenSet = new Set(tokenizeForMention(reply));
  const hits = titleTokens.filter((t) => replyTokenSet.has(t)).length;
  return hits / titleTokens.length >= 0.8;
}

/**
 * Cari entri knowledge base paling relevan dengan pertanyaan DAN/ATAU yang
 * terbukti disebut di jawaban AI.
 *
 * @param {object} opts
 * @param {string} opts.question pertanyaan user
 * @param {string} [opts.reply] jawaban AI untuk pertanyaan ini -- kalau ada,
 *   dipakai untuk mendeteksi entri yang disebut LANGSUNG di jawaban (lihat
 *   replyMentionsTitle), bukan cuma yang kata-katanya mirip pertanyaan.
 * @param {Array} [opts.dynamicEntries] entri knowledge-qa.js (koreksi/tambahan admin)
 * @param {Array} [opts.trainingPrograms] daftar training-programs.js (Blob,
 *   sama dengan yang dipakai halaman Training Programs)
 * @param {Array} [opts.documents] dokumen Knowledge Base dari
 *   lib/document-store.js ({name, text, downloadUrl}[]) -- teksnya dipecah
 *   per-chunk (lib/chunk-text.js) supaya skornya presisi, bukan dicocokkan
 *   sebagai satu blok teks utuh.
 * @param {Array} [opts.broadcasts] pengumuman admin dari lib/broadcast-store.js
 * @param {number} [opts.limit]
 * @returns {{title:string, section:string, match:number, downloadUrl?:string}[]}
 *   match = 0-100, diurutkan dari paling relevan, dibatasi ke `limit` hasil
 *   di atas ambang minimum relevansi.
 */
function findRelevantSources({
  question,
  reply = '',
  dynamicEntries = [],
  trainingPrograms = [],
  documents = [],
  broadcasts = [],
  limit = 5,
} = {}) {
  const qTokens = Array.from(new Set(tokenize(question)));
  // Catatan: kalau pertanyaan tidak punya token bermakna (mis. cuma emoji)
  // TAPI ada `reply`, kita tetap lanjut -- supaya sourcing tetap bisa
  // ketemu lewat replyMentionsTitle. scoreRelevance sendiri akan balas 0
  // untuk qTokens kosong, jadi aman.

  const candidates = [];

  // Skor gabungan: overlap kata terhadap PERTANYAAN (scoreRelevance), di-
  // "OR"-kan dengan sinyal "disebut langsung di JAWABAN" (replyMentionsTitle)
  // -- yang manapun lebih tinggi yang dipakai. Dua sinyal ini saling
  // melengkapi: yang pertama menangkap pertanyaan yang mirip judul entri;
  // yang kedua menangkap pertanyaan generik yang jawabannya tetap menyebut
  // entri spesifik (lihat contoh kasus training program di percakapan).
  function combinedScore(text, title) {
    let score = scoreRelevance(qTokens, text, title);
    if (replyMentionsTitle(reply, title)) {
      score = Math.max(score, REPLY_MENTION_SCORE);
    }
    return score;
  }

  (trainingPrograms || []).forEach((p) => {
    const schedules = Array.isArray(p.schedule) ? p.schedule : [];
    const scheduleText = schedules.map((s) => `${s.location} ${s.registration}`).join(' ');
    const text = `${p.name} ${p.name} ${p.category} ${p.cluster || ''} ${p.targetAudience} ${scheduleText}`;
    const score = combinedScore(text, p.name);
    if (score >= MIN_RELEVANCE) candidates.push({ title: p.name, section: 'Training Programs', score });
  });

  (KNOWLEDGE.faq || []).forEach((f) => {
    const text = `${f.question} ${f.question} ${f.answer}`;
    const score = combinedScore(text, f.question);
    if (score >= MIN_RELEVANCE) candidates.push({ title: f.question, section: 'FAQ Perusahaan', score });
  });

  (KNOWLEDGE.contacts || []).forEach((c) => {
    const text = `${c.department} ${c.department} ${c.contact}`;
    const score = scoreRelevance(qTokens, text, c.department); // nama departemen sering terlalu pendek untuk cek reply-mention (lihat MIN_MENTION_TITLE_LENGTH)
    if (score >= MIN_RELEVANCE) candidates.push({ title: c.department, section: 'Kontak Departemen', score });
  });

  // Entri hasil "Koreksi Admin" (dibuat otomatis dari Unanswered Questions,
  // lihat api/unanswered.js) memakai teks pertanyaan chat lama APA ADANYA
  // sebagai judulnya — kalau ditampilkan di "Sources referenced" ini terlihat
  // seperti sistem menampilkan riwayat percakapan lama sebagai sumber,
  // padahal bukan. AI tetap MEMAKAI entri ini untuk menjawab (lewat
  // buildContextText di knowledge-store.js, dipanggil terpisah dari sini di
  // api/chat.js) — hanya saja entri jenis 'correction' sengaja tidak ikut
  // ditampilkan sebagai "source" di panel kanan. Entri Knowledge Base yang
  // ditambah admin secara manual (source !== 'correction') tetap tampil.
  (dynamicEntries || [])
    .filter((e) => e.source !== 'correction')
    .forEach((e) => {
      const text = `${e.question} ${e.question} ${e.answer}`;
      const score = combinedScore(text, e.question);
      if (score >= MIN_RELEVANCE) {
        candidates.push({ title: e.question, section: 'Knowledge Base Admin', score });
      }
    });

  // Dokumen (PDF/DOCX/PPTX dst yang diupload ke halaman Knowledge Base,
  // lihat lib/document-store.js). Dokumen bisa panjang sekali -- kalau
  // dicocokkan sebagai satu blok teks utuh, skornya nyaris selalu rendah
  // (precision hancur karena sourceTokens-nya sangat besar) walau ada satu
  // paragraf yang sebenarnya sangat relevan. Jadi teksnya dipecah dulu jadi
  // chunk (lib/chunk-text.js), tiap chunk dicocokkan sendiri-sendiri, dan
  // skor terbaik dari chunk manapun dipakai sebagai skor dokumen itu --
  // supaya satu paragraf yang jawab pertanyaan tidak "tenggelam" oleh
  // sisa dokumen yang tidak relevan. replyMentionsTitle di sini biasanya
  // hanya cocok kalau AI menyebut nama file lengkapnya (jarang) -- deteksi
  // utama dokumen tetap dari chunk matching di atas.
  (documents || []).forEach((doc) => {
    const chunks = chunkText(doc.text);
    let bestScore = 0;
    chunks.forEach((chunk) => {
      const score = scoreRelevance(qTokens, chunk, doc.name);
      if (score > bestScore) bestScore = score;
    });
    if (replyMentionsTitle(reply, doc.name)) {
      bestScore = Math.max(bestScore, REPLY_MENTION_SCORE);
    }
    if (bestScore >= MIN_RELEVANCE) {
      candidates.push({
        title: doc.name,
        section: 'Dokumen Knowledge Base',
        score: bestScore,
        downloadUrl: doc.downloadUrl || null,
      });
    }
  });

  // Broadcast/pengumuman admin (lib/broadcast-store.js) -- sebelumnya sama
  // sekali tidak ikut dicek di sini (padahal isinya ikut ditempel ke system
  // prompt lewat buildBroadcastContext di api/chat.js), jadi jawaban yang
  // sebenarnya berasal dari broadcast tidak pernah muncul sebagai source.
  (broadcasts || []).forEach((b) => {
    const text = `${b.title} ${b.title} ${b.message} ${b.linkTitle || ''}`;
    const score = combinedScore(text, b.title);
    if (score >= MIN_RELEVANCE) {
      candidates.push({ title: b.title, section: 'Broadcast/Pengumuman', score });
    }
  });

  candidates.sort((a, b) => b.score - a.score);

  return candidates.slice(0, limit).map((c) => ({
    title: c.title,
    section: c.section,
    match: Math.max(1, Math.min(99, Math.round(c.score * 100))),
    ...(c.downloadUrl ? { downloadUrl: c.downloadUrl } : {}),
  }));
}

// Ambang untuk selectRelevantDocuments (di bawah) -- SENGAJA lebih rendah
// dari MIN_RELEVANCE (dipakai buat "Sources referenced" yang tampil ke
// user). Di sini tujuannya cuma menyaring dokumen yang jelas TIDAK ada
// hubungannya sama sekali dari yang dikirim ke Gemini sebagai konteks --
// bukan menentukan apakah dokumen itu pantas diklaim sebagai "sumber" di
// UI. Ambang lebih longgar supaya tidak salah membuang dokumen yang
// sebenarnya relevan tapi skornya belum tembus MIN_RELEVANCE.
const MIN_CONTEXT_RELEVANCE = 0.16;

// Nama dokumen yang dianggap kalender/jadwal resmi, dan kata-kata pertanyaan
// yang menandakan user bertanya soal waktu/jadwal.
const SCHEDULE_DOC_RE = /kalender|calendar|jadwal|schedule|agenda|akademik/i;
const SCHEDULE_QUESTION_RE = /kapan|jadwal|tanggal|bulan|pelaksanaan|waktu|kalender|schedule|when|date|periode|batch|gelombang|\b20\d\d\b|januari|februari|maret|april|mei|juni|juli|agustus|september|oktober|november|desember/i;
const FULL_DOC_CHARS = 12000;

/**
 * Saring & pangkas dokumen Knowledge Base SEBELUM ditempel ke system
 * prompt Gemini -- supaya request tidak ikut membengkak & melambat cuma
 * karena Knowledge Base sudah punya banyak dokumen yang sebenarnya TIDAK
 * relevan dengan pertanyaan yang sedang ditanyakan.
 *
 * Sebelumnya api/chat.js menempel SELURUH isi SEMUA dokumen (dibatasi cuma
 * oleh DOC_CONTEXT_TOTAL_CHAR_LIMIT, bisa sampai 30.000 karakter) ke setiap
 * request chat, apa pun pertanyaannya -- prompt yang membengkak ini
 * penyebab utama request ke Gemini jadi lambat/gampang kena error 503
 * (overload) sampai akhirnya timeout di Vercel (lihat komentar di
 * api/chat.js). Padahal skor relevansi per-chunk buat ini SUDAH ada di
 * atas (dipakai buat "Sources referenced") -- cuma belum dipakai buat
 * menyaring apa yang dikirim ke model.
 *
 * @param {string} question
 * @param {Array} documents dari lib/document-store.js ({name, text, category, ...}[])
 * @param {number} [limit] maksimum jumlah dokumen yang diloloskan
 * @param {number} [chunksPerDoc] maksimum jumlah chunk PALING relevan per
 *   dokumen yang disertakan (bukan seluruh isi dokumen)
 * @returns {Array} subset `documents`, dengan `text` sudah dipangkas jadi
 *   cuma chunk-chunk paling relevan (urutan chunk mengikuti urutan asli di
 *   dokumen, bukan urutan skor, supaya tetap enak dibaca kalau berurutan)
 */
/**
 * Skor chunk untuk memilih KONTEKS yang dikirim ke AI (bukan untuk "Sources").
 * Sebelumnya memakai skor F1 yang membagi dengan jumlah kata di chunk: chunk
 * 180 kata hampir selalu dapat skor < 0.16 untuk pertanyaan wajar seperti
 * "bagaimana perhitungan saat menggunakan cuti?", sehingga dokumen kebijakan
 * cuti TIDAK ikut terkirim dan AI menjawab "belum tersedia informasi".
 * Sekarang yang dihitung adalah cakupan: berapa banyak kata topik pertanyaan
 * (hasil stemming) yang ada di chunk, plus bonus bila kata itu juga ada di
 * nama dokumen atau berurutan sebagai frasa.
 */
// Kelompok sinonim / padanan kata yang lazim di dokumen HR, SOP, dan IT. Bahasa
// sehari-hari karyawan ("telat", "datang") sering berbeda dari bahasa dokumen
// ("terlambat", "masuk kerja"), padahal pencocokan kata tidak mengerti artinya.
const SYNONYM_GROUPS = [
  ['telat', 'terlambat', 'keterlambatan', 'lambat'],
  ['datang', 'masuk', 'hadir', 'absen', 'absensi', 'kehadiran', 'tiba'],
  ['pulang', 'keluar'],
  ['jam', 'pukul', 'waktu'],
  ['libur', 'cuti', 'izin', 'ijin'],
  ['gaji', 'upah', 'salary', 'payroll', 'penghasilan', 'bayaran'],
  ['lembur', 'overtime'],
  ['resign', 'berhenti', 'pengunduran', 'mengundurkan', 'keluar'],
  ['sakit', 'berobat', 'kesehatan', 'medis', 'dokter'],
  ['training', 'pelatihan', 'diklat'],
  ['reimburse', 'reimbursement', 'penggantian', 'klaim', 'claim'],
  ['laptop', 'komputer', 'notebook', 'pc'],
  ['password', 'sandi', 'katasandi'],
  ['pindah', 'mutasi', 'rotasi'],
  ['promosi', 'kenaikan', 'naik'],
  ['dinas', 'perjalanan'],
  ['bonus', 'insentif', 'tunjangan', 'thr'],
  ['pensiun', 'pesangon'],
  ['denda', 'sanksi', 'hukuman', 'pelanggaran'],
  ['gedung', 'kantor', 'gudang', 'depo'],
  ['kendaraan', 'mobil', 'motor', 'armada'],
  ['asuransi', 'bpjs', 'jaminan'],
  ['aset', 'inventaris', 'inventarisasi'],
  ['kontrak', 'pkwt', 'perjanjian'],
  ['pegawai', 'karyawan', 'staf', 'staff', 'pekerja'],
];
const SYN_INDEX = (() => {
  const idx = new Map();
  SYNONYM_GROUPS.forEach((g) => {
    const stems = Array.from(new Set(g.map((w) => stem(w))));
    g.concat(stems).forEach((w) => {
      if (!idx.has(w)) idx.set(w, new Set());
      stems.forEach((s) => idx.get(w).add(s));
    });
  });
  return idx;
})();

/** Ubah pertanyaan jadi daftar "kelompok kata": tiap kata topik + sinonimnya. */
function queryGroups(question) {
  const tokens = Array.from(new Set(tokenize(question))).filter((t) => !QUERY_STOPWORDS.has(t));
  return tokens.map((t) => {
    const own = stem(t);
    const set = new Set([own]);
    [t, own].forEach((k) => { if (SYN_INDEX.has(k)) SYN_INDEX.get(k).forEach((x) => set.add(x)); });
    return [own].concat(Array.from(set).filter((x) => x !== own));
  });
}

function scoreChunkForContext(qGroups, chunk, docName) {
  if (!qGroups.length) return 0;
  const qStems = qGroups.map((g) => g[0]);
  const chunkStems = tokenize(chunk).map(stem);
  const chunkSet = new Set(chunkStems);
  const nameSet = new Set(tokenize(stripFileExtension(docName)).map(stem));
  let hits = 0;
  let nameHits = 0;
  qGroups.forEach((g) => {
    if (g.some((t) => chunkSet.has(t))) hits += 1;
    if (g.some((t) => nameSet.has(t))) nameHits += 1;
  });
  if (!hits && !nameHits) return 0;
  if (hits < 2 && !(hits >= 1 && (hits / qStems.length >= 0.5 || nameHits >= 1))) return 0;
  let score = hits / qStems.length + 0.25 * (nameHits / qStems.length);
  const qBg = bigrams(qStems);
  if (qBg.length) {
    const sBg = new Set(bigrams(chunkStems));
    if (qBg.some((bg) => sBg.has(bg))) score += 0.2;
  }
  return Math.min(1, score);
}

const MIN_CONTEXT_COVERAGE = 0.4;

function selectRelevantDocuments(question, documents, limit = 8, chunksPerDoc = 3) {
  const qTokens = Array.from(new Set(tokenize(question)));
  const qStems = queryGroups(question);
  if (!qTokens.length || !documents || !documents.length) return [];

  const scored = documents
    .map((doc) => {
      const chunks = chunkText(doc.text);
      const scoredChunks = chunks
        .map((chunk, index) => {
          // Skor lama (F1) tetap dipakai: cocok untuk chunk pendek/judul persis.
          const f1 = scoreRelevance(qTokens, chunk, doc.name);
          const cov = scoreChunkForContext(qStems, chunk, doc.name);
          const ok = f1 >= MIN_CONTEXT_RELEVANCE || cov >= MIN_CONTEXT_COVERAGE;
          return { chunk, index, score: Math.max(f1, cov), ok };
        })
        .filter((c) => c.ok)
        .sort((a, b) => b.score - a.score)
        .slice(0, chunksPerDoc);

      if (!scoredChunks.length) return null;

      const bestScore = scoredChunks[0].score;
      // Kembalikan urutan chunk terpilih ke urutan ASLI di dokumen (bukan
      // urutan skor) supaya potongan yang ditempel ke prompt tetap enak
      // dibaca berurutan, bukan acak.
      const text = scoredChunks
        .sort((a, b) => a.index - b.index)
        .map((c) => c.chunk)
        .join('\n\n[...]\n\n');

      return { ...doc, text, score: bestScore };
    })
    .filter(Boolean);

  // Dokumen kalender/jadwal (mis. "Kalender_Akademik_2026_Terstruktur.md"):
  // kalau pertanyaan menyangkut waktu/jadwal, sertakan dokumennya UTUH (bukan
  // 1-2 chunk) dan selalu lolos seleksi. Sebelumnya baris program yang
  // ditanyakan bisa jatuh di chunk yang tidak terpilih / terpotong, sehingga
  // AI menjawab dari data lain (revisi UAT 27 Okt 2026: tanggal Critical
  // Thinking salah).
  let result = scored.slice();
  if (SCHEDULE_QUESTION_RE.test(question || '')) {
    const scheduleDocs = documents
      .filter((d) => SCHEDULE_DOC_RE.test(d.name || ''))
      .map((d) => ({ ...d, text: d.text.slice(0, FULL_DOC_CHARS), full: true, score: 1 }));
    const names = new Set(scheduleDocs.map((d) => d.name));
    result = scheduleDocs.concat(result.filter((d) => !names.has(d.name)));
  }
  result.sort((a, b) => b.score - a.score);
  return result.slice(0, limit);
}

// Batas konteks dokumen yang dikirim ke AI per request (karakter). Gemini
// sanggup membaca jauh lebih banyak; batas ini menjaga kecepatan. Bisa diatur
// lewat env DOC_CONTEXT_TOTAL_CHARS / DOC_CONTEXT_PER_DOC_CHARS.
const DOC_TOTAL_BUDGET = Number(process.env.DOC_CONTEXT_TOTAL_CHARS) || 130000;
const DOC_PER_DOC_MAX = Number(process.env.DOC_CONTEXT_PER_DOC_CHARS) || 30000;

/**
 * Pilih dokumen untuk konteks AI dengan prinsip "periksa SEMUA dokumen":
 *  1. Semua dokumen diberi skor relevansi (kata + sinonim + nama dokumen).
 *  2. Dokumen diurutkan dari yang paling relevan, lalu diisi ke konteks secara
 *     UTUH sampai batas total tercapai -- dokumen yang skornya 0 pun ikut
 *     selama masih muat, jadi AI tidak ketinggalan dokumen hanya karena kata
 *     pertanyaannya berbeda dari kata di dokumen.
 *  3. Dokumen yang tidak muat hanya masuk daftar (nama saja).
 * @returns {{included: Array, excluded: Array, all: Array}}
 */
function selectDocumentsForContext(question, documents, { totalBudget = DOC_TOTAL_BUDGET, perDocMax = DOC_PER_DOC_MAX } = {}) {
  const docs = documents || [];
  const qTokens = Array.from(new Set(tokenize(question)));
  const groups = queryGroups(question);
  const scheduleQ = SCHEDULE_QUESTION_RE.test(question || '');

  const ranked = docs.map((doc, order) => {
    const chunks = chunkText(doc.text);
    const scored = chunks.map((chunk, index) => {
      const f1 = qTokens.length ? scoreRelevance(qTokens, chunk, doc.name) : 0;
      const cov = scoreChunkForContext(groups, chunk, doc.name);
      return { chunk, index, score: Math.max(f1, cov) };
    });
    let best = scored.reduce((m, c) => Math.max(m, c.score), 0);
    // Nama dokumen yang memuat kata topik juga sinyal kuat.
    const nameOnly = scoreChunkForContext(groups, '', doc.name);
    best = Math.max(best, nameOnly);
    const isCalendar = scheduleQ && SCHEDULE_DOC_RE.test(doc.name || '');
    return { doc, order, scored, score: isCalendar ? 1 : best, isCalendar };
  });
  // Skor tertinggi dulu; kalau sama, dokumen yang lebih baru (urutan asli) dulu.
  ranked.sort((a, b) => b.score - a.score || a.order - b.order);

  const included = [];
  const excluded = [];
  let used = 0;
  ranked.forEach((r) => {
    const full = r.doc.text || '';
    const cap = r.isCalendar ? Math.max(perDocMax, FULL_DOC_CHARS) : perDocMax;
    let text = full;
    if (full.length > cap) {
      // Dokumen panjang: ambil chunk terbaik (urutan asli) sampai batas per dokumen.
      const picked = [];
      let size = 0;
      r.scored.slice().sort((a, b) => b.score - a.score).forEach((c) => {
        if (size + c.chunk.length <= cap) { picked.push(c); size += c.chunk.length; }
      });
      text = picked.sort((a, b) => a.index - b.index).map((c) => c.chunk).join('\n\n[...]\n\n') || full.slice(0, cap);
    }
    if (used + text.length > totalBudget) {
      excluded.push(r.doc);
      return;
    }
    used += text.length;
    included.push({ ...r.doc, text, score: r.score, full: r.isCalendar || text === full });
  });

  return { included, excluded, all: docs };
}

module.exports = {
  selectDocumentsForContext,
  findRelevantSources,
  selectRelevantDocuments,
  tokenize,
  scoreRelevance,
  replyMentionsTitle,
  MIN_RELEVANCE_PERCENT: Math.round(MIN_RELEVANCE * 100),
};
