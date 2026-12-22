const { getSessionFromRequest, requireAdmin } = require('../lib/auth');
const Busboy = require('busboy');
const { extractText } = require('../lib/extract-text');

// Parsing body multipart/form-data secara manual -- Vercel Function biasa
// (bukan Next.js) TIDAK auto-parse multipart seperti JSON, jadi request
// mentahnya (stream) perlu dibaca sendiri. Hanya ambil field file pertama
// bernama "file" (sesuai yang dikirim dari knowledge-base.html).
function parseMultipart(req) {
  return new Promise((resolve, reject) => {
    const bb = Busboy({ headers: req.headers, limits: { files: 1 } });
    let fileBuffer = null;
    let fileName = null;
    let mimeType = null;
    let sawFile = false;
    const fields = {};

    bb.on('file', (_name, stream, info) => {
      sawFile = true;
      fileName = info.filename;
      mimeType = info.mimeType;
      const chunks = [];
      stream.on('data', (chunk) => chunks.push(chunk));
      stream.on('end', () => {
        fileBuffer = Buffer.concat(chunks);
      });
    });
    // Field non-file (mis. "divisionId" dari dropdown di knowledge-base.html)
    // -- dikirim di form yang sama dengan file-nya.
    bb.on('field', (name, value) => {
      fields[name] = value;
    });
    bb.on('error', reject);
    bb.on('close', () => {
      if (!sawFile) {
        reject(new Error('Tidak ada file yang dikirim.'));
        return;
      }
      resolve({ fileBuffer, fileName, mimeType, fields });
    });
    req.pipe(bb);
  });
}

// Dokumen knowledge base (PDF/pptx/dst) sekarang disimpan sebagai File
// Collection NocoBase ("kava_documents"), bukan lagi di Vercel Blob.
//
// Beda dengan collection data biasa (lib/nocobase-client.js), upload file
// butuh multipart/form-data (bukan JSON) -- jadi ditulis manual di sini,
// mengikuti pola resmi NocoBase:
//   POST /api/<file_collection>:create  (field multipart bernama "file")
const RESOURCE = 'kava_documents';
const BASE_URL = (process.env.NOCOBASE_BASE_URL || '').replace(/\/+$/, '');
const API_KEY = process.env.NOCOBASE_API_KEY || '';
// Beberapa instance NocoBase (yang di-deploy di sub-path, mis.
// https://host/uatnocobase) mengembalikan field `url` file yang SUDAH
// termasuk sub-path app itu sendiri (mis. "/uatnocobase/files/..."). Kalau
// kita tempel begitu saja ke NOCOBASE_BASE_URL (yang juga sudah mengandung
// sub-path itu), hasilnya dobel ("/uatnocobase/uatnocobase/files/...") dan
// gagal (balik halaman error HTML, bukan file aslinya). Jadi untuk
// menyusun URL file, pakai origin polos (protokol + domain saja).
const ORIGIN = BASE_URL ? new URL(BASE_URL).origin : '';

function mapRow(row) {
  // NocoBase File Collection biasanya nyimpen nama dasar (title) dan
  // ekstensi (extname, mis. ".pdf") di field TERPISAH -- kalau cuma pakai
  // title doang, nama file yang di-download jadi kehilangan ekstensinya
  // (mis. "Manual Book" bukan "Manual Book.pdf"), jadi OS/browser gak tau
  // harus dibuka pakai apa.
  const base = row.title || row.filename || row.name || 'dokumen';
  const ext = row.extname || '';
  const name = base.endsWith(ext) ? base : base + ext; // jaga-jaga kalau title sudah termasuk ekstensi
  return {
    name,
    pathname: String(row.id), // dipakai frontend sebagai identifier unik (lihat knowledge-base.html)
    downloadUrl: '/api/documents?file=' + encodeURIComponent(row.id),
    size: row.size || 0,
    uploadedAt: row.createdAt,
    // Sejak field relasi `division` (Many to one -> kava_divisions) ada,
    // itu yang jadi sumber utama nama kategori/divisi. Field `category`
    // (teks bebas, lama) TETAP dibaca sebagai fallback -- dokumen yang
    // belum sempat dipetakan lewat scripts/migrate-divisions.js (atau
    // sengaja belum diberi divisi) tidak mendadak kehilangan labelnya.
    // Frontend (knowledge-base.html) tidak perlu tahu bedanya -- tetap
    // baca satu field `category` ini seperti sebelumnya.
    category: (row.division && row.division.name) || row.category || null,
    // Sub-kategori dokumen (relasi baru `subCategory` -> kava_categories,
    // lihat kava_categories di NocoBase) -- BEDA dari `category` di atas
    // (yang sebenarnya nama Division). Ini level klasifikasi kedua di
    // bawah Division, mis. Division "FAT & LEGAL" -> subCategory "TAX",
    // "ACCOUNTING", dst. null kalau dokumen belum diberi sub-kategori.
    subCategory: (row.subCategory && row.subCategory.name) || null,
    // Status ekstraksi teks (dipakai halaman Knowledge Base supaya admin
    // tahu apakah isi dokumen ini benar-benar terbaca KAVA). Teksnya
    // sendiri TIDAK ikut dikirim di daftar -- ambil lewat ?text=<id>.
    hasText: Boolean(row.extractedText && String(row.extractedText).trim()),
    textLength: row.extractedText ? String(row.extractedText).length : 0,
  };
}

