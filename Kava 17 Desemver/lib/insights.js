// lib/insights.js
// Perhitungan untuk menu Dashboard ("FAQ & Knowledge Insight / Voice of
// Customer") dan Analytics ("AI Performance") -- revisi KCU 19 Nov 2026.
// Fungsi murni (tanpa akses database) supaya mudah dites; api/analytics.js
// yang mengambil datanya lalu memanggil buildInsights().

const { looksLikeNoAnswer } = require('./conversation-log');

const DAY = 86400000;
const TZ_OFFSET = 7 * 3600000; // WIB: hari/minggu/bulan dihitung menurut jam Jakarta

// ---- Kategori pertanyaan (untuk "Questions by Category", "Knowledge Gap by Category", dll.) ----
// Urutan = prioritas: pertanyaan yang cocok dengan beberapa kategori masuk ke
// kategori paling atas (mis. "Cara registrasi training di KET?" -> Registration,
// bukan Training). Mau menambah kategori / kata kunci: cukup edit daftar ini.
const CATEGORIES = [
  { label: 'Registration', keywords: ['daftar', 'pendaftaran', 'mendaftar', 'registrasi', 'register', 'registration', 'enroll', 'kuota', 'quota'] },
  { label: 'Certificate', keywords: ['sertifikat', 'sertifikasi', 'certificate', 'certification', 'kelulusan', 'lulus', 'transkrip'] },
  { label: 'Technical Access', keywords: ['teams', 'zoom', 'akses', 'access', 'login', 'sso', 'password', 'akun', 'account', 'wifi', 'vpn', 'error', 'hris', 'email', 'aplikasi', 'link', 'tautan'] },
  { label: 'Policy / Regulation', keywords: ['kebijakan', 'peraturan', 'aturan', 'policy', 'regulasi', 'regulation', 'cuti', 'izin', 'libur', 'leave', 'sop', 'prosedur', 'procedure', 'hr', 'kontrak', 'resign'] },
  { label: 'Training', keywords: ['training', 'pelatihan', 'jadwal', 'schedule', 'kalender', 'calendar', 'kelas', 'workshop', 'program', 'materi', 'modul', 'module', 'kapan', 'pelaksanaan', 'batch', 'cts', 'epsa', 'kmdp', 'event', 'mentor'] },
];
const CATEGORY_LABELS = [...CATEGORIES.map((c) => c.label), 'Other'];

function hasKeyword(text, kw) {
  // Kata pendek (hr, sop, sso, cts...) dicocokkan sebagai kata utuh supaya
  // tidak salah kena (mis. "hr" di dalam "bahrain").
  if (kw.length <= 3) return new RegExp(`(^|[^a-z0-9])${kw}([^a-z0-9]|$)`).test(text);
  return text.includes(kw);
}

function categoryOf(question) {
  const t = String(question || '').toLowerCase();
  for (const cat of CATEGORIES) {
    if (cat.keywords.some((k) => hasKeyword(t, k))) return cat.label;
  }
  return 'Other';
}

