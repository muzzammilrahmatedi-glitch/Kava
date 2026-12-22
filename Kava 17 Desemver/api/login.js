const { createSessionCookie } = require('../lib/auth');
const { findUserByEmail, verifyPassword } = require('../lib/user-store');

module.exports = async (req, res) => {
  if (req.method !== 'POST') {
    res.status(405).json({ success: false, message: 'Method not allowed' });
    return;
  }

  let body = req.body;
  if (!body || typeof body === 'string') {
    try {
      body = JSON.parse(body || '{}');
    } catch {
      body = {};
    }
  }

  const email = (body.email || '').trim().toLowerCase();
  const password = body.password || '';

  if (!email || !password) {
    res.status(400).json({ success: false, message: 'Email dan password wajib diisi.' });
    return;
  }

  let user;
  try {
    user = await findUserByEmail(email);
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
    return;
  }

  if (!user || !verifyPassword(password, user.passwordHash)) {
    // Sengaja pesan generik supaya tidak bocor info user mana yang terdaftar.
    res.status(401).json({ success: false, message: 'Email atau password salah.' });
    return;
  }

  try {
    const cookie = createSessionCookie(user);
    res.setHeader('Set-Cookie', cookie);
    res.status(200).json({
      success: true,
      email: user.email,
      name: user.name || user.email,
      role: user.role || 'demo',
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};
