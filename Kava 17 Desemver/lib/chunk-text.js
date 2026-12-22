// lib/chunk-text.js
// Pecah teks panjang (hasil ekstraksi dokumen, lihat lib/extract-text.js)
// jadi potongan-potongan kecil (chunk), supaya bisa dicocokkan relevansinya
// per-bagian terhadap pertanyaan user (lib/retrieval.js) -- bukan
// dicocokkan sebagai satu blok teks raksasa, yang bikin skor precision-nya
// selalu rendah walau bagian yang relevan sebenarnya ada di dalamnya.
//
// Ini BUKAN chunking ala RAG (belum ada embedding/vector) -- sekadar
// membagi teks jadi unit yang ukurannya sebanding dengan entri FAQ/Q&A,
// supaya formula skor yang sama di lib/retrieval.js jadi adil dipakai juga
// untuk isi dokumen.

const DEFAULT_MAX_WORDS = 180;

function splitSentences(text) {
  // Split kasar per kalimat (titik/tanda tanya/seru diikuti spasi + huruf
  // kapital/angka) atau newline -- cukup untuk granularity chunking, tidak
  // perlu tokenizer kalimat yang sempurna.
  return text
    .split(/(?<=[.?!])\s+(?=[A-Z0-9])|\n+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

function wordCount(text) {
  return text.split(/\s+/).filter(Boolean).length;
}

/**
 * @param {string} text
 * @param {number} maxWords ukuran maksimum tiap chunk (dalam kata)
 * @returns {string[]}
 */
function chunkText(text, maxWords = DEFAULT_MAX_WORDS) {
  if (!text) return [];

  const paragraphs = text
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);

  const chunks = [];
  let current = [];
  let currentWords = 0;

  function flush() {
    if (current.length) {
      chunks.push(current.join('\n\n'));
      current = [];
      currentWords = 0;
    }
  }

  paragraphs.forEach((p) => {
    const words = wordCount(p);

    if (words > maxWords) {
      // Satu paragraf saja sudah lebih panjang dari batas chunk -- flush
      // dulu yang sedang dikumpulkan, lalu pecah paragraf ini sendiri per
      // kalimat.
      flush();
      let sentenceChunk = [];
      let sentenceWords = 0;
      splitSentences(p).forEach((s) => {
        const sw = wordCount(s);
        if (sentenceWords + sw > maxWords && sentenceChunk.length) {
          chunks.push(sentenceChunk.join(' '));
          sentenceChunk = [];
          sentenceWords = 0;
        }
        sentenceChunk.push(s);
        sentenceWords += sw;
      });
      if (sentenceChunk.length) chunks.push(sentenceChunk.join(' '));
      return;
    }

    if (currentWords + words > maxWords && current.length) {
      flush();
    }
    current.push(p);
    currentWords += words;
  });
  flush();

  return chunks;
}

module.exports = { chunkText };
