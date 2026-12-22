// server.js
// Menjalankan KAVA sebagai aplikasi Node biasa (untuk Docker / server kantor).
// Semua handler di folder api/ ditulis dengan bentuk (req, res) ala Vercel,
// jadi di sini cukup dipasang ke Express tanpa mengubah isinya.
// Di Vercel file ini tidak dipakai (Vercel membaca folder api/ langsung).

const path = require('path');
const express = require('express');

const PORT = Number(process.env.PORT) || 3000;

// Peringatan keras: tanpa SESSION_SECRET asli, siapa pun bisa memalsukan login.
if (process.env.NODE_ENV === 'production') {
  const secret = process.env.SESSION_SECRET || '';
  if (!secret || secret === 'dev-only-secret-change-me' || secret.length < 24) {
    console.error('FATAL: SESSION_SECRET belum diisi (minimal 24 karakter acak). Server tidak dijalankan.');
    process.exit(1);
  }
}

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', true); // di belakang reverse proxy (nginx/Caddy)

// JSON saja. multipart/form-data (upload dokumen) sengaja TIDAK diparse di sini:
// api/documents.js membacanya sendiri lewat busboy.
app.use(express.json({ limit: '10mb' }));

app.get('/healthz', (req, res) => res.status(200).json({ ok: true }));

// Daftar endpoint = nama file di folder api/ (sama dengan di Vercel).
const routes = ['analytics', 'broadcasts', 'chat', 'conversations', 'documents', 'faq', 'interactions', 'login', 'session', 'training-programs', 'unanswered', 'users'];

function mount(route, file, extraQuery) {
  const handler = require(path.join(__dirname, 'api', file));
  app.all(route, async (req, res) => {
    if (extraQuery) Object.assign(req.query, extraQuery);
    try {
      await handler(req, res);
    } catch (err) {
      console.error(`Error di ${route}:`, err);
      if (!res.headersSent) res.status(500).json({ error: 'Terjadi kesalahan di server.' });
      else res.end();
    }
  });
}

routes.forEach((name) => mount(`/api/${name}`, name));
// Rewrite yang di Vercel ada di vercel.json:
mount('/api/me', 'session', { action: 'me' });
mount('/api/logout', 'session', { action: 'logout' });

app.use('/api', (req, res) => res.status(404).json({ error: 'Endpoint tidak ditemukan.' }));

// Halaman statis. extensions:['html'] = /chat membuka chat.html (seperti cleanUrls di Vercel).
app.use(express.static(path.join(__dirname, 'public'), { extensions: ['html'], index: 'index.html' }));

const server = app.listen(PORT, () => console.log(`KAVA berjalan di port ${PORT}`));
server.requestTimeout = 120000;
server.headersTimeout = 65000;

process.on('SIGTERM', () => server.close(() => process.exit(0)));
