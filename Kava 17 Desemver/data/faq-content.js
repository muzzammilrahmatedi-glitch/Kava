/**
 * data/faq-content.js
 * =====================
 * Konten halaman FAQ (bantuan penggunaan KAVA), dikelompokkan per kategori.
 * Edit langsung array di bawah untuk menambah/mengubah pertanyaan-jawaban —
 * tidak perlu ubah kode lain. Setiap kategori punya `icon` (nama ikon Lucide,
 * lihat lucide.dev/icons untuk pilihan lain).
 *
 * Catatan: ini terpisah dari data/company-knowledge.js (yang dipakai KAVA AI
 * Chat untuk menjawab pertanyaan). File ini khusus untuk halaman FAQ yang
 * dibaca manual oleh user.
 */

module.exports = [
  {
    category: 'General',
    icon: 'circle-help',
    items: [
      {
        question: 'Apa itu KAVA Assistant?',
        answer:
          'KAVA adalah asisten AI internal Kamadjaja Logistics yang membantu karyawan mendapatkan informasi seputar HR, training, IT, dan SOP perusahaan secara cepat, kapan saja, lewat chat maupun halaman-halaman referensi di aplikasi ini.',
      },
      {
        question: 'Apa bedanya FAQ dan AI Chat?',
        answer:
          'FAQ berisi jawaban baku yang sudah disiapkan admin, terutama cara memakai KAVA dan pertanyaan yang sering muncul — cocok untuk pencarian cepat tanpa menunggu AI. AI Chat menjawab pertanyaan bebas (mis. jadwal training, isi dokumen Knowledge Base) berdasarkan seluruh sumber data KAVA yang terbaru. Kalau pertanyaanmu tidak ketemu di FAQ, gunakan tombol "Tanya KAVA" di halaman FAQ atau buka AI Chat.',
      },
      {
        question: 'Apa saja yang bisa dilakukan KAVA?',
        answer:
          'KAVA bisa menjawab pertanyaan seputar kebijakan HR, jadwal training, panduan IT, dan SOP lewat AI Chat; menyediakan halaman Training Programs untuk melihat detail program training; Knowledge Base untuk mencari dokumen; serta jalur eskalasi cepat ke admin lewat tombol Escalations.',
      },
      {
        question: 'Bagaimana cara menggunakan KAVA?',
        answer:
          'Login dengan akun kantor Anda, lalu gunakan menu di sidebar sesuai kebutuhan: Dashboard untuk ringkasan, AI Chat untuk tanya-jawab bebas, Training Programs untuk info training, dan Knowledge Base untuk mencari dokumen.',
      },
      {
        question: 'Siapa yang dapat mengakses KAVA?',
        answer:
          'Karyawan Kamadjaja Logistics yang memiliki akun terdaftar. Untuk saat ini akses dikelola secara internal oleh admin — hubungi admin/IT kalau Anda belum memiliki akun.',
      },
    ],
  },
  {
    category: 'Account & Login',
    icon: 'user-round-cog',
    items: [
      {
        question: 'Bagaimana cara login ke KAVA?',
        answer:
          'Buka halaman Login, masukkan email dan password akun kantor Anda, lalu klik "Sign in". Setelah berhasil, Anda akan diarahkan ke halaman Dashboard.',
      },
      {
        question: 'Saya lupa password, bagaimana cara reset?',
        answer:
          'Untuk saat ini reset password dilakukan secara manual oleh admin. Hubungi admin/IT Helpdesk dengan menyertakan email akun Anda untuk dibantu reset.',
      },
      {
        question: 'Mengapa akun saya tidak bisa login?',
        answer:
          'Penyebab umum: email atau password salah ketik, akun belum terdaftar, atau ada gangguan sesi di browser. Coba periksa kembali email/password, coba di jendela browser baru, dan jika masih gagal hubungi admin untuk memastikan akun Anda aktif.',
      },
      {
        question: 'Bagaimana cara mengganti password?',
        answer:
          'Saat ini penggantian password mandiri belum tersedia karena akun masih dikelola secara terpusat oleh admin. Ajukan permintaan perubahan password lewat admin/IT Helpdesk.',
      },
    ],
  },
  {
    category: 'Training Programs',
    icon: 'graduation-cap',
    items: [
      {
        question: 'Bagaimana cara mendaftar training?',
        answer:
          'Buka menu Training Programs, pilih program yang diminati, lalu ikuti instruksi pendaftaran yang tercantum di bagian "Jadwal Training" pada detail program tersebut (biasanya lewat HRIS atau menghubungi supervisor/departemen terkait).',
      },
      {
        question: 'Bagaimana cara melihat jadwal training?',
        answer:
          'Buka menu Training Programs, klik program yang ingin dilihat, dan jadwal lengkap (tanggal, lokasi, kuota) akan tampil di bagian "Jadwal Training" pada panel detail.',
      },
      {
        question: 'Bagaimana cara mengetahui status pendaftaran?',
        answer:
          'Status pendaftaran saat ini dicek lewat HRIS atau dengan menghubungi bagian training/HR terkait, karena KAVA belum memiliki fitur pelacakan status pendaftaran otomatis.',
      },
      {
        question: 'Apakah saya mendapatkan sertifikat setelah training?',
        answer:
          'Tergantung program masing-masing. Cek bagian "Sertifikasi" pada detail tiap program di menu Training Programs untuk mengetahui jenis sertifikat dan syaratnya.',
      },
      {
        question: 'Bagaimana cara mengunduh sertifikat?',
        answer:
          'Saat ini sertifikat diterbitkan dan didistribusikan secara manual oleh tim training/HR lewat HRIS dan Sertifikat akan dikirimkan melalui Email anda. Fitur unduh langsung dari KAVA belum tersedia.',
      },
    ],
  },
  {
    category: 'Knowledge Base',
    icon: 'database',
    items: [
      {
        question: 'Bagaimana cara mencari dokumen SOP?',
        answer:
          'Buka menu Knowledge Base, gunakan kolom pencarian untuk mengetik kata kunci, atau gunakan filter kategori (HR Policy, Training, SOP, IT) untuk mempersempit hasil.',
      },
      {
        question: 'Mengapa dokumen yang saya cari tidak ditemukan?',
        answer:
          'Kemungkinan dokumen belum diunggah/diindeks, kata kunci yang dipakai kurang spesifik, atau dokumen berada di kategori yang berbeda dari dugaan Anda. Coba kata kunci lain, atau hubungi admin lewat Escalations untuk menanyakan ketersediaannya.',
      },
      {
        question: 'Bagaimana cara mengusulkan penambahan dokumen?',
        answer:
          'Hubungi admin atau departemen pemilik dokumen tersebut, atau gunakan tombol Escalations di sidebar untuk mengirim permintaan penambahan dokumen ke admin.',
      },
    ],
  },
  {
    category: 'AI Chat',
    icon: 'message-circle',
    items: [
      {
        question: 'Jenis pertanyaan apa yang bisa dijawab KAVA?',
        answer:
          'KAVA bisa menjawab pertanyaan seputar HR, SOP, training, dan IT. Untuk topik yang berkaitan dengan data resmi internal (jadwal training, FAQ khusus, kontak departemen), KAVA memprioritaskan data resmi tersebut; untuk pertanyaan umum lain, KAVA menjawab dari pengetahuan umumnya.',
      },
      {
        question: 'Mengapa jawaban AI terkadang berbeda?',
        answer:
          'AI dapat merangkai kalimat dengan gaya bahasa yang berbeda-beda setiap kali menjawab meskipun intinya sama. Untuk pertanyaan yang jawabannya tidak ada di data resmi internal, jawaban AI mengandalkan pengetahuan umum yang sifatnya bisa bervariasi — untuk kepastian penuh, selalu rujuk ke data resmi atau admin terkait.',
      },
      {
        question: 'Bagaimana cara memberikan feedback terhadap jawaban AI?',
        answer:
          'Saat ini feedback bisa disampaikan lewat tombol Escalations di sidebar untuk melapor langsung ke admin. Fitur rating/like-dislike pada tiap jawaban belum tersedia.',
      },
    ],
  },
  {
    category: 'IT Support',
    icon: 'laptop-minimal',
    items: [
      {
        question: 'Bagaimana cara meminta akses aplikasi?',
        answer:
          'Ajukan permintaan lewat portal ticketing/IT Helpdesk resmi perusahaan, atau gunakan tombol Escalations di sidebar untuk menghubungi admin IT langsung.',
      },
      {
        question: 'Bagaimana jika akses aplikasi saya ditolak?',
        answer:
          'Hubungi atasan langsung atau departemen terkait untuk proses persetujuan (approval), atau eskalasikan ke admin IT lewat tombol Escalations untuk menanyakan alasan penolakan.',
      },
      {
        question: 'Bagaimana cara melaporkan bug?',
        answer:
          'Gunakan tombol Escalations di sidebar untuk melaporkan langsung ke admin, atau kirim email ke IT Helpdesk dengan menyertakan tangkapan layar dan langkah-langkah yang menyebabkan bug muncul.',
      },
      {
        question: 'Mengapa aplikasi berjalan lambat?',
        answer:
          'Penyebab umum: koneksi internet yang tidak stabil, server sedang mengalami traffic tinggi, atau cache browser yang perlu dibersihkan. Coba refresh halaman atau ganti jaringan; jika masih lambat, laporkan ke IT Helpdesk.',
      },
    ],
  },
  {
    category: 'HR & Company Policy',
    icon: 'briefcase-business',
    items: [
      {
        question: 'Bagaimana cara melihat kebijakan perusahaan?',
        answer:
          'Buka menu Knowledge Base dan pilih kategori "HR Policy", atau tanyakan langsung ke KAVA lewat AI Chat.',
      },
      {
        question: 'Di mana saya dapat melihat cuti yang tersisa?',
        answer:
          'Sisa cuti saat ini dicek lewat sistem HRIS perusahaan, karena KAVA belum terintegrasi langsung dengan data cuti masing-masing karyawan.',
      },
      {
        question: 'Bagaimana cara mengajukan reimbursement?',
        answer:
          'Ajukan lewat HRIS pada menu Reimbursement sesuai kategori (misalnya training, kesehatan), lampirkan bukti/kuitansi pendukung, lalu ikuti proses approval sesuai SOP yang berlaku.',
      },
      {
        question: 'Bagaimana prosedur lembur?',
        answer:
          'Ajukan persetujuan lembur ke atasan langsung sebelum pelaksanaan, sesuai kebijakan lembur perusahaan, dan pastikan tercatat di HRIS untuk keperluan penggajian.',
      },
    ],
  },
  {
    category: 'Contact Support',
    icon: 'life-buoy',
    items: [
      {
        question: 'Siapa yang harus dihubungi jika masalah belum terselesaikan?',
        answer:
          'Gunakan tombol Escalations di sidebar untuk melihat kontak admin dan chat langsung lewat Telegram, atau hubungi HR/IT Helpdesk sesuai jenis masalahnya.',
      },
      {
        question: 'Bagaimana cara membuat tiket support?',
        answer:
          'Buat tiket lewat portal ticketing resmi IT Helpdesk perusahaan, atau gunakan tombol Escalations di sidebar untuk menghubungi admin secara langsung.',
      },
      {
        question: 'Berapa lama estimasi respon dari tim support?',
        answer:
          'Umumnya tim support merespons dalam 1x24 jam kerja. Untuk kasus mendesak, gunakan jalur Escalations agar bisa langsung terhubung dengan admin lewat Telegram.',
      },
    ],
  },
];
