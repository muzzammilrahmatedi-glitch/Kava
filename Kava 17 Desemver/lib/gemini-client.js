// lib/gemini-client.js
// Satu-satunya tempat KAVA memanggil Gemini API (dipakai api/chat.js dan
// api/conversations.js untuk kategorisasi AI).
//
// KENAPA FILE INI ADA (revisi dari hasil UAT 29 Sep 2026)
// -------------------------------------------------------
// Dua error yang dilaporkan di AI Chat:
//   1. "server AI Gemini sedang sibuk (traffic tinggi di sisi Google)"
//   2. "Unexpected token 'A', "An error o"... is not valid JSON"
//
// Penyebab #2: sebelumnya fetch ke Gemini TIDAK punya timeout. Kalau Gemini
// lambat/overload, retry + pindah-key bisa menumpuk sampai melewati
// `maxDuration` function Vercel (60 dtk, lihat vercel.json). Vercel lalu
// membunuh function-nya dan membalas dengan halaman error TEKS BIASA
// ("An error occurred with your deployment ..."), bukan JSON dari kode kita.
// Browser memanggil res.json() pada teks itu -> "not valid JSON".
//
// Perbaikan di sini:
//   - Setiap request ke Gemini punya timeout sendiri (GEMINI_TIMEOUT_MS).
//   - Ada BUDGET total (GEMINI_TOTAL_BUDGET_MS, default 50 dtk < 60 dtk
//     Vercel), jadi kita selalu sempat membalas JSON yang rapi sebelum
//     Vercel memutus function.
//   - Opsional: model cadangan (GEMINI_FALLBACK_MODEL) dicoba kalau model
//     utama overload (503) / timeout.

const API_KEYS = (process.env.GEMINI_API_KEYS || '')
  .split(',')
  .map((k) => k.trim())
  .filter(Boolean);

const PRIMARY_MODEL = process.env.GEMINI_MODEL || 'gemini-3.5-flash';
// Kosongkan kalau tidak mau pakai model cadangan.
// Default 'gemini-3.5-flash-lite' (gemini-2.5-flash sudah tidak tersedia untuk user baru -> 404); isi 'off' untuk mematikan model cadangan.
const FALLBACK_RAW = (process.env.GEMINI_FALLBACK_MODEL || 'gemini-3.5-flash-lite').trim();
const FALLBACK_MODEL = FALLBACK_RAW.toLowerCase() === 'off' ? '' : FALLBACK_RAW;

// Thinking dibatasi supaya jawaban tidak lama (penyebab timeout 408 di UAT 3 Des 2026).
// Model gemini-3.x memakai thinkingLevel (default 'low'), gemini-2.5 memakai
// thinkingBudget (default 0). Isi 'off' pada env-nya untuk mematikan pembatasan.
const THINKING_LEVEL = (process.env.GEMINI_THINKING_LEVEL || 'low').trim();
const THINKING_BUDGET_RAW = process.env.GEMINI_THINKING_BUDGET;
const THINKING_BUDGET = THINKING_BUDGET_RAW === undefined || THINKING_BUDGET_RAW === '' ? 0 : Number(THINKING_BUDGET_RAW);

const REQUEST_TIMEOUT_MS = Number(process.env.GEMINI_TIMEOUT_MS) || 25000;
const TOTAL_BUDGET_MS = Number(process.env.GEMINI_TOTAL_BUDGET_MS) || 50000;

// Retry khusus 503 (overload sementara di sisi Google) dengan key & model
// yang sama, dengan jeda naik bertahap: 600ms, 1200ms.
const MAX_RETRIES_503 = 2;
const RETRY_DELAY_MS = 600;

function hasKeys() {
  return API_KEYS.length > 0;
}

