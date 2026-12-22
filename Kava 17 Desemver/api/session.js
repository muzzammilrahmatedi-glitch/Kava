// api/session.js
// Gabungan dari (bekas) api/me.js + api/logout.js. Digabung jadi satu file
// supaya jumlah total Serverless Functions di project ini tetap <= 12 —
// batas plan Hobby di Vercel (lihat error "No more than 12 Serverless
// Functions can be added to a Deployment on the Hobby plan").
//
// /api/me     -> di-rewrite ke sini dengan ?action=me     (lihat vercel.json)
// /api/logout -> di-rewrite ke sini dengan ?action=logout (lihat vercel.json)
// URL yang dipanggil dari frontend TETAP /api/me dan /api/logout seperti
// biasa — rewrite di vercel.json bekerja transparan di sisi server, jadi
// tidak ada perubahan di public/*.html.
//
// Dua action tambahan di bawah (changePassword, updateAvatar) dipakai oleh
// popup "My Profile" (public/shared/profile-modal.js) — sengaja ditaruh di
// sini juga (bukan file /api baru) supaya tidak menambah jumlah Serverless
// Functions. Dipanggil langsung sebagai /api/session?action=... (tidak
// perlu alias di vercel.json karena bukan URL yang dari awal dipakai
// halaman lama).

const { createSessionCookie, getSessionFromRequest, clearSessionCookie } = require('../lib/auth');
const { findUserByEmail, verifyPassword, updateUserPassword, updateUserAvatar } = require('../lib/user-store');

// ====== SSO dengan NocoBase ======
// Base URL instance NocoBase kantor, TANPA trailing slash — WAJIB diisi
// lewat Environment Variable "NOCOBASE_BASE_URL" di Vercel, mis.
// "https://bridge.kamadjaja.com".
const NOCOBASE_BASE_URL = (process.env.NOCOBASE_BASE_URL || '').replace(/\/+$/, '');

// Role NocoBase yang dianggap admin di KAVA. Semua role NocoBase LAIN
// (member, workplan, gatepass_super, dst) otomatis jadi 'demo' di KAVA.
// Diambil dari Environment Variable "NOCOBASE_ADMIN_ROLES" (dipisah koma)
// kalau ada, supaya bisa diubah tanpa redeploy kode; fallback ke 'admin'
// saja sesuai keputusan awal. PENTING: yang dibandingkan adalah field
// `name` (slug asli role, huruf kecil, mis. "admin") — BUKAN `title` yang
// cuma label tampilan di UI NocoBase (mis. "Admin"). Perbandingan dibuat
// case-insensitive supaya tidak gampang meleset kalau ada variasi huruf.
const NOCOBASE_ADMIN_ROLES = (process.env.NOCOBASE_ADMIN_ROLES || 'admin')
  .split(',')
  .map((r) => r.trim().toLowerCase())
  .filter(Boolean);

/**
 * Verifikasi token NocoBase (dikirim frontend dari localStorage NocoBase,
 * lihat public/shared/sso-bootstrap.js) langsung ke API NocoBase sendiri
 * (endpoint auth:check) — jadi KAVA tidak perlu tahu/simpan secret apa pun,
 * NocoBase-lah yang membuktikan token itu valid dan milik siapa.
 *
 * PENTING: nama field di response (email/nickname/roles) di bawah ini
 * berdasarkan konvensi umum NocoBase saat tulisan ini dibuat — WAJIB
 * dicek ulang ke instance NocoBase kamu sendiri (curl endpoint ini pakai
 * token asli, lihat bentuk JSON-nya persis apa) dan disesuaikan kalau beda.
 */
async function verifyNocobaseToken(token) {
  if (!NOCOBASE_BASE_URL) {
    throw new Error('NOCOBASE_BASE_URL belum di-set di Environment Variables.');
  }
  const res = await fetch(`${NOCOBASE_BASE_URL}/api/auth:check`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) return null;
  const json = await res.json();
  const user = json && (json.data || json);
  if (!user || !user.email) return null;

  // Role di NocoBase bisa berbentuk array object ([{name:'admin', ...}])
  // atau array string (['admin', ...]) tergantung versi/endpoint — handle
  // dua-duanya sekalian biar tidak gampang patah. Selalu pakai `name`
  // (slug asli, huruf kecil) dan bukan `title` (label tampilan).
  const roleNames = (user.roles || []).map((r) =>
    (typeof r === 'string' ? r : r.name || '').toLowerCase()
  );

  return {
    email: user.email,
    name: user.nickname || user.name || user.email,
    roles: roleNames,
  };
}

function mapNocobaseRoleToKava(roleNames) {
  const isAdmin = roleNames.some((r) => NOCOBASE_ADMIN_ROLES.includes(r));
  return isAdmin ? 'admin' : 'demo';
}

function readBody(req) {
  let body = req.body;
  if (!body || typeof body === 'string') {
    try {
      body = JSON.parse(body || '{}');
    } catch {
      body = {};
    }
  }
  return body || {};
}

