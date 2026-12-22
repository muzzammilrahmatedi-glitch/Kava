/**
 * data/training-programs.js
 * ============================
 * Data program training KCU (Kamadjaja Corporate University) yang ditampilkan
 * di halaman Training Programs. Edit array di bawah untuk menambah/mengubah
 * program — tidak perlu ubah kode lain sama sekali.
 *
 * CATATAN: file ini juga otomatis ikut dibaca oleh KAVA (AI Chat) lewat
 * data/company-knowledge.js kalau nanti ingin disatukan; untuk saat ini
 * halaman Training Programs membacanya langsung lewat api/training-programs.js.
 */

module.exports = [
  {
    id: 'leadership-excellence',
    name: 'Leadership Excellence Program',
    category: 'leadership', // leadership | technical | compliance | onboarding
    objective:
      'Membekali calon pemimpin dan supervisor dengan kompetensi kepemimpinan yang dibutuhkan untuk mengelola tim secara efektif di lingkungan operasional logistik.',
    benefits: [
      'Meningkatkan kemampuan pengambilan keputusan dan pemecahan masalah',
      'Membangun kemampuan komunikasi dan motivasi tim',
      'Menjadi syarat kelayakan promosi ke jenjang Manager',
    ],
    targetAudience: 'Supervisor ke atas yang dicalonkan untuk jenjang kepemimpinan berikutnya',
    curriculum: [
      'Modul 1 — Fundamental Kepemimpinan & Self-Awareness',
      'Modul 2 — Pengambilan Keputusan & Manajemen Konflik',
      'Modul 3 — Coaching dan Pengembangan Tim',
      'Modul 4 — Studi Kasus Operasional Logistik & Presentasi Akhir',
    ],
    duration: '3 hari (± 24 jam efektif)',
    method: ['Kelas tatap muka', 'Studi kasus', 'Role play', 'Presentasi kelompok'],
    schedule: [
      {
        date: '12–14 Agustus 2026',
        location: 'Kamadjaja Training Center, Surabaya',
        quota: 25,
        registration: 'Daftar lewat HRIS > Training > Leadership Excellence',
      },
    ],
    certification:
      'Sertifikat kelulusan dari Kamadjaja Corporate University (KCU), menjadi salah satu syarat administratif untuk promosi ke jenjang Manager.',
    trainer: {
      name: 'Ibu Ludfiyanti',
      title: 'Department Head of Student Relations & Shared Services',
      bio: 'Berpengalaman lebih dari 15 tahun di bidang pengembangan SDM dan kepemimpinan pada industri logistik dan manufaktur.',
    },
  },
  {
    id: 'forklift-safety',
    name: 'Forklift Safety Certification',
    category: 'technical',
    objective:
      'Memastikan operator forklift memahami dan menerapkan standar keselamatan kerja sesuai SOP perusahaan dan regulasi K3 yang berlaku.',
    benefits: [
      'Menurunkan risiko kecelakaan kerja di area gudang',
      'Operator memenuhi syarat sertifikasi untuk mengoperasikan forklift secara resmi',
      'Meningkatkan efisiensi dan keamanan proses bongkar-muat',
    ],
    targetAudience: 'Staf operasional gudang yang bertugas atau akan bertugas sebagai operator forklift',
    curriculum: [
      'Teori dasar K3 dan regulasi keselamatan forklift',
      'Pengecekan harian (pre-operation check) dan perawatan dasar',
      'Praktik mengemudi dan manuver di area gudang',
      'Ujian praktik dan evaluasi akhir',
    ],
    duration: '1 hari (± 8 jam efektif, teori + praktik)',
    method: ['Teori di kelas', 'Praktik langsung di lapangan', 'Ujian praktik'],
    schedule: [
      {
        date: '5 Agustus 2026',
        location: 'Warehouse Cikarang',
        quota: 20,
        registration: 'Hubungi supervisor gudang masing-masing',
      },
    ],
    certification:
      'Sertifikat Operator Forklift bersertifikasi internal Kamadjaja Logistics, wajib dimiliki sebelum diizinkan mengoperasikan forklift secara mandiri. Berlaku 2 tahun dan perlu diperpanjang lewat re-sertifikasi.',
    trainer: {
      name: 'Bapak Ibrahim Huntoyungo',
      title: 'Safety & Warehouse Operations Trainer',
      bio: 'Bersertifikat K3 Umum (Kemnaker) dengan pengalaman operasional gudang lebih dari 10 tahun.',
    },
  },
  {
  id: 'ai-utilization-training',
  name: 'AI Utilization Training',
  category: 'digital',
  objective:
    'Membekali karyawan dengan pemahaman dasar hingga praktik penggunaan Artificial Intelligence (AI) untuk meningkatkan produktivitas, efisiensi kerja, dan kualitas pengambilan keputusan secara bertanggung jawab.',
  benefits: [
    'Meningkatkan produktivitas melalui otomatisasi tugas sehari-hari',
    'Memahami cara membuat prompt yang efektif untuk AI',
    'Mengoptimalkan penggunaan AI dalam pembuatan dokumen, analisis data, dan presentasi',
    'Memahami etika, keamanan data, dan batasan penggunaan AI di lingkungan kerja',
  ],
  targetAudience:
    'Seluruh karyawan yang ingin memanfaatkan AI untuk mendukung pekerjaan administratif, operasional, maupun analisis bisnis.',
  curriculum: [
    'Pengenalan Artificial Intelligence dan Generative AI',
    'Teknik Prompt Engineering untuk hasil AI yang optimal',
    'Pemanfaatan AI untuk dokumen, email, presentasi, dan analisis data',
    'Studi kasus penggunaan AI sesuai kebutuhan perusahaan',
    'Best practice, etika, dan keamanan penggunaan AI',
    'Praktik langsung menggunakan tools AI',
  ],
  duration: '1 hari (± 8 jam efektif, teori + praktik)',
  method: [
    'Sesi teori interaktif',
    'Demo penggunaan AI',
    'Hands-on practice',
    'Studi kasus dan diskusi',
  ],
  schedule: [
    {
      date: '12 Agustus 2026',
      location: 'Training Center Kamadjaja Logistics',
      quota: 30,
      registration: 'Daftar melalui HR Learning & Development atau atasan masing-masing',
    },
  ],
  certification:
    'Sertifikat Internal AI Utilization Training Kamadjaja Logistics yang menyatakan peserta telah mengikuti pelatihan pemanfaatan AI untuk mendukung produktivitas kerja.',
  trainer: {
    name: 'Bapak Jimmy Sudirgo',
    title: 'Digital Transformation & AI Trainer',
    bio: 'Praktisi Digital Transformation dengan pengalaman implementasi Artificial Intelligence di bidang logistik, supply chain, dan otomatisasi proses bisnis.',
  },
},
  {
    id: 'wms-tms-system',
    name: 'WMS & TMS System Training',
    category: 'technical',
    objective:
      'Membekali karyawan operasional dan admin dengan kemampuan menggunakan sistem Warehouse Management System (WMS) dan Transportation Management System (TMS) perusahaan secara benar dan efisien.',
    benefits: [
      'Mengurangi kesalahan input data operasional',
      'Mempercepat proses picking, packing, dan pengiriman',
      'Standarisasi cara kerja antar cabang/gudang',
    ],
    targetAudience: 'Staf admin gudang, staf operasional, dan karyawan baru di divisi terkait sistem WMS/TMS',
    curriculum: [
      'Pengenalan modul WMS: inbound, putaway, picking, packing',
      'Pengenalan modul TMS: perencanaan rute dan tracking pengiriman',
      'Simulasi input transaksi dan troubleshooting umum',
      'Sesi tanya-jawab dengan tim IT Application',
    ],
    duration: '2 hari (± 14 jam efektif)',
    method: ['Kelas tatap muka', 'Praktik langsung di sistem (hands-on)', 'Simulasi kasus'],
    schedule: [
      {
        date: '20–21 Agustus 2026',
        location: 'Kamadjaja Training Center, Surabaya (hybrid — tersedia link online)',
        quota: 30,
        registration: 'Daftar lewat HRIS > Training > WMS & TMS System Training',
      },
    ],
    certification:
      'Sertifikat partisipasi dari tim IT Application; tidak wajib untuk promosi, tetapi direkomendasikan sebagai bagian dari onboarding teknis.',
    trainer: {
      name: 'Bapak Alfan Hadi Permana',
      title: 'Department Head of Warehouse Management & Human Resource Management Application',
      bio: 'Tim yang mengembangkan dan memelihara sistem WMS, TMS, dan ERP internal perusahaan.',
    },
  },
  {
  id: 'excel-advanced',
  name: 'Microsoft Excel Advanced',
  category: 'digital',
  objective:
    'Meningkatkan kemampuan karyawan dalam mengolah data menggunakan Microsoft Excel untuk mendukung pelaporan dan analisis bisnis.',
  benefits: [
    'Mengolah data lebih cepat dan akurat',
    'Memahami penggunaan rumus dan fungsi lanjutan',
    'Membuat dashboard dan laporan otomatis',
  ],
  targetAudience:
    'Staf administrasi, finance, HR, dan operasional yang menggunakan Microsoft Excel.',
  curriculum: [
    'Advanced Formula (IF, INDEX, MATCH, XLOOKUP)',
    'Pivot Table & Pivot Chart',
    'Data Validation dan Conditional Formatting',
    'Dashboard dan visualisasi data',
    'Studi kasus sesuai pekerjaan',
  ],
  duration: '1 hari (± 8 jam efektif)',
  method: [
    'Teori',
    'Hands-on practice',
    'Studi kasus',
  ],
  schedule: [
    {
      date: '18 Agustus 2026',
      location: 'Training Center Kamadjaja Logistics',
      quota: 25,
      registration: 'Daftar melalui HR Learning & Development',
    },
  ],
  certification:
    'Sertifikat Microsoft Excel Advanced Training.',
  trainer: {
    name: 'Ibu Elok Nur Fauziyah',
    title: 'IT Business Solution',
    bio: 'Berpengalaman lebih dari 8 tahun dalam pelatihan Microsoft Office dan analisis data.',
  },
},
{
  id: 'effective-communication',
  name: 'Effective Communication Skills',
  category: 'soft-skill',
  objective:
    'Meningkatkan kemampuan komunikasi profesional untuk mendukung kolaborasi dan pelayanan kepada pelanggan.',
  benefits: [
    'Komunikasi lebih efektif dengan rekan kerja',
    'Mengurangi miskomunikasi',
    'Meningkatkan kemampuan presentasi dan negosiasi',
  ],
  targetAudience:
    'Seluruh karyawan.',
  curriculum: [
    'Dasar komunikasi efektif',
    'Active listening',
    'Komunikasi dalam tim',
    'Komunikasi dengan pelanggan',
    'Role play dan simulasi',
  ],
  duration: '1 hari (± 7 jam efektif)',
  method: [
    'Presentasi',
    'Diskusi kelompok',
    'Role play',
  ],
  schedule: [
    {
      date: '25 Agustus 2026',
      location: 'Meeting Room Head Office',
      quota: 30,
      registration: 'Melalui HR Learning & Development',
    },
  ],
  certification:
    'Sertifikat Effective Communication Skills.',
  trainer: {
    name: 'Bapak Hendra Wijaya',
    title: 'Corporate Soft Skills Trainer',
    bio: 'Trainer komunikasi dan leadership dengan pengalaman lebih dari 12 tahun.',
  },
},
{
  id: 'warehouse-inventory',
  name: 'Warehouse Inventory Management',
  category: 'technical',
  objective:
    'Memberikan pemahaman mengenai pengelolaan persediaan yang akurat untuk meningkatkan efisiensi operasional gudang.',
  benefits: [
    'Mengurangi selisih stok',
    'Meningkatkan akurasi inventory',
    'Memahami proses stock opname',
  ],
  targetAudience:
    'Warehouse Staff, Inventory Controller, dan Supervisor Gudang.',
  curriculum: [
    'Dasar inventory management',
    'FIFO, FEFO, dan LIFO',
    'Stock opname dan cycle counting',
    'Penggunaan Warehouse Management System (WMS)',
    'Studi kasus operasional gudang',
  ],
  duration: '1 hari (± 8 jam efektif)',
  method: [
    'Teori',
    'Praktik sistem',
    'Diskusi kasus',
  ],
  schedule: [
    {
      date: '30 Agustus 2026',
      location: 'Warehouse Cikarang',
      quota: 20,
      registration: 'Melalui Supervisor Gudang',
    },
  ],
  certification:
    'Sertifikat Warehouse Inventory Management.',
  trainer: {
    name: 'Bapak Johanis Reven Sahambangung',
    title: 'IT Business Solution / WMS & eWMS Apps Officer',
    bio: 'Berpengalaman dalam operasional warehouse dan implementasi WMS selama lebih dari 15 tahun.',
  },
},
{
  id: 'cyber-security-awareness',
  name: 'Cyber Security Awareness',
  category: 'it',
  objective:
    'Meningkatkan kesadaran karyawan terhadap ancaman keamanan siber serta praktik terbaik dalam melindungi data perusahaan.',
  benefits: [
    'Menghindari serangan phishing',
    'Melindungi data perusahaan',
    'Meningkatkan kesadaran keamanan digital',
  ],
  targetAudience:
    'Seluruh karyawan yang menggunakan komputer dan email perusahaan.',
  curriculum: [
    'Pengenalan cyber security',
    'Phishing dan social engineering',
    'Password management',
    'Keamanan email dan perangkat kerja',
    'Simulasi serangan siber',
  ],
  duration: '4 jam',
  method: [
    'Presentasi',
    'Demo',
    'Simulasi',
  ],
  schedule: [
    {
      date: '2 September 2026',
      location: 'Online via Microsoft Teams',
      quota: 50,
      registration: 'Melalui HR Learning & Development',
    },
  ],
  certification:
    'Sertifikat Cyber Security Awareness.',
  trainer: {
    name: 'Ibu Maurisha Fannani Saragih',
    title: 'WMS & eWMS Apps Officer / IT Security Specialist',
    bio: 'Memiliki sertifikasi CEH dan pengalaman di bidang keamanan informasi perusahaan.',
  },
},
{
  id: 'klog-access-training',
  name: 'KLOG Access Application Training',
  category: 'system',
  objective:
    'Memberikan pemahaman kepada karyawan mengenai penggunaan aplikasi KLOG Access untuk mendukung proses operasional, pengelolaan data, dan aktivitas kerja secara efektif sesuai prosedur perusahaan.',
  benefits: [
    'Memahami fungsi dan fitur utama aplikasi KLOG Access',
    'Mampu melakukan login, navigasi, dan penggunaan menu dengan benar',
    'Mengurangi kesalahan dalam penginputan dan pengelolaan data',
    'Meningkatkan efisiensi proses kerja melalui pemanfaatan aplikasi KLOG Access',
  ],
  targetAudience:
    'Karyawan baru maupun karyawan yang akan menggunakan aplikasi KLOG Access dalam aktivitas operasional sehari-hari.',
  curriculum: [
    'Pengenalan aplikasi KLOG Access dan fungsinya',
    'Login, pengaturan akun, dan hak akses pengguna',
    'Navigasi menu dan fitur utama',
    'Proses input, pencarian, dan pembaruan data',
    'Best practice penggunaan aplikasi serta troubleshooting dasar',
    'Simulasi penggunaan berdasarkan studi kasus operasional',
  ],
  duration: '4 jam (teori + praktik)',
  method: [
    'Presentasi',
    'Demo aplikasi',
    'Hands-on practice',
    'Studi kasus',
  ],
  schedule: [
    {
      date: '20 Agustus 2026',
      location: 'Training Room Head Office',
      quota: 25,
      registration: 'Melalui HR Learning & Development atau IT Support',
    },
  ],
  certification:
    'Sertifikat Internal KLOG Access Application Training sebagai bukti bahwa peserta telah memahami dasar penggunaan aplikasi KLOG Access.',
  trainer: {
    name: 'Siti Aminatus Zehroh',
    title: 'HR Apps Officer / IT Business Solution',
    bio: 'Berpengalaman dalam implementasi, pelatihan, dan dukungan pengguna aplikasi internal KLOG Access di lingkungan Kamadjaja Logistics.',
  },
},
];
