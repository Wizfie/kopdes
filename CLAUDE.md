# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

Kopdes Merah Putih POS: a village-cooperative grocery (sembako) POS with a customer catalog and pre-order flow. Node.js + Express (CommonJS), MySQL 8 via `mysql2/promise`, server-rendered Handlebars views, Tailwind via CDN (no frontend build step). UI text, routes, flash messages and code comments are in **Indonesian**; keep new user-facing strings in Indonesian.

## Commands

On Windows PowerShell use `npm.cmd` instead of `npm` (the `npm` shim is often blocked by execution policy).

```powershell
npm.cmd install
npm.cmd run dev          # node --watch src/server.js (http://localhost:3000)
npm.cmd start
npm.cmd run db:setup     # migrate (schema.sql + migration-units.js) then seed demo data
npm.cmd run db:migrate   # idempotent; safe to rerun
npm.cmd run db:import    # import kopdes_merah_putih.sql only if `products` table doesn't exist yet
npm.cmd test             # run-tests, test-new-features, test-payment, test-stock-integrity, test-auth-security, test-buy-units, test-maintenance, test-snap-lock
node scripts/build-panduan.js   # regenerate panduan.html from README.md
```

`jalankan.bat` = npm install (if needed) → `scripts/import-sql.js` → `npm start`.

Tests are plain Node scripts using `assert` (no test framework) and run **against the real MySQL database from `.env`** — MySQL must be running and seeded. Run a single suite directly: `node src/tests/run-tests.js`, `node src/tests/test-new-features.js`, `node src/tests/test-payment.js`, `node src/tests/test-stock-integrity.js`, `node src/tests/test-auth-security.js`, `node src/tests/test-buy-units.js`, `node src/tests/test-maintenance.js`, `node src/tests/test-snap-lock.js`, `node src/tests/test-preorder-deduction.js`, `node src/tests/test-http.js` (the last two are not part of `npm test`). There is no linter configured.

Demo accounts (password `password123`): admin `081200000001`, kasir `081200000002`, pelanggan `081200000003`. Login ID is the WhatsApp phone number.

## Architecture

