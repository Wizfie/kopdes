const express = require('express');
const { engine } = require('express-handlebars');
const session = require('express-session');
const MySQLStore = require('express-mysql-session')(session);
const path = require('path');
require('dotenv').config();

const hbsHelpers = require('./helpers/hbsHelpers');
const { attachAuthData } = require('./middleware/auth');
const { csrfProtection } = require('./middleware/csrf');
const routes = require('./routes');

const app = express();

// Di balik reverse proxy HTTPS (Nginx, Caddy, panel hosting) set TRUST_PROXY=1.
// Tanpa ini, di production cookie sesi `secure` tidak terkirim (Express
// mengira koneksi bukan HTTPS) sehingga login gagal, dan req.ip berisi IP proxy
// sehingga batas percobaan login menghitung semua pengguna sebagai satu IP.
if (process.env.TRUST_PROXY) {
  const value = process.env.TRUST_PROXY.trim();
  app.set('trust proxy', /^\d+$/.test(value) ? Number(value) : value);
}

// Info akun demo (nomor & password123 di footer, tombol "Coba Akun Demo" di
// login, tombol "Default: password123" di Kelola Pengguna) hanya untuk laptop/
// presentasi. Di production disembunyikan agar password tidak terpampang publik.
app.locals.showDemoInfo = process.env.NODE_ENV !== 'production';

// Info toko (nama, alamat, jam, telepon) untuk beranda, footer & struk
app.locals.store = require('./config/store');

// Jangan umumkan "X-Powered-By: Express"; pasang header keamanan dasar
app.disable('x-powered-by');
app.use(require('./middleware/securityHeaders'));

// Body Parser
app.use(express.urlencoded({ extended: true }));
app.use(express.json());

// Static Files
app.use(express.static(path.join(__dirname, '../public')));

// Template Engine (Handlebars)
app.engine('hbs', engine({
  extname: '.hbs',
  defaultLayout: 'main',
  layoutsDir: path.join(__dirname, 'views/layouts'),
  partialsDir: path.join(__dirname, 'views/partials'),
  helpers: hbsHelpers
}));
app.set('view engine', 'hbs');
app.set('views', path.join(__dirname, 'views'));

// Session Store (MySQL)
const pool = require('./config/database');

const sessionStoreOptions = {
  createDatabaseTable: true,
  schema: {
    tableName: 'sessions',
    columnNames: {
      session_id: 'session_id',
      expires: 'expires',
      data: 'data'
    }
  }
};

const sessionStore = new MySQLStore(sessionStoreOptions, pool);

app.use(session({
  key: 'kopdes_sid',
  secret: require('./config/sessionSecret').resolveSessionSecret(),
  store: sessionStore,
  resave: false,
  saveUninitialized: false,
  cookie: {
    maxAge: 1000 * 60 * 60 * 24, // 1 hari
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production'
  }
}));

// Attach Auth & Locals
app.use(attachAuthData);

// Simpan session sebelum redirect. Tanpa ini, flash message bisa tertinggal
// satu request karena penulisan ke session store berjalan asinkron.
app.use((req, res, next) => {
  const originalRedirect = res.redirect.bind(res);
  res.redirect = function (...args) {
    if (req.session && req.session.flash) {
      return req.session.save(() => originalRedirect(...args));
    }
    return originalRedirect(...args);
  };
  next();
});

// Proteksi CSRF untuk semua POST (kecuali webhook Midtrans); token tersedia di view
app.use(csrfProtection);

// Routes
app.use('/', routes);

// Global Error Handler
app.use((err, req, res, next) => {
  console.error('Unhandled Server Error:', err);
  res.status(500).render('public/500', {
    title: 'Terjadi Kesalahan Server',
    error: process.env.NODE_ENV === 'development' ? err.message : null
  });
});

module.exports = app;

