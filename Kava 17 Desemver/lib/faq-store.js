// lib/faq-store.js
// Data FAQ yang bisa ditambah/diubah/dihapus admin langsung dari web
// (halaman FAQ), tanpa perlu redeploy.
//
// Disimpan sebagai Collection NocoBase ("faq_items") -- lihat
// lib/nocobase-client.js untuk cara panggilannya.
//
// Kalau collection-nya masih kosong (belum ada admin yang nambah/ubah
// lewat halaman FAQ), fallback-nya adalah data statis di
// data/faq-content.js (di-flatten otomatis) -- jadi halaman tetap terisi
// dari awal, persis seperti waktu masih pakai Vercel Blob.

const { ncRequest } = require('./nocobase-client');
const SEED_CATEGORIES = require('../data/faq-content');

const RESOURCE = 'faq_items';

function flattenSeed() {
  const items = [];
  SEED_CATEGORIES.forEach((cat) => {
    (cat.items || []).forEach((item) => {
      items.push({
        id: null, // seed belum tersimpan di NocoBase, jadi belum ada id asli
        category: cat.category,
        icon: cat.icon || 'circle-help',
        question: item.question,
        answer: item.answer,
      });
    });
  });
  return items;
}

function mapRow(row) {
  return {
    id: row.id,
    category: row.category,
    icon: row.icon || 'circle-help',
    question: row.question,
    answer: row.answer,
  };
}

async function listItems() {
  const json = await ncRequest(RESOURCE, 'list', {
    params: { sort: 'id', pageSize: 1000 },
  });
  const items = (json.data || []).map(mapRow);
  return items.length ? items : flattenSeed();
}

/** Kelompokkan item flat jadi bentuk categories[] seperti data statis lama,
 * supaya halaman FAQ (dan konsumen lain) tidak perlu berubah caranya
 * menampilkan data. */
async function listCategories() {
  const items = await listItems();
  const order = [];
  const map = {};
  items.forEach((item) => {
    if (!map[item.category]) {
      map[item.category] = { category: item.category, icon: item.icon || 'circle-help', items: [] };
      order.push(item.category);
    }
    map[item.category].items.push({ id: item.id, question: item.question, answer: item.answer });
  });
  return order.map((cat) => map[cat]);
}

async function addItem({ category, icon, question, answer }) {
  const json = await ncRequest(RESOURCE, 'create', {
    body: { category, icon: icon || 'circle-help', question, answer },
  });
  return mapRow(json.data);
}

async function updateItem(id, { category, icon, question, answer }) {
  const body = {};
  if (category != null) body.category = category;
  if (icon != null) body.icon = icon;
  if (question != null) body.question = question;
  if (answer != null) body.answer = answer;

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

async function deleteItem(id) {
  try {
    await ncRequest(RESOURCE, 'destroy', { params: { filterByTk: id } });
    return true;
  } catch (err) {
    return false;
  }
}

/** Jalankan tugas per batch kecil supaya NocoBase tidak kebanjiran request. */
async function inChunks(list, size, fn) {
  const out = [];
  for (let i = 0; i < list.length; i += size) {
    const part = await Promise.all(list.slice(i, i + size).map(fn));
    out.push(...part);
  }
  return out;
}

/** Tambah banyak item sekaligus (dipakai upload Excel). */
async function addItems(items) {
  const results = await inChunks(items, 10, async (it) => {
    try {
      await addItem(it);
      return true;
    } catch (err) {
      return false;
    }
  });
  const created = results.filter(Boolean).length;
  return { created, failed: results.length - created };
}

/** Hapus banyak item sekaligus (dipakai checkbox bulk delete). */
async function deleteItems(ids) {
  const results = await inChunks(ids, 10, (id) => deleteItem(id));
  const deleted = results.filter(Boolean).length;
  return { deleted, failed: results.length - deleted };
}

module.exports = { listItems, listCategories, addItem, updateItem, deleteItem, addItems, deleteItems };
