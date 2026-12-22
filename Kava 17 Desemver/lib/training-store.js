// lib/training-store.js
// Data Training Programs yang bisa ditambah/diubah/dihapus admin langsung
// dari web (halaman Training Programs), tanpa perlu redeploy.
//
// Disimpan sebagai Collection NocoBase ("training_programs") -- lihat
// lib/nocobase-client.js untuk cara panggilannya.
//
// Kalau collection-nya masih kosong (belum ada admin yang nambah/ubah
// lewat halaman Training Programs), fallback-nya adalah data statis di
// data/training-programs.js -- jadi halaman tetap terisi dari awal,
// persis seperti waktu masih pakai Vercel Blob.

const { ncRequest } = require('./nocobase-client');
const SEED = require('../data/training-programs');

const RESOURCE = 'training_programs';

function mapRow(row) {
  return {
    id: row.id,
    name: row.name,
    category: row.category,
    // Cluster program (mis. CLE, CLM) -- butuh field `cluster` (Single line text)
    // di collection training_programs NocoBase. Kosong kalau field belum ada.
    cluster: row.cluster || '',
    objective: row.objective,
    benefits: row.benefits || [],
    targetAudience: row.targetAudience,
    curriculum: row.curriculum || [],
    duration: row.duration,
    method: row.method || [],
    schedule: row.schedule || [],
    materialsUrl: row.materialsUrl || null,
  };
}

async function listPrograms() {
  const json = await ncRequest(RESOURCE, 'list', {
    params: { sort: '-createdAt', pageSize: 1000 },
    cacheTtlMs: 30 * 1000,
  });
  const list = (json.data || []).map(mapRow);
  return list.length ? list : SEED;
}

async function addProgram(data) {
  const json = await ncRequest(RESOURCE, 'create', {
    body: {
      name: data.name,
      category: data.category,
      cluster: data.cluster || '',
      objective: data.objective,
      benefits: data.benefits || [],
      targetAudience: data.targetAudience,
      curriculum: data.curriculum || [],
      duration: data.duration,
      method: data.method || [],
      schedule: data.schedule || [],
      materialsUrl: data.materialsUrl || null,
    },
  });
  return mapRow(json.data);
}

async function updateProgram(id, data) {
  const body = {};
  ['name', 'category', 'cluster', 'objective', 'benefits', 'targetAudience', 'curriculum', 'duration', 'method', 'schedule', 'materialsUrl'].forEach(
    (key) => {
      if (data[key] != null) body[key] = data[key];
    }
  );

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

async function deleteProgram(id) {
  try {
    await ncRequest(RESOURCE, 'destroy', { params: { filterByTk: id } });
    return true;
  } catch (err) {
    return false;
  }
}

module.exports = { listPrograms, addProgram, updateProgram, deleteProgram };
