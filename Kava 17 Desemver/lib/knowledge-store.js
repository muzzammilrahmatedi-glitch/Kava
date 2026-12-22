// lib/knowledge-store.js
// Entri Tanya-Jawab yang bisa ditambah/diedit admin langsung dari web
// (dipakai chat.js sebagai konteks tambahan supaya AI langsung memakai
// jawaban terbaru / koreksi admin untuk pertanyaan berikutnya, lihat
// api/unanswered.js).
//
// Disimpan sebagai Collection NocoBase ("knowledge_qa"), bukan lagi di
// Vercel Blob -- lihat lib/nocobase-client.js untuk cara panggilannya.

const { ncRequest } = require('./nocobase-client');

const RESOURCE = 'knowledge_qa';

function mapRow(row) {
  if (!row) return null;
  return {
    id: row.id,
    question: row.question,
    answer: row.answer,
    updatedBy: row.updatedByemail || null,
    source: row.source || 'manual',
    updatedAt: row.updatedAt,
  };
}

async function listEntries() {
  const json = await ncRequest(RESOURCE, 'list', {
    params: { sort: '-createdAt', pageSize: 1000 },
    cacheTtlMs: 30 * 1000, // koreksi admin harus cepat terbaca AI (lihat catatan di document-store.js)
  });
  return (json.data || []).map(mapRow);
}

async function addEntry({ question, answer, updatedBy, source = 'manual' }) {
  const json = await ncRequest(RESOURCE, 'create', {
    body: {
      question,
      answer,
      updatedByemail: updatedBy || null,
      source, // 'manual' (ditambah langsung) atau 'correction' (dari Unanswered Questions)
    },
  });
  return mapRow(json.data);
}

async function updateEntry(id, { question, answer, updatedBy }) {
  const body = {};
  if (question != null) body.question = question;
  if (answer != null) body.answer = answer;
  if (updatedBy != null) body.updatedByemail = updatedBy;

  try {
    const json = await ncRequest(RESOURCE, 'update', {
      params: { filterByTk: id },
      body,
    });
    const row = Array.isArray(json.data) ? json.data[0] : json.data;
    return mapRow(row);
  } catch (err) {
    return null;
  }
}

async function deleteEntry(id) {
  try {
    await ncRequest(RESOURCE, 'destroy', { params: { filterByTk: id } });
    return true;
  } catch (err) {
    return false;
  }
}

/** Dipakai chat.js untuk menyisipkan entri ini ke system prompt. */
function buildContextText(entries) {
  if (!entries || !entries.length) return '';
  const lines = ['\n-- Update & Koreksi dari Admin (prioritaskan ini kalau relevan dengan pertanyaan) --'];
  entries.forEach((e) => lines.push(`- Q: ${e.question}\n  A: ${e.answer}`));
  return lines.join('\n');
}

module.exports = { listEntries, addEntry, updateEntry, deleteEntry, buildContextText };
