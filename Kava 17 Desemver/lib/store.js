// lib/store.js
// Penyimpanan JSON sederhana di atas Vercel Blob. Dipakai untuk data yang
// perlu diubah dari web (bukan lewat redeploy): log percakapan, pertanyaan
// yang belum terjawab, entri knowledge base dinamis, training programs,
// FAQ, dan broadcast info.
//
// Ini BUKAN database sungguhan — cocok untuk skala demo/internal kecil.
// Kalau nanti butuh skala lebih besar / query lebih kompleks, ganti isi
// readJSON/writeJSON supaya baca-tulis ke database (Postgres, dst) — semua
// pemanggil (lib/conversation-log.js, lib/knowledge-store.js, dst) tidak
// perlu diubah.

const { put, get } = require('@vercel/blob');

const DATA_PREFIX = 'kava-data/';

/** Store Vercel Blob project ini dikonfigurasi sebagai PRIVATE (bukan
 * public). Sejak @vercel/blob mendukung private storage, put()/get() wajib
 * diberi tahu access mode yang sesuai dengan mode store-nya — kalau tidak
 * cocok, Vercel menolak dengan error "Cannot use public access on a
 * private store." Makanya di sini kita selalu pakai access: 'private' dan
 * baca isinya lewat get() (yang otomatis terautentikasi), BUKAN fetch()
 * biasa ke URL publik (yang tidak akan bisa diakses tanpa token). */
const BLOB_ACCESS = 'private';

async function streamToText(stream) {
  // result.stream dari get() adalah Web ReadableStream. Response bawaan
  // Node 18+ bisa langsung membacanya jadi teks tanpa loop manual.
  return await new Response(stream).text();
}

const BLOB_NOT_CONNECTED_MESSAGE =
  'Vercel Blob belum terhubung. Buka tab Storage di project Vercel, buat ' +
  'Blob store, lalu hubungkan ke project ini (env var BLOB_READ_WRITE_TOKEN ' +
  'akan otomatis muncul).';

function isBlobConfigured() {
  return !!process.env.BLOB_READ_WRITE_TOKEN;
}

/** Salinan baru dari fallback, BUKAN referensi aslinya — supaya pemanggil
 * yang memodifikasi hasilnya (mis. list.unshift(...) di training-store.js)
 * tidak sengaja mengubah data seed/fallback yang dipakai ulang lintas
 * request (data seed sering berupa module-level constant yang di-cache
 * Node, jadi kalau tidak di-clone, mutasinya "menempel" terus). */
function cloneFallback(fallback) {
  return JSON.parse(JSON.stringify(fallback));
}

async function readJSON(key, fallback) {
  if (!isBlobConfigured()) return cloneFallback(fallback);
  try {
    const result = await get(DATA_PREFIX + key, { access: BLOB_ACCESS, useCache: false });
    if (!result) return cloneFallback(fallback);
    const text = await streamToText(result.stream);
    return JSON.parse(text);
  } catch (err) {
    // Blob belum pernah ditulis (belum ada data) ATAU error jaringan
    // sementara — jangan sampai mematikan fitur lain yang masih bisa
    // jalan tanpa data ini (dipakai untuk baca, bukan tulis).
    return cloneFallback(fallback);
  }
}

/**
 * Melempar error yang jelas kalau Blob belum terhubung, alih-alih gagal
 * diam-diam. Sebelumnya writeJSON menelan error ini dan return `false`
 * tanpa dicek pemanggilnya — akibatnya operasi tulis (tambah/hapus data)
 * terlihat "berhasil" padahal tidak pernah benar-benar tersimpan. Sekarang
 * errornya naik ke endpoint API (yang sudah bungkus try/catch) dan
 * ditampilkan ke admin sebagai pesan yang jelas.
 */
async function writeJSON(key, data) {
  if (!isBlobConfigured()) {
    const err = new Error(BLOB_NOT_CONNECTED_MESSAGE);
    err.code = 'BLOB_NOT_CONFIGURED';
    throw err;
  }
  await put(DATA_PREFIX + key, JSON.stringify(data, null, 2), {
    access: BLOB_ACCESS,
    contentType: 'application/json',
    addRandomSuffix: false,
    allowOverwrite: true,
  });
  return true;
}

module.exports = { readJSON, writeJSON, isBlobConfigured, BLOB_NOT_CONNECTED_MESSAGE };
