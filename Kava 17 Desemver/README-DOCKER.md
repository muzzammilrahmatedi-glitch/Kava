# Menjalankan KAVA di Docker (server kantor)

## Apa itu YAML?
YAML adalah format file teks untuk menulis pengaturan, dengan aturan sederhana: `nama: nilai`, dan
spasi di awal baris menunjukkan "milik siapa". File `docker-compose.yml` adalah YAML yang memberi tahu
Docker: "jalankan aplikasi ini, bukalah port ini, baca rahasia dari file itu, hidupkan lagi kalau mati".
Anda tidak perlu menulisnya sendiri; file ini sudah disiapkan. Hati-hati hanya soal spasi (jangan pakai Tab).

## Isi paket
| File | Fungsi |
| --- | --- |
| `server.js` | Menjalankan KAVA sebagai aplikasi Node biasa (menggantikan peran Vercel) |
| `Dockerfile` | Resep membuat "image" KAVA |
| `docker-compose.yml` | Cara menjalankan image itu (port, env, restart otomatis, log) |
| `docker-compose.portainer.yml` | Versi yang sama untuk Portainer (membaca `stack.env`) |
| `.env.example` | Contoh daftar pengaturan rahasia. Salin jadi `.env` di server |
| `.gitignore`, `.dockerignore` | Mencegah `.env` dan `node_modules` ikut ke GitHub atau image |

## 1. Upload ke GitHub (repository PRIVATE)
1. Buat repository baru di GitHub, pilih **Private**.
2. Di folder proyek: `git init`, `git add .`, `git commit -m "KAVA docker"`, lalu `git remote add origin <alamat repo>` dan `git push -u origin main`.
3. Pastikan file `.env` TIDAK ikut. `.gitignore` sudah menolaknya, tetapi cek dengan `git status` sebelum push.
   Rahasia (API key, SESSION_SECRET) tidak boleh ada di GitHub.

## 2. Di server (oleh Pak Jeff atau Anda)
```
git clone <alamat repo> kava && cd kava
cp .env.example .env        # lalu isi nilainya (nano .env)
docker compose up -d --build
docker compose logs -f kava # lihat log; berhenti dengan Ctrl+C
```
Cek: `curl http://127.0.0.1:3000/healthz` harus menjawab `{"ok":true}`.

Isi `.env` yang wajib: `SESSION_SECRET` (buat dengan `openssl rand -hex 32`), `NOCOBASE_BASE_URL`,
`NOCOBASE_API_KEY`, `LLM_PROVIDER`, `GROQ_API_KEYS`, `GEMINI_API_KEYS`. Gunakan key yang BARU (jangan pakai key lama dari Vercel).

## 3. Alamat HTTPS
Port 3000 hanya terbuka di server itu sendiri. Reverse proxy (nginx atau Caddy) meneruskan
`https://kava.kamadjaja.com` ke `127.0.0.1:3000`. Setelah itu ganti alamat iframe di 9 JS Block NocoBase.
Tes sementara tanpa HTTPS: isi `COOKIE_CROSS_SITE: "false"` di `docker-compose.yml` dan buka `http://<ip>:3000`
(ubah `127.0.0.1:3000:3000` menjadi `3000:3000`). Kembalikan lagi setelah tes, karena login di iframe butuh HTTPS.

## Perintah sehari-hari
| Tujuan | Perintah |
| --- | --- |
| Lihat status | `docker compose ps` |
| Lihat log | `docker compose logs -f kava` |
| Restart | `docker compose restart kava` |
| Update setelah kode berubah | `git pull && docker compose up -d --build` |
| Matikan | `docker compose down` |

## Catatan
- KAVA tidak menyimpan data sendiri; semua data ada di NocoBase. Mengganti atau membangun ulang kontainer aman.
- Server perlu akses keluar ke NocoBase, `generativelanguage.googleapis.com` (Gemini), dan nanti `api.groq.com`.
- `@vercel/blob` masih ada di dependensi hanya untuk jalur login manual lama yang sudah tidak dipakai.
- Upload dokumen di Docker tidak lagi dibatasi 4,5 MB milik Vercel. Batas 3 MB lampiran chat di kode masih berlaku.


## Memakai Groq (mesin AI)
- Di `.env`: `LLM_PROVIDER=groq` dan isi `GROQ_API_KEYS` (buat di console.groq.com, pakai akun kantor).
- Model default `openai/gpt-oss-120b`. Ganti lewat `GROQ_MODEL` bila perlu.
- Isi juga `GEMINI_API_KEYS` sebagai cadangan: kalau Groq kena limit, timeout atau error, KAVA otomatis mencoba Gemini.
- Lampiran gambar/PDF dan pencarian web tetap diproses Gemini (model Groq di sini hanya membaca teks).
- Paket gratis Groq batas tokennya kecil; untuk dipakai banyak karyawan perlu paket berbayar (Developer).
- Log `docker compose logs -f kava` menampilkan baris `[groq] ... promptTokens=... completionTokens=...`: ini angka token SEBENARNYA per pertanyaan, dipakai untuk mengoreksi estimasi biaya.
- Setelah mengubah `.env`: `docker compose up -d` (tanpa --build).


Panduan langkah demi langkah lengkap (Groq, GitHub, Docker/Portainer, HTTPS, tes) ada di dokumen "Tutorial KAVA Docker + Groq".
