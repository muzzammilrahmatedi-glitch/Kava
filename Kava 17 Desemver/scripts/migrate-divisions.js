#!/usr/bin/env node
// scripts/migrate-divisions.js
//
// Migrasi SEKALI JALAN dari field `category` (teks bebas, lama) di
// kava_documents ke field relasi `division` (baru, Many to one ke
// collection kava_divisions) -- lihat rancangan head-detail Knowledge Base.
//
// KAPAN MENJALANKAN INI: setelah kamu membuat collection `kava_divisions`
// dan field relasi `division` (Many to one) di `kava_documents` lewat
// NocoBase. Lihat panduan step-by-step yang diberikan di chat.
//
// APA YANG DILAKUKAN SKRIP INI:
//   1. Ambil semua dokumen di kava_documents yang field `category`-nya
//      terisi TAPI field `division`-nya belum di-set.
//   2. Untuk tiap nilai `category` unik yang ditemukan: cek apakah sudah
//      ada baris dengan nama yang sama (dibandingkan tanpa peduli
//      besar/kecil huruf) di kava_divisions -- kalau belum ada, buat
//      otomatis (cuma field `name` yang diisi; `description`/`picEmail`
//      dibiarkan kosong, bisa diisi manual belakangan lewat NocoBase).
//   3. Update tiap dokumen: set relasi `division`-nya ke baris yang sesuai.
//   4. Cetak ringkasan di akhir (berapa divisi dibuat, berapa dokumen
//      berhasil dipetakan, dan detail apa saja yang gagal kalau ada).
//
// Field `category` (lama) SENGAJA TIDAK dihapus/diubah oleh skrip ini --
// itu langkah terpisah, sebaiknya baru dilakukan manual dari NocoBase
// setelah kamu cek hasil migrasi ini sudah benar semua. Kode aplikasi
// (lib/document-store.js, api/documents.js) juga tetap fallback ke
// `category` untuk dokumen yang -- karena alasan apa pun -- belum sempat
// dipetakan, jadi menjalankan skrip ini beberapa kali aman (idempotent):
// dokumen yang sudah punya `division` otomatis dilewati.
//
// CARA PAKAI:
//   NOCOBASE_BASE_URL="https://bridge.kamadjaja.com" NOCOBASE_API_KEY="xxxx" node scripts/migrate-divisions.js
//
// atau taruh dua variabel itu di file .env.local (satu baris per variabel,
// format KEY=VALUE) di root project -- skrip ini otomatis membacanya kalau
// filenya ada, tidak perlu dependency tambahan (dotenv).

const fs = require('fs');
const path = require('path');

// Loader .env.local minimal -- cuma dipakai skrip CLI seperti ini (bukan di
// runtime Vercel, yang env variable-nya sudah diisi lewat dashboard).
// Tidak menimpa env var yang sudah di-set lewat shell (mis. lewat perintah
// di atas), supaya perintah inline tetap menang kalau ada.
function loadDotEnvLocal() {
  const envPath = path.join(__dirname, '..', '.env.local');
  if (!fs.existsSync(envPath)) return;
  const lines = fs.readFileSync(envPath, 'utf8').split('\n');
  lines.forEach((line) => {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) return;
    const eq = trimmed.indexOf('=');
    if (eq === -1) return;
    const key = trimmed.slice(0, eq).trim();
    let value = trimmed.slice(eq + 1).trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    if (!(key in process.env)) process.env[key] = value;
  });
}

loadDotEnvLocal();

const { ncRequest } = require('../lib/nocobase-client');

const DOCS_RESOURCE = 'kava_documents';
const DIVISIONS_RESOURCE = 'kava_divisions';

function docLabel(doc) {
  return doc.title || doc.filename || `#${doc.id}`;
}

async function main() {
  console.log('Mengambil daftar divisi yang sudah ada di kava_divisions...');
  const divisionsJson = await ncRequest(DIVISIONS_RESOURCE, 'list', { params: { pageSize: 1000 } });
  const divisions = divisionsJson.data || [];
  const byName = new Map(divisions.map((d) => [String(d.name || '').trim().toLowerCase(), d]));
  console.log(`Ditemukan ${divisions.length} divisi yang sudah ada.\n`);

  console.log('Mengambil dokumen yang masih pakai category (teks) lama & belum punya division...');
  const docsJson = await ncRequest(DOCS_RESOURCE, 'list', {
    params: { pageSize: 1000, appends: 'division' },
  });
  const allDocs = docsJson.data || [];
  const docsToMigrate = allDocs.filter(
    (d) => d.category && String(d.category).trim() && !d.division
  );
  const alreadyDone = allDocs.length - docsToMigrate.length;

  console.log(
    `Total dokumen: ${allDocs.length}. Sudah punya division / tidak ada category: ${alreadyDone}. Perlu dipetakan: ${docsToMigrate.length}.\n`
  );

  if (!docsToMigrate.length) {
    console.log('Tidak ada yang perlu dimigrasi. Selesai.');
    return;
  }

  let divisionsCreated = 0;
  let mapped = 0;
  const failed = [];

  for (const doc of docsToMigrate) {
    const rawCategory = String(doc.category).trim();
    const key = rawCategory.toLowerCase();
    let division = byName.get(key);

    if (!division) {
      try {
        const createJson = await ncRequest(DIVISIONS_RESOURCE, 'create', {
          body: { name: rawCategory },
        });
        division = createJson.data;
        byName.set(key, division);
        divisionsCreated += 1;
        console.log(`+ Divisi baru dibuat: "${division.name}" (id: ${division.id})`);
      } catch (err) {
        failed.push({ doc: docLabel(doc), reason: `gagal membuat divisi "${rawCategory}": ${err.message}` });
        continue;
      }
    }

    try {
      await ncRequest(DOCS_RESOURCE, 'update', {
        params: { filterByTk: doc.id },
        body: { division: division.id },
      });
      mapped += 1;
      console.log(`  -> "${docLabel(doc)}" dipetakan ke divisi "${division.name}"`);
    } catch (err) {
      failed.push({ doc: docLabel(doc), reason: `gagal update dokumen: ${err.message}` });
    }
  }

  console.log('\n=== Ringkasan Migrasi ===');
  console.log(`Divisi baru dibuat : ${divisionsCreated}`);
  console.log(`Dokumen dipetakan  : ${mapped} / ${docsToMigrate.length}`);
  if (failed.length) {
    console.log(`Gagal              : ${failed.length}`);
    failed.forEach((f) => console.log(`  - ${f.doc}: ${f.reason}`));
    console.log(
      '\nDokumen yang gagal di atas TETAP tampil di Knowledge Base seperti biasa (fallback ke category lama) -- ' +
        'jalankan lagi skrip ini setelah masalahnya diperbaiki (mis. izin API Key ke kava_divisions), aman diulang.'
    );
  } else {
    console.log('Tidak ada yang gagal. \n');
    console.log(
      'Field `category` (lama) TIDAK dihapus oleh skrip ini -- cek dulu hasilnya benar di halaman Knowledge Base & ' +
        'NocoBase, baru hapus field itu manual dari NocoBase kalau sudah yakin.'
    );
  }
}

main().catch((err) => {
  console.error('\nMigrasi gagal total:', err.message);
  console.error(
    'Cek lagi: NOCOBASE_BASE_URL & NOCOBASE_API_KEY sudah benar, dan API Key-nya sudah punya izin ' +
      'baca/tulis ke collection kava_divisions & kava_documents.'
  );
  process.exit(1);
});
