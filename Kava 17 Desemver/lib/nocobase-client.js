// lib/nocobase-client.js
// Klien kecil untuk memanggil REST API NocoBase (pola "resource:action")
// dari server KAVA -- dipakai oleh lib/*-store.js sebagai pengganti
// Vercel Blob (lib/store.js lama).
//
// Beda dengan token SSO di api/session.js (yang diverifikasi per-user
// lewat auth:check), di sini KAVA memakai 1 API Key milik KAVA sendiri
// (dibuat lewat menu "API keys" di NocoBase, role Admin) untuk semua
// baca/tulis data -- makanya field seperti "createdByemail" / "updatedBy"
// disimpan manual sebagai teks biasa di tiap collection, BUKAN mengandalkan
// field bawaan NocoBase "Created by"/"Last updated by" (yang otomatis
// akan tercatat sebagai pemilik API Key, bukan admin yang sebenarnya
// melakukan aksi di KAVA).
//
// WAJIB diisi di Environment Variables Vercel:
// - NOCOBASE_BASE_URL  (mis. https://bridge.kamadjaja.com) -- sudah ada,
//   sama seperti yang dipakai api/session.js untuk verifikasi SSO.
// - NOCOBASE_API_KEY   (dari menu "API keys" NocoBase -- JANGAN pernah
//   dikirim ke client/browser, cuma dipakai di sisi server ini).

const BASE_URL = (process.env.NOCOBASE_BASE_URL || '').replace(/\/+$/, '');
const API_KEY = process.env.NOCOBASE_API_KEY || '';

// -----------------------------------------------------------------------
// Timeout eksplisit per request.
//
// Sebelumnya `fetch` ke NocoBase tidak punya batas waktu sama sekali --
// kalau server NocoBase (bridge.kamadjaja.com) lagi lambat/berat, request
// ini bisa "menggantung" diam-diam sampai akhirnya seluruh function
// api/chat.js kena batas `maxDuration` (lihat vercel.json) dan Vercel
// mematikannya paksa. Efeknya ke user: respons yang balik ke browser
// bukan JSON dari kode kita sama sekali, tapi halaman error bawaan Vercel
// ("An error occurred with your deployment...") -- makanya frontend gagal
// waktu parse `res.json()`.
//
// Dengan AbortController di sini, kalau NocoBase lambat, request GAGAL
// CEPAT (lempar Error biasa) dan pemanggilnya (lib/*-store.js -> chat.js)
// bisa fallback ke data lama/statis, bukan ikut menggantung.
const DEFAULT_TIMEOUT_MS = 8000;

// -----------------------------------------------------------------------
// Cache baca (in-memory) khusus untuk action 'list'/'get'.
//
// api/chat.js memanggil listEntries/listBroadcasts/listPrograms/
// listDocumentsForContext di SETIAP pesan chat, padahal data ini jarang
// berubah (cuma berubah kalau admin edit lewat halaman admin). Menarik
// ulang semuanya (termasuk listDocumentsForContext yang pageSize:1000 dan
// ikut membawa seluruh extractedText dokumen) di setiap chat message
// adalah kontributor utama request jadi lambat.
//
// Cache ini "best-effort" & per-instance (hidup selama serverless
// instance-nya masih warm) -- bukan cache terdistribusi, jadi TIDAK
// dijamin selalu fresh 100%, tapi cukup untuk memangkas mayoritas
// request berulang dalam rentang beberapa menit. TTL default cukup
// pendek (lihat DEFAULT_CACHE_TTL_MS) supaya perubahan admin (broadcast
// baru, koreksi KB, dst) tetap muncul dalam waktu wajar tanpa perlu
// redeploy.
const DEFAULT_CACHE_TTL_MS = 3 * 60 * 1000; // 3 menit

const cache = new Map(); // key -> { expiresAt, promise }

function cacheKey(resource, action, params) {
  return `${resource}:${action}:${JSON.stringify(params || {})}`;
}

/** Hapus cache 'list'/'get' milik satu resource -- dipanggil otomatis
 * setelah create/update/destroy supaya perubahan admin langsung terlihat
 * di request berikutnya, tidak menunggu TTL habis. */
