const { getSessionFromRequest, requireAdmin } = require('../lib/auth');
const { listPrograms, addProgram, updateProgram, deleteProgram } = require('../lib/training-store');
const taxonomy = require('../lib/taxonomy-store');

// Pesan error ke user dari error store (status 409 = bentrok/duplikat).
function failTax(res, err, fallback) {
  res.status(err && err.status ? err.status : 500).json({ error: (err && err.message) || fallback });
}

/** Kategori/cluster program HANYA boleh dari daftar master (dropdown di form).
 * Mengembalikan pesan error, atau null kalau valid. */
async function validateTaxonomy(data) {
  const needCat = data.category != null && String(data.category).trim() !== '';
  const needCl = data.cluster != null && String(data.cluster).trim() !== '';
  if (!needCat && !needCl) return null;
  const programs = await listPrograms();
  const allowed = await taxonomy.allowedValues(programs);
  if (needCat && !allowed.category.has(taxonomy.norm('category', data.category))) {
    return `Program "${data.category}" is not in the list. Add it first with the Manage Programs / Sub-programs button.`;
  }
  if (needCl && !allowed.cluster.has(taxonomy.norm('cluster', data.cluster))) {
    return `Sub-program "${data.cluster}" is not in the list. Tambahkan dulu lewat tombol Kelola Kategori/Cluster.`;
  }
  return null;
}

module.exports = async (req, res) => {
  if (req.method === 'GET') {
    // Melihat daftar training boleh untuk semua user yang sudah login.
    const session = getSessionFromRequest(req);
    if (!session) {
      res.status(401).json({ error: 'Belum login. Silakan login ulang.' });
      return;
    }
    try {
      const programs = await listPrograms();
      if (req.query && req.query.taxonomy) {
        // sync hanya untuk admin (mendaftarkan nilai lama & default ke master)
        const isAdmin = session.role === 'admin';
        const tax = await taxonomy.getTaxonomy(programs, { sync: isAdmin });
        res.status(200).json(tax);
        return;
      }
      res.status(200).json({ programs });
    } catch (err) {
      res.status(500).json({ error: 'Gagal mengambil data training: ' + err.message });
    }
    return;
  }

  // Tambah/ubah/hapus training khusus admin.
  const session = requireAdmin(req, res);
  if (!session) return;

  let body = req.body;
  if (!body || typeof body === 'string') {
    try {
      body = JSON.parse(body || '{}');
    } catch {
      body = {};
    }
  }

  // ===== CRUD Kategori & Cluster (?taxonomy=1) =====
  if (req.query && req.query.taxonomy) {
    const type = body.type;
    if (!taxonomy.isValidType(type)) {
      res.status(400).json({ error: 'type harus "category" atau "cluster".' });
      return;
    }
    const label = type === 'category' ? 'Kategori' : 'Cluster';
    try {
      if (req.method === 'POST') {
        const name = taxonomy.norm(type, body.name);
        if (!name) { res.status(400).json({ error: `Nama ${label.toLowerCase()} wajib diisi.` }); return; }
        await taxonomy.createItem(type, name);
        res.status(200).json({ success: true, name });
        return;
      }
      if (req.method === 'PUT') {
        const oldName = taxonomy.norm(type, body.name);
        const newName = taxonomy.norm(type, body.newName);
        if (!oldName || !newName) { res.status(400).json({ error: 'Nama lama dan nama baru wajib diisi.' }); return; }
        if (oldName === newName) { res.status(200).json({ success: true, updated: 0 }); return; }
        await taxonomy.renameItem(type, oldName, newName);
        // Terapkan ke program yang memakai nama lama (hanya yang memakai nama ini).
        const programs = await listPrograms();
        const targets = programs.filter((p) => taxonomy.norm(type, p[type]) === oldName);
        for (const p of targets) await updateProgram(p.id, { [type]: newName });
        res.status(200).json({ success: true, updated: targets.length });
        return;
      }
      if (req.method === 'DELETE') {
        const name = taxonomy.norm(type, body.name);
        const moveTo = body.moveTo ? taxonomy.norm(type, body.moveTo) : '';
        const programs = await listPrograms();
        const targets = programs.filter((p) => taxonomy.norm(type, p[type]) === name);
        if (targets.length) {
          if (type === 'category' && !moveTo) {
            res.status(409).json({ error: `${targets.length} program masih memakai kategori ini. Pilih kategori pengganti dulu.`, inUse: targets.length });
            return;
          }
          if (moveTo) {
            const allowed = await taxonomy.allowedValues(programs);
            if (moveTo === name || !allowed[type].has(moveTo)) {
              res.status(400).json({ error: `${label} pengganti tidak valid.` });
              return;
            }
          }
          for (const p of targets) await updateProgram(p.id, { [type]: moveTo });
        }
        await taxonomy.deleteItem(type, name);
        res.status(200).json({ success: true, updated: targets.length });
        return;
      }
    } catch (err) {
      failTax(res, err, 'Gagal memproses ' + label.toLowerCase() + '.');
      return;
    }
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  if (req.method === 'POST') {
    const { name, category } = body;
    if (!name || !category) {
      res.status(400).json({ error: 'Nama dan kategori program wajib diisi.' });
      return;
    }
    try {
      const taxErr = await validateTaxonomy(body);
      if (taxErr) { res.status(400).json({ error: taxErr }); return; }
      const program = await addProgram(body);
      res.status(200).json({ success: true, program });
    } catch (err) {
      res.status(500).json({ error: 'Gagal menyimpan program: ' + err.message });
    }
    return;
  }

  if (req.method === 'PUT') {
    const { id, ...rest } = body;
    if (!id) {
      res.status(400).json({ error: 'id wajib diisi.' });
      return;
    }
    try {
      const taxErr = await validateTaxonomy(rest);
      if (taxErr) { res.status(400).json({ error: taxErr }); return; }
      const program = await updateProgram(id, rest);
      if (!program) {
        res.status(404).json({ error: 'Program tidak ditemukan.' });
        return;
      }
      res.status(200).json({ success: true, program });
    } catch (err) {
      res.status(500).json({ error: 'Gagal memperbarui program: ' + err.message });
    }
    return;
  }

  if (req.method === 'DELETE') {
    const { id } = body;
    if (!id) {
      res.status(400).json({ error: 'id wajib diisi.' });
      return;
    }
    try {
      const ok = await deleteProgram(id);
      if (!ok) {
        res.status(404).json({ error: 'Program tidak ditemukan.' });
        return;
      }
      res.status(200).json({ success: true });
    } catch (err) {
      res.status(500).json({ error: 'Gagal menghapus program: ' + err.message });
    }
    return;
  }

  res.status(405).json({ error: 'Method not allowed' });
};