module.exports = async (req, res) => {
  if (req.method === 'GET') {
    // Melihat & mengunduh dokumen boleh untuk semua user yang sudah login
    // (admin & demo) — hanya upload/hapus yang khusus admin, dicek di bawah.
    const session = getSessionFromRequest(req);
    if (!session) {
      res.status(401).json({ error: 'Belum login. Silakan login ulang.' });
      return;
    }
  } else {
    const session = requireAdmin(req, res);
    if (!session) return;
  }

  if (!BASE_URL || !API_KEY) {
    res.status(500).json({
      error: 'NOCOBASE_BASE_URL / NOCOBASE_API_KEY belum di-set di Environment Variables.',
    });
    return;
  }

  if (req.method === 'GET') {
    // Mode daftar divisi (GET /api/documents?divisions=1) -- digabung ke
    // file ini (bukan file api/ terpisah) SENGAJA, supaya jumlah Serverless
    // Function tidak nambah. Vercel paket Hobby (gratis) punya batas keras
    // 12 function per deployment; project ini sudah pas 12 tanpa endpoint
    // terpisah untuk divisi. Kalau nanti mau dipecah lagi jadi file sendiri
    // (misal sudah pindah ke paket Pro), tinggal salin blok ini ke
    // api/divisions.js seperti semula.
    if (req.query && req.query.divisions) {
      try {
        const divRes = await fetch(
          `${BASE_URL}/api/kava_divisions:list?sort=sortOrder,name&pageSize=1000`,
          { headers: { Authorization: `Bearer ${API_KEY}` } }
        );
        const divJson = await divRes.json();
        if (!divRes.ok) throw new Error(divJson.message || 'Gagal mengambil daftar divisi dari NocoBase.');
        const divisions = (divJson.data || []).map((row) => ({
          id: row.id,
          name: row.name || '(tanpa nama)',
          description: row.description || null,
        }));
        res.status(200).json({ divisions });
      } catch (err) {
        res.status(500).json({ error: 'Gagal mengambil daftar divisi: ' + err.message });
      }
      return;
    }

    // Mode daftar kategori (GET /api/documents?categories=1[&divisionId=X])
    // -- sama seperti mode divisions=1 di atas, digabung ke file ini
    // supaya tidak nambah Serverless Function (lihat catatan di blok
    // divisions=1). Kalau divisionId dikirim, hasilnya difilter cuma
    // kategori milik division itu (dipakai dropdown "Category" yang
    // cascading di knowledge-base.html, menyesuaikan Division yang
    // sedang dipilih di dropdown sebelahnya).
    if (req.query && req.query.categories) {
      try {
        const divisionId = req.query.divisionId;
        const filterParam = divisionId
          ? `&filter=${encodeURIComponent(JSON.stringify({ division: { id: { $eq: divisionId } } }))}`
          : '';
        const catRes = await fetch(
          `${BASE_URL}/api/kava_categories:list?sort=name&pageSize=1000&appends=division${filterParam}`,
          { headers: { Authorization: `Bearer ${API_KEY}` } }
        );
        const catJson = await catRes.json();
        if (!catRes.ok) throw new Error(catJson.message || 'Gagal mengambil daftar kategori dari NocoBase.');
        const categories = (catJson.data || []).map((row) => ({
          id: row.id,
          name: row.name || '(tanpa nama)',
          divisionId: (row.division && row.division.id) || null,
        }));
        res.status(200).json({ categories });
      } catch (err) {
        res.status(500).json({ error: 'Gagal mengambil daftar kategori: ' + err.message });
      }
      return;
    }

    // Mode lihat teks (GET /api/documents?text=<id>) -- khusus admin.
    // Menampilkan TEKS HASIL EKSTRAKSI yang benar-benar dibaca & dipakai
    // KAVA untuk menjawab, supaya admin bisa membandingkannya dengan isi
    // file aslinya (revisi UAT 27 Okt 2026: isi kalender akademik tidak
    // bisa dicek admin). Digabung ke file ini agar tidak menambah function.
    if (req.query && req.query.text) {
      const admin = requireAdmin(req, res);
      if (!admin) return;
      try {
        const metaRes = await fetch(
          `${BASE_URL}/api/${RESOURCE}:get?filterByTk=${encodeURIComponent(req.query.text)}`,
          { headers: { Authorization: `Bearer ${API_KEY}` } }
        );
        const metaJson = await metaRes.json().catch(() => ({}));
        const row = metaJson.data;
        if (!metaRes.ok || !row) {
          res.status(404).json({ error: 'Dokumen tidak ditemukan.' });
          return;
        }
        const text = row.extractedText ? String(row.extractedText) : '';
        res.status(200).json({ name: mapRow(row).name, text, length: text.length, indexed: Boolean(text.trim()) });
      } catch (err) {
        res.status(500).json({ error: 'Gagal mengambil teks dokumen: ' + err.message });
      }
      return;
    }

    const fileId = req.query && req.query.file;

    // Mode download: proxy satu file lewat server ini, supaya konsisten
    // dengan pola lama (dan supaya request-nya tetap terautentikasi pakai
    // API Key server, bukan bergantung ke sesi browser).
    if (fileId) {
      try {
        const metaRes = await fetch(
          `${BASE_URL}/api/${RESOURCE}:get?filterByTk=${encodeURIComponent(fileId)}`,
          { headers: { Authorization: `Bearer ${API_KEY}` } }
        );
        const metaJson = await metaRes.json().catch(() => ({}));
        const row = metaJson.data;
        if (!metaRes.ok || !row || !row.url) {
          res.status(404).json({ error: 'Dokumen tidak ditemukan.' });
          return;
        }

        const fileUrl = row.url.startsWith('http') ? row.url : `${ORIGIN}${row.url}`;
        const fileRes = await fetch(fileUrl, { headers: { Authorization: `Bearer ${API_KEY}` } });
        if (!fileRes.ok || !fileRes.body) {
          res.status(502).json({ error: 'Gagal mengambil file dari NocoBase (status ' + fileRes.status + ').' });
          return;
        }

        const nameBase = row.title || row.filename || 'dokumen';
        const nameExt = row.extname || '';
        const displayName = nameBase.endsWith(nameExt) ? nameBase : nameBase + nameExt;
        res.setHeader('Content-Type', row.mimetype || 'application/octet-stream');
        res.setHeader('Content-Disposition', `attachment; filename="${encodeURIComponent(displayName)}"`);
        res.setHeader('Cache-Control', 'private, no-cache');

        const reader = fileRes.body.getReader();
        // eslint-disable-next-line no-constant-condition
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          res.write(Buffer.from(value));
        }
        res.end();
      } catch (err) {
        res.status(500).json({ error: 'Gagal mengunduh dokumen: ' + err.message });
      }
      return;
    }

    try {
      const listRes = await fetch(`${BASE_URL}/api/${RESOURCE}:list?sort=-createdAt&pageSize=1000&appends=division,subCategory`, {
        headers: { Authorization: `Bearer ${API_KEY}` },
      });
      const json = await listRes.json();
      if (!listRes.ok) throw new Error(json.message || 'Gagal mengambil daftar dari NocoBase.');
      const docs = (json.data || []).map(mapRow);
      res.status(200).json({ documents: docs });
    } catch (err) {
      res.status(500).json({ error: 'Gagal mengambil daftar dokumen: ' + err.message });
    }
    return;
  }

  if (req.method === 'POST') {
    // Sudah lolos requireAdmin di atas.
    const session = getSessionFromRequest(req);
    const contentType = req.headers['content-type'] || '';

    let fileBuffer;
    let fileName;
    let mimeType;
    // ID baris di kava_divisions yang dipilih user dari dropdown upload
    // (lihat knowledge-base.html) -- dropdown itu sekarang diisi dinamis
    // dari GET /api/divisions, bukan lagi teks bebas seperti field
    // `category` yang lama.
    let divisionId = '';
    // ID baris di kava_categories yang dipilih user dari dropdown "Category"
    // (muncul & terisi ulang tergantung divisionId yang dipilih -- lihat
    // KB.onDivisionChange() di knowledge-base.html).
    let categoryId = '';

    try {
      if (contentType.startsWith('multipart/form-data')) {
        // Jalur baru: file mentah lewat multipart (dari knowledge-base.html
        // versi terbaru) -- tidak ada overhead base64 ±33%.
        const parsed = await parseMultipart(req);
        ({ fileBuffer, fileName, mimeType } = parsed);
        divisionId = (parsed.fields && parsed.fields.divisionId) || '';
        categoryId = (parsed.fields && parsed.fields.categoryId) || '';
      } else {
        // Jalur lama: fallback, kalau-kalau ada caller lain yang masih
        // kirim base64 di dalam JSON.
        let body = req.body;
        if (!body || typeof body === 'string') {
          try {
            body = JSON.parse(body || '{}');
          } catch {
            body = {};
          }
        }
        if (!body.fileName || !body.dataBase64) {
          res.status(400).json({ error: 'fileName dan dataBase64 wajib diisi.' });
          return;
        }
        fileBuffer = Buffer.from(body.dataBase64, 'base64');
        fileName = body.fileName;
        mimeType = body.contentType;
        divisionId = body.divisionId || '';
        categoryId = body.categoryId || '';
      }
    } catch (err) {
      res.status(400).json({ error: 'Gagal membaca file yang diunggah: ' + err.message });
      return;
    }

    if (!fileBuffer || !fileName) {
      res.status(400).json({ error: 'File wajib diisi.' });
      return;
    }

    // Division & Category WAJIB dipilih (revisi UAT 29 Sep 2026) supaya
    // riwayat/klasifikasi dokumen selalu jelas. Dicek di server juga, bukan
    // cuma di tampilan, supaya tidak bisa ditembus lewat request langsung.
    if (!divisionId || !categoryId) {
      res.status(400).json({ error: 'Division dan Category wajib dipilih sebelum mengunggah dokumen.' });
      return;
    }

    try {
      const form = new FormData();
      form.append('file', new Blob([fileBuffer], { type: mimeType || 'application/octet-stream' }), fileName);

      const uploadRes = await fetch(`${BASE_URL}/api/${RESOURCE}:create`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${API_KEY}` },
        body: form,
      });
      const json = await uploadRes.json().catch(() => ({}));
      if (!uploadRes.ok) {
        throw new Error((json.errors && json.errors[0] && json.errors[0].message) || json.message || 'Upload ke NocoBase gagal.');
      }

      const row = json.data;

      // Ekstrak teks dari file yang baru diupload (PDF/DOCX/PPTX/teks --
      // lihat lib/extract-text.js), lalu simpan itu SEKALIAN dengan relasi
      // `division` (kalau user memilih divisi di dropdown upload) dalam
      // SATU kali update ke baris yang barusan dibuat. `extractedText`
      // dipakai lib/document-store.js supaya isi dokumen ini ikut jadi
      // konteks AI di api/chat.js; `division` dipakai knowledge-base.html
      // untuk filter/pengelompokan tampilan (lewat mapRow() di atas).
      //
      // Field relasi belongsTo di NocoBase diisi dengan cara paling umum:
      // kirim ID baris target langsung di bawah nama field asosiasinya
      // sendiri (`division: <id>`), NocoBase yang menerjemahkannya jadi
      // foreign key di baliknya -- tidak perlu field terpisah semacam
      // `divisionId` di body update ini (beda dengan field di FORM upload,
      // yang memang sengaja dinamai `divisionId` di sisi form/API kita).
      //
      // Kalau ekstraksinya gagal atau formatnya belum didukung,
      // extractText() mengembalikan string kosong (tidak throw) -- di sini
      // kalau kosong, field extractedText sengaja TIDAK ditulis (biarkan
      // null), supaya lib/document-store.js otomatis melewati dokumen ini
      // saat menyusun konteks AI, tapi dokumennya sendiri tetap tersimpan
      // & bisa didownload seperti biasa.
      let extractedText = '';
      try {
        extractedText = await extractText(fileBuffer, fileName, mimeType);
        const updatePayload = {};
        if (extractedText) updatePayload.extractedText = extractedText;
        if (divisionId) updatePayload.division = divisionId;
        if (categoryId) updatePayload.subCategory = categoryId;
        if (Object.keys(updatePayload).length) {
          await fetch(`${BASE_URL}/api/${RESOURCE}:update?filterByTk=${encodeURIComponent(row.id)}`, {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${API_KEY}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify(updatePayload),
          });
        }
      } catch (err) {
        // Jangan gagalkan response upload gara-gara ekstraksi/penyimpanan
        // extractedText/division error -- dokumennya sendiri sudah
        // berhasil tersimpan di NocoBase di atas.
        console.error('Gagal menyimpan extractedText/division untuk dokumen', row.id, ':', err.message);
      }

      // Upload ulang dengan NAMA FILE YANG SAMA = menggantikan versi lama
      // (revisi UAT 2 Nov 2026: file kembar dengan nama identik). Versi lama
      // hanya dihapus kalau versi baru berhasil terbaca teksnya, supaya
      // dokumen lama yang masih berfungsi tidak hilang gara-gara file baru
      // yang gagal diekstrak.
      let replaced = 0;
      if (extractedText) {
        try {
          const newKey = mapRow(row).name.trim().toLowerCase();
          const listRes = await fetch(`${BASE_URL}/api/${RESOURCE}:list?pageSize=1000&sort=-createdAt`, {
            headers: { Authorization: `Bearer ${API_KEY}` },
          });
          const listJson = await listRes.json().catch(() => ({}));
          for (const other of listJson.data || []) {
            if (String(other.id) === String(row.id)) continue;
            if (mapRow(other).name.trim().toLowerCase() !== newKey) continue;
            const del = await fetch(`${BASE_URL}/api/${RESOURCE}:destroy?filterByTk=${encodeURIComponent(other.id)}`, {
              method: 'POST',
              headers: { Authorization: `Bearer ${API_KEY}` },
            });
            if (del.ok) replaced += 1;
          }
        } catch (err) {
          console.error('Gagal mengganti versi lama dokumen:', err.message);
        }
      }

      res.status(200).json({
        success: true,
        replaced,
        name: fileName,
        pathname: String(row.id),
        downloadUrl: '/api/documents?file=' + encodeURIComponent(row.id),
        uploadedBy: session ? session.email : null,
        indexed: Boolean(extractedText),
      });
    } catch (err) {
      res.status(500).json({ error: 'Gagal mengunggah dokumen: ' + err.message });
    }
    return;
  }

  if (req.method === 'DELETE') {
    // Sudah lolos requireAdmin di atas.
    let body = req.body;
    if (!body || typeof body === 'string') {
      try {
        body = JSON.parse(body || '{}');
      } catch {
        body = {};
      }
    }

    const target = body.pathname || body.id;
    if (!target) {
      res.status(400).json({ error: 'pathname/id dokumen wajib diisi.' });
      return;
    }

    try {
      const delRes = await fetch(`${BASE_URL}/api/${RESOURCE}:destroy?filterByTk=${encodeURIComponent(target)}`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${API_KEY}` },
      });
      if (!delRes.ok) {
        const json = await delRes.json().catch(() => ({}));
        throw new Error((json.errors && json.errors[0] && json.errors[0].message) || 'Hapus di NocoBase gagal.');
      }
      res.status(200).json({ success: true });
    } catch (err) {
      res.status(500).json({ error: 'Gagal menghapus dokumen: ' + err.message });
    }
    return;
  }

  res.status(405).json({ error: 'Method not allowed' });
};
