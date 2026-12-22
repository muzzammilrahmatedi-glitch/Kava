// lib/escalation-store.js
// Mencatat setiap kali user benar-benar mengonfirmasi eskalasi ke
// admin/CS lewat popup "Escalation" di Chat (bukan cuma membuka modalnya).
// Dipakai Dashboard/Analytics untuk menghitung escalation rate & alasan
// eskalasi dari data asli, bukan angka contoh.
//
// Disimpan sebagai Collection NocoBase ("escalations") -- lihat
// lib/nocobase-client.js untuk cara panggilannya. Beda dengan versi Blob
// lama, di sini TIDAK ada batas jumlah baris (dulu dipotong ke 300 baris
// terakhir karena keterbatasan JSON blob) -- database NocoBase bisa nyimpen
// semua riwayat tanpa batas, jadi histori lama tidak lagi terhapus otomatis.

const { ncRequest } = require('./nocobase-client');

const RESOURCE = 'escalations';

const REASONS = [
  'Low AI confidence',
  'Policy exception',
  'Angry / urgent tone',
  'Missing document',
  'Out of scope',
];

function mapRow(row) {
  return {
    id: row.id,
    timestamp: row.createdAt,
    userEmail: row.userEmail || null,
    userName: row.userName || null,
    question: row.question || null,
    reason: row.reason,
  };
}

async function addEscalation({ userEmail, userName, question, reason }) {
  const json = await ncRequest(RESOURCE, 'create', {
    body: {
      userEmail: userEmail || null,
      userName: userName || null,
      question: question || null,
      reason: REASONS.includes(reason) ? reason : 'Out of scope',
    },
  });
  return mapRow(json.data);
}

async function listEscalations() {
  const json = await ncRequest(RESOURCE, 'list', {
    params: { sort: '-createdAt', pageSize: 10000 },
  });
  return (json.data || []).map(mapRow);
}

module.exports = { addEscalation, listEscalations, REASONS };
