const { getSessionFromRequest, requireAdmin } = require('../lib/auth');
const { listCategories, addItem, updateItem, deleteItem, addItems, deleteItems } = require('../lib/faq-store');

const MAX_BULK = 500;

module.exports = async (req, res) => {
  if (req.method === 'GET') {
    // Melihat FAQ boleh untuk semua user yang sudah login.
    const session = getSessionFromRequest(req);
    if (!session) {
      res.status(401).json({ error: 'Belum login. Silakan login ulang.' });
      return;
    }
    try {
      const categories = await listCategories();
      res.status(200).json({ categories });
    } catch (err) {
      res.status(500).json({ error: 'Gagal mengambil data FAQ: ' + err.message });
    }
    return;
  }

  // Tambah/ubah/hapus pertanyaan FAQ khusus admin.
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

  if (req.method === 'POST' && Array.isArray(body.items)) {
    // Bulk import (dari upload Excel di halaman FAQ).
    const clean = body.items
      .map((r) => ({
        category: String((r && r.category) || '').trim(),
        icon: String((r && r.icon) || '').trim(),
        question: String((r && r.question) || '').trim(),
        answer: String((r && r.answer) || '').trim(),
      }))
      .filter((r) => r.category && r.question && r.answer);
    if (!clean.length) {
      res.status(400).json({ error: 'No valid rows found. Each row needs a category, question and answer.' });
      return;
    }
    if (clean.length > MAX_BULK) {
      res.status(400).json({ error: `Too many rows (max ${MAX_BULK} per upload).` });
      return;
    }
    try {
      const result = await addItems(clean);
      res.status(200).json({ success: true, ...result, skipped: body.items.length - clean.length });
    } catch (err) {
      res.status(500).json({ error: 'Bulk import failed: ' + err.message });
    }
    return;
  }

  if (req.method === 'POST') {
    const { category, icon, question, answer } = body;
    if (!category || !question || !answer) {
      res.status(400).json({ error: 'Kategori, pertanyaan, dan jawaban wajib diisi.' });
      return;
    }
    try {
      const item = await addItem({
        category: category.trim(),
        icon: (icon || '').trim(),
        question: question.trim(),
        answer: answer.trim(),
      });
      res.status(200).json({ success: true, item });
    } catch (err) {
      res.status(500).json({ error: 'Gagal menyimpan pertanyaan: ' + err.message });
    }
    return;
  }

  if (req.method === 'PUT') {
    const { id, category, icon, question, answer } = body;
    if (!id) {
      res.status(400).json({ error: 'id wajib diisi.' });
      return;
    }
    try {
      const item = await updateItem(id, {
        category: category != null ? category.trim() : undefined,
        icon: icon != null ? icon.trim() : undefined,
        question: question != null ? question.trim() : undefined,
        answer: answer != null ? answer.trim() : undefined,
      });
      if (!item) {
        res.status(404).json({ error: 'Pertanyaan tidak ditemukan.' });
        return;
      }
      res.status(200).json({ success: true, item });
    } catch (err) {
      res.status(500).json({ error: 'Gagal memperbarui pertanyaan: ' + err.message });
    }
    return;
  }

  if (req.method === 'DELETE' && Array.isArray(body.ids)) {
    // Bulk delete (checkbox di halaman FAQ).
    const ids = body.ids.filter((x) => x != null && x !== '').slice(0, MAX_BULK);
    if (!ids.length) {
      res.status(400).json({ error: 'No items selected.' });
      return;
    }
    try {
      const result = await deleteItems(ids);
      res.status(200).json({ success: true, ...result });
    } catch (err) {
      res.status(500).json({ error: 'Bulk delete failed: ' + err.message });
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
      const ok = await deleteItem(id);
      if (!ok) {
        res.status(404).json({ error: 'Pertanyaan tidak ditemukan.' });
        return;
      }
      res.status(200).json({ success: true });
    } catch (err) {
      res.status(500).json({ error: 'Gagal menghapus pertanyaan: ' + err.message });
    }
    return;
  }

  res.status(405).json({ error: 'Method not allowed' });
};
