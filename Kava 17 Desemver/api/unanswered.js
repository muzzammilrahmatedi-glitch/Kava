const { requireAdmin } = require('../lib/auth');
const { listUnanswered, correctAnswer, dismissUnanswered } = require('../lib/conversation-log');
const { addEntry } = require('../lib/knowledge-store');

module.exports = async (req, res) => {
  // Unanswered questions & perbaikan jawaban AI khusus admin.
  const session = requireAdmin(req, res);
  if (!session) return;

  if (req.method === 'GET') {
    try {
      const unanswered = await listUnanswered();
      res.status(200).json({ unanswered });
    } catch (err) {
      res.status(500).json({ error: 'Gagal mengambil daftar pertanyaan belum terjawab: ' + err.message });
    }
    return;
  }

  if (req.method === 'POST') {
    let body = req.body;
    if (!body || typeof body === 'string') {
      try {
        body = JSON.parse(body || '{}');
      } catch {
        body = {};
      }
    }

    const { id, action, correctedAnswer } = body;
    if (!id || !action) {
      res.status(400).json({ error: 'id dan action wajib diisi.' });
      return;
    }

    try {
      if (action === 'dismiss') {
        const item = await dismissUnanswered(id);
        if (!item) {
          res.status(404).json({ error: 'Data tidak ditemukan.' });
          return;
        }
        res.status(200).json({ success: true, item });
        return;
      }

      if (action === 'correct') {
        if (!correctedAnswer || !correctedAnswer.trim()) {
          res.status(400).json({ error: 'Jawaban koreksi wajib diisi.' });
          return;
        }
        const item = await correctAnswer(id, correctedAnswer.trim(), session.email);
        if (!item) {
          res.status(404).json({ error: 'Data tidak ditemukan.' });
          return;
        }
        // Simpan juga sebagai entri knowledge base supaya AI langsung
        // memakai jawaban yang sudah diperbaiki ini untuk pertanyaan serupa
        // berikutnya — ini yang mewujudkan "memperbaiki jawaban AI".
        await addEntry({
          question: item.question,
          answer: correctedAnswer.trim(),
          updatedBy: session.email,
          source: 'correction',
        });
        res.status(200).json({ success: true, item });
        return;
      }

      res.status(400).json({ error: 'action tidak dikenal (gunakan "correct" atau "dismiss").' });
    } catch (err) {
      res.status(500).json({ error: 'Gagal memproses: ' + err.message });
    }
    return;
  }

  res.status(405).json({ error: 'Method not allowed' });
};
