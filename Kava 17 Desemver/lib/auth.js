// lib/auth.js
// Helper sederhana untuk akun demo & session cookie (stateless, ditandatangani
// dengan HMAC) — tanpa perlu database terpisah. Dipakai oleh semua file di /api.

const crypto = require('crypto');

/**
 * ====== AKUN ======
 * Data user (email, password, role) sekarang dinamis — dikelola lewat
 * lib/user-store.js (disimpan di Vercel Blob) dan halaman Administrations
 * (administrations.html, khusus admin). Lihat lib/user-store.js untuk
 * detail penyimpanan & hashing password.
 *
 * role 'admin'  -> akses penuh: kelola knowledge base, lihat log percakapan,
 *                  lihat pertanyaan yang belum terjawab, perbaiki jawaban AI,
 *                  broadcast info terbaru, lihat analytics dashboard, dan
 *                  kelola user lain lewat halaman Administrations.
 * role 'demo'   -> hanya bisa memakai AI Chat, FAQ, dan Training Programs.
 */

const COOKIE_NAME = 'kava_session';
const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 7; // 7 hari

// WAJIB diisi lewat Environment Variable "SESSION_SECRET" di Vercel untuk
// production (lihat tutorial). Fallback ini hanya supaya tidak crash saat
// belum di-set / development lokal.
const SESSION_SECRET = process.env.SESSION_SECRET || 'dev-only-secret-change-me';

function b64url(input) {
  return Buffer.from(input).toString('base64url');
}

function signPayload(payloadObj) {
  const payload = b64url(JSON.stringify(payloadObj));
  const signature = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  return `${payload}.${signature}`;
}

function verifyToken(token) {
  if (!token || typeof token !== 'string' || !token.includes('.')) return null;
  const [payload, signature] = token.split('.');
  const expected = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  const a = Buffer.from(signature);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (data.exp && Date.now() > data.exp) return null; // kadaluarsa
    return data;
  } catch {
    return null;
  }
}

function parseCookies(req) {
  const header = req.headers.cookie;
  const out = {};
  if (!header) return out;
  header.split(';').forEach((part) => {
    const idx = part.indexOf('=');
    if (idx === -1) return;
    out[part.slice(0, idx).trim()] = decodeURIComponent(part.slice(idx + 1).trim());
  });
  return out;
}

/** Dipanggil dari api/login.js setelah kredensial cocok. Return string Set-Cookie. */
function createSessionCookie(user) {
  const token = signPayload({
    email: user.email,
    name: user.name || user.email,
    role: user.role || 'demo',
    exp: Date.now() + SESSION_MAX_AGE_SECONDS * 1000,
  });
  const parts = [
    `${COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    `Max-Age=${SESSION_MAX_AGE_SECONDS}`,
  ];
  parts.push(...crossSiteCookieAttrs());
  return parts.join('; ');
}

/**
 * SameSite=None + Secure + Partitioned: WAJIB supaya cookie ini tetap
 * terkirim saat Kava dibuka di dalam iframe cross-origin (mis. di-embed
 * di NocoBase). SameSite=Lax/Strict akan diam-diam dibuang browser dalam
 * konteks iframe pihak ketiga, membuat login terlihat berhasil tapi
 * session tidak pernah tersimpan (bounce balik ke login.html). Partitioned
 * (CHIPS) menjaga cookie tetap valid per top-level site tanpa jadi
 * tracking cookie lintas situs.
 *
 * Browser MENOLAK SameSite=None tanpa Secure, dan Secure butuh HTTPS —
 * jadi untuk development lokal (http://localhost, tidak ada VERCEL_ENV)
 * tetap fallback ke SameSite=Lax supaya login tetap bisa dites tanpa https.
 */
function crossSiteCookieAttrs() {
  // COOKIE_CROSS_SITE=true dipakai saat berjalan di Docker di belakang HTTPS (bukan Vercel).
  if (process.env.VERCEL_ENV || process.env.COOKIE_CROSS_SITE === 'true') return ['SameSite=None', 'Secure', 'Partitioned'];
  return ['SameSite=Lax'];
}

/** String Set-Cookie untuk logout (menghapus cookie). */
function clearSessionCookie() {
  return [`${COOKIE_NAME}=`, 'Path=/', 'HttpOnly', 'Max-Age=0', ...crossSiteCookieAttrs()].join('; ');
}

/** Dipakai di setiap endpoint yang perlu proteksi login. Return session object atau null. */
function getSessionFromRequest(req) {
  const cookies = parseCookies(req);
  return verifyToken(cookies[COOKIE_NAME]);
}

/**
 * Dipakai di endpoint yang KHUSUS admin (knowledge base, conversation log,
 * unanswered questions, broadcast, analytics). Mengirim response 401/403
 * sendiri kalau tidak berhak, dan mengembalikan null supaya caller cukup
 * `if (!session) return;`. Kalau berhak, mengembalikan session-nya.
 */
function requireAdmin(req, res) {
  const session = getSessionFromRequest(req);
  if (!session) {
    res.status(401).json({ error: 'Belum login. Silakan login ulang.' });
    return null;
  }
  if (session.role !== 'admin') {
    res.status(403).json({ error: 'Khusus admin. Akun demo tidak memiliki akses ini.' });
    return null;
  }
  return session;
}

module.exports = {
  createSessionCookie,
  clearSessionCookie,
  getSessionFromRequest,
  requireAdmin,
};
