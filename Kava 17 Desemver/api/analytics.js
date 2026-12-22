// api/analytics.js
// Satu endpoint untuk dua menu (supaya jumlah Serverless Function tetap 12):
//   - Dashboard  : FAQ & Knowledge Insight (Voice of Customer)  -> field "dashboard"
//   - Analytics  : AI Performance                               -> field "analytics"
// Perhitungannya ada di lib/insights.js. Filter periode: 7 / 30 / 90 / all (default 30).

const { requireAdmin } = require('../lib/auth');
const { listConversations } = require('../lib/conversation-log');
const { listEscalations } = require('../lib/escalation-store');
const { buildInsights } = require('../lib/insights');

module.exports = async (req, res) => {
  // Dashboard & Analytics khusus admin.
  const session = requireAdmin(req, res);
  if (!session) return;

  if (req.method !== 'GET') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  try {
    const url = new URL(req.url, 'http://localhost');
    const rangeRaw = url.searchParams.get('range');
    const rangeParam = parseInt(rangeRaw, 10);
    const range = rangeRaw === 'all' ? 'all' : [7, 30, 90].includes(rangeParam) ? rangeParam : 30;

    // Seluruh riwayat dibaca (bukan hanya periode terpilih) karena "New FAQ" perlu tahu
    // apakah sebuah pertanyaan pernah muncul SEBELUM periode, dan KPI performa
    // dibandingkan dengan periode sebelumnya.
    const [conversations, escalations] = await Promise.all([
      listConversations({ limit: 20000 }),
      listEscalations(),
    ]);

    // Aktivitas terbaru untuk panel notifikasi (lonceng) di header.
    const activity = [];
    escalations.slice(0, 5).forEach((e) => activity.push({ icon: 'life-buoy', color: 'warning', text: 'Conversation escalated', sub: (e.question || e.reason || '').slice(0, 60), timestamp: e.timestamp }));
    conversations.slice(0, 5).forEach((c) => activity.push({ icon: 'message-square', color: 'success', text: (c.userName || c.userEmail || 'Someone') + ' asked a question', sub: (c.question || '').slice(0, 60), timestamp: c.timestamp }));
    const recentActivity = activity.filter((a) => a.timestamp).sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp)).slice(0, 8);

    res.status(200).json({ ...buildInsights({ conversations, escalations, range }), recentActivity });
  } catch (err) {
    res.status(500).json({ error: 'Failed to calculate insights: ' + err.message });
  }
};
