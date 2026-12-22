# KAVA — Kamadjaja Logistics AI Assistant

Struktur folder ini siap di-deploy ke Vercel: halaman statis di `public/`
dan backend serverless (Vercel Functions) di `api/`.

```
public/
  index.html                 -> Landing (/)
  login.html                 -> Login (/login)
  dashboard.html              -> Dashboard, khusus admin (/dashboard)
  chat.html                   -> AI Chat, admin & demo (/chat)
  analytics.html               -> Analytics dashboard, khusus admin (/analytics)
  knowledge-base.html          -> Kelola Knowledge Base, khusus admin (/knowledge-base)
  conversation-log.html        -> Log percakapan, khusus admin (/conversation-log)
  unanswered-questions.html    -> Pertanyaan belum terjawab + perbaikan jawaban, khusus admin
  broadcast.html               -> Kirim info/pengumuman terbaru, khusus admin
  administrations.html         -> Kelola user (buat/hapus/ubah password/ubah role), khusus admin
  training-programs.html       -> Training Programs, admin & demo
  faq.html                     -> FAQ, admin & demo
  shared/role-guard.js         -> sembunyikan menu admin & redirect demo dari halaman admin
api/
  login.js                     -> autentikasi (login)
  session.js                   -> /api/me & /api/logout (digabung, lihat catatan di bawah)
  users.js                     -> list/buat/ubah password/ubah role/hapus user (khusus admin)
  chat.js                      -> proxy ke Gemini API + log percakapan + konteks admin
  documents.js                 -> upload/lihat dokumen Knowledge Base (khusus admin)
  knowledge-qa.js              -> tambah/ubah/hapus entri Tanya-Jawab (khusus admin)
  conversations.js             -> lihat log percakapan (khusus admin)
  unanswered.js                -> lihat & koreksi pertanyaan belum terjawab (khusus admin)
  broadcasts.js                -> lihat (semua user) / kirim & hapus broadcast (khusus admin)
  analytics.js                 -> statistik dari log percakapan (khusus admin)
lib/
  auth.js                      -> sesi (cookie HMAC) dan requireAdmin()
  user-store.js                -> data user (list/buat/ubah password/ubah role/hapus), password di-hash (scrypt)
  store.js                     -> penyimpanan JSON di atas Vercel Blob
  conversation-log.js          -> logika log percakapan & unanswered questions
  knowledge-store.js           -> logika entri knowledge base dinamis
  broadcast-store.js           -> logika broadcast/pengumuman
vercel.json                    -> konfigurasi (clean URLs tanpa akhiran .html)
```

## Role: Admin vs Demo

Ada dua akun bawaan yang otomatis masuk ke data user saat pertama kali
diakses (lihat `lib/user-store.js` — fungsi `seedUsers()`). Setelah itu,
akun bisa dikelola sepenuhnya lewat halaman **Administrations**
(`/administrations`, khusus admin): buat user baru, ubah password user
manapun, jadikan/batalkan user sebagai admin, dan hapus user.

| Email                     | Password  | Role  |
|----------------------------|-----------|-------|
| admin@kamadjaja.com        | admin123  | admin |
| demo@kamadjaja.com         | demo123   | demo  |

Catatan penting soal sesi: role user disimpan di dalam cookie sesi (bukan
dicek ulang ke database di setiap request). Jadi kalau admin mengubah role
seseorang yang SEDANG login, perubahan itu baru berlaku setelah orang
tersebut logout & login ulang — sesi yang sedang aktif tidak otomatis
berubah. Untuk mencegah admin terkunci dari panel admin, sistem menolak
menghapus/menurunkan role admin terakhir yang tersisa, dan menolak
menghapus akun yang sedang dipakai untuk login saat itu.

**Admin** bisa melakukan semuanya langsung dari web (bukan dari backend):
- Upload/update Knowledge Base (`/knowledge-base`)
- Melihat conversation log (`/conversation-log`)
- Melihat unanswered questions & memperbaiki jawaban AI (`/unanswered-questions`)
- Broadcast/update informasi terbaru ke semua user (`/broadcast`)
- Melihat analytics dashboard (`/analytics`, `/dashboard`)
- Mengelola user: buat, hapus, ubah password, ubah role (`/administrations`)

