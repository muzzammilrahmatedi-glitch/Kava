// lib/document-store.js
// Baca daftar dokumen Knowledge Base (File Collection NocoBase
// `kava_documents`, lihat api/documents.js untuk upload & ekstraksi
// teksnya lewat lib/extract-text.js) untuk dipakai sebagai konteks
// tambahan di api/chat.js -- supaya AI bisa jawab berdasarkan ISI dokumen
// yang diupload admin (SOP, manual, dsb), bukan cuma dari entri Q&A manual
// di knowledge_qa.

const { ncRequest } = require('./nocobase-client');

const RESOURCE = 'kava_documents';

function displayName(row) {
  const base = row.title || row.filename || row.name || 'dokumen';
  const ext = row.extname || '';
  return base.endsWith(ext) ? base : base + ext;
}

/**
 * Ambil semua dokumen yang SUDAH berhasil diekstrak teksnya (field
 * `extractedText` tidak kosong). Dokumen yang formatnya belum didukung
 * atau gagal diparse (lihat lib/extract-text.js) tetap ada sebagai file
 * biasa di halaman Knowledge Base -- cuma dilewati di sini, tidak ikut
 * jadi konteks AI.
 *
 * @returns {Promise<{name:string, text:string, category:?string, subCategory:?string, downloadUrl:string}[]>}
 */
async function listDocumentsForContext() {
  const json = await ncRequest(RESOURCE, 'list', {
    // `appends: 'division,subCategory'` supaya tiap baris ikut membawa
    // objek divisi & sub-kategorinya (bukan cuma ID).
    params: { sort: '-createdAt', pageSize: 1000, appends: 'division,subCategory' },
    // Cache pendek (30 dtk) -- dulu memakai default 3 menit sehingga dokumen
    // yang baru diupload baru "terbaca" AI setelah sampai 3 menit (cache
    // per-instance Vercel tidak ikut dibersihkan oleh api/documents.js yang
    // berjalan di instance lain). Lihat revisi UAT 29 Sep 2026.
    cacheTtlMs: 30 * 1000,
  });
  // Kalau ada beberapa file dengan nama yang sama (mis. Kalender Akademik
  // diupload ulang), HANYA versi terbaru yang dipakai AI. Daftar sudah
  // diurutkan terbaru dulu (sort: -createdAt). Tanpa ini, versi lama yang
  // salah ikut dibaca dan AI tetap menjawab dengan data lama (UAT 2 Nov 2026).
  const seenNames = new Set();
  return (json.data || [])
    .filter((row) => {
      const key = displayName(row).trim().toLowerCase();
      if (seenNames.has(key)) return false;
      seenNames.add(key);
      return true;
    })
    .filter((row) => row.extractedText && String(row.extractedText).trim())
    .map((row) => ({
      uploadedAt: row.createdAt || null,
      name: displayName(row),
      text: String(row.extractedText).trim(),
      // `division` (relasi baru ke kava_divisions) jadi sumber utama;
      // `category` (teks bebas, lama) tetap dipakai sebagai fallback untuk
      // dokumen yang belum dipetakan (lihat scripts/migrate-divisions.js).
      category: (row.division && row.division.name) || row.category || null,
      // Sub-kategori (relasi `subCategory` -> kava_categories) -- level
      // klasifikasi kedua di bawah division, mis. "TAX", "ACCOUNTING".
      subCategory: (row.subCategory && row.subCategory.name) || null,
      // Dipakai lib/retrieval.js supaya panel "Sources referenced" di chat
      // bisa langsung kasih link download dokumen ini -- format URL-nya
      // HARUS sama persis dengan yang dipakai api/documents.js sendiri
      // (mode proxy download lewat ?file=<id>).
      downloadUrl: '/api/documents?file=' + encodeURIComponent(row.id),
    }));
}

module.exports = { listDocumentsForContext };