/** Kunci normalisasi supaya "Jadwal training CTS?" dan "jadwal training cts" dihitung satu pertanyaan. */
function questionKey(q) {
  return String(q || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Knowledge Gap = KAVA tidak berhasil menjawab (tidak menemukan info / confidence sangat rendah)
 * dan belum ditutup admin (dikoreksi / dismiss). */
function isGap(c) {
  if (!c.needsReview || c.reviewed) return false;
  if (looksLikeNoAnswer(c.answer)) return true;
  return typeof c.confidence === 'number' && c.confidence < 35;
}

const ts = (c) => new Date(c.timestamp).getTime();
const r1 = (n) => Math.round(n * 10) / 10;
const pct = (a, b) => (b ? r1((a / b) * 100) : 0);

// ---- Tanggal (WIB) ----
function dayKey(ms) {
  return new Date(ms + TZ_OFFSET).toISOString().slice(0, 10);
}
function weekStartKey(ms) {
  const d = new Date(ms + TZ_OFFSET);
  const dow = (d.getUTCDay() + 6) % 7; // Senin = 0
  return new Date(d.getTime() - dow * DAY).toISOString().slice(0, 10);
}
function monthKey(ms) {
  return new Date(ms + TZ_OFFSET).toISOString().slice(0, 7);
}
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
function labelOf(key) {
  const [y, m, d] = key.split('-');
  if (!d) return `${MONTHS[Number(m) - 1]} ${y}`;
  return `${Number(d)} ${MONTHS[Number(m) - 1]}`;
}

/** Semua kunci hari dari `fromMs` sampai `toMs` (inklusif) -- supaya hari tanpa pertanyaan tampil 0. */
function fillDays(fromMs, toMs) {
  const out = [];
  for (let t = Date.parse(dayKey(fromMs)); t <= Date.parse(dayKey(toMs)); t += DAY) out.push(new Date(t).toISOString().slice(0, 10));
  return out;
}

// ---- KPI status (revisi KCU) ----
function kpiStatus(kind, value) {
  if (value == null) return 'na';
  if (kind === 'escalation') return value <= 10 ? 'good' : value <= 40 ? 'fair' : 'poor';
  return value >= 80 ? 'good' : value >= 60 ? 'fair' : 'poor';
}

function kpis(convs, escs) {
  const total = convs.length;
  const unresolved = convs.filter((c) => c.needsReview).length;
  const up = convs.filter((c) => c.rating === 'up').length;
  const down = convs.filter((c) => c.rating === 'down').length;
  const resolutionRate = total ? r1(((total - unresolved) / total) * 100) : null;
  const satisfaction = up + down ? r1((up / (up + down)) * 100) : null;
  const escalationRate = total ? r1((escs.length / total) * 100) : null;
  // AI Health Score: rata-rata Resolution Rate, User Satisfaction (kalau sudah ada feedback)
  // dan (100 - Escalation Rate). Rumus ini asumsi kami -- belum didefinisikan di dokumen KCU.
  const parts = [];
  if (resolutionRate != null) parts.push(resolutionRate);
  if (satisfaction != null) parts.push(satisfaction);
  if (escalationRate != null) parts.push(100 - escalationRate);
  const healthScore = parts.length ? r1(parts.reduce((a, b) => a + b, 0) / parts.length) : null;
  return { total, up, down, ratedCount: up + down, resolutionRate, satisfaction, escalationRate, healthScore };
}

function withStatus(k) {
  return {
    ...k,
    resolutionStatus: kpiStatus('rate', k.resolutionRate),
    satisfactionStatus: kpiStatus('rate', k.satisfaction),
    escalationStatus: kpiStatus('escalation', k.escalationRate),
    healthStatus: kpiStatus('rate', k.healthScore),
  };
}

/**
 * @param conversations semua percakapan (terbaru dulu)  @param escalations semua eskalasi
 * @param range 7 | 30 | 90 | 'all'
 */
function buildInsights({ conversations, escalations, range, now = Date.now() }) {
  const isAll = range === 'all';
  const sinceMs = isAll ? 0 : now - range * DAY;
  const prevSinceMs = isAll ? null : sinceMs - range * DAY;

  const inCur = (x) => ts(x) >= sinceMs && ts(x) <= now;
  const cur = conversations.filter(inCur);
  const curEsc = escalations.filter(inCur);
  const prev = isAll ? [] : conversations.filter((c) => ts(c) >= prevSinceMs && ts(c) < sinceMs);
  const prevEsc = isAll ? [] : escalations.filter((e) => ts(e) >= prevSinceMs && ts(e) < sinceMs);

  const total = cur.length;

  // ================= DASHBOARD: FAQ & Knowledge Insight =================
  const byCat = {};
  CATEGORY_LABELS.forEach((l) => (byCat[l] = 0));
  cur.forEach((c) => { byCat[categoryOf(c.question)] += 1; });
  const questionsByCategory = CATEGORY_LABELS
    .map((label) => ({ label, count: byCat[label], pct: total ? Math.round((byCat[label] / total) * 100) : 0 }))
    .filter((x) => x.count > 0)
    .sort((a, b) => b.count - a.count);
  const topCat = questionsByCategory[0] || null;

  // Pengelompokan per pertanyaan (normalisasi) -- dasar Top FAQ, New FAQ & Knowledge Gap.
  const firstSeenEver = new Map(); // key -> ms pertama kali ditanyakan (seluruh riwayat)
  conversations.forEach((c) => {
    const k = questionKey(c.question);
    if (!k) return;
    const t = ts(c);
    if (!firstSeenEver.has(k) || t < firstSeenEver.get(k)) firstSeenEver.set(k, t);
  });

  const groups = new Map();
  cur.forEach((c) => {
    const k = questionKey(c.question);
    if (!k) return;
    let g = groups.get(k);
    if (!g) {
      g = { key: k, question: String(c.question).trim(), category: categoryOf(c.question), count: 0, gapCount: 0, firstAsked: ts(c), firstAskedEver: firstSeenEver.get(k) };
      groups.set(k, g);
    }
    g.count += 1;
    if (isGap(c)) g.gapCount += 1;
    if (ts(c) < g.firstAsked) g.firstAsked = ts(c);
  });
  const all = Array.from(groups.values());
  const iso = (ms) => new Date(ms).toISOString();

  const topFaq = all
    .slice()
    .sort((a, b) => b.count - a.count || b.firstAsked - a.firstAsked)
    .slice(0, 50)
    .map((g) => ({ question: g.question.slice(0, 160), category: g.category, count: g.count, pct: pct(g.count, total) }));

  // New FAQ = pertanyaan yang belum pernah muncul sebelum periode terpilih.
  const newFaq = all
    .filter((g) => isAll || g.firstAskedEver >= sinceMs)
    .sort((a, b) => b.firstAsked - a.firstAsked);
  const newFaqList = newFaq.slice(0, 50).map((g) => ({ question: g.question.slice(0, 160), category: g.category, count: g.count, firstAsked: iso(g.firstAsked) }));

  const gaps = all.filter((g) => g.gapCount > 0);
  const gapByCat = {};
  CATEGORY_LABELS.forEach((l) => (gapByCat[l] = 0));
  gaps.forEach((g) => { gapByCat[g.category] += g.gapCount; });
  const gapTotal = cur.filter(isGap).length;
  const gapByCategory = CATEGORY_LABELS
    .map((label) => ({ label, count: gapByCat[label] }))
    .sort((a, b) => b.count - a.count);
  const gapDetail = gaps
    .sort((a, b) => b.gapCount - a.gapCount || b.firstAsked - a.firstAsked)
    .slice(0, 50)
    .map((g) => ({ question: g.question.slice(0, 160), category: g.category, frequency: g.gapCount, firstAsked: iso(g.firstAsked) }));

  // Question Volume Trend: harian (klien menjumlahkan jadi mingguan / bulanan).
  const dayCounts = {};
  cur.forEach((c) => { const k = dayKey(ts(c)); dayCounts[k] = (dayCounts[k] || 0) + 1; });
  const firstMs = isAll ? (cur.length ? Math.min(...cur.map(ts)) : now) : sinceMs;
  const volumeTrend = fillDays(firstMs, now).map((date) => ({ date, count: dayCounts[date] || 0 }));

  const dashboard = {
    kpis: {
      total,
      topCategory: topCat ? { label: topCat.label, count: topCat.count, pct: topCat.pct } : null,
      knowledgeGap: gapTotal,
      newFaq: newFaq.length,
    },
    volumeTrend,
    questionsByCategory,
    topFaq,
    newFaqList,
    newFaqTotal: newFaq.length,
    gapByCategory,
    gapDetail,
    gapUniqueTotal: gaps.length,
  };

  // ================= ANALYTICS: AI Performance =================
  const k = withStatus(kpis(cur, curEsc));
  const kPrev = isAll ? null : kpis(prev, prevEsc);
  const delta = (a, b) => (a == null || b == null ? null : r1(a - b));
  const comparison = kPrev && kPrev.total
    ? {
        resolutionRate: delta(k.resolutionRate, kPrev.resolutionRate),
        satisfaction: delta(k.satisfaction, kPrev.satisfaction),
        escalationRate: delta(k.escalationRate, kPrev.escalationRate),
        healthScore: delta(k.healthScore, kPrev.healthScore),
        previousTotal: kPrev.total,
      }
    : null;

  // Trend per bucket: 7D harian, 30D/90D mingguan, All bulanan.
  const granularity = range === 7 ? 'day' : isAll ? 'month' : 'week';
  const keyFn = granularity === 'day' ? (ms) => dayKey(ms) : granularity === 'week' ? weekStartKey : monthKey;
  const buckets = new Map();
  const touch = (key) => {
    if (!buckets.has(key)) buckets.set(key, { convs: [], escs: [] });
    return buckets.get(key);
  };
  cur.forEach((c) => touch(keyFn(ts(c))).convs.push(c));
  curEsc.forEach((e) => touch(keyFn(ts(e))).escs.push(e));
  const performanceTrend = Array.from(buckets.keys()).sort().map((key) => {
    const b = buckets.get(key);
    const kk = kpis(b.convs, b.escs);
    return {
      key,
      label: granularity === 'month' ? labelOf(key) : granularity === 'week' ? 'Week of ' + labelOf(key) : labelOf(key),
      total: kk.total,
      resolutionRate: kk.resolutionRate,
      satisfaction: kk.satisfaction,
      escalationRate: kk.escalationRate,
    };
  });

  const catAgg = {};
  cur.forEach((c) => {
    const cat = categoryOf(c.question);
    catAgg[cat] = catAgg[cat] || { total: 0, unresolved: 0 };
    catAgg[cat].total += 1;
    if (c.needsReview) catAgg[cat].unresolved += 1;
  });
  const accuracyByCategory = Object.entries(catAgg)
    .map(([label, v]) => ({ label, total: v.total, accuracy: r1(((v.total - v.unresolved) / v.total) * 100) }))
    .sort((a, b) => b.accuracy - a.accuracy || b.total - a.total);
  const lowest = accuracyByCategory.length ? accuracyByCategory.slice().sort((a, b) => a.accuracy - b.accuracy || b.total - a.total)[0] : null;

  const reasonCounts = {};
  curEsc.forEach((e) => { const r = e.reason || 'Other'; reasonCounts[r] = (reasonCounts[r] || 0) + 1; });
  const escalationReasons = Object.entries(reasonCounts).map(([label, count]) => ({ label, count })).sort((a, b) => b.count - a.count);

  // ---- AI Insight Summary & Improvement Priority (aturan sederhana dari data di atas) ----
  const insights = [];
  if (!total) {
    insights.push({ tone: 'info', title: 'No Data Yet', text: 'No questions were asked in the selected period.' });
  } else {
    if (comparison && comparison.resolutionRate != null && Math.abs(comparison.resolutionRate) >= 1) {
      const up = comparison.resolutionRate > 0;
      insights.push({
        tone: up ? 'good' : 'bad',
        title: up ? 'Resolution Rate Increased' : 'Resolution Rate Decreased',
        text: `Resolution rate ${up ? 'improved' : 'dropped'} from ${r1(k.resolutionRate - comparison.resolutionRate)}% to ${k.resolutionRate}% compared with the previous period.`,
      });
    } else {
      insights.push({ tone: kpiStatus('rate', k.resolutionRate) === 'good' ? 'good' : 'warn', title: 'Resolution Rate ' + k.resolutionRate + '%', text: comparison ? 'Stable compared with the previous period.' : 'KAVA resolved ' + k.resolutionRate + '% of questions in the selected period.' });
    }
    if (k.satisfaction == null) {
      insights.push({ tone: 'info', title: 'No User Feedback Yet', text: 'No Helpful / Not Helpful ratings were given in this period.' });
    } else if (k.satisfaction >= 80) {
      insights.push({ tone: 'good', title: 'Users Are Satisfied', text: `User satisfaction is ${k.satisfaction}% (${k.ratedCount} ratings).` });
    } else {
      insights.push({ tone: k.satisfaction < 60 ? 'bad' : 'warn', title: 'User Satisfaction Needs Attention', text: `User satisfaction is ${k.satisfaction}%, below the 80% target (${k.ratedCount} ratings).` });
    }
    if (!curEsc.length) {
      insights.push({ tone: 'good', title: 'No Escalations Detected', text: 'No questions were escalated to admin during the selected period.' });
    } else {
      insights.push({ tone: k.escalationStatus === 'good' ? 'good' : 'warn', title: `${curEsc.length} Escalation${curEsc.length > 1 ? 's' : ''} (${k.escalationRate}%)`, text: escalationReasons.length ? `Most common reason: ${escalationReasons[0].label}.` : 'Questions were forwarded to admin.' });
    }
    if (lowest && lowest.accuracy < 80) {
      insights.push({ tone: 'warn', title: `${lowest.label} Category Requires Focus`, text: `${lowest.label} has the lowest accuracy (${lowest.accuracy}%) and should be prioritized for improvement.` });
    }
  }

  const priorities = [];
  accuracyByCategory.filter((c) => c.accuracy < 80).sort((a, b) => a.accuracy - b.accuracy).slice(0, 3).forEach((c) => {
    priorities.push({ severity: c.accuracy < 60 ? 'high' : 'medium', title: `Improve answers for ${c.label}`, detail: `Accuracy ${c.accuracy}% across ${c.total} question${c.total > 1 ? 's' : ''}.`, href: 'unanswered-questions.html' });
  });
  if (gapTotal) {
    const topGap = gapByCategory[0];
    priorities.push({ severity: gapTotal >= 5 ? 'high' : 'medium', title: `Fill ${gapTotal} knowledge gap${gapTotal > 1 ? 's' : ''}`, detail: topGap && topGap.count ? `Most gaps are in ${topGap.label} (${topGap.count}).` : 'Add missing information to the Knowledge Base.', href: 'dashboard.html' });
  }
  if (k.satisfaction != null && k.satisfaction < 80) {
    priorities.push({ severity: k.satisfaction < 60 ? 'high' : 'medium', title: 'Review answers rated Not Helpful', detail: `${k.down} Not Helpful rating${k.down > 1 ? 's' : ''} in this period.`, href: 'unanswered-questions.html' });
  }
  if (k.escalationRate != null && k.escalationRate > 10) {
    priorities.push({ severity: k.escalationRate > 40 ? 'high' : 'medium', title: 'Reduce escalations to admin', detail: escalationReasons.length ? `Top reason: ${escalationReasons[0].label}.` : `Escalation rate ${k.escalationRate}%.`, href: 'conversation-log.html' });
  }
  const order = { high: 0, medium: 1, low: 2 };
  priorities.sort((a, b) => order[a.severity] - order[b.severity]);

  const analytics = {
    kpis: k,
    comparison,
    granularity,
    performanceTrend,
    accuracyByCategory,
    lowestCategory: lowest,
    escalationReasons,
    escalationCount: curEsc.length,
    insights,
    priorities: priorities.slice(0, 5),
  };

  return { range, total, dashboard, analytics };
}

module.exports = { buildInsights, categoryOf, questionKey, isGap, CATEGORY_LABELS };