**Demo** hanya bisa memakai AI Chat, FAQ, dan Training Programs. Menu-menu
admin di sidebar otomatis disembunyikan (`shared/role-guard.js`), dan setiap
endpoint admin di `/api` juga menolak request dari akun demo di sisi server
(lewat `requireAdmin()` di `lib/auth.js`) — jadi proteksinya bukan cuma UI.

Perbaikan jawaban admin (dari halaman Unanswered Questions atau langsung
lewat Knowledge Base) otomatis disisipkan ke system prompt AI Chat pada
percakapan berikutnya, begitu juga broadcast terbaru — jadi tidak perlu
redeploy untuk memperbarui apa yang AI tahu.

## Batas Serverless Functions (Vercel Hobby plan)

Plan Hobby Vercel membatasi **maksimal 12 Serverless Functions** per
deployment (1 file di `api/` = 1 function). Project ini sengaja dijaga
tepat di 12 file — kalau nanti mau menambah endpoint baru, gabungkan dulu
dengan endpoint lain yang sudah ada (pola yang sama seperti
`api/session.js`, yang menggabungkan bekas `api/me.js` + `api/logout.js`
lewat `rewrites` di `vercel.json`) supaya tidak melebihi batas — atau
upgrade ke plan Pro.

## Environment Variables (Vercel)

- `GEMINI_API_KEY` — wajib, untuk memanggil Gemini API di `api/chat.js`.
- `SESSION_SECRET` — wajib di production, untuk menandatangani cookie sesi.
- `BLOB_READ_WRITE_TOKEN` — wajib untuk fitur Knowledge Base upload,
  conversation log, unanswered questions, broadcast, analytics, dan data
  user/Administrations (semuanya memakai Vercel Blob sebagai penyimpanan
  JSON sederhana). Buat lewat tab **Storage** di project Vercel → buat Blob
  store → hubungkan ke project. **Tanpa ini, halaman Administrations tetap
  bisa menampilkan 2 akun bawaan, tapi perubahan (buat/hapus/ubah user)
  tidak akan tersimpan permanen** — sama seperti fitur lain yang memakai
  `lib/store.js`.
- `GEMINI_MODEL` — opsional, default `gemini-3.5-flash`.
- `ENABLE_WEB_SEARCH` — opsional, `"true"` untuk mengaktifkan Google Search
  grounding di Gemini (butuh billing aktif di Google Cloud).

## Catatan

- Data statis (`data/company-knowledge.js`, `data/faq-content.js`,
  `data/training-programs.js`) masih di-hardcode di kode — ubah lewat
  redeploy. Data yang perlu diubah admin dari web (dokumen, entri Q&A,
  log percakapan, broadcast, user) disimpan di Vercel Blob lewat
  `lib/store.js`.
- Password user di-hash (scrypt + salt acak per user, lihat
  `lib/user-store.js`) — tidak pernah disimpan atau dikirim ke frontend
  dalam bentuk plain-text.
- Ini pendekatan "demo sederhana" tanpa database sungguhan — cocok untuk
  penggunaan internal skala kecil. Untuk skala lebih besar, ganti isi
  `lib/store.js` dan `lib/user-store.js` supaya membaca dari database —
  bagian lain (login.js, api/users.js, dst) tidak perlu diubah.


## Revisi hasil UAT (29 Sep 2026)

Ringkasan perubahan (detail penjelasan ada di dokumen "Jawaban Revisi KAVA"):

- **AI Chat hanya menjawab dari sumber data.** Kalau tidak ada di sumber, KAVA
  mengarahkan ke PIC KCU (Ibu Ludfiyanti) dan tombol "Escalate to human".
  Email `kcu.info@kamadjaja.com` dihapus. Prompt ada di `api/chat.js`.
- **Pemanggilan Gemini** dipindah ke `lib/gemini-client.js` (timeout per request,
  budget total, model cadangan). Pesan error selalu JSON & ramah.
  Env var baru (opsional): `GEMINI_FALLBACK_MODEL`, `GEMINI_TIMEOUT_MS` (default 20000),
  `GEMINI_TOTAL_BUDGET_MS` (default 50000, harus < `maxDuration` 60 dtk di `vercel.json`).
