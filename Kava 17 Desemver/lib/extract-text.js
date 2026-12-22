// lib/extract-text.js
// Ekstraksi teks dari dokumen yang diupload ke halaman Knowledge Base,
// supaya isinya bisa disisipkan sebagai konteks ke system prompt AI (lihat
// api/documents.js yang memanggil ini saat upload, dan api/chat.js /
// lib/document-store.js yang memakai hasilnya lewat field `extractedText`
// di collection NocoBase `kava_documents`).
//
// Ini pendekatan sederhana ("tempel teks utuh ke prompt"), cukup untuk
// knowledge base kecil. Kalau dokumennya banyak & besar-besar, langkah
// berikutnya adalah chunking + embedding (RAG) -- lihat catatan senada di
// lib/retrieval.js.

const path = require('path');

// Batas keras panjang teks yang disimpan ke field `extractedText`. Selain
// menjaga field-nya tidak membengkak tak terbatas, ini juga jaga-jaga
// supaya satu dokumen raksasa tidak menghabiskan nyaris seluruh context
// window Gemini sendirian (lihat juga batas per-dokumen & total di
// api/chat.js saat teks ini ditempel ke system prompt).
const MAX_EXTRACTED_CHARS = 100000;

function extFromName(fileName) {
  return path.extname(fileName || '').toLowerCase();
}

async function extractPdf(buffer) {
  const pdfParse = require('pdf-parse');
  const data = await pdfParse(buffer);
  return data.text || '';
}

async function extractDocx(buffer) {
  const mammoth = require('mammoth');
  const result = await mammoth.extractRawText({ buffer });
  return result.value || '';
}

async function extractPptx(buffer) {
  const JSZip = require('jszip');
  const zip = await JSZip.loadAsync(buffer);

  const slideFiles = Object.keys(zip.files)
    .filter((name) => /^ppt\/slides\/slide\d+\.xml$/.test(name))
    // Urutkan berdasarkan nomor slide (numerik), bukan urutan string --
    // kalau tidak, "slide10.xml" nyasar di antara "slide1.xml" dan
    // "slide2.xml".
    .sort((a, b) => {
      const na = parseInt(a.match(/slide(\d+)\.xml$/)[1], 10);
      const nb = parseInt(b.match(/slide(\d+)\.xml$/)[1], 10);
      return na - nb;
    });

  const slideTexts = [];
  for (let i = 0; i < slideFiles.length; i += 1) {
    const xml = await zip.files[slideFiles[i]].async('string');
    // Teks tiap shape/run di slide PowerPoint disimpan di dalam tag
    // <a:t>...</a:t> -- regex sederhana ini cukup untuk kebutuhan "ambil
    // isi teksnya", tidak perlu parser XML/OOXML lengkap.
    const matches = [...xml.matchAll(/<a:t>([^<]*)<\/a:t>/g)].map((m) => m[1]);
    if (matches.length) slideTexts.push(`[Slide ${i + 1}] ${matches.join(' ')}`);
  }
  return slideTexts.join('\n\n');
}


// ---------------------------------------------------------------------------
// Excel (.xlsx)
//
// PDF hasil konversi tabel/kalender (mis. Kalender Akademik) kehilangan
// posisi kolom: angka tanggal di kolom "Feb" dan "Jul" menjadi "1324", tanpa
// nama bulan, sehingga AI menebak bulannya (UAT 2 Nov 2026). Di sini file
// Excel dibaca per sel, jadi tiap angka tetap digabung dengan nama kolomnya.
// Tanpa dependensi baru: .xlsx adalah ZIP berisi XML (jszip sudah dipakai).
// ---------------------------------------------------------------------------

const MONTH_NAMES = [
  { full: 'Januari', keys: ['jan', 'january', 'januari'] },
  { full: 'Februari', keys: ['feb', 'february', 'februari', 'pebruari'] },
  { full: 'Maret', keys: ['mar', 'march', 'maret'] },
  { full: 'April', keys: ['apr', 'april'] },
  { full: 'Mei', keys: ['mei', 'may'] },
  { full: 'Juni', keys: ['jun', 'june', 'juni'] },
  { full: 'Juli', keys: ['jul', 'july', 'juli'] },
  { full: 'Agustus', keys: ['agu', 'agt', 'aug', 'august', 'agustus'] },
  { full: 'September', keys: ['sep', 'sept', 'september'] },
  { full: 'Oktober', keys: ['okt', 'oct', 'october', 'oktober'] },
  { full: 'November', keys: ['nov', 'november', 'nop'] },
  { full: 'Desember', keys: ['des', 'dec', 'december', 'desember'] },
];

