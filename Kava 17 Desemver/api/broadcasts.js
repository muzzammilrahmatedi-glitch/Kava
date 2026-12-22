const { getSessionFromRequest, requireAdmin } = require('../lib/auth');
const { listBroadcasts, addBroadcast, deleteBroadcast } = require('../lib/broadcast-store');

module.exports = async (req, res) => {
  if (req.method === 'GET') {
    // Semua user yang sudah login (admin & demo) boleh melihat broadcast.
    const session = getSessionFromRequest(req);
    if (!session) {
      res.status(401).json({ error: 'Belum login. Silakan login ulang.' });
      return;
    }
    try {
      // Admin boleh melihat juga broadcast yang sudah kedaluwarsa
      // (GET /api/broadcasts?all=1) untuk dikelola; user lain hanya yang aktif.
      const wantAll = req.query && req.query.all && session.role === 'admin';
      const broadcasts = await listBroadcasts({ includeExpired: !!wantAll });
      res.status(200).json({ broadcasts });
    } catch (err) {
      res.status(500).json({ error: 'Gagal mengambil broadcast: ' + err.message });
    }
    return;
  }

  // Membuat & menghapus broadcast khusus admin.
  const session = requireAdmin(req, res);
  if (!session) return;

  let body = req.body;
  if (!body || typeof body === 'string') {
    try {
      body = JSON.parse(body || '{}');
    } catch {
      body = {};
    }
  }

  if (req.method === 'POST') {
    const { title, message, pinned, durationHours, expiresAt: expiresAtRaw } = body;
    let { linkTitle, linkUrl } = body;
    if (!title || !message) {
      res.status(400).json({ error: 'Judul dan isi pesan wajib diisi.' });
      return;
    }

    // ---- Link (opsional) ----
    // Link tampil sebagai teks yang bisa diklik: "Judul Link" = tulisan yang
    // terlihat, "Link" = alamat tujuan. Aturan (dilonggarkan setelah UAT):
    //  - Dua-duanya kosong        -> tanpa link.
    //  - Hanya Link (URL) diisi   -> boleh; tulisan otomatis "Buka tautan".
    //  - Hanya Judul Link diisi   -> DITOLAK (tidak ada tujuan yang bisa diklik).
    //  - URL salah ditaruh di kolom Judul Link & kolom Link kosong -> otomatis
    //    ditukar (kasus yang terjadi saat UAT).
    linkTitle = (linkTitle || '').trim();
    linkUrl = (linkUrl || '').trim();
    const looksLikeUrl = (v) => /^(https?:\/\/|www\.)\S+$/i.test(v) || /^[^\s/]+\.[a-z]{2,}(\/\S*)?$/i.test(v);
    if (!linkUrl && linkTitle && looksLikeUrl(linkTitle)) {
      linkUrl = linkTitle;
      linkTitle = '';
    }
    if (linkTitle && !linkUrl) {
      res.status(400).json({ error: 'Judul Link sudah diisi tapi alamat Link masih kosong. Isi alamat Link-nya, atau kosongkan Judul Link.' });
      return;
    }
    let normalizedUrl = '';
    if (linkUrl) {
      normalizedUrl = linkUrl;
      if (!/^https?:\/\//i.test(normalizedUrl)) normalizedUrl = 'https://' + normalizedUrl;
      try {
        // eslint-disable-next-line no-new
        new URL(normalizedUrl);
      } catch {
        res.status(400).json({ error: 'Link tidak valid. Contoh: www.absensi.com atau https://absensi.com' });
        return;
      }
      if (!linkTitle) linkTitle = 'Buka tautan';
    }

    // ---- Masa tampil (opsional) ----
    // durationHours: angka jam dari sekarang (mis. 24 = 1 hari), atau
    // expiresAt: tanggal-jam spesifik (ISO) untuk pilihan "custom".
    // Dua-duanya kosong = tampil terus sampai dihapus admin.
    let expiresAt = null;
    if (expiresAtRaw) {
      const t = new Date(expiresAtRaw);
      if (Number.isNaN(t.getTime())) {
        res.status(400).json({ error: 'Tanggal/jam kedaluwarsa tidak valid.' });
        return;
      }
      if (t.getTime() <= Date.now()) {
        res.status(400).json({ error: 'Tanggal/jam kedaluwarsa harus di masa depan.' });
        return;
      }
      expiresAt = t.toISOString();
    } else if (Number(durationHours) > 0) {
      expiresAt = new Date(Date.now() + Number(durationHours) * 3600 * 1000).toISOString();
    }

    try {
      const broadcast = await addBroadcast({
        title: title.trim(),
        message: message.trim(),
        createdBy: session.email,
        pinned: !!pinned,
        linkTitle: normalizedUrl ? linkTitle : '',
        linkUrl: normalizedUrl,
        expiresAt,
      });
      res.status(200).json({ success: true, broadcast });
    } catch (err) {
      res.status(500).json({ error: 'Gagal menyimpan broadcast: ' + err.message });
    }
    return;
  }

  if (req.method === 'DELETE') {
    const { id } = body;
    if (!id) {
      res.status(400).json({ error: 'id wajib diisi.' });
      return;
    }
    try {
      const ok = await deleteBroadcast(id);
      if (!ok) {
        res.status(404).json({ error: 'Data tidak ditemukan.' });
        return;
      }
      res.status(200).json({ success: true });
    } catch (err) {
      res.status(500).json({ error: 'Gagal menghapus: ' + err.message });
    }
    return;
  }

  res.status(405).json({ error: 'Method not allowed' });
};
