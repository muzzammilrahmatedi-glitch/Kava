// lib/broadcast-store.js
// Pengumuman / info terbaru yang di-broadcast admin dari web, tampil untuk
// semua user (admin & demo) dan disisipkan ke konteks AI Chat.
//
// Disimpan sebagai Collection NocoBase ("broadcasts") -- lihat
// lib/nocobase-client.js untuk cara panggilannya. Beda dengan versi Blob
// lama, di sini TIDAK ada batas jumlah baris (dulu dipotong ke 100 baris
// terakhir karena keterbatasan JSON blob).

const { ncRequest } = require('./nocobase-client');

const RESOURCE = 'broadcasts';

function mapRow(row) {
  return {
    id: row.id,
    title: row.title,
    message: row.message,
    createdBy: row.createdByemail || null,
    pinned: !!row.pinned,
    linkTitle: row.linkTitle || null,
    linkUrl: row.linkUrl || null,
    // Masa tampil broadcast (ISO datetime). null = tidak pernah kedaluwarsa.
    // Butuh field `expiresAt` (Date time) di collection `broadcasts` NocoBase
    // -- kalau field belum dibuat, nilainya selalu null (broadcast tampil terus).
    expiresAt: row.expiresAt || null,
    createdAt: row.createdAt,
  };
}

function isExpired(b, now = Date.now()) {
  if (!b || !b.expiresAt) return false;
  const t = new Date(b.expiresAt).getTime();
  return Number.isFinite(t) && t <= now;
}

/**
 * @param {{includeExpired?: boolean}} [opts] includeExpired=true hanya dipakai
 *   halaman admin Broadcast Info; user biasa & konteks AI hanya melihat yang
 *   masih aktif (belum melewati expiresAt).
 */
async function listBroadcasts({ includeExpired = false } = {}) {
  const json = await ncRequest(RESOURCE, 'list', {
    params: { sort: '-createdAt', pageSize: 1000 },
    cacheTtlMs: 30 * 1000,
  });
  const all = (json.data || []).map(mapRow);
  if (includeExpired) return all.map((b) => ({ ...b, expired: isExpired(b) }));
  return all.filter((b) => !isExpired(b));
}

async function addBroadcast({ title, message, createdBy, pinned = false, linkTitle = '', linkUrl = '', expiresAt = null }) {
  const json = await ncRequest(RESOURCE, 'create', {
    body: {
      title,
      message,
      createdByemail: createdBy || null,
      pinned: !!pinned,
      // Link opsional (mis. "Link Absensi" -> https://absensi...) yang tampil
      // sebagai tombol/teks terpisah yang bisa diklik, bukan URL mentah di
      // dalam isi pesan. Keduanya null kalau admin tidak mengisi link.
      linkTitle: linkTitle ? linkTitle.trim() : null,
      linkUrl: linkUrl ? linkUrl.trim() : null,
      // Hanya dikirim kalau diisi, supaya tetap jalan walau field
      // `expiresAt` belum dibuat di NocoBase.
      ...(expiresAt ? { expiresAt } : {}),
    },
  });
  return mapRow(json.data);
}

async function deleteBroadcast(id) {
  try {
    await ncRequest(RESOURCE, 'destroy', { params: { filterByTk: id } });
    return true;
  } catch (err) {
    return false;
  }
}

module.exports = { listBroadcasts, addBroadcast, deleteBroadcast, isExpired };