function monthIndexOf(text) {
  const t = String(text || '').trim().toLowerCase().replace(/\./g, '');
  return MONTH_NAMES.findIndex((m) => m.keys.includes(t));
}

function xmlDecode(str) {
  return String(str)
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&amp;/g, '&');
}

/** Gabungkan semua <t> di dalam satu fragmen XML (shared string / inline string). */
function joinTextNodes(xml) {
  return [...String(xml).matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map((m) => xmlDecode(m[1])).join('');
}

function colToIndex(letters) {
  let n = 0;
  for (const ch of letters.toUpperCase()) n = n * 26 + (ch.charCodeAt(0) - 64);
  return n - 1;
}

/** Baca satu sheet jadi array baris (array sel, indeks = nomor kolom). */
function parseSheetRows(xml, sharedStrings) {
  const rows = [];
  for (const rowMatch of xml.matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>/g)) {
    const cells = [];
    for (const c of rowMatch[1].matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const attrs = c[1];
      const inner = c[2] || '';
      const ref = /\br="([A-Z]+)\d+"/.exec(attrs);
      if (!ref) continue;
      const type = (/\bt="([^"]+)"/.exec(attrs) || [])[1];
      let value = '';
      if (type === 'inlineStr') {
        value = joinTextNodes(inner);
      } else {
        const v = /<v>([\s\S]*?)<\/v>/.exec(inner);
        if (v) {
          if (type === 's') value = sharedStrings[Number(v[1])] || '';
          else if (type === 'b') value = v[1] === '1' ? 'TRUE' : 'FALSE';
          else value = xmlDecode(v[1]);
        }
      }
      value = String(value).replace(/\s+/g, ' ').trim();
      // Angka desimal float dari Excel (mis. 13.0) -> bilangan bulat.
      if (/^-?\d+\.0+$/.test(value)) value = value.replace(/\.0+$/, '');
      cells[colToIndex(ref[1])] = value;
    }
    rows.push(cells);
  }
  return rows;
}

/** Ubah satu sheet menjadi teks. Sheet berbentuk kalender (header berisi
 * nama-nama bulan) diolah khusus agar bulan tidak hilang; sheet lain
 * dibaca sebagai tabel biasa "Judul Kolom: nilai". */