module.exports = async (req, res) => {
  const action = (req.query && req.query.action) || 'me';

  if (action === 'logout') {
    res.setHeader('Set-Cookie', clearSessionCookie());
    res.status(200).json({ success: true });
    return;
  }

  if (action === 'ssoLogin') {
    if (req.method !== 'POST') {
      res.status(405).json({ error: 'Method not allowed' });
      return;
    }
    const { token } = readBody(req);
    if (!token || typeof token !== 'string') {
      res.status(400).json({ error: 'Token NocoBase tidak ada.' });
      return;
    }
    try {
      const nocobaseUser = await verifyNocobaseToken(token);
      if (!nocobaseUser) {
        res.status(401).json({ error: 'Token NocoBase tidak valid atau kedaluwarsa.' });
        return;
      }
      const role = mapNocobaseRoleToKava(nocobaseUser.roles);
      res.setHeader(
        'Set-Cookie',
        createSessionCookie({ email: nocobaseUser.email, name: nocobaseUser.name, role })
      );
      res.status(200).json({ success: true, email: nocobaseUser.email, role });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
    return;
  }

  if (action === 'changePassword') {
    if (req.method !== 'POST') {
      res.status(405).json({ error: 'Method not allowed' });
      return;
    }
    const session = getSessionFromRequest(req);
    if (!session) {
      res.status(401).json({ error: 'Belum login. Silakan login ulang.' });
      return;
    }
    const { currentPassword, newPassword } = readBody(req);
    try {
      const user = await findUserByEmail(session.email);
      if (!user || !verifyPassword(currentPassword, user.passwordHash)) {
        res.status(401).json({ error: 'Password saat ini salah.', code: 'WRONG_CURRENT_PASSWORD' });
        return;
      }
      await updateUserPassword(user.id, newPassword);
      res.status(200).json({ success: true });
    } catch (err) {
      const status = err.code === 'VALIDATION' ? 400 : 500;
      res.status(status).json({ error: err.message });
    }
    return;
  }

  if (action === 'updateAvatar') {
    if (req.method !== 'POST') {
      res.status(405).json({ error: 'Method not allowed' });
      return;
    }
    const session = getSessionFromRequest(req);
    if (!session) {
      res.status(401).json({ error: 'Belum login. Silakan login ulang.' });
      return;
    }
    const { avatarDataUrl } = readBody(req);
    // Batasi ukuran (~1.5MB base64) supaya users.json di Blob tidak
    // membengkak — foto profil sudah di-resize/compress di sisi browser
    // sebelum dikirim (lihat shared/profile-modal.js), jadi ini cuma jaga-jaga.
    if (avatarDataUrl && (typeof avatarDataUrl !== 'string' || !avatarDataUrl.startsWith('data:image/') || avatarDataUrl.length > 1500000)) {
      res.status(400).json({ error: 'Foto tidak valid atau ukurannya terlalu besar.' });
      return;
    }
    try {
      const user = await findUserByEmail(session.email);
      if (!user) {
        res.status(404).json({ error: 'User tidak ditemukan.' });
        return;
      }
      const updated = await updateUserAvatar(user.id, avatarDataUrl || null);
      res.status(200).json({ success: true, avatarDataUrl: updated ? updated.avatarDataUrl || null : null });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
    return;
  }

  // GET /api/session?action=passport -> header My Learning Passport (master Employee, data source MDM).
  // Ditaruh di sini (bukan file api/ baru) karena Vercel Hobby dibatasi 12 Serverless Functions.
  if (action === 'passport') {
    let session;
    try {
      session = getSessionFromRequest(req);
    } catch (err) {
      res.status(500).json({ error: err.message });
      return;
    }
    if (!session) {
      res.status(401).json({ error: 'Belum login.' });
      return;
    }
    try {
      const { getPassport } = require('../lib/passport-store');
      const passport = await getPassport(session.email);
      res.setHeader('Cache-Control', 'private, no-store');
      res.status(200).json({ ...passport, email: session.email });
    } catch (err) {
      console.error('passport error:', err);
      res.status(502).json({
        error: 'Data karyawan belum bisa dimuat.',
        ...(session.role === 'admin' ? { detail: String(err.message || err).slice(0, 300) } : {}),
      });
    }
    return;
  }

  // action === 'me' (default)
  let session;
  try {
    session = getSessionFromRequest(req);
  } catch (err) {
    res.status(500).json({ authenticated: false, message: err.message });
    return;
  }

  if (!session) {
    res.status(200).json({ authenticated: false });
    return;
  }

  let avatarDataUrl = null;
  try {
    const user = await findUserByEmail(session.email);
    if (user) avatarDataUrl = user.avatarDataUrl || null;
  } catch {
    // Kalau gagal ambil avatar, jangan sampai seluruh auth guard ikut gagal —
    // halaman tetap bisa dipakai tanpa foto profil.
  }

  res.status(200).json({
    authenticated: true,
    email: session.email,
    name: session.name,
    role: session.role,
    avatarDataUrl,
  });
};
