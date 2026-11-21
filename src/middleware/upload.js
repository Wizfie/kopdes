const multer = require('multer');
const path = require('path');
const fs = require('fs');

const uploadDir = path.join(__dirname, '../../public/uploads/products');
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, uploadDir);
  },
  filename: function (req, file, cb) {
    const ext = path.extname(file.originalname).toLowerCase();
    const uniqueSuffix = Date.now() + '-' + require('crypto').randomBytes(6).toString('hex');
    cb(null, 'prod-' + uniqueSuffix + ext);
  }
});

const fileFilter = (req, file, cb) => {
  const allowedTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
  const allowedExts = ['.jpg', '.jpeg', '.png', '.webp'];
  const ext = path.extname(file.originalname).toLowerCase();

  if (allowedTypes.includes(file.mimetype) && allowedExts.includes(ext)) {
    cb(null, true);
  } else {
    cb(new Error('Hanya file gambar (JPG, JPEG, PNG, WEBP) yang diizinkan!'), false);
  }
};

const uploadProductImage = multer({
  storage: storage,
  limits: {
    fileSize: 2 * 1024 * 1024 // Maks 2MB
  },
  fileFilter: fileFilter
});

/**
 * Hapus berkas foto produk. Menerima path web ("/uploads/products/x.png") atau
 * path disk dari multer. Hanya berkas di dalam folder upload produk yang boleh
 * dihapus, sehingga path aneh ("../../") tidak bisa menghapus berkas lain.
 */
function removeProductImage(fileRef) {
  if (!fileRef) return;
  const name = path.basename(String(fileRef));
  if (!/^prod-[\w.-]+$/.test(name)) return;
  const full = path.join(uploadDir, name);
  if (path.dirname(full) !== uploadDir) return;
  fs.unlink(full, () => {}); // berkas sudah tidak ada: abaikan
}

module.exports = {
  uploadProductImage,
  removeProductImage,
  uploadDir
};