function keyCount() {
  return API_KEYS.length;
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

/** Satu panggilan HTTP ke Gemini, dengan timeout. Tidak pernah throw. */
async function callOnce({ model, key, body, timeoutMs }) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    if (response.ok) {
      return { ok: true, data: await response.json() };
    }
    return { ok: false, status: response.status, errText: await response.text().catch(() => '') };
  } catch (err) {
    if (err && err.name === 'AbortError') {
      return { ok: false, status: 408, errText: 'Gemini timeout', timedOut: true };
    }
    return { ok: false, status: 0, errText: (err && err.message) || 'Gagal terhubung ke Gemini' };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Panggil Gemini generateContent dengan rotasi key, retry 503, model
 * cadangan, dan budget waktu total.
 *
 * @param {object} opts
 * @param {string} opts.systemPrompt
 * @param {Array}  opts.contents          format Gemini: [{role, parts:[{text}]}]
 * @param {object} [opts.generationConfig]
 * @param {Array}  [opts.tools]
 * @param {number} [opts.budgetMs]        override budget total
 * @returns {Promise<{ok:boolean, data?:object, status?:number, errText?:string,
 *   allQuotaExhausted?:boolean, timedOut?:boolean, usedFallback?:boolean, model?:string}>}
 */
function thinkingConfigFor(model) {
  if (/gemini-3/i.test(model)) {
    return THINKING_LEVEL.toLowerCase() === 'off' ? null : { thinkingLevel: THINKING_LEVEL };
  }
  if (/gemini-2\.5/i.test(model) && Number.isFinite(THINKING_BUDGET) && THINKING_BUDGET >= 0) {
    // gemini-2.5-pro tidak boleh budget 0; abaikan untuk model pro.
    if (/pro/i.test(model)) return null;
    return { thinkingBudget: THINKING_BUDGET };
  }
  return null;
}

function buildBody({ model, contents, systemPrompt, generationConfig, tools, useThinking }) {
  const body = { contents };
  if (systemPrompt) body.systemInstruction = { parts: [{ text: systemPrompt }] };
  const gc = { ...(generationConfig || {}) };
  const tc = useThinking ? thinkingConfigFor(model) : null;
  if (tc && !gc.thinkingConfig) gc.thinkingConfig = tc;
  if (Object.keys(gc).length) body.generationConfig = gc;
  if (tools) body.tools = tools;
  return body;
}

async function generate({ systemPrompt, contents, generationConfig, tools, budgetMs }) {
  const startedAt = Date.now();
  const deadline = startedAt + (budgetMs || TOTAL_BUDGET_MS);
  const promptChars = (systemPrompt || '').length;

  const models = [PRIMARY_MODEL];
  if (FALLBACK_MODEL && FALLBACK_MODEL !== PRIMARY_MODEL) models.push(FALLBACK_MODEL);

  let last = { ok: false, status: 0, errText: 'Tidak ada API key yang dicoba.' };
  let sawNon429 = false;
  let sawTimeout = false;
  let primaryFailure = null;

  for (let m = 0; m < models.length; m += 1) {
    const model = models[m];
    let useThinking = true;
    modelLoop: for (let k = 0; k < API_KEYS.length; k += 1) {
      for (let attempt = 0; attempt <= MAX_RETRIES_503; attempt += 1) {
        const remaining = deadline - Date.now();
        if (remaining < 1500) {
          // Budget habis: pertahankan status terakhir yang SEBENARNYA (mis. 503) supaya
          // pesan ke user akurat; hanya jadi timeout kalau memang belum ada status.
          return { ...last, ok: false, status: last.status || 408, timedOut: !last.status || last.status === 408, allQuotaExhausted: false };
        }
        const body = buildBody({ model, contents, systemPrompt, generationConfig, tools, useThinking });
        const t0 = Date.now();
        const result = await callOnce({
          model,
          key: API_KEYS[k],
          body,
          timeoutMs: Math.min(REQUEST_TIMEOUT_MS, remaining - 500),
        });
        console.log(
          `[gemini] model=${model} key=${k + 1}/${API_KEYS.length} attempt=${attempt} status=${result.ok ? 200 : result.status} ms=${Date.now() - t0} promptChars=${promptChars} thinking=${useThinking && !!thinkingConfigFor(model)}`
        );

        if (result.ok) {
          return { ...result, usedFallback: m > 0 || k > 0, model };
        }

        last = result;
        if (m === 0 && !primaryFailure) primaryFailure = result;
        if (result.status !== 429) sawNon429 = true;
        if (result.timedOut) sawTimeout = true;

        // Model menolak parameter thinking -> ulangi tanpa thinkingConfig (tanpa ganti key).
        if (result.status === 400 && useThinking && thinkingConfigFor(model) && /think/i.test(String(result.errText))) {
          useThinking = false;
          attempt -= 1;
          continue;
        }

        // Model tidak tersedia (404): percuma mencoba key lain, pindah model.
        if (result.status === 404) {
          if (m < models.length - 1) break modelLoop;
          break modelLoop;
        }

        // Timeout = model/prompt yang lambat, bukan key yang salah. Memutar ke
        // key lain hanya menghabiskan budget, jadi langsung pindah ke model cadangan.
        if (result.timedOut) {
          if (m < models.length - 1) break modelLoop;
          break; // tidak ada model cadangan: coba key berikutnya
        }

        // Hanya 503 yang layak diulang dengan key & model yang SAMA.
        if (result.status === 503 && attempt < MAX_RETRIES_503) {
          await sleep(RETRY_DELAY_MS * (attempt + 1));
          continue;
        }
        break; // coba key/model berikutnya
      }
    }
  }

  // Kalau model cadangan gagal karena hal teknis (404/400) setelah model utama
  // timeout/overload, laporkan kegagalan model UTAMA (yang relevan untuk user).
  if (primaryFailure && last !== primaryFailure && [400, 401, 403, 404].includes(last.status)) {
    return { ...primaryFailure, ok: false, allQuotaExhausted: false, timedOut: primaryFailure.status === 408, fallbackError: last.status };
  }
  return { ...last, ok: false, allQuotaExhausted: !sawNon429, timedOut: sawTimeout && last.status === 408 };
}

/** Ambil teks jawaban dari respons Gemini. */
function extractReply(data) {
  const parts = data && data.candidates && data.candidates[0] && data.candidates[0].content && data.candidates[0].content.parts;
  if (!Array.isArray(parts)) return '';
  return parts.map((p) => p.text || '').join('');
}

/** Pesan error yang ramah untuk ditampilkan ke user, berdasarkan hasil generate(). */
function friendlyError(result) {
  if (result.status === 429) {
    return result.allQuotaExhausted
      ? `Maaf, kuota semua API key Gemini (${API_KEYS.length} key) untuk saat ini sudah habis. Coba lagi dalam beberapa saat.`
      : 'Maaf, kuota API AI untuk saat ini sudah habis. Coba lagi dalam beberapa saat atau hubungi admin.';
  }
  if (result.status === 503) {
    return 'Maaf, server AI Gemini sedang sibuk (traffic tinggi di sisi Google). Sudah dicoba beberapa kali otomatis — silakan kirim pesan lagi sebentar lagi.';
  }
  if (result.status === 408 || result.timedOut) {
    return 'Maaf, AI membutuhkan waktu terlalu lama untuk menjawab. Silakan coba kirim ulang pertanyaan Anda.';
  }
  return 'Maaf, KAVA sedang tidak bisa menjangkau layanan AI. Silakan coba lagi sebentar lagi.';
}

module.exports = { generate, extractReply, friendlyError, hasKeys, keyCount, PRIMARY_MODEL };
