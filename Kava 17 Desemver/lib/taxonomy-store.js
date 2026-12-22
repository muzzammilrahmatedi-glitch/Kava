// lib/taxonomy-store.js
// Daftar MASTER Kategori & Cluster untuk Training Programs (CRUD penuh dari
// popup "Kelola Kategori/Cluster"). Form program hanya boleh memilih dari
// daftar ini (dropdown) -- tidak bisa mengetik kategori/cluster baru.
//
// Disimpan di Collection NocoBase `training_taxonomy` dengan field:
//   - type (Single line text)  : "category" atau "cluster"
//   - name (Single line text)  : nama (kategori = huruf kecil, cluster = HURUF BESAR)
// Collection ini HARUS dibuat manual di NocoBase (lihat README). Kalau belum
// ada, daftar tetap dibaca dari data program yang sudah ada (read-only) dan
// operasi tambah/ubah/hapus akan memberi pesan yang jelas.

const { ncRequest } = require('./nocobase-client');

const RESOURCE = 'training_taxonomy';
const TYPES = ['category', 'cluster'];
// Revisi KCU 19 Nov 2026 ("Programs & Events"): kategori = PROGRAM, cluster = SUB-PROGRAM.
// Nama tampil apa adanya (tidak lagi dipaksa huruf kecil/besar); duplikat dicek tanpa
// membedakan huruf besar/kecil.
const DEFAULTS = {
  category: [
    'Kamadjaja Management Development Program (KMDP)',
    'Knowledge Management',
    'Special Topics',
    'Induction',
  ],
  cluster: [
    'Basic Management Program (BMP)',
    'First Line Management Program',
    'Middle Management Program',
    'Senior Management Program',
    'AI & Digital Skills',
    'Leadership & Culture',
    'Warehousing',
    'Freight Forwarder',
    'Land Transport',
    'CLE',
    'CLM',
  ],
};
// Kalau master belum memuat satupun program baru, 4 program + sub-program di atas didaftarkan sekali.
const NEW_STRUCTURE_MARKER = 'kamadjaja management development program (kmdp)';

function norm(type, name) {
  return String(name == null ? '' : name).trim().replace(/\s+/g, ' ');
}
const same = (a, b) => String(a).toLowerCase() === String(b).toLowerCase();

function isValidType(type) {
  return TYPES.includes(type);
}

/** Baca baris master. configured=false kalau collection belum dibuat. */
async function readMaster() {
  try {
    const json = await ncRequest(RESOURCE, 'list', {
      params: { sort: 'name', pageSize: 1000 },
      cacheTtlMs: 5 * 1000,
    });
    const rows = (json.data || [])
      .filter((r) => isValidType(r.type) && r.name)
      .map((r) => ({ id: r.id, type: r.type, name: norm(r.type, r.name) }));
    return { configured: true, rows };
  } catch (err) {
    return { configured: false, rows: [], error: err.message };
  }
}

function usageFromPrograms(programs) {
  const usage = { category: new Map(), cluster: new Map() };
  (programs || []).forEach((p) => {
    TYPES.forEach((t) => {
      const v = norm(t, p[t]);
      if (v) usage[t].set(v, (usage[t].get(v) || 0) + 1);
    });
  });
  return usage;
}

/**
 * Daftar kategori & cluster beserta jumlah program yang memakainya.
 * Kalau `sync` true (dipanggil admin) dan collection sudah ada, nilai yang
 * sudah dipakai program tapi belum ada di master otomatis didaftarkan
 * (dan default CLE/CLM + 4 kategori awal diisi saat collection masih kosong).
 */
