// api/users.js
// Endpoint khusus admin untuk halaman Administrations: lihat daftar user,
// buat user baru, ubah password user manapun, ubah role (jadikan/batalkan
// admin), dan hapus user. Semua method di bawah wajib login sebagai admin.
//
// Body request (JSON):
//   POST   { action: 'create', name, email, password, role }
//   POST   { action: 'setPassword', id, password }
//   POST   { action: 'setRole', id, role }
//   DELETE { id }
// GET tidak butuh body — mengembalikan { users: [...] } (tanpa passwordHash).

const { requireAdmin, getSessionFromRequest } = require('../lib/auth');
const {
  listUsersPublic,
  addUser,
  updateUserPassword,
  updateUserRole,
  deleteUser,
} = require('../lib/user-store');

module.exports = async (req, res) => {
  const session = requireAdmin(req, res);
  if (!session) return;

  if (req.method === 'GET') {
    try {
      const users = await listUsersPublic();
      res.status(200).json({ users });
    } catch (err) {
      res.status(500).json({ error: 'Gagal mengambil daftar user: ' + err.message });
    }
    return;
  }

  let body = req.body;
  if (!body || typeof body === 'string') {
    try {
      body = JSON.parse(body || '{}');
    } catch {
      body = {};
    }
  }

  if (req.method === 'POST') {
    const action = body.action;

    if (action === 'create') {
      const { name, email, password, role } = body;
      try {
        const user = await addUser({ name, email, password, role });
        res.status(200).json({ success: true, user });
      } catch (err) {
        const status = err.code === 'VALIDATION' || err.code === 'DUPLICATE_EMAIL' ? 400 : 500;
        res.status(status).json({ error: err.message });
      }
      return;
    }

    if (action === 'setPassword') {
      const { id, password } = body;
      if (!id) {
        res.status(400).json({ error: 'id wajib diisi.' });
        return;
      }
      try {
        const user = await updateUserPassword(id, password);
        if (!user) {
          res.status(404).json({ error: 'User tidak ditemukan.' });
          return;
        }
        res.status(200).json({ success: true, user });
      } catch (err) {
        const status = err.code === 'VALIDATION' ? 400 : 500;
        res.status(status).json({ error: err.message });
      }
      return;
    }

    if (action === 'setRole') {
      const { id, role } = body;
      if (!id || (role !== 'admin' && role !== 'demo')) {
        res.status(400).json({ error: 'id dan role (admin/demo) wajib diisi.' });
        return;
      }
      // Cegah admin menurunkan role dirinya sendiri (supaya tidak bingung
      // mid-session — sesi lama tetap admin sampai logout ulang, tapi lebih
      // aman kalau tidak diizinkan sama sekali dari halaman ini).
      if (role !== 'admin') {
        try {
          const users = await listUsersPublic();
          const target = users.find((u) => u.id === id);
          if (target && target.email === session.email) {
            res.status(400).json({ error: 'Tidak bisa menurunkan role akun yang sedang Anda gunakan.' });
            return;
          }
        } catch {
          // Kalau gagal mengambil daftar user di sini, lanjutkan saja —
          // updateUserRole di bawah tetap punya guard admin-terakhir.
        }
      }
      try {
        const user = await updateUserRole(id, role);
        if (!user) {
          res.status(404).json({ error: 'User tidak ditemukan.' });
          return;
        }
        res.status(200).json({ success: true, user });
      } catch (err) {
        const status = err.code === 'LAST_ADMIN' ? 400 : 500;
        res.status(status).json({ error: err.message });
      }
      return;
    }

    res.status(400).json({ error: 'action tidak dikenali.' });
    return;
  }

  if (req.method === 'DELETE') {
    const { id } = body;
    if (!id) {
      res.status(400).json({ error: 'id wajib diisi.' });
      return;
    }
    try {
      const users = await listUsersPublic();
      const target = users.find((u) => u.id === id);
      if (target && target.email === session.email) {
        res.status(400).json({ error: 'Tidak bisa menghapus akun yang sedang Anda gunakan.' });
        return;
      }
      const ok = await deleteUser(id);
      if (!ok) {
        res.status(404).json({ error: 'User tidak ditemukan.' });
        return;
      }
      res.status(200).json({ success: true });
    } catch (err) {
      const status = err.code === 'LAST_ADMIN' ? 400 : 500;
      res.status(status).json({ error: err.message });
    }
    return;
  }

  res.status(405).json({ error: 'Method not allowed' });
};