function sheetRowsToText(sheetName, rows) {
  const out = [`## Sheet: ${sheetName}`];
  const filled = (r) => (r || []).some((v) => v);

  // Tahun dari judul di baris-baris atas (mis. "KALENDER AKADEMIK 2026").
  let year = '';
  for (const r of rows.slice(0, 6)) {
    const m = (r || []).join(' ').match(/\b(20\d{2})\b/);
    if (m) { year = m[1]; break; }
  }

  // Cari baris header kalender: minimal 4 sel berisi nama bulan.
  let headerIdx = -1;
  let monthCols = [];
  for (let i = 0; i < rows.length; i += 1) {
    const cols = [];
    (rows[i] || []).forEach((v, ci) => {
      const mi = monthIndexOf(v);
      if (mi >= 0) cols.push({ ci, mi });
    });
    if (cols.length >= 4) { headerIdx = i; monthCols = cols; break; }
  }

  if (headerIdx >= 0) {
    const monthColSet = new Set(monthCols.map((m) => m.ci));
    const header = rows[headerIdx];
    const textHeaderCols = [];
    (header || []).forEach((v, ci) => { if (v && !monthColSet.has(ci)) textHeaderCols.push(ci); });
    out.push(
      `(Format kalender: angka pada kolom bulan = TANGGAL pelaksanaan pada bulan itu${year ? ' tahun ' + year : ''}; ` +
        `teks seperti "KET" = keterangan/berlaku sepanjang bulan itu.)`
    );
    let section = [];
    for (let i = 0; i < headerIdx; i += 1) {
      const t = (rows[i] || []).filter(Boolean).join(' ');
      if (t) out.push(t);
    }
    for (let i = headerIdx + 1; i < rows.length; i += 1) {
      const r = rows[i] || [];
      if (!filled(r)) continue;
      const nonEmpty = r.map((v, ci) => ({ v, ci })).filter((x) => x.v);
      const hasMonthValue = monthCols.some((m) => r[m.ci]);
      // Baris judul bagian (mis. "I. CENTER FOR LEADERSHIP", "BASIC MANAGEMENT PROGRAM").
      if (!hasMonthValue && nonEmpty.length <= 2) {
        const label = nonEmpty.map((x) => x.v).join(' ');
        out.push(`\n### ${label}`);
        section = [label];
        continue;
      }
      const descr = textHeaderCols
        .map((ci) => {
          const v = r[ci];
          if (!v) return '';
          const h = header[ci];
          return /^(no\.?|nomor)$/i.test(h) ? '' : `${/^program$/i.test(h) ? '' : h + ': '}${v}`;
        })
        .filter(Boolean);
      const name = descr.length ? descr.join(' | ') : nonEmpty.map((x) => x.v).join(' | ');
      const dates = [];
      const notes = [];
      monthCols.forEach((m) => {
        const v = r[m.ci];
        if (!v) return;
        // Sel bertipe TANGGAL Excel (mis. diformat "dd" sehingga tampil "21")
        // tersimpan sebagai nomor seri 5 digit (mis. 46074) -- ubah ke tanggal penuh.
        if (/^\d{5}(\.\d+)?$/.test(v) && Number(v) > 30000 && Number(v) < 80000) {
          const d = new Date(Date.UTC(1899, 11, 30) + Math.floor(Number(v)) * 86400000);
          dates.push(`${d.getUTCDate()} ${MONTH_NAMES[d.getUTCMonth()].full} ${d.getUTCFullYear()}`);
        } else if (/^\d{1,2}$/.test(v)) dates.push(`${Number(v)} ${MONTH_NAMES[m.mi].full}${year ? ' ' + year : ''}`);
        else notes.push(`${MONTH_NAMES[m.mi].full}: ${v}`);
      });
      let schedule;
      if (dates.length) schedule = `Jadwal: ${dates.join(', ')}`;
      else if (notes.length === monthCols.length && new Set(notes.map((n) => n.split(': ')[1])).size === 1)
        schedule = `Jadwal: ${notes[0].split(': ')[1]} (sepanjang tahun, tanpa tanggal spesifik)`;
      else schedule = `Jadwal: ${notes.join(', ')}`;
      if (dates.length && notes.length) schedule += ` | Keterangan: ${notes.join(', ')}`;
      out.push(`- ${section.length ? '[' + section[section.length - 1] + '] ' : ''}${name} | ${schedule}`);
    }
    return out.join('\n');
  }

  // Tabel biasa: baris pertama yang terisi = judul kolom.
  const first = rows.findIndex(filled);
  if (first < 0) return '';
  const header = rows[first];
  for (let i = first + 1; i < rows.length; i += 1) {
    const r = rows[i] || [];
    if (!filled(r)) continue;
    const parts = [];
    r.forEach((v, ci) => {
      if (!v) return;
      parts.push(header[ci] ? `${header[ci]}: ${v}` : v);
    });
    out.push(`- ${parts.join(' | ')}`);
  }
  return out.join('\n');
}

