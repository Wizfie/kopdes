/**
 * Paginasi sederhana berbasis ?page=N. Filter lain di query string dibawa
 * ke link halaman berikut/sebelumnya.
 *
 *   const pg = pageParams(req);                       // { page, perPage, offset }
 *   const pagination = buildPagination(req, pg, total); // untuk partial {{> pagination}}
 */
const DEFAULT_PER_PAGE = 25;

function pageParams(req, perPage = DEFAULT_PER_PAGE) {
  const page = Math.max(1, parseInt(req.query.page, 10) || 1);
  return { page, perPage, offset: (page - 1) * perPage };
}

function pageUrl(req, page) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(req.query)) {
    if (key === 'page' || value === undefined || value === '') continue;
    params.set(key, Array.isArray(value) ? value[0] : String(value));
  }
  if (page > 1) params.set('page', String(page));
  const qs = params.toString();
  return req.baseUrl + req.path + (qs ? `?${qs}` : '');
}

function buildPagination(req, { page, perPage }, total) {
  const totalPages = Math.max(1, Math.ceil(total / perPage));
  const current = Math.min(page, totalPages);
  return {
    page: current,
    totalPages,
    total,
    from: total === 0 ? 0 : (current - 1) * perPage + 1,
    to: Math.min(current * perPage, total),
    prevUrl: current > 1 ? pageUrl(req, current - 1) : null,
    nextUrl: current < totalPages ? pageUrl(req, current + 1) : null,
    show: totalPages > 1
  };
}

/**
 * Jalankan query daftar dengan paginasi. `baseSql` = SELECT ... WHERE ... (tanpa
 * ORDER BY/LIMIT), `orderBy` = mis. 'o.created_at DESC'.
 */
/**
 * Posisi kata FROM di tingkat teratas query (bukan di dalam subquery kolom,
 * mis. "(SELECT COUNT(*) FROM order_items ...)"). -1 bila tidak ketemu.
 */
function topLevelFromIndex(sql) {
  let depth = 0;
  for (let i = 0; i < sql.length; i++) {
    const ch = sql[i];
    if (ch === '(') depth++;
    else if (ch === ')') depth--;
    else if (depth === 0 && /\s/.test(ch) && /^\sFROM\s/i.test(sql.slice(i, i + 6))) return i + 1;
  }
  return -1;
}

async function paginatedQuery(pool, req, baseSql, params, orderBy, perPage) {
  const pg = pageParams(req, perPage);
  // Hitung total dari "FROM ... WHERE ..." yang sama. (Membungkus query sebagai
  // subquery gagal bila ada nama kolom ganda, mis. o.* + alias customer_name.)
  const fromIdx = topLevelFromIndex(baseSql);
  if (fromIdx < 0) throw new Error('paginatedQuery: FROM tingkat atas tidak ditemukan');
  const [[{ total }]] = await pool.query(`SELECT COUNT(*) AS total ${baseSql.slice(fromIdx)}`, params);
  const pagination = buildPagination(req, pg, Number(total));
  const offset = (pagination.page - 1) * pg.perPage;
  const [rows] = await pool.query(`${baseSql} ORDER BY ${orderBy} LIMIT ? OFFSET ?`, [...params, pg.perPage, offset]);
  return { rows, pagination };
}

module.exports = { DEFAULT_PER_PAGE, pageParams, buildPagination, paginatedQuery, topLevelFromIndex };