- `src/server.js` → `src/app.js` (Express app, exported separately so tests can mount it). Sessions are stored in MySQL (`sessions` table, `express-mysql-session` sharing the pool from `src/config/database.js`; pool uses `dateStrings: true`).
- `app.js` wraps `res.redirect` to `req.session.save()` first when a flash exists — flash messages are set via `req.session.flash = { type, message }` and consumed in `attachAuthData`.
- `src/middleware/auth.js`: `attachAuthData` (runs on every request: re-reads the session user from the DB — deactivated/deleted accounts are logged out, role/name changes apply immediately — then `currentUser`, cart count from `req.session.cart`, customer "Siap diambil" notifications, flash, `currentPath`), plus `isAuthenticated`, `requireRole(...roles)`, `redirectIfAuthenticated`.
- **CSRF** (`src/middleware/csrf.js`, mounted globally): every POST needs the session token. **Every new `<form method="POST">` must include `{{> csrf}}`**; `fetch()` POSTs send header `X-CSRF-Token` read from `<meta name="csrf-token">` (in both layouts). Only `/api/midtrans/notification` is exempt. Multipart upload routes are checked after multer via `verifyCsrf` in `src/routes/admin.js` — a new upload route must be added to `MULTIPART_UPLOAD_PATHS` and use it. Logout is `POST /logout` only.
- Production behind an HTTPS reverse proxy needs `TRUST_PROXY=1` (`app.js`), otherwise the `secure` session cookie is never sent (login breaks) and `req.ip` is the proxy's. Deployment checklist: `docs/PRODUKSI.md`.
- Login (`authController`): `safeRedirect()` only allows local paths; `startUserSession()` regenerates the session id (keeps the guest cart); `src/services/loginThrottle.js` locks a phone after 5 failures / an IP after 20 in 15 min (in-memory, resets on restart).
- Never put user-controlled text (names, notes) inside inline JS attributes like `onclick="confirm('{{name}}')"` — HTML escaping doesn't protect JS strings there.
- Shared utilities in `src/utils/`: `time.js` (store-timezone dates — **never use `toISOString().slice(0,10)` for calendar dates**, it is UTC; zone from `APP_TIMEZONE`, default Asia/Jakarta), `orderNumber.js` (crypto-random order numbers), `phone.js` (`normalizePhone` → `08…`, used by register/login/admin), `http.js` (`redirectBack` instead of the deprecated `res.redirect('back')`; `userMessage(err, fallback)` hides DB/network errors from flash messages), `pagination.js` (`paginatedQuery` — 25 rows, `{{> pagination pagination=pagination}}`). `src/middleware/securityHeaders.js` sets basic security headers (no full CSP yet because of the Tailwind CDN, inline scripts and Midtrans Snap). Product photos are removed via `removeProductImage()` when replaced or when saving fails.
- Routes (`src/routes/index.js`): `/` auth + customer, `/kasir` (cashier & admin; uses `admin` layout), `/admin` (admin), `POST /api/midtrans/notification` (public webhook). Controllers in `src/controllers/` hold the SQL directly (no model layer; always parameterized queries).
- Roles: `admin`, `cashier`, `customer`. **Admin must not perform POS transactions** — enforced server-side by `cashierOnly` in `src/routes/cashier.js` (returns 403 JSON for XHR), not just hidden in UI. Cashiers have no access to the customer catalog.
- Views: `src/views/{admin,cashier,customer,public,auth}`, layouts `main` / `admin` / `print` (receipts use `@media print`). Handlebars helpers in `src/helpers/hbsHelpers.js`.
- **Responsive:** every page must work at ~360px (phone), 768px (tablet) and desktop without horizontal page scroll. Data tables use `class="rtable"` + `data-label="<column>"` on each `<td>` (`data-full` = full-width cell); below 1024px each row becomes a card via `partials/responsive-table-style.hbs` (included in both layouts) — new tables must follow this instead of relying on `overflow-x-auto`. Mobile nav wraps (`flex-wrap`), never hides items off-screen.
- Demo-only UI (footer demo accounts, login "Coba Akun Demo", "Default: password123" buttons) is wrapped in `{{#if @root.showDemoInfo}}`; `app.locals.showDemoInfo` is false when `NODE_ENV=production`.
- Uploads: `src/middleware/upload.js` (multer) → `public/uploads/products/`.

### Domain invariants

