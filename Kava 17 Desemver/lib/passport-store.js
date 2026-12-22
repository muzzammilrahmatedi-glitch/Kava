// lib/passport-store.js
// Data header "My Learning Passport" (Programs & Events) dari master Employee
// di NocoBase (data source MDM). Dicocokkan lewat email login (SSO) dengan
// CORPORATE_EMAIL (cadangan: PERSONAL_EMAIL).
//
// Hanya 5 field yang dikembalikan ke browser. Field sensitif lain di master
// (PERSONAL_EMAIL, PHONE_NUMBER, GENDER, dst.) sengaja TIDAK diteruskan.
//
// Env var (opsional):
// - NOCOBASE_MDM_DATASOURCE       key data source MDM (opsional; kalau kosong dicari otomatis dari daftar data source)
// - NOCOBASE_EMPLOYEE_COLLECTION  nama collection (default "Employee")

const { ncRequest } = require('./nocobase-client');

const DATA_SOURCE_ENV = (process.env.NOCOBASE_MDM_DATASOURCE || '').trim();
const COLLECTION = (process.env.NOCOBASE_EMPLOYEE_COLLECTION || 'Employee').trim();

let dsCache = { key: null, expiresAt: 0 };

/** Key data source MDM. Kalau env tidak diisi, dicari otomatis lewat daftar data source
 * (cocokkan key / nama tampilan "MDM"). */
async function resolveDataSource() {
  if (DATA_SOURCE_ENV) return DATA_SOURCE_ENV;
  if (dsCache.key && dsCache.expiresAt > Date.now()) return dsCache.key;
  const json = await ncRequest('dataSources', 'list', { params: { pageSize: 100 }, cacheTtlMs: 0 });
  const list = json.data || [];
  const hit =
    list.find((d) => String(d.key || '').toLowerCase() === 'mdm') ||
    list.find((d) => /(^|[^a-z])mdm([^a-z]|$)/i.test(String(d.displayName || d.key || '')));
  // "MDM" di NocoBase Bridge adalah nama menu, bukan data source: kalau tidak ada data source
  // bernama MDM, master Employee ada di data source utama ("main").
  if (!hit) {
    dsCache = { key: 'main', expiresAt: Date.now() + 10 * 60 * 1000 };
    return 'main';
  }
  dsCache = { key: hit.key, expiresAt: Date.now() + 10 * 60 * 1000 };
  return hit.key;
}

function clean(v) {
  return v == null ? '' : String(v).trim();
}

async function getPassport(email) {
  const raw = clean(email);
  const e = raw.toLowerCase();
  if (!e) return { found: false };

  const dataSource = await resolveDataSource();
  const query = async (filter) => {
    const json = await ncRequest(COLLECTION, 'list', {
      params: { filter: JSON.stringify(filter), pageSize: 20 },
      dataSource,
      cacheTtlMs: 5 * 60 * 1000,
    });
    return json.data || [];
  };

  // Operator $eqi tidak didukung di collection ini, jadi pakai $eq (persis), lalu
  // cadangan $includes dan dicocokkan tanpa membedakan huruf besar/kecil di sini.
  const variants = Array.from(new Set([raw, e, e.toUpperCase()]));
  const eqConds = [];
  variants.forEach((v) => {
    eqConds.push({ CORPORATE_EMAIL: { $eq: v } });
    eqConds.push({ PERSONAL_EMAIL: { $eq: v } });
  });
  let rows = await query({ $or: eqConds });
  if (!rows.length) {
    const loose = await query({ $or: [{ CORPORATE_EMAIL: { $includes: e } }, { PERSONAL_EMAIL: { $includes: e } }] });
    rows = loose.filter(
      (r) => clean(r.CORPORATE_EMAIL).toLowerCase() === e || clean(r.PERSONAL_EMAIL).toLowerCase() === e
    );
  }
  if (!rows.length) return { found: false };

  // Kalau ada lebih dari satu baris (mis. data lama + baru), pilih yang tanpa END_DATE.
  const row = rows.find((r) => !r.END_DATE) || rows[0];
  return {
    found: true,
    name: clean(row.EMPLOYEE_NAME),
    jobTitle: clean(row.JOB_TITTLE),
    level: clean(row.EMPLOYEE_LEVEL),
    division: clean(row.DIVISION),
    department: clean(row.DEPARTMENT),
  };
}

module.exports = { getPassport };