function invalidateResource(resource) {
  for (const key of cache.keys()) {
    if (key.startsWith(`${resource}:`)) cache.delete(key);
  }
}

/**
 * Panggil satu resource:action di NocoBase.
 * @param {string} resource nama collection, mis. 'knowledge_qa'
 * @param {'list'|'get'|'create'|'update'|'destroy'} action
 * @param {object} [opts]
 * @param {object} [opts.params] query string params (filterByTk, sort, filter, pageSize, dst)
 * @param {object} [opts.body] JSON body (dipakai untuk create/update)
 * @param {number} [opts.timeoutMs] override timeout default (8 detik)
 * @param {string} [opts.dataSource] key data source NocoBase selain 'main' (header X-Data-Source)
 * @param {number} [opts.cacheTtlMs] override TTL cache default (3 menit).
 *   Hanya berlaku untuk action 'list'/'get'. Set ke 0 untuk skip cache.
 */
async function ncRequest(resource, action, { params, body, timeoutMs, cacheTtlMs, dataSource } = {}) {
  if (!BASE_URL) throw new Error('NOCOBASE_BASE_URL belum di-set di Environment Variables.');
  if (!API_KEY) throw new Error('NOCOBASE_API_KEY belum di-set di Environment Variables.');

  const isReadAction = action === 'list' || action === 'get';
  const ttl = cacheTtlMs != null ? cacheTtlMs : DEFAULT_CACHE_TTL_MS;
  const key = isReadAction ? cacheKey(resource, action, { ...(params || {}), __ds: dataSource || '' }) : null;

  if (key && ttl > 0) {
    const hit = cache.get(key);
    if (hit && hit.expiresAt > Date.now()) {
      // Kembalikan promise yang sama (bukan cuma hasilnya) supaya request
      // yang datang beriringan (mis. listEntries dipanggil 2x nyaris
      // bersamaan) ikut menumpang 1 request jaringan yang sama juga.
      return hit.promise;
    }
  }

  const doFetch = async () => {
    const qs = new URLSearchParams(params || {}).toString();
    const url = `${BASE_URL}/api/${resource}:${action}${qs ? '?' + qs : ''}`;
    const method = isReadAction ? 'GET' : 'POST';

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs || DEFAULT_TIMEOUT_MS);

    let res;
    try {
      res = await fetch(url, {
        method,
        headers: {
          Authorization: `Bearer ${API_KEY}`,
          'Content-Type': 'application/json',
          // Data source selain "main" (mis. MDM) dipilih lewat header ini.
          ...(dataSource ? { 'X-Data-Source': dataSource } : {}),
        },
        body: body != null ? JSON.stringify(body) : undefined,
        signal: controller.signal,
      });
    } catch (err) {
      if (err.name === 'AbortError') {
        throw new Error(`NocoBase ${resource}:${action} timeout setelah ${timeoutMs || DEFAULT_TIMEOUT_MS}ms.`);
      }
      throw err;
    } finally {
      clearTimeout(timer);
    }

    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      const message =
        (json && json.errors && json.errors[0] && json.errors[0].message) ||
        (json && json.message) ||
        `NocoBase ${resource}:${action} gagal (status ${res.status})`;
      throw new Error(message);
    }
    return json;
  };

  if (!isReadAction) {
    // Tulisan (create/update/destroy) tidak pernah di-cache, dan langsung
    // membuang cache 'list'/'get' resource ini supaya perubahan admin
    // muncul di request berikutnya, bukan menunggu TTL.
    const result = await doFetch();
    invalidateResource(resource);
    return result;
  }

  const promise = doFetch().catch((err) => {
    // Kalau gagal, jangan simpan error-nya di cache -- biar percobaan
    // berikutnya boleh coba fetch fresh lagi, bukan ikut gagal karena
    // cache menyimpan kegagalan lama.
    if (key) cache.delete(key);
    throw err;
  });

  if (key && ttl > 0) {
    cache.set(key, { expiresAt: Date.now() + ttl, promise });
  }

  return promise;
}

module.exports = { ncRequest };
