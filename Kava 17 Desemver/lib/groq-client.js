// lib/groq-client.js
// Klien Groq (API kompatibel OpenAI). Antarmukanya sengaja mirip gemini-client.js:
// generate() menerima format "contents" ala Gemini dan mengembalikan data
// berbentuk Gemini (candidates[0].content.parts[0].text), sehingga kode lain
// di KAVA tidak perlu tahu provider mana yang dipakai.
//
// Env:
//   GROQ_API_KEYS (atau GROQ_API_KEY)  1+ key, dipisah koma
//   GROQ_MODEL               default 'openai/gpt-oss-120b'
//   GROQ_REASONING_EFFORT    low | medium | high | off   (default low; hanya untuk model gpt-oss)
//   GROQ_TIMEOUT_MS          default 20000
//   GROQ_MAX_OUTPUT_TOKENS   default 4096 (termasuk token "berpikir" pada gpt-oss)
//   GROQ_BASE_URL            default https://api.groq.com/openai/v1

const KEYS = (process.env.GROQ_API_KEYS || process.env.GROQ_API_KEY || '')
  .split(',')
  .map((k) => k.trim())
  .filter(Boolean);

const MODEL = (process.env.GROQ_MODEL || 'openai/gpt-oss-120b').trim();
const REASONING = (process.env.GROQ_REASONING_EFFORT || 'low').trim().toLowerCase();
const TIMEOUT_MS = Number(process.env.GROQ_TIMEOUT_MS) || 20000;
const MAX_OUTPUT_TOKENS = Number(process.env.GROQ_MAX_OUTPUT_TOKENS) || 4096;
const BASE_URL = (process.env.GROQ_BASE_URL || 'https://api.groq.com/openai/v1').replace(/\/+$/, '');

function hasKeys() {
  return KEYS.length > 0;
}
function keyCount() {
  return KEYS.length;
}

/** Ubah contents ala Gemini -> messages ala OpenAI. */
function toMessages(systemPrompt, contents) {
  const messages = [];
  if (systemPrompt) messages.push({ role: 'system', content: systemPrompt });
  for (const c of contents || []) {
    const text = (c.parts || []).map((p) => p.text || '').join('');
    messages.push({ role: c.role === 'model' || c.role === 'assistant' ? 'assistant' : 'user', content: text });
  }
  return messages;
}

function buildBody({ systemPrompt, contents, generationConfig }) {
  const gc = generationConfig || {};
  const body = {
    model: MODEL,
    messages: toMessages(systemPrompt, contents),
    max_completion_tokens: MAX_OUTPUT_TOKENS,
    stream: false,
  };
  if (typeof gc.temperature === 'number') body.temperature = gc.temperature;
  if (gc.responseMimeType === 'application/json') body.response_format = { type: 'json_object' };
  if (/gpt-oss/i.test(MODEL) && REASONING !== 'off' && ['low', 'medium', 'high'].includes(REASONING)) {
    body.reasoning_effort = REASONING;
  }
  return body;
}

async function callOnce({ key, body, timeoutMs }) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(`${BASE_URL}/chat/completions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    if (response.ok) return { ok: true, json: await response.json() };
    return { ok: false, status: response.status, errText: await response.text().catch(() => '') };
  } catch (err) {
    if (err && err.name === 'AbortError') return { ok: false, status: 408, errText: 'Groq timeout', timedOut: true };
    return { ok: false, status: 0, errText: (err && err.message) || 'Gagal terhubung ke Groq' };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * @returns {Promise<{ok:boolean, data?:object, status?:number, errText?:string,
 *   timedOut?:boolean, model?:string, usage?:object}>}
 */
async function generate({ systemPrompt, contents, generationConfig, budgetMs }) {
  const deadline = Date.now() + (budgetMs || 50000);
  const body = buildBody({ systemPrompt, contents, generationConfig });
  const promptChars = (systemPrompt || '').length;
  let last = { ok: false, status: 0, errText: 'Tidak ada API key Groq yang dicoba.' };

  for (let k = 0; k < KEYS.length; k += 1) {
    const remaining = deadline - Date.now();
    if (remaining < 1500) break;
    const t0 = Date.now();
    const result = await callOnce({ key: KEYS[k], body, timeoutMs: Math.min(TIMEOUT_MS, remaining - 500) });
    const usage = result.ok ? result.json.usage || {} : {};
    console.log(
      `[groq] model=${MODEL} key=${k + 1}/${KEYS.length} status=${result.ok ? 200 : result.status} ms=${Date.now() - t0} promptChars=${promptChars}` +
        (result.ok ? ` promptTokens=${usage.prompt_tokens} completionTokens=${usage.completion_tokens}` : '')
    );

    if (result.ok) {
      const choice = (result.json.choices && result.json.choices[0]) || {};
      const text = (choice.message && choice.message.content) || '';
      if (!text.trim()) {
        // Biasanya token habis dipakai "berpikir" (finish_reason=length) -> anggap gagal supaya ada fallback.
        last = { ok: false, status: 502, errText: `Groq mengembalikan jawaban kosong (finish_reason=${choice.finish_reason || '?'})` };
        break;
      }
      return {
        ok: true,
        model: MODEL,
        usage,
        data: {
          candidates: [{ content: { role: 'model', parts: [{ text }] }, finishReason: choice.finish_reason }],
          usageMetadata: { promptTokenCount: usage.prompt_tokens, candidatesTokenCount: usage.completion_tokens },
        },
      };
    }

    last = result;
    if (result.timedOut) break; // model/prompt lambat, bukan key yang salah
    if (result.status === 429 || result.status === 401 || result.status === 403) continue; // coba key berikutnya
    break; // 400/413/5xx: key lain tidak akan membantu
  }
  return { ...last, ok: false, model: MODEL, timedOut: !!last.timedOut };
}

module.exports = { generate, hasKeys, keyCount, MODEL };
