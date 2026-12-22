/**
 * data/company-knowledge.js
 * ==========================
 * Data internal kantor yang jadi "sumber kebenaran" untuk KAVA (AI Chat).
 * Setiap kali user bertanya, isi file ini disisipkan ke prompt Gemini
 * sebagai konteks — jadi AI menjawab berdasarkan data DI SINI, bukan
 * mengarang dari pengetahuan umumnya.
 *
 * CARA UPDATE:
 * 1. Edit array/isi di bawah sesuai data kantor yang sebenarnya.
 * 2. Commit + push (atau upload ulang kalau pakai drag-and-drop) ke Vercel.
 * 3. Vercel otomatis redeploy — perubahan langsung berlaku, tidak perlu ubah
 *    kode lain sama sekali.
 *
 * Cocok untuk data yang relatif kecil (jadwal, FAQ, kontak, kebijakan
 * singkat). Kalau nanti datanya membengkak jadi banyak dokumen panjang,
 * baru perlu pindah ke pendekatan RAG dengan vector search.
 */

module.exports = {
  // ===== Jadwal training =====
  trainingSchedule: [
    {
      name: 'Leadership Excellence Program',
      date: '12–14 Agustus 2026',
      location: 'Kamadjaja Training Center, Surabaya',
      audience: 'Supervisor ke atas',
      quota: 25,
      registration: 'Daftar lewat HRIS > Training > Leadership Excellence',
    },
    {
      name: 'Forklift Safety Certification',
      date: '5 Agustus 2026',
      location: 'Warehouse Cikarang',
      audience: 'Staf operasional gudang',
      quota: 20,
      registration: 'Hubungi supervisor gudang masing-masing',
    },
    // Tambah training lain di sini...
  ],

  // ===== FAQ / kebijakan singkat =====
  faq: [
    {
      question: 'Bagaimana cara reset password LMS?',
      answer:
        'Buka lms.kamadjaja.com > Lupa Password > masukkan email kantor. Link reset dikirim ke email dalam 5 menit. Kalau tidak masuk, cek folder spam atau hubungi IT Helpdesk ext. 201.',
    },
    {
      question: 'Berapa lama masa berlaku cuti tahunan?',
      answer:
        'Cuti tahunan berlaku untuk tahun berjalan dan bisa dibawa maksimal 6 hari ke tahun berikutnya, harus digunakan sebelum akhir Maret tahun berikutnya.',
    },
    {
      question: 'Bagaimana proses reimbursement sertifikasi?',
      answer:
        'Ajukan lewat HRIS > Reimbursement > Certification, lampirkan sertifikat + kuitansi. Diproses maksimal 14 hari kerja setelah disetujui atasan langsung.',
    },
    {
      question: 'Siapa Nama CEO Kamadjaja Logictis?',
      answer:
        'Ivan Kamadjaja',
    },
    {
      question: 'Lokasi Alamat Head Office Kamadjaja Logistics',
      answer:
        'Jl. Krembangan Makam No.11, Krembangan Sel., Kec. Krembangan, Surabaya, Jawa Timur 60175',
    },
    {
      question: 'Lokasi Alamat Group Office Kamadjaja Logistics',
      answer:
        'Jl. Wolter Monginsidi No.87, RT.1/RW.4, Rw. Bar., Kec. Kby. Baru, Kota Jakarta Selatan, Daerah Khusus Ibukota Jakarta 12180',
    },
    {
      question: 'Siapa Nama CIO Kamadjaja Logictis?',
      answer:
        'A Deden Anugrah M',
    },
    {
      question: 'nama anggota wms ICT?',
      answer:
        'Alfan Hadi Permana sebagai Manager, Johanis Reven Sahambangung dan Maurisha Fannani Saragih WMS Tim A, dan Muzzammil Rahmat Edi dan Elok Nur Fauziyah WMS Tim B.',
    },
    // Tambah FAQ lain di sini...
  ],

  // ===== Kontak departemen =====
  contacts: [
    { department: 'IT Helpdesk', contact: 'it.helpdesk@kamadjaja.com' },
    // Rujukan untuk pertanyaan yang tidak ada di sumber data KAVA (revisi UAT
    // 29 Sep 2026: email kcu.info@kamadjaja.com dihapus, diganti PIC KCU).
    { department: 'PIC KCU (Ibu Ludfiyanti)', contact: 'ludfiyanti@kamadjaja.com / Telegram https://t.me/Ludfiyanti' },
    // Tambah kontak lain di sini...
  ],
};
