/**
 * Peran pengguna dan label tampilannya.
 *  - admin      : pengurus koperasi, mengelola semua data
 *  - supervisor : "Pengawas" — melihat semua data panel admin dan mengekspor
 *                 laporan, tetapi TIDAK boleh mengubah apa pun
 *  - cashier    : kasir (POS & kelola pesanan)
 *  - customer   : pelanggan
 */
const ROLES = ['admin', 'supervisor', 'cashier', 'customer'];

const ROLE_LABELS = {
  admin: 'Admin',
  supervisor: 'Pengawas',
  cashier: 'Kasir',
  customer: 'Pelanggan'
};

// Peran yang membuka panel /admin (Pengawas hanya-lihat)
const PANEL_ROLES = ['admin', 'supervisor'];

function roleLabel(role) {
  return ROLE_LABELS[role] || 'Pelanggan';
}

// Halaman awal setelah login / saat akses ditolak
function homePathFor(role) {
  if (PANEL_ROLES.includes(role)) return '/admin';
  if (role === 'cashier') return '/kasir';
  return '/katalog';
}

module.exports = { ROLES, ROLE_LABELS, PANEL_ROLES, roleLabel, homePathFor };
