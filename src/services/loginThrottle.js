/**
 * Pembatas percobaan login (anti tebak-password), disimpan di memori proses.
 *
 * - Per AKUN: 5 kali gagal dalam 15 menit -> akun dikunci 15 menit.
 *   Kunci akun (accountKey) dibuat oleh pemanggil dengan accountKeyFor():
 *   "user:<id>" bila akun ditemukan, sehingga username, email, dan nomor HP
 *   milik orang yang sama berbagi jatah yang sama (tidak bisa mendapat 3x
 *   percobaan dengan berganti jenis isian). Isian yang tidak cocok dengan akun
 *   mana pun memakai "ident:<isian ternormalisasi>".
 * - Per alamat IP: 20 kali gagal dalam 15 menit -> IP dikunci 15 menit
 *   (mencegah satu perangkat mencoba banyak akun).
 * - Login berhasil menghapus hitungan untuk akun tersebut.
 *
 * Catatan: hitungan hilang bila server di-restart dan tidak dibagi antar
 * proses. Cukup untuk satu server toko; untuk banyak server pakai store bersama.
 */
const WINDOW_MS = 15 * 60 * 1000;
const LOCK_MS = 15 * 60 * 1000;
const LIMITS = { account: 5, ip: 20 };

const entries = new Map(); // key -> { count, firstAt, lockedUntil }

/** Kunci akun: per user bila ditemukan, selain itu per isian ternormalisasi. */
function accountKeyFor(user, normalizedIdentifier) {
  return user ? `user:${user.id}` : `ident:${normalizedIdentifier || ''}`;
}

function keysFor(accountKey, ip) {
  return [
    { key: `acct:${accountKey}`, limit: LIMITS.account },
    { key: `ip:${ip || 'unknown'}`, limit: LIMITS.ip }
  ];
}

/** Sisa detik penguncian (0 = boleh mencoba). */
function lockedSeconds(accountKey, ip, now = Date.now()) {
  let remaining = 0;
  for (const { key } of keysFor(accountKey, ip)) {
    const e = entries.get(key);
    if (e && e.lockedUntil > now) {
      remaining = Math.max(remaining, Math.ceil((e.lockedUntil - now) / 1000));
    }
  }
  return remaining;
}

function recordFailure(accountKey, ip, now = Date.now()) {
  for (const { key, limit } of keysFor(accountKey, ip)) {
    let e = entries.get(key);
    if (!e || now - e.firstAt > WINDOW_MS) {
      e = { count: 0, firstAt: now, lockedUntil: 0 };
    }
    e.count += 1;
    if (e.count >= limit) {
      e.lockedUntil = now + LOCK_MS;
      e.count = 0;
      e.firstAt = now;
    }
    entries.set(key, e);
  }
}

function recordSuccess(accountKey) {
  entries.delete(`acct:${accountKey}`);
}

function reset() {
  entries.clear();
}

// Bersihkan entri lama secara berkala agar memori tidak terus bertambah
const cleanup = setInterval(() => {
  const now = Date.now();
  for (const [key, e] of entries) {
    if (e.lockedUntil <= now && now - e.firstAt > WINDOW_MS) entries.delete(key);
  }
}, 5 * 60 * 1000);
if (cleanup.unref) cleanup.unref();

module.exports = { accountKeyFor, lockedSeconds, recordFailure, recordSuccess, reset, LIMITS };