- **Stock is one number** (`products.stock`) always in retail units (pcs). `bulk_unit` / `bulk_content` are display-only (`formatStock()` renders e.g. "2 karung 3 pcs"). Never introduce a separate bulk stock.
- **Ecer / grosir** for both POS and customers goes through `src/services/orderLines.js` (`buildLine`, `mergeLines`, `totalsByProduct`, `insertOrderItem`). Quantities are stored in pcs; grosir requires `bulk_unit` + `bulk_content > 1` and a multiple of `bulk_content`; bulk price = `price × bulk_content`, no discount. Lines are merged per product **and mode** (ecer and grosir stay separate lines) but stock is checked against the per-product total. `order_items` snapshots `unit_mode`, `unit_name`, `bulk_unit`, `bulk_content` (migration `migration-order-units.js`) so receipts show "2 karung (10 pcs)" via the `lineQty` / `linePrice` helpers. POS sends `{productId, quantity (pcs), unitMode}`; customer forms send `{productId, mode, quantity (in the chosen unit)}` and the session cart stores `{productId, mode, quantity (pcs)}`.
- Stock-changing operations use `START TRANSACTION` + `SELECT ... FOR UPDATE` to prevent overselling, and every change writes a `stock_movements` row (`in`/`out`/`adjustment`/`return`). Order-related stock goes through `src/services/stock.js`: `deductStock()` (conditional `stock >= qty`, throws to roll back) and `restoreOrderStock()` (returns the net `out − return` logged for that order, so it's idempotent and works for every order type). `adjustment` rows always store the signed delta. The admin product edit form posts `stock_original`; the server keeps the DB stock when the admin didn't change it and rejects a change if the stock moved since the form was opened. POS merges cart lines of the same product before checking stock.
- **Mixed Ready + Pre-Order orders with staged pickup.** At checkout/POS, `orderLines.splitByStock()` splits each line: the part covered by stock is `fulfillment='ready'` (stock deducted now, `prepared_at` set), the rest is `'preorder'` (deducted later). Grosir lines are split in multiples of `bulk_content` and processed before ecer. `order_type='preorder'` whenever any line is pre-order; `estimated_ready_at` = now + 4 days. `order_items.picked_up_at` records handover per line; `lineStatus()` gives `diambil | siap | menunggu` for receipts. POS orders are identified by `user_id IS NULL`; a paid POS sale marks ready lines picked immediately. Migration: `src/db/migration-fulfillment.js` (also normalises legacy rows idempotently). Order numbers prefixed `POS-`, `PO-OFF-` or `ORD-`.
- Order `status` values are Indonesian ENUM strings: `Menunggu konfirmasi`, `Diproses`, `Siap diambil`, `Sebagian diambil`, `Selesai`, `Dibatalkan`. `payment_status` ∈ `pending|paid|cancelled`; `payment_method` ∈ `cash|qris_simulasi|transfer_simulasi|midtrans`. Transitions are forward-only and `Selesai`/`Dibatalkan` are final (`src/services/orderStatus.js`); all status changes go through `transitionOrder()` in `cashierController.js`: `Diproses` = accepted (no stock change); `Siap diambil` = pre-order lines ready (deducts all waiting pre-order lines once, fails if stock is short); requesting `Selesai` = **hand over every prepared, unpicked line** — result is `Sebagian diambil` if pre-order lines still wait, else `Selesai`; cash is marked paid on first handover, unpaid Midtrans orders can't be handed over; `Dibatalkan` restores stock and is **only allowed from `Menunggu konfirmasi`** (once processed, an order can't be cancelled). UI wording avoids "barang datang/tiba"; waiting pre-order lines are labelled "Belum siap". Revenue = `revenueCondition()` (paid **and** not cancelled) — use it for every omzet query.
- **Payments** live in `src/services/payment.js`. **Never call the Midtrans API inside a DB transaction that holds `FOR UPDATE` locks** (a slow gateway would block every other sale of those products): customer checkout stores the order without a token and `paymentPage` creates it (conditional `UPDATE … WHERE snap_token IS NULL`); the POS creates it right after `commit` and, if that fails, `cancelUnpaidOrder()` cancels the sale and restores stock (covered by `test-snap-lock.js`). Customer (online) checkout rejects `cash` — online orders must use qris/transfer/ewallet (or demo simulation); cash exists only in the POS. `transitionOrder()` refuses `Diproses`/`Siap diambil`/`Selesai` while a non-cash order is unpaid (`requiresPaymentFirst`); the orders table shows "Menunggu pembayaran" instead of action buttons (`awaitingPayment` helper). Users pick `cash | qris | transfer | ewallet`; `resolvePaymentChoice()` stores non-cash as `payment_method='midtrans'` + `payment_channel` and Snap is restricted via `enabled_payments`. Only Midtrans may mark an order paid: the webhook and `syncOrderWithMidtrans()` (status API, called on popup close, order pages, "Cek Bayar") both go through `applyMidtransStatus()`, which checks the amount, never cancels paid/finished orders, and restores stock from the `stock_movements` net. Simulated methods (`qris_simulasi`, `transfer_simulasi`, `confirmSimulatedPayment`) work only with `PAYMENT_DEMO_MODE=true`. Midtrans keys come only from `.env` (`src/config/midtrans.js`): `MIDTRANS_SERVER_KEY` = the dashboard's "API Key" (used for Snap / status API), `MIDTRANS_SIGNATURE_KEY` = "Signature Secret Key" (webhook signature; falls back to the server key, and either is accepted). Display labels: `paymentLabel` helper.

### Database schema changes

`src/db/schema.sql` uses `CREATE TABLE IF NOT EXISTS`. MySQL 8 lacks `ADD COLUMN IF NOT EXISTS`, so new columns go in an idempotent migration that checks `INFORMATION_SCHEMA.COLUMNS` first (pattern: `src/db/migration-units.js`, invoked from `migrate.js`). `kopdes_merah_putih.sql` is a separate full dump used by `import-sql.js` — keep it in sync if the schema changes.

## Docs

`panduan.html` is generated from `README.md` by `scripts/build-panduan.js` — do not edit it by hand; edit README and regenerate.
