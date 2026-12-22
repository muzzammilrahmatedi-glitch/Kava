// api/interactions.js
// Menggabungkan dua endpoint kecil (feedback rating & escalation logging)
// jadi satu function — supaya total serverless functions tetap di bawah
// batas 12 milik Vercel Hobby plan. Dibedakan lewat field "type" di body.

const { getSessionFromRequest } = require('../lib/auth');
const { rateConversation } = require('../lib/conversation-log');
const { addEscalation, REASONS } = require('../lib/escalation-store');

module.exports = async (req, res) => {
  const session = getSessionFromRequest(req);
  if (!session) {
    res.status(401).json({ error: 'Belum login. Silakan login ulang.' });
    return;
  }

  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' });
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

  const { type } = body;

  if (type === 'escalation') {
    const { question, reason } = body;
    try {
      const entry = await addEscalation({
        userEmail: session.email,
        userName: session.name,
        question: question || null,
        reason,
      });
      res.status(200).json({ success: true, item: entry, reasons: REASONS });
    } catch (err) {
      res.status(500).json({ error: 'Gagal mencatat eskalasi: ' + err.message });
    }
    return;
  }

  if (type === 'feedback') {
    const { id, rating } = body;
    if (!id || (rating !== 'up' && rating !== 'down')) {
      res.status(400).json({ error: 'id dan rating ("up"/"down") wajib diisi.' });
      return;
    }
    try {
      const item = await rateConversation(id, rating, session.email);
      if (!item) {
        res.status(404).json({ error: 'Percakapan tidak ditemukan.' });
        return;
      }
      res.status(200).json({ success: true });
    } catch (err) {
      res.status(500).json({ error: 'Gagal menyimpan rating: ' + err.message });
    }
    return;
  }

  res.status(400).json({ error: 'type wajib "feedback" atau "escalation".' });
};