async function getTaxonomy(programs, { sync = false } = {}) {
  let master = await readMaster();
  const usage = usageFromPrograms(programs);

  if (sync && master.configured) {
    const toCreate = [];
    const have = new Set(master.rows.map((r) => `${r.type}:${r.name.toLowerCase()}`));
    const firstRun = master.rows.length === 0 ||
      !master.rows.some((r) => r.type === 'category' && r.name.toLowerCase() === NEW_STRUCTURE_MARKER);
    TYPES.forEach((t) => {
      const wanted = new Set(usage[t].keys());
      if (firstRun) DEFAULTS[t].forEach((d) => wanted.add(norm(t, d)));
      wanted.forEach((name) => {
        if (!have.has(`${t}:${name.toLowerCase()}`)) { have.add(`${t}:${name.toLowerCase()}`); toCreate.push({ type: t, name }); }
      });
    });
    for (const item of toCreate) {
      try {
        await ncRequest(RESOURCE, 'create', { body: item });
      } catch (err) {
        console.error('taxonomy seed gagal:', item, err.message);
      }
    }
    if (toCreate.length) master = await readMaster();
  }

  const out = { configured: master.configured, category: [], cluster: [] };
  TYPES.forEach((t) => {
    const names = new Set(master.rows.filter((r) => r.type === t).map((r) => r.name));
    // Belum ada collection -> tetap tampilkan nilai yang dipakai program
    // (dan default) supaya dropdown form tidak kosong.
    if (!master.configured) {
      usage[t].forEach((_, n) => names.add(n));
      DEFAULTS[t].forEach((d) => names.add(norm(t, d)));
    }
    out[t] = Array.from(names)
      .sort((a, b) => a.localeCompare(b))
      .map((name) => ({ name, count: usage[t].get(name) || 0 }));
  });
  if (!master.configured) out.error = master.error;
  return out;
}

function notConfiguredError() {
  return new Error(
    'Collection "training_taxonomy" belum dibuat di NocoBase (field: type, name — Single line text). Buat dulu, lalu coba lagi.'
  );
}

async function createItem(type, rawName) {
  const name = norm(type, rawName);
  const master = await readMaster();
  if (!master.configured) throw notConfiguredError();
  if (master.rows.some((r) => r.type === type && same(r.name, name))) {
    const e = new Error(`${type === 'category' ? 'Program' : 'Sub-program'} "${name}" already exists.`);
    e.status = 409;
    throw e;
  }
  await ncRequest(RESOURCE, 'create', { body: { type, name } });
  return name;
}

async function renameItem(type, rawOld, rawNew) {
  const oldName = norm(type, rawOld);
  const newName = norm(type, rawNew);
  const master = await readMaster();
  if (!master.configured) throw notConfiguredError();
  if (master.rows.some((r) => r.type === type && same(r.name, newName) && !same(newName, oldName))) {
    const e = new Error(`${type === 'category' ? 'Program' : 'Sub-program'} "${newName}" already exists. Use another name.`);
    e.status = 409;
    throw e;
  }
  const row = master.rows.find((r) => r.type === type && r.name === oldName);
  if (row) {
    await ncRequest(RESOURCE, 'update', { params: { filterByTk: row.id }, body: { name: newName } });
  } else {
    await ncRequest(RESOURCE, 'create', { body: { type, name: newName } });
  }
  return { oldName, newName };
}

async function deleteItem(type, rawName) {
  const name = norm(type, rawName);
  const master = await readMaster();
  if (!master.configured) throw notConfiguredError();
  const row = master.rows.find((r) => r.type === type && r.name === name);
  if (row) await ncRequest(RESOURCE, 'destroy', { params: { filterByTk: row.id } });
  return name;
}

/** Nilai yang boleh dipakai program: master + yang sudah dipakai program lain
 * (+ default kalau collection belum ada). */
async function allowedValues(programs) {
  const t = await getTaxonomy(programs, { sync: false });
  return {
    category: new Set(t.category.map((i) => i.name)),
    cluster: new Set(t.cluster.map((i) => i.name)),
  };
}

module.exports = { getTaxonomy, createItem, renameItem, deleteItem, allowedValues, norm, isValidType };
