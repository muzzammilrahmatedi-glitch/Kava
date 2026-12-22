const { requireAdmin } = require('../lib/auth');
const { listConversations, setCategory, CATEGORY_KEYWORDS, purgeOlderThan } = require('../lib/conversation-log');
const llm = require('../lib/llm-client');

// Daftar kategori yang boleh dipilih AI -- sama dengan kategori berbasis
// kata kunci di lib/conversation-log.js supaya Analytics tetap konsisten.
const ALLOWED = [...CATEGORY_KEYWORDS.map((c) => c.label), 'Other'];

module.exports = async (req, res) => {
  try {
    await handle(req, res);
  } catch (err) {
    console.error('api/conversations error:', err);
    if (!res.headersSent) res.status(500).json({ error: 'Terjadi kesalahan di server: ' + err.message });
  }
};

async function handle(req, res) {
  // Conversation log khusus admin.
  const session = requireAdmin(req, res);
  if (!session) return;

  if (req.method === 'GET') {
    try {
      const url = new URL(req.url, 'http://localhost');
      const limitParam = parseInt(url.searchParams.get('limit'), 10);
      const limit = Number.isFinite(limitParam) ? Math.min(Math.max(limitParam, 1), 500) : 100;
      const conversations = await listConversations({ limit });
      res.status(200).json({ conversations });
    } catch (err) {
      res.status(500).json({ error: 'Gagal mengambil log percakapan: ' + err.message });
    }
    return;
  }

  // POST { action: 'categorize', items: [{id, question}, ...] } -- minta AI
  // mengelompokkan pertanyaan ke kategori & menyimpannya. Digabung ke file
  // ini (bukan endpoint baru) supaya jumlah Serverless Function tetap 12.
  if (req.method === 'POST') {
    let body = req.body;
    if (!body || typeof body === 'string') {
      try { body = JSON.parse(body || '{}'); } catch { body = {}; }
    }
    if (body.action === 'purge') {
      // Retensi: admin menghapus riwayat lebih lama dari N hari.
      try {
        const result = await purgeOlderThan(body.days);
        res.status(200).json({ success: true, ...result });
      } catch (err) {
        res.status(400).json({ error: err.message });
      }
      return;
    }
    if (body.action !== 'categorize') {
      res.status(400).json({ error: 'Action tidak dikenal.' });
      return;
    }
    const items = (Array.isArray(body.items) ? body.items : []).filter((i) => i && i.id != null && i.question).slice(0, 15);
    if (!items.length) {
      res.status(400).json({ error: 'Tidak ada pertanyaan untuk dikategorikan.' });
      return;
    }
    if (!llm.hasKeys()) {
      res.status(500).json({ error: llm.missingKeysMessage() });
      return;
    }

    const prompt =
      'Kelompokkan setiap pertanyaan karyawan berikut ke SATU kategori dari daftar: ' + ALLOWED.join(', ') + '.\n' +
      'Balas HANYA JSON array: [{"id": <id>, "category": "<kategori>"}] tanpa teks lain.\n\n' +
      items.map((i) => `id=${i.id}: ${String(i.question).slice(0, 300)}`).join('\n');
    const result = await llm.generate({
      systemPrompt: 'Kamu adalah pengklasifikasi pertanyaan. Patuhi format keluaran persis.',
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: { responseMimeType: 'application/json' },
      budgetMs: 40000,
    });
    if (!result.ok) {
      res.status(result.status === 429 ? 429 : 502).json({ error: llm.friendlyError(result) });
      return;
    }
    let parsed = [];
    try {
      parsed = JSON.parse(llm.extractReply(result.data).replace(/```json|```/g, '').trim());
    } catch {
      res.status(502).json({ error: 'AI mengembalikan format yang tidak bisa dibaca. Coba lagi.' });
      return;
    }
    const validIds = new Set(items.map((i) => String(i.id)));
    const categories = {};
    for (const row of Array.isArray(parsed) ? parsed : []) {
      if (!row || !validIds.has(String(row.id))) continue;
      const cat = ALLOWED.find((a) => a.toLowerCase() === String(row.category || '').toLowerCase());
      if (!cat) continue;
      categories[row.id] = cat;
    }
    await Promise.all(Object.entries(categories).map(([id, cat]) => setCategory(id, cat)));
    res.status(200).json({ categories });
    return;
  }

  res.status(405).json({ error: 'Method not allowed' });
}