async function extractXlsx(buffer) {
  const JSZip = require('jszip');
  const zip = await JSZip.loadAsync(buffer);

  const sharedStrings = [];
  if (zip.files['xl/sharedStrings.xml']) {
    const xml = await zip.files['xl/sharedStrings.xml'].async('string');
    for (const si of xml.matchAll(/<si\b[^>]*>([\s\S]*?)<\/si>/g)) sharedStrings.push(joinTextNodes(si[1]));
  }

  // Urutan & nama sheet dari workbook.xml (+ rels untuk path filenya).
  const wbXml = zip.files['xl/workbook.xml'] ? await zip.files['xl/workbook.xml'].async('string') : '';
  const relsXml = zip.files['xl/_rels/workbook.xml.rels']
    ? await zip.files['xl/_rels/workbook.xml.rels'].async('string')
    : '';
  const relTarget = {};
  for (const m of relsXml.matchAll(/<Relationship\b([^>]*)\/?>/g)) {
    const id = /\bId="([^"]+)"/.exec(m[1]);
    const target = /\bTarget="([^"]+)"/.exec(m[1]);
    if (id && target) relTarget[id[1]] = target[1];
  }
  const sheets = [];
  for (const m of wbXml.matchAll(/<sheet\b([^>]*)\/?>/g)) {
    const name = /\bname="([^"]*)"/.exec(m[1]);
    const rid = /\br:id="([^"]+)"/.exec(m[1]);
    const state = /\bstate="([^"]+)"/.exec(m[1]);
    if (state && state[1] !== 'visible') continue; // lewati sheet tersembunyi
    let target = rid ? relTarget[rid[1]] : null;
    if (!target) continue;
    target = target.replace(/^\/?(xl\/)?/, 'xl/');
    sheets.push({ name: xmlDecode(name ? name[1] : 'Sheet'), path: target });
  }
  if (!sheets.length) {
    Object.keys(zip.files)
      .filter((n) => /^xl\/worksheets\/sheet\d+\.xml$/.test(n))
      .sort()
      .forEach((n, i) => sheets.push({ name: `Sheet${i + 1}`, path: n }));
  }

  const texts = [];
  for (const sh of sheets) {
    if (!zip.files[sh.path]) continue;
    const xml = await zip.files[sh.path].async('string');
    const t = sheetRowsToText(sh.name, parseSheetRows(xml, sharedStrings));
    if (t && t.split('\n').length > 1) texts.push(t);
  }
  return texts.join('\n\n');
}

function extractPlainText(buffer) {
  return buffer.toString('utf-8');
}

/**
 * Coba ekstrak teks dari file yang baru diupload.
 *
 * PENTING: fungsi ini TIDAK PERNAH throw. Kalau formatnya belum didukung
 * atau parsing-nya gagal (file korup/terenkripsi/dsb), kembalikan string
 * kosong -- proses upload di api/documents.js harus tetap sukses (dokumen
 * tetap tersimpan & bisa didownload seperti biasa), hanya saja dia tidak
 * ikut jadi konteks AI kalau ekstraksinya gagal.
 *
 * @returns {Promise<string>} teks hasil ekstraksi (bisa string kosong)
 */
async function extractText(buffer, fileName, mimeType) {
  const ext = extFromName(fileName);
  try {
    let text = '';

    if (ext === '.pdf' || mimeType === 'application/pdf') {
      text = await extractPdf(buffer);
    } else if (
      ext === '.docx' ||
      mimeType === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
    ) {
      text = await extractDocx(buffer);
    } else if (
      ext === '.pptx' ||
      mimeType === 'application/vnd.openxmlformats-officedocument.presentationml.presentation'
    ) {
      text = await extractPptx(buffer);
    } else if (
      ext === '.xlsx' ||
      mimeType === 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    ) {
      text = await extractXlsx(buffer);
    } else if (['.txt', '.md', '.csv'].includes(ext) || (mimeType || '').startsWith('text/')) {
      text = extractPlainText(buffer);
    } else {
      // Format lain (.doc lama, .xls lama, gambar, dst) belum didukung di
      // sini -- dokumen tetap tersimpan sebagai file biasa (bisa
      // didownload dari halaman Knowledge Base), cuma tidak ikut jadi
      // konteks jawaban AI.
      return '';
    }

    text = (text || '').replace(/\r\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();

    if (text.length > MAX_EXTRACTED_CHARS) {
      text = `${text.slice(0, MAX_EXTRACTED_CHARS)}\n\n[...dipotong, dokumen ini lebih panjang dari batas ekstraksi...]`;
    }

    return text;
  } catch (err) {
    // Gagal parse (mis. PDF hasil scan/gambar tanpa teks, PDF terenkripsi,
    // atau file yang sebenarnya korup) -- jangan gagalkan upload gara-gara
    // ini, cukup log di server dan kembalikan string kosong.
    console.error(`extractText: gagal mengekstrak "${fileName}":`, err.message);
    return '';
  }
}

module.exports = { extractText, MAX_EXTRACTED_CHARS };
