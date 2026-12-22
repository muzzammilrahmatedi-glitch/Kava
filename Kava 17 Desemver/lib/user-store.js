// lib/user-store.js
// Data user (akun yang bisa login ke KAVA) yang bisa ditambah/diubah/dihapus
// admin langsung dari halaman Administrations, tanpa perlu redeploy.
//
// Disimpan sebagai array flat user ({id, email, name, role, passwordHash,
// createdAt}) di Vercel Blob lewat lib/store.js — pola yang sama dipakai
// lib/faq-store.js, lib/broadcast-store.js, dst.
//
// Kalau Blob masih kosong (belum pernah ditulis), fallback-nya adalah 2 akun
// "demo" yang sebelumnya hardcoded di lib/auth.js (admin@kamadjaja.com &
// demo@kamadjaja.com) — jadi begitu halaman Administrations dibuka pertama
// kali, kedua akun ini langsung muncul di daftar. Begitu admin melakukan
// perubahan pertama (mis. membuat user baru), datanya tersimpan permanen di
// Blob dan mencakup 2 akun awal ini juga.

const crypto = require('crypto');
const { readJSON, writeJSON } = require('./store');

const KEY = 'users.json';

function makeId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

/** Hash password dengan scrypt + salt acak per user. Format simpan:
 * "<salt-hex>:<hash-hex>" — tidak butuh dependency tambahan (crypto bawaan
 * Node), cukup aman untuk skala demo/internal ini. */
function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(String(password), salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

function verifyPassword(password, stored) {
  if (!stored || typeof stored !== 'string' || !stored.includes(':')) return false;
  const [salt, hashHex] = stored.split(':');
  try {
    const hashBuffer = Buffer.from(hashHex, 'hex');
    const testBuffer = crypto.scryptSync(String(password), salt, 64);
    if (hashBuffer.length !== testBuffer.length) return false;
    return crypto.timingSafeEqual(hashBuffer, testBuffer);
  } catch {
    return false;
  }
}

/** 2 akun yang sebelumnya hardcoded di lib/auth.js — dipakai sebagai data
 * awal supaya halaman Administrations langsung terisi sebelum ada
 * perubahan apa pun. */
function seedUsers() {
  return [
    {
      id: 'seed-admin',
      email: 'admin@kamadjaja.com',
      name: 'Admin',
      role: 'admin',
      passwordHash: hashPassword('admin123'),
      createdAt: '2024-01-01T00:00:00.000Z',
    },
    {
      id: 'seed-demo',
      email: 'demo@kamadjaja.com',
      name: 'Demo User',
      role: 'demo',
      passwordHash: hashPassword('demo123'),
      createdAt: '2024-01-01T00:00:00.000Z',
    },
  ];
}

async function listUsers() {
  return readJSON(KEY, seedUsers());
}

/** Versi tanpa passwordHash — dipakai saat mengirim daftar user ke frontend
 * supaya hash password tidak pernah keluar dari server. */
function publicView(user) {
  const { passwordHash, ...rest } = user;
  return rest;
}

async function listUsersPublic() {
  const users = await listUsers();
  return users.map(publicView);
}

async function findUserByEmail(email) {
  const users = await listUsers();
  const target = (email || '').trim().toLowerCase();
  return users.find((u) => (u.email || '').toLowerCase() === target) || null;
}

async function findUserById(id) {
  const users = await listUsers();
  return users.find((u) => u.id === id) || null;
}

async function addUser({ email, name, password, role }) {
  const users = await listUsers();
  const normEmail = (email || '').trim().toLowerCase();
  if (!normEmail || !name || !password) {
    const err = new Error('Nama, email, dan password wajib diisi.');
    err.code = 'VALIDATION';
    throw err;
  }
  if (password.length < 6) {
    const err = new Error('Password minimal 6 karakter.');
    err.code = 'VALIDATION';
    throw err;
  }
  if (users.some((u) => (u.email || '').toLowerCase() === normEmail)) {
    const err = new Error('Email sudah terdaftar.');
    err.code = 'DUPLICATE_EMAIL';
    throw err;
  }
  const user = {
    id: makeId(),
    email: normEmail,
    name: name.trim(),
    role: role === 'admin' ? 'admin' : 'demo',
    passwordHash: hashPassword(password),
    createdAt: new Date().toISOString(),
  };
  users.push(user);
  await writeJSON(KEY, users);
  return publicView(user);
}

async function updateUserPassword(id, newPassword) {
  if (!newPassword || newPassword.length < 6) {
    const err = new Error('Password minimal 6 karakter.');
    err.code = 'VALIDATION';
    throw err;
  }
  const users = await listUsers();
  const user = users.find((u) => u.id === id);
  if (!user) return null;
  user.passwordHash = hashPassword(newPassword);
  await writeJSON(KEY, users);
  return publicView(user);
}

/** Ubah/hapus foto profil user sendiri (dipanggil dari popup profil, lihat
 * public/shared/profile-modal.js). Disimpan sebagai data URL base64
 * langsung di record user (bukan file terpisah di Blob) — cukup untuk
 * skala demo/internal ini, sama seperti pola readJSON/writeJSON lain di
 * project ini. Kirim avatarDataUrl = null/kosong untuk menghapus foto
 * (balik ke inisial nama). */
async function updateUserAvatar(id, avatarDataUrl) {
  const users = await listUsers();
  const user = users.find((u) => u.id === id);
  if (!user) return null;
  if (avatarDataUrl) {
    user.avatarDataUrl = avatarDataUrl;
  } else {
    delete user.avatarDataUrl;
  }
  await writeJSON(KEY, users);
  return publicView(user);
}

/** Ubah role user (admin <-> demo). Menolak kalau ini akan menghilangkan
 * admin terakhir di sistem — supaya tidak ada yang terkunci total dari
 * panel admin. */
async function updateUserRole(id, role) {
  const nextRole = role === 'admin' ? 'admin' : 'demo';
  const users = await listUsers();
  const user = users.find((u) => u.id === id);
  if (!user) return null;
  if (user.role === 'admin' && nextRole !== 'admin') {
    const adminCount = users.filter((u) => u.role === 'admin').length;
    if (adminCount <= 1) {
      const err = new Error('Tidak bisa menurunkan role admin terakhir di sistem.');
      err.code = 'LAST_ADMIN';
      throw err;
    }
  }
  user.role = nextRole;
  await writeJSON(KEY, users);
  return publicView(user);
}

/** Hapus user. Menolak kalau targetnya admin terakhir di sistem. */
async function deleteUser(id) {
  const users = await listUsers();
  const user = users.find((u) => u.id === id);
  if (!user) return false;
  if (user.role === 'admin') {
    const adminCount = users.filter((u) => u.role === 'admin').length;
    if (adminCount <= 1) {
      const err = new Error('Tidak bisa menghapus admin terakhir di sistem.');
      err.code = 'LAST_ADMIN';
      throw err;
    }
  }
  const next = users.filter((u) => u.id !== id);
  await writeJSON(KEY, next);
  return true;
}

module.exports = {
  listUsers,
  listUsersPublic,
  findUserByEmail,
  findUserById,
  addUser,
  updateUserPassword,
  updateUserAvatar,
  updateUserRole,
  deleteUser,
  hashPassword,
  verifyPassword,
};