- **Cache NocoBase** untuk dokumen/training/broadcast/koreksi: 30 detik (dulu 3 menit).
- **Knowledge Base:** Division & Category wajib (UI + server). Admin diberi tahu bila
  teks dokumen tidak terbaca (PDF scan/gambar).
- **Training Programs:** field `cluster` (mis. CLE, CLM), kategori dinamis (ketik nama baru
  di form; "Kelola Kategori/Cluster" untuk ganti nama), pilihan tampilan 1-4 kolom / daftar / ringkas.
- **Broadcast:** masa tampil (`expiresAt`), penanda `{link}` untuk posisi link, link boleh
  tanpa judul. Tombol X di AI Chat diingat per broadcast; ikon lonceng membuka info aktif.
- **Analytics:** ukuran grafik dibatasi (tinggi tetap, `maintainAspectRatio: false`).
- **FAQ:** pencarian per kata kunci + tombol "Tanya KAVA" bila tidak ada hasil.
- **Conversation Log:** Download CSV dan "Kategorikan dengan AI" (digabung di `api/conversations.js`).

### Field baru yang perlu dibuat di NocoBase
| Collection | Field | Tipe |
|---|---|---|
| `training_programs` | `cluster` | Single line text |
| `broadcasts` | `expiresAt` | Datetime |

Kode tetap jalan tanpa field ini, tetapi cluster / masa tampil belum tersimpan.

## Daftar master Kategori & Cluster (Training Programs)

Kategori/cluster program dikelola lewat tombol **Kelola Kategori/Cluster**
(tambah, edit, hapus) dan di form program hanya bisa dipilih lewat dropdown.
Daftarnya disimpan di collection NocoBase **`training_taxonomy`** dengan dua
field Single line text: `type` ("category" / "cluster") dan `name`.
Collection ini harus dibuat manual sekali. Saat pertama dibuka admin, nilai
yang sudah dipakai program (dan default CLE, CLM + 4 kategori awal) otomatis
didaftarkan.

## Perbaikan timeout Gemini 408 (3 Des 2026)
- `lib/gemini-client.js`: saat timeout, tidak lagi memutar ke key lain (penyebabnya model/prompt lambat, bukan key); langsung pindah ke model cadangan. Model cadangan default `gemini-2.5-flash` (isi `GEMINI_FALLBACK_MODEL=off` untuk mematikan). Timeout per request default 25 dtk.
- Thinking dibatasi: `GEMINI_THINKING_LEVEL` (default `low`, untuk gemini-3.x) dan `GEMINI_THINKING_BUDGET` (default `0`, untuk gemini-2.5). Isi `off` pada level untuk mematikan. Jika model menolak parameter ini (HTTP 400), otomatis diulang tanpa thinking.
- Log baru `[gemini] model=... status=... ms=... promptChars=...` di Vercel Logs untuk melihat durasi dan ukuran prompt.
- `api/chat.js`: pertanyaan umum "tampilkan jadwal training" (tanpa nama program/filter) dijawab langsung dari data Training Programs tanpa Gemini; jadwal yang sudah lewat disembunyikan.

## My Learning Passport (3 Des 2026)
- Kartu "My Learning Passport" di halaman Programs & Events (`public/training-programs.html`): nama, Position, Division, Department, Development Level (isi `EMPLOYEE_LEVEL` apa adanya).
- Sumber: collection Employee di data source MDM NocoBase, dicocokkan lewat email login dengan `CORPORATE_EMAIL` (cadangan `PERSONAL_EMAIL`). Endpoint: `GET /api/session?action=passport` (bukan file api/ baru, karena batas 12 Functions Vercel Hobby). Hanya 5 field yang dikirim ke browser.
- Env var opsional: `NOCOBASE_MDM_DATASOURCE` (opsional; kosong = data source bernama MDM bila ada, jika tidak "main") dan `NOCOBASE_EMPLOYEE_COLLECTION` (default `Employee`). Data source dipilih lewat header `X-Data-Source`.


## Groq (Des 2026)
`lib/llm-client.js` memilih provider lewat `LLM_PROVIDER` (`gemini` default, atau `groq`). Mode groq: Groq dulu, jatuh ke Gemini bila gagal; lampiran gambar/PDF dan Google Search langsung ke Gemini. Lihat README-DOCKER.md.
