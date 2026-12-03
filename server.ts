import crypto from 'crypto';
import dotenv from 'dotenv';
import express from 'express';
import fs from 'fs';
import http from 'http';
import multer from 'multer';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import { WebSocket, WebSocketServer } from 'ws';
import {
  createSessionToken,
  getEnvAdminPassword,
  hasConfiguredAdmin,
  hashPassword,
  requireAdminAuth,
  verifyPasswordHash,
  verifySessionToken,
  verifyTimingSafeString,
} from './server/auth.ts';
import { db, getAllSettings, initDatabase } from './server/db.ts';
import {
  createProviderCheckoutSession,
  getGatewayReadiness,
  mapMidtransStatus,
  mapXenditStatus,
  verifyMidtransSignature,
  verifyXenditCallbackToken,
} from './server/payment.ts';

dotenv.config();
initDatabase();

const app = express();
const httpServer = http.createServer(app);
const PORT = 3000;
const UPLOAD_DIR = path.resolve(process.cwd(), 'uploads');

interface AuthenticatedSocket extends WebSocket {
  isAuthenticated?: boolean;
  adminUser?: string;
}

const wss = new WebSocketServer({ server: httpServer, path: '/ws/admin' });

wss.on('connection', (ws: AuthenticatedSocket) => {
  ws.isAuthenticated = false;
  const authTimer = setTimeout(() => {
    if (!ws.isAuthenticated && ws.readyState === WebSocket.OPEN) {
      ws.close(4001, 'Auth timeout');
    }
  }, 10000);

  ws.on('message', (raw) => {
    try {
      const msg = JSON.parse(raw.toString()) as { type?: string; token?: string };
      if (msg.type === 'auth' && typeof msg.token === 'string') {
        const payload = verifySessionToken(msg.token.trim());
        if (!payload) {
          ws.send(JSON.stringify({ type: 'auth:error', error: 'Sesi admin tidak valid.' }));
          ws.close(4003, 'Unauthorized');
          return;
        }
        ws.isAuthenticated = true;
        ws.adminUser = payload.username;
        clearTimeout(authTimer);
        ws.send(JSON.stringify({ type: 'auth:ok', username: payload.username }));
      } else if (msg.type === 'ping' && ws.isAuthenticated) {
        ws.send(JSON.stringify({ type: 'pong' }));
      }
    } catch {
      // Ignore malformed messages
    }
  });

  ws.on('close', () => {
    clearTimeout(authTimer);
  });
});

function broadcastAdminEvent(eventType: string, payload: unknown) {
  const serialized = JSON.stringify({ type: eventType, data: payload, ts: Date.now() });
  for (const client of wss.clients) {
    const authClient = client as AuthenticatedSocket;
    if (authClient.isAuthenticated && authClient.readyState === WebSocket.OPEN) {
      authClient.send(serialized);
    }
  }
}

if (!fs.existsSync(UPLOAD_DIR)) {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
}

app.use(express.json({ limit: '5mb' }));

// Serve uploaded images safely
app.get('/uploads/:filename', (req, res) => {
  const filename = path.basename(req.params.filename);
  const resolved = path.resolve(UPLOAD_DIR, filename);
  if (!resolved.startsWith(UPLOAD_DIR + path.sep) || !fs.existsSync(resolved)) {
    res.status(404).json({ error: 'File tidak ditemukan.' });
    return;
  }
  res.sendFile(resolved);
});

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const allowed = ['image/jpeg', 'image/png', 'image/webp'];
    if (allowed.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Format gambar harus JPG, PNG, atau WEBP.'));
    }
  },
});

function formatMenuRow(row: Record<string, unknown>) {
  let options: string[] = [];
  try {
    const parsed = JSON.parse(String(row.options_json || '[]'));
    if (Array.isArray(parsed)) options = parsed.map(String);
  } catch {
    options = [];
  }
  const stockVal =
    row.stock === null || row.stock === undefined ? null : Math.max(0, Math.floor(Number(row.stock)));
  return {
    id: Number(row.id),
    category_id: Number(row.category_id),
    category_name: row.category_name ? String(row.category_name) : undefined,
    category_slug: row.category_slug ? String(row.category_slug) : undefined,
    name: String(row.name),
    description: String(row.description || ''),
    price: Number(row.price),
    image_url: String(row.image_url || ''),
    is_favorite: Boolean(row.is_favorite),
    is_available: Boolean(row.is_available),
    stock: stockVal,
    options,
    created_at: String(row.created_at || ''),
  };
}

function formatOrderRow(row: Record<string, unknown>, imageMap?: Map<number, string>) {
  let items: Array<Record<string, unknown>> = [];
  try {
    const parsed = JSON.parse(String(row.items_json || '[]'));
    if (Array.isArray(parsed)) items = parsed;
  } catch {
    items = [];
  }
  const enrichedItems = items.map((item) => {
    const existingUrl = typeof item.image_url === 'string' ? item.image_url : '';
    const lookupUrl = imageMap ? imageMap.get(Number(item.menu_id)) || '' : '';
    return {
      ...item,
      image_url: existingUrl || lookupUrl,
    };
  });
  return {
    id: Number(row.id),
    order_number: String(row.order_number),
    customer_name: String(row.customer_name),
    customer_whatsapp: String(row.customer_whatsapp),
    order_method: String(row.order_method),
    table_code: row.table_code ? String(row.table_code) : null,
    table_name: row.table_name ? String(row.table_name) : null,
    delivery_address: row.delivery_address ? String(row.delivery_address) : null,
    payment_method: String(row.payment_method),
    payment_status: String(row.payment_status || 'pending'),
    payment_provider: String(row.payment_provider || 'manual'),
    status: String(row.status),
    subtotal: Number(row.subtotal),
    total: Number(row.total),
    notes: String(row.notes || ''),
    items: enrichedItems,
    created_at: String(row.created_at || ''),
  };
}

function getRequestBaseUrl(req: express.Request, settings: Record<string, string>): string {
  const prodUrl = String(settings.production_url || '').trim().replace(/\/+$/, '');
  if (settings.deployment_mode === 'production' && prodUrl) {
    return prodUrl;
  }
  const forwardedProto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim();
  const protocol = forwardedProto === 'https' || req.secure ? 'https' : 'http';
  const host = req.get('host') || `localhost:${PORT}`;
  return `${protocol}://${host}`;
}

function getMenuImageMap(): Map<number, string> {
  const rows = db.prepare('SELECT id, image_url FROM menu_items').all() as Array<{
    id: number;
    image_url: string;
  }>;
  const map = new Map<number, string>();
  for (const r of rows) {
    if (r.image_url) map.set(r.id, r.image_url);
  }
  return map;
}

function slugify(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-');
}

// ---------------- PUBLIC API ROUTES ----------------

app.get('/api/health', (_req, res) => {
  res.json({ ok: true });
});

app.get('/api/settings', (_req, res) => {
  res.json(getAllSettings());
});

app.get('/api/payments/public-status', (req, res) => {
  const settings = getAllSettings();
  const readiness = getGatewayReadiness(settings, getRequestBaseUrl(req, settings));
  res.json({
    provider: readiness.provider,
    mode: readiness.mode,
    enabled: readiness.enabled,
    configured: readiness.configured,
  });
});

app.get('/api/categories', (_req, res) => {
  const rows = db
    .prepare('SELECT id, name, slug, sort_order FROM categories ORDER BY sort_order ASC, id ASC')
    .all();
  res.json(rows);
});

app.get('/api/menu', (_req, res) => {
  const rows = db
    .prepare(
      `SELECT m.*, c.name as category_name, c.slug as category_slug
       FROM menu_items m
       JOIN categories c ON m.category_id = c.id
       ORDER BY c.sort_order ASC, m.is_favorite DESC, m.id ASC`
    )
    .all() as Array<Record<string, unknown>>;
  res.json(rows.map(formatMenuRow));
});

app.get('/api/tables', (_req, res) => {
  const rows = db
    .prepare('SELECT id, code, name, area, capacity, active, created_at FROM tables WHERE active = 1 ORDER BY code ASC')
    .all() as Array<Record<string, unknown>>;
  res.json(
    rows.map((row) => ({
      id: Number(row.id),
      code: String(row.code),
      name: String(row.name),
      area: String(row.area || ''),
      capacity: Number(row.capacity || 4),
      active: Boolean(row.active),
      created_at: String(row.created_at),
    }))
  );
});

app.get('/api/tables/:code', (req, res) => {
  const code = String(req.params.code || '').trim().toUpperCase();
  if (!code) {
    res.status(400).json({ error: 'Kode meja tidak valid.' });
    return;
  }
  const row = db
    .prepare('SELECT id, code, name, area, capacity, active, created_at FROM tables WHERE UPPER(code) = ?')
    .get(code) as Record<string, unknown> | undefined;

  if (!row || !row.active) {
    res.status(404).json({ error: 'Meja tidak ditemukan atau sedang nonaktif.' });
    return;
  }

  res.json({
    id: Number(row.id),
    code: String(row.code),
    name: String(row.name),
    area: String(row.area || ''),
    capacity: Number(row.capacity || 4),
    active: Boolean(row.active),
    created_at: String(row.created_at),
  });
});

app.post('/api/orders', (req, res) => {
  const body = req.body as {
    customer_name?: string;
    customer_whatsapp?: string;
    order_method?: string;
    table_code?: string | null;
    delivery_address?: string | null;
    payment_method?: string;
    notes?: string;
    items?: Array<{
      menu_id: number;
      quantity: number;
      selected_option?: string;
      note?: string;
    }>;
  };

  const customerName = String(body.customer_name || '').trim();
  const customerWhatsapp = String(body.customer_whatsapp || '').trim();
  const orderMethod = String(body.order_method || '').trim();
  const paymentMethod = String(body.payment_method || '').trim();
  const notes = String(body.notes || '').trim().slice(0, 500);
  const rawItems = Array.isArray(body.items) ? body.items : [];

  if (customerName.length < 2) {
    res.status(400).json({ error: 'Nama pelanggan wajib diisi minimal 2 karakter.' });
    return;
  }
  if (!/^[0-9+\-\s]{8,20}$/.test(customerWhatsapp)) {
    res.status(400).json({ error: 'Nomor WhatsApp pelanggan tidak valid.' });
    return;
  }
  if (!['dine_in', 'takeaway', 'delivery'].includes(orderMethod)) {
    res.status(400).json({ error: 'Metode pemesanan tidak valid.' });
    return;
  }
  if (!['cod', 'qris', 'gateway'].includes(paymentMethod)) {
    res.status(400).json({ error: 'Metode pembayaran tidak valid.' });
    return;
  }
  if (rawItems.length === 0) {
    res.status(400).json({ error: 'Keranjang pesanan masih kosong.' });
    return;
  }

  const currentSettings = getAllSettings();
  const gatewayReadiness = getGatewayReadiness(currentSettings, getRequestBaseUrl(req, currentSettings));
  if (paymentMethod === 'gateway' && (!gatewayReadiness.enabled || !gatewayReadiness.configured)) {
    res.status(400).json({
      error: 'Pembayaran online (Payment Gateway) belum diaktifkan atau dikonfigurasi di server.',
    });
    return;
  }

  let tableCode: string | null = null;
  if (orderMethod === 'dine_in') {
    const requestedCode = String(body.table_code || '').trim().toUpperCase();
    if (!requestedCode) {
      res.status(400).json({ error: 'Kode meja wajib dipilih atau dipindai melalui QR untuk Dine-In.' });
      return;
    }
    const tableRow = db
      .prepare('SELECT code, active FROM tables WHERE UPPER(code) = ?')
      .get(requestedCode) as { code: string; active: number } | undefined;
    if (!tableRow || !tableRow.active) {
      res.status(400).json({ error: `Meja ${requestedCode} tidak ditemukan atau sedang nonaktif.` });
      return;
    }
    tableCode = tableRow.code;
  }

  let deliveryAddress: string | null = null;
  if (orderMethod === 'delivery') {
    deliveryAddress = String(body.delivery_address || '').trim();
    if (deliveryAddress.length < 8) {
      res.status(400).json({ error: 'Alamat pengantaran wajib diisi dengan lengkap.' });
      return;
    }
  }

  // Server-authoritative price, stock & image lookup inside atomic transaction
  const getMenuStmt = db.prepare(
    'SELECT id, name, price, image_url, is_available, stock FROM menu_items WHERE id = ?'
  );
  const decrementStockStmt = db.prepare(
    'UPDATE menu_items SET stock = MAX(0, stock - ?), is_available = CASE WHEN stock - ? <= 0 THEN 0 ELSE is_available END WHERE id = ? AND stock IS NOT NULL'
  );

  let createdOrderId: number | bigint = 0;

  try {
    const createOrderTx = db.transaction(() => {
      const verifiedItems = [];
      let subtotal = 0;

      for (const item of rawItems) {
        const qty = Math.floor(Number(item.quantity));
        if (!Number.isFinite(qty) || qty < 1 || qty > 100) {
          throw new Error('400:Jumlah item pesanan tidak valid.');
        }
        const menuRow = getMenuStmt.get(Number(item.menu_id)) as
          | {
              id: number;
              name: string;
              price: number;
              image_url: string;
              is_available: number;
              stock: number | null;
            }
          | undefined;
        if (!menuRow) {
          throw new Error('400:Salah satu menu tidak ditemukan di database.');
        }
        if (!menuRow.is_available) {
          throw new Error(`400:Menu "${menuRow.name}" sedang habis / tidak tersedia.`);
        }
        if (menuRow.stock !== null && menuRow.stock < qty) {
          throw new Error(
            menuRow.stock <= 0
              ? `400:Stok menu "${menuRow.name}" sudah habis.`
              : `400:Stok "${menuRow.name}" tersisa ${menuRow.stock} porsi.`
          );
        }

        if (menuRow.stock !== null) {
          decrementStockStmt.run(qty, qty, menuRow.id);
        }

        const lineSubtotal = menuRow.price * qty;
        subtotal += lineSubtotal;
        verifiedItems.push({
          menu_id: menuRow.id,
          name: menuRow.name,
          price: menuRow.price,
          quantity: qty,
          image_url: menuRow.image_url || '',
          selected_option: item.selected_option ? String(item.selected_option).trim().slice(0, 120) : undefined,
          note: item.note ? String(item.note).trim().slice(0, 200) : undefined,
          subtotal: lineSubtotal,
        });
      }

      const total = subtotal;
      const now = new Date();
      const yyyymmdd = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(
        now.getDate()
      ).padStart(2, '0')}`;
      const randSuffix = crypto.randomBytes(2).toString('hex').toUpperCase();
      const countRow = db.prepare('SELECT COUNT(*) as cnt FROM orders').get() as { cnt: number };
      const seq = String(countRow.cnt + 1).padStart(3, '0');
      const orderNumber = `NRW-${yyyymmdd}-${seq}-${randSuffix}`;

      const paymentProvider =
        paymentMethod === 'gateway'
          ? gatewayReadiness.provider
          : paymentMethod === 'qris'
          ? 'manual_qris'
          : 'manual_cod';

      const insertResult = db
        .prepare(
          `INSERT INTO orders (
            order_number, customer_name, customer_whatsapp, order_method,
            table_code, delivery_address, payment_method, payment_status, payment_provider, status,
            subtotal, total, notes, items_json
          ) VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', ?, 'pending', ?, ?, ?, ?)`
        )
        .run(
          orderNumber,
          customerName,
          customerWhatsapp,
          orderMethod,
          tableCode,
          deliveryAddress,
          paymentMethod,
          paymentProvider,
          subtotal,
          total,
          notes,
          JSON.stringify(verifiedItems)
        );

      createdOrderId = insertResult.lastInsertRowid;

      db.prepare(
        `INSERT INTO payment_transactions (
          order_id, order_number, provider, merchant_reference, amount, currency,
          payment_status, payment_channel
        ) VALUES (?, ?, ?, ?, ?, 'IDR', 'pending', ?)`
      ).run(
        createdOrderId,
        orderNumber,
        paymentProvider,
        `PAY-${orderNumber}`,
        total,
        paymentMethod
      );
    });

    createOrderTx();
  } catch (err) {
    if (err instanceof Error && err.message.startsWith('400:')) {
      res.status(400).json({ error: err.message.slice(4) });
      return;
    }
    throw err;
  }

  const created = db
    .prepare(
      `SELECT o.*, t.name as table_name
       FROM orders o
       LEFT JOIN tables t ON o.table_code = t.code
       WHERE o.id = ?`
    )
    .get(createdOrderId) as Record<string, unknown>;

  const formattedOrder = formatOrderRow(created);
  broadcastAdminEvent('order:created', formattedOrder);
  res.status(201).json(formattedOrder);
});

// ---------------- PAYMENT GATEWAY & WEBHOOK ROUTES ----------------

app.post('/api/payments/create', async (req, res) => {
  const orderNumber = String(req.body?.order_number || '').trim();
  if (!orderNumber) {
    res.status(400).json({ error: 'Nomor pesanan wajib disertakan.' });
    return;
  }

  const orderRow = db
    .prepare('SELECT * FROM orders WHERE order_number = ?')
    .get(orderNumber) as Record<string, unknown> | undefined;
  if (!orderRow) {
    res.status(404).json({ error: 'Pesanan tidak ditemukan.' });
    return;
  }

  const currentSettings = getAllSettings();
  const baseUrl = getRequestBaseUrl(req, currentSettings);
  const readiness = getGatewayReadiness(currentSettings, baseUrl);

  if (!readiness.enabled || !readiness.configured || readiness.provider === 'none') {
    res.status(503).json({
      configured: false,
      error: 'Payment gateway belum aktif atau kredensial server belum dikonfigurasi.',
    });
    return;
  }

  const txRow = db
    .prepare('SELECT * FROM payment_transactions WHERE order_id = ? ORDER BY id DESC LIMIT 1')
    .get(Number(orderRow.id)) as Record<string, unknown> | undefined;

  if (txRow && txRow.payment_status === 'paid') {
    res.json({
      configured: true,
      payment_status: 'paid',
      payment_url: String(txRow.payment_url || ''),
      merchant_reference: String(txRow.merchant_reference),
    });
    return;
  }

  if (txRow && txRow.payment_status === 'pending' && txRow.payment_url) {
    res.json({
      configured: true,
      payment_status: 'pending',
      payment_url: String(txRow.payment_url),
      snap_token: String(txRow.snap_token || ''),
      merchant_reference: String(txRow.merchant_reference),
    });
    return;
  }

  const merchantRef = txRow ? String(txRow.merchant_reference) : `PAY-${orderNumber}`;
  const providerResult = await createProviderCheckoutSession({
    provider: readiness.provider,
    mode: readiness.mode,
    merchantReference: merchantRef,
    orderNumber,
    amount: Number(orderRow.total),
    customerName: String(orderRow.customer_name),
    customerWhatsapp: String(orderRow.customer_whatsapp),
    redirectBaseUrl: baseUrl,
  });

  if (!providerResult.ok) {
    res.status(502).json({ configured: true, error: providerResult.error || 'Gagal membuat sesi pembayaran.' });
    return;
  }

  if (txRow) {
    db.prepare(
      `UPDATE payment_transactions
       SET provider = ?, external_transaction_id = ?, payment_url = ?, snap_token = ?, expires_at = ?, updated_at = datetime('now', 'localtime')
       WHERE id = ?`
    ).run(
      readiness.provider,
      providerResult.external_transaction_id || '',
      providerResult.payment_url || '',
      providerResult.snap_token || '',
      providerResult.expires_at || null,
      Number(txRow.id)
    );
  } else {
    db.prepare(
      `INSERT INTO payment_transactions (
        order_id, order_number, provider, external_transaction_id, merchant_reference,
        amount, currency, payment_status, payment_channel, payment_url, snap_token, expires_at
      ) VALUES (?, ?, ?, ?, ?, ?, 'IDR', 'pending', 'gateway', ?, ?, ?)`
    ).run(
      Number(orderRow.id),
      orderNumber,
      readiness.provider,
      providerResult.external_transaction_id || '',
      merchantRef,
      Number(orderRow.total),
      providerResult.payment_url || '',
      providerResult.snap_token || '',
      providerResult.expires_at || null
    );
  }

  db.prepare("UPDATE orders SET payment_provider = ? WHERE id = ?").run(
    readiness.provider,
    Number(orderRow.id)
  );

  res.status(201).json({
    configured: true,
    provider: readiness.provider,
    payment_status: 'pending',
    merchant_reference: merchantRef,
    payment_url: providerResult.payment_url || '',
    snap_token: providerResult.snap_token || '',
  });
});

app.get('/api/orders/:orderNumber/payment', (req, res) => {
  const orderNumber = String(req.params.orderNumber || '').trim();
  if (!orderNumber) {
    res.status(400).json({ error: 'Nomor pesanan tidak valid.' });
    return;
  }
  const orderRow = db
    .prepare(
      'SELECT id, order_number, total, payment_method, payment_status, payment_provider, status FROM orders WHERE order_number = ?'
    )
    .get(orderNumber) as Record<string, unknown> | undefined;

  if (!orderRow) {
    res.status(404).json({ error: 'Pesanan tidak ditemukan.' });
    return;
  }

  const txRow = db
    .prepare(
      'SELECT merchant_reference, provider, payment_status, payment_channel, payment_url, verified_at, expires_at, updated_at FROM payment_transactions WHERE order_id = ? ORDER BY id DESC LIMIT 1'
    )
    .get(Number(orderRow.id)) as Record<string, unknown> | undefined;

  res.json({
    order_number: String(orderRow.order_number),
    total: Number(orderRow.total),
    payment_method: String(orderRow.payment_method),
    payment_status: String(orderRow.payment_status || 'pending'),
    payment_provider: String(orderRow.payment_provider || 'manual'),
    status: String(orderRow.status),
    merchant_reference: txRow ? String(txRow.merchant_reference) : null,
    payment_url: txRow ? String(txRow.payment_url || '') : '',
    verified_at: txRow?.verified_at ? String(txRow.verified_at) : null,
    expires_at: txRow?.expires_at ? String(txRow.expires_at) : null,
    updated_at: txRow?.updated_at ? String(txRow.updated_at) : null,
  });
});

function applyVerifiedWebhookUpdate(params: {
  merchantOrOrderRef: string;
  provider: 'midtrans' | 'xendit';
  externalTxId: string;
  amountValue: number | null;
  newPaymentStatus: 'pending' | 'paid' | 'failed' | 'expired';
  channel: string;
  rawPayload: unknown;
}): { ok: boolean; code: number; error?: string; orderId?: number } {
  const txRow = db
    .prepare(
      'SELECT * FROM payment_transactions WHERE merchant_reference = ? OR order_number = ? ORDER BY id DESC LIMIT 1'
    )
    .get(params.merchantOrOrderRef, params.merchantOrOrderRef) as Record<string, unknown> | undefined;

  if (!txRow) {
    return { ok: false, code: 404, error: 'Transaksi pembayaran tidak ditemukan.' };
  }

  if (params.amountValue !== null && Number.isFinite(params.amountValue)) {
    if (Math.round(params.amountValue) !== Number(txRow.amount)) {
      return { ok: false, code: 400, error: 'Nominal pembayaran webhook tidak sesuai dengan total pesanan.' };
    }
  }

  const orderId = Number(txRow.order_id);
  const verifiedAt = params.newPaymentStatus === 'paid' ? new Date().toISOString() : txRow.verified_at || null;

  const updateTx = db.transaction(() => {
    db.prepare(
      `UPDATE payment_transactions
       SET provider = ?, external_transaction_id = ?, payment_status = ?, payment_channel = ?,
           raw_callback_json = ?, verified_at = ?, updated_at = datetime('now', 'localtime')
       WHERE id = ?`
    ).run(
      params.provider,
      params.externalTxId,
      params.newPaymentStatus,
      params.channel,
      JSON.stringify(params.rawPayload),
      verifiedAt ? String(verifiedAt) : null,
      Number(txRow.id)
    );

    db.prepare(
      `UPDATE orders
       SET payment_status = ?, payment_provider = ?
       WHERE id = ?`
    ).run(params.newPaymentStatus, params.provider, orderId);
  });

  updateTx();

  const updatedOrderRow = db
    .prepare(
      `SELECT o.*, t.name as table_name
       FROM orders o
       LEFT JOIN tables t ON o.table_code = t.code
       WHERE o.id = ?`
    )
    .get(orderId) as Record<string, unknown> | undefined;

  if (updatedOrderRow) {
    const formatted = formatOrderRow(updatedOrderRow, getMenuImageMap());
    broadcastAdminEvent('order:updated', formatted);
    broadcastAdminEvent('payment:updated', {
      order_number: formatted.order_number,
      payment_status: formatted.payment_status,
      provider: params.provider,
    });
  }

  return { ok: true, code: 200, orderId };
}

app.post('/api/payments/webhook/midtrans', (req, res) => {
  const body = (req.body || {}) as {
    order_id?: string;
    status_code?: string;
    gross_amount?: string;
    signature_key?: string;
    transaction_status?: string;
    fraud_status?: string;
    payment_type?: string;
    transaction_id?: string;
  };

  const orderIdRef = String(body.order_id || '').trim();
  const statusCode = String(body.status_code || '').trim();
  const grossAmount = String(body.gross_amount || '').trim();
  const signatureKey = String(body.signature_key || '').trim();

  if (!verifyMidtransSignature(orderIdRef, statusCode, grossAmount, signatureKey)) {
    res.status(403).json({ error: 'Signature Midtrans tidak valid atau server key belum terpasang.' });
    return;
  }

  const parsedAmount = grossAmount ? Number(grossAmount) : null;
  const nextStatus = mapMidtransStatus(
    String(body.transaction_status || 'pending'),
    body.fraud_status
  );

  const result = applyVerifiedWebhookUpdate({
    merchantOrOrderRef: orderIdRef,
    provider: 'midtrans',
    externalTxId: String(body.transaction_id || orderIdRef),
    amountValue: parsedAmount,
    newPaymentStatus: nextStatus,
    channel: String(body.payment_type || 'midtrans'),
    rawPayload: body,
  });

  if (!result.ok) {
    res.status(result.code).json({ error: result.error });
    return;
  }

  res.json({ ok: true });
});

app.post('/api/payments/webhook/xendit', (req, res) => {
  const tokenHeader = String(req.headers['x-callback-token'] || '');
  if (!verifyXenditCallbackToken(tokenHeader)) {
    res.status(403).json({ error: 'Callback token Xendit tidak valid atau belum terpasang.' });
    return;
  }

  const body = (req.body || {}) as {
    id?: string;
    external_id?: string;
    status?: string;
    amount?: number;
    paid_amount?: number;
    payment_method?: string;
    payment_channel?: string;
  };

  const extId = String(body.external_id || '').trim();
  if (!extId) {
    res.status(400).json({ error: 'external_id wajib ada pada webhook Xendit.' });
    return;
  }

  const amountVal =
    typeof body.paid_amount === 'number'
      ? body.paid_amount
      : typeof body.amount === 'number'
      ? body.amount
      : null;

  const result = applyVerifiedWebhookUpdate({
    merchantOrOrderRef: extId,
    provider: 'xendit',
    externalTxId: String(body.id || extId),
    amountValue: amountVal,
    newPaymentStatus: mapXenditStatus(String(body.status || 'PENDING')),
    channel: String(body.payment_channel || body.payment_method || 'xendit'),
    rawPayload: body,
  });

  if (!result.ok) {
    res.status(result.code).json({ error: result.error });
    return;
  }

  res.json({ ok: true });
});

// ---------------- ADMIN AUTH ROUTES ----------------

app.get('/api/admin/auth/status', (_req, res) => {
  res.json({
    needsSetup: !hasConfiguredAdmin(),
    envManaged: getEnvAdminPassword().length > 0,
  });
});

app.post('/api/admin/auth/setup', (req, res) => {
  if (hasConfiguredAdmin()) {
    res.status(409).json({ error: 'Akun admin sudah dikonfigurasi. Silakan login.' });
    return;
  }
  const username = String(req.body?.username || 'admin').trim() || 'admin';
  const password = String(req.body?.password || '');

  if (username.length < 3) {
    res.status(400).json({ error: 'Username admin minimal 3 karakter.' });
    return;
  }
  if (password.length < 6) {
    res.status(400).json({ error: 'Password admin minimal 6 karakter.' });
    return;
  }

  const passwordHash = hashPassword(password);
  const tx = db.transaction(() => {
    const existing = db.prepare('SELECT COUNT(*) as cnt FROM admin_users').get() as { cnt: number };
    if (existing.cnt > 0) {
      throw new Error('ALREADY_CLAIMED');
    }
    db.prepare('INSERT INTO admin_users (username, password_hash) VALUES (?, ?)').run(username, passwordHash);
  });

  try {
    tx();
  } catch (err) {
    if (err instanceof Error && err.message === 'ALREADY_CLAIMED') {
      res.status(409).json({ error: 'Akun admin sudah terdaftar.' });
      return;
    }
    throw err;
  }

  const token = createSessionToken(username);
  res.status(201).json({ token, username });
});

app.post('/api/admin/auth/login', (req, res) => {
  const usernameInput = String(req.body?.username || 'admin').trim();
  const passwordInput = String(req.body?.password || '');

  if (!passwordInput) {
    res.status(400).json({ error: 'Password wajib diisi.' });
    return;
  }

  const envPassword = getEnvAdminPassword();
  if (envPassword.length > 0) {
    if (!verifyTimingSafeString(passwordInput, envPassword)) {
      res.status(401).json({ error: 'Username atau password admin salah.' });
      return;
    }
    const token = createSessionToken(usernameInput || 'admin');
    res.json({ token, username: usernameInput || 'admin' });
    return;
  }

  const adminRow = db
    .prepare('SELECT username, password_hash FROM admin_users WHERE LOWER(username) = LOWER(?)')
    .get(usernameInput) as { username: string; password_hash: string } | undefined;

  if (!adminRow || !verifyPasswordHash(passwordInput, adminRow.password_hash)) {
    res.status(401).json({ error: 'Username atau password admin salah.' });
    return;
  }

  const token = createSessionToken(adminRow.username);
  res.json({ token, username: adminRow.username });
});

app.get('/api/admin/auth/me', requireAdminAuth, (req, res) => {
  const adminUser = (req as express.Request & { adminUser?: string }).adminUser || 'admin';
  res.json({
    username: adminUser,
    envManaged: getEnvAdminPassword().length > 0,
  });
});

app.post('/api/admin/auth/change-password', requireAdminAuth, (req, res) => {
  if (getEnvAdminPassword().length > 0) {
    res.status(400).json({
      error: 'Password admin dikelola oleh environment variable server (ADMIN_PASSWORD).',
    });
    return;
  }
  const adminUser = (req as express.Request & { adminUser?: string }).adminUser || 'admin';
  const currentPassword = String(req.body?.current_password || '');
  const newPassword = String(req.body?.new_password || '');

  if (newPassword.length < 6) {
    res.status(400).json({ error: 'Password baru minimal 6 karakter.' });
    return;
  }

  const row = db
    .prepare('SELECT id, password_hash FROM admin_users WHERE username = ?')
    .get(adminUser) as { id: number; password_hash: string } | undefined;

  if (!row || !verifyPasswordHash(currentPassword, row.password_hash)) {
    res.status(401).json({ error: 'Password saat ini tidak sesuai.' });
    return;
  }

  const newHash = hashPassword(newPassword);
  db.prepare("UPDATE admin_users SET password_hash = ?, updated_at = datetime('now', 'localtime') WHERE id = ?").run(
    newHash,
    row.id
  );
  res.json({ ok: true });
});

// ---------------- PROTECTED ADMIN ROUTES ----------------

app.get('/api/admin/stats', requireAdminAuth, (_req, res) => {
  const revenueRow = db
    .prepare("SELECT COALESCE(SUM(total), 0) as total_revenue FROM orders WHERE status != 'cancelled'")
    .get() as { total_revenue: number };
  const todayRevRow = db
    .prepare(
      "SELECT COALESCE(SUM(total), 0) as today_revenue, COUNT(*) as today_orders FROM orders WHERE status != 'cancelled' AND date(created_at) = date('now', 'localtime')"
    )
    .get() as { today_revenue: number; today_orders: number };
  const totalOrdersRow = db.prepare('SELECT COUNT(*) as cnt FROM orders').get() as { cnt: number };
  const pendingOrdersRow = db
    .prepare("SELECT COUNT(*) as cnt FROM orders WHERE status = 'pending'")
    .get() as { cnt: number };
  const activeOrdersRow = db
    .prepare("SELECT COUNT(*) as cnt FROM orders WHERE status IN ('pending', 'confirmed', 'preparing', 'ready')")
    .get() as { cnt: number };
  const completedOrdersRow = db
    .prepare("SELECT COUNT(*) as cnt FROM orders WHERE status = 'completed'")
    .get() as { cnt: number };
  const cancelledOrdersRow = db
    .prepare("SELECT COUNT(*) as cnt FROM orders WHERE status = 'cancelled'")
    .get() as { cnt: number };
  const activeMenuRow = db
    .prepare('SELECT COUNT(*) as cnt FROM menu_items WHERE is_available = 1')
    .get() as { cnt: number };
  const totalMenuRow = db.prepare('SELECT COUNT(*) as cnt FROM menu_items').get() as { cnt: number };
  const activeTableRow = db.prepare('SELECT COUNT(*) as cnt FROM tables WHERE active = 1').get() as {
    cnt: number;
  };
  const totalTableRow = db.prepare('SELECT COUNT(*) as cnt FROM tables').get() as { cnt: number };

  // Build 14-day daily sales series strictly from real orders
  const dailyRows = db
    .prepare(
      `SELECT date(created_at) as d, COALESCE(SUM(total), 0) as revenue, COUNT(*) as orders
       FROM orders
       WHERE status != 'cancelled' AND date(created_at) >= date('now', 'localtime', '-13 days')
       GROUP BY date(created_at)`
    )
    .all() as Array<{ d: string; revenue: number; orders: number }>;

  const dailyMap = new Map<string, { revenue: number; orders: number }>();
  for (const r of dailyRows) {
    dailyMap.set(r.d, { revenue: Number(r.revenue), orders: Number(r.orders) });
  }

  const dailySales = [];
  const monthShort = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  for (let i = 13; i >= 0; i--) {
    const dt = new Date();
    dt.setDate(dt.getDate() - i);
    const yyyy = dt.getFullYear();
    const mm = String(dt.getMonth() + 1).padStart(2, '0');
    const dd = String(dt.getDate()).padStart(2, '0');
    const key = `${yyyy}-${mm}-${dd}`;
    const found = dailyMap.get(key);
    dailySales.push({
      date: key,
      label: `${dt.getDate()} ${monthShort[dt.getMonth()]}`,
      revenue: found ? found.revenue : 0,
      orders: found ? found.orders : 0,
    });
  }

  // Compute top menus strictly from real non-cancelled orders
  const imageMap = getMenuImageMap();
  const nonCancelledOrders = db
    .prepare("SELECT items_json FROM orders WHERE status != 'cancelled'")
    .all() as Array<{ items_json: string }>;
  const menuStatsMap = new Map<number, { menu_id: number; name: string; image_url: string; quantity_sold: number; revenue: number }>();

  for (const row of nonCancelledOrders) {
    try {
      const items = JSON.parse(row.items_json || '[]') as Array<Record<string, unknown>>;
      if (!Array.isArray(items)) continue;
      for (const item of items) {
        const menuId = Number(item.menu_id);
        const qty = Number(item.quantity) || 0;
        const sub = Number(item.subtotal) || 0;
        const name = String(item.name || '');
        const img = (typeof item.image_url === 'string' && item.image_url) || imageMap.get(menuId) || '';
        const prev = menuStatsMap.get(menuId);
        if (prev) {
          prev.quantity_sold += qty;
          prev.revenue += sub;
        } else {
          menuStatsMap.set(menuId, {
            menu_id: menuId,
            name,
            image_url: img,
            quantity_sold: qty,
            revenue: sub,
          });
        }
      }
    } catch {
      // Ignore malformed JSON rows
    }
  }

  const topMenus = Array.from(menuStatsMap.values())
    .sort((a, b) => b.quantity_sold - a.quantity_sold || b.revenue - a.revenue)
    .slice(0, 6);

  res.json({
    total_revenue: revenueRow.total_revenue,
    today_revenue: todayRevRow.today_revenue,
    total_orders: totalOrdersRow.cnt,
    today_orders: todayRevRow.today_orders,
    pending_orders: pendingOrdersRow.cnt,
    active_orders: activeOrdersRow.cnt,
    completed_orders: completedOrdersRow.cnt,
    cancelled_orders: cancelledOrdersRow.cnt,
    active_menu_count: activeMenuRow.cnt,
    total_menu_count: totalMenuRow.cnt,
    active_table_count: activeTableRow.cnt,
    total_table_count: totalTableRow.cnt,
    daily_sales: dailySales,
    top_menus: topMenus,
  });
});

app.get('/api/admin/orders', requireAdminAuth, (_req, res) => {
  const imageMap = getMenuImageMap();
  const rows = db
    .prepare(
      `SELECT o.*, t.name as table_name
       FROM orders o
       LEFT JOIN tables t ON o.table_code = t.code
       ORDER BY o.id DESC`
    )
    .all() as Array<Record<string, unknown>>;
  res.json(rows.map((r) => formatOrderRow(r, imageMap)));
});

app.patch('/api/admin/orders/:id/status', requireAdminAuth, (req, res) => {
  const id = Number(req.params.id);
  const status = String(req.body?.status || '').trim();
  if (!['pending', 'confirmed', 'preparing', 'ready', 'completed', 'cancelled'].includes(status)) {
    res.status(400).json({ error: 'Status pesanan tidak valid.' });
    return;
  }
  const result = db.prepare('UPDATE orders SET status = ? WHERE id = ?').run(status, id);
  if (result.changes === 0) {
    res.status(404).json({ error: 'Pesanan tidak ditemukan.' });
    return;
  }
  const imageMap = getMenuImageMap();
  const updated = db
    .prepare(
      `SELECT o.*, t.name as table_name
       FROM orders o
       LEFT JOIN tables t ON o.table_code = t.code
       WHERE o.id = ?`
    )
    .get(id) as Record<string, unknown>;
  const formatted = formatOrderRow(updated, imageMap);
  broadcastAdminEvent('order:updated', formatted);
  res.json(formatted);
});

app.get('/api/admin/payment-gateway/status', requireAdminAuth, (req, res) => {
  const settings = getAllSettings();
  res.json(getGatewayReadiness(settings, getRequestBaseUrl(req, settings)));
});

app.get('/api/admin/transactions', requireAdminAuth, (_req, res) => {
  const rows = db
    .prepare(
      `SELECT pt.*, o.customer_name, o.table_code
       FROM payment_transactions pt
       LEFT JOIN orders o ON pt.order_id = o.id
       ORDER BY pt.id DESC`
    )
    .all() as Array<Record<string, unknown>>;

  res.json(
    rows.map((r) => ({
      id: Number(r.id),
      order_id: Number(r.order_id),
      order_number: String(r.order_number),
      provider: String(r.provider),
      external_transaction_id: String(r.external_transaction_id || ''),
      merchant_reference: String(r.merchant_reference),
      amount: Number(r.amount),
      currency: String(r.currency || 'IDR'),
      payment_status: String(r.payment_status || 'pending'),
      payment_channel: String(r.payment_channel || ''),
      payment_url: String(r.payment_url || ''),
      snap_token: String(r.snap_token || ''),
      verified_at: r.verified_at ? String(r.verified_at) : null,
      expires_at: r.expires_at ? String(r.expires_at) : null,
      created_at: String(r.created_at || ''),
      updated_at: String(r.updated_at || ''),
      customer_name: r.customer_name ? String(r.customer_name) : undefined,
      table_code: r.table_code ? String(r.table_code) : null,
    }))
  );
});

// Cashier manual settlement strictly restricted to manual COD / static QRIS orders (never gateway orders)
app.patch('/api/admin/orders/:id/payment-manual', requireAdminAuth, (req, res) => {
  const id = Number(req.params.id);
  const nextStatus = String(req.body?.payment_status || '').trim();
  if (!['pending', 'paid', 'failed'].includes(nextStatus)) {
    res.status(400).json({ error: 'Status pembayaran manual tidak valid.' });
    return;
  }

  const orderRow = db.prepare('SELECT id, payment_method, payment_provider FROM orders WHERE id = ?').get(id) as
    | { id: number; payment_method: string; payment_provider: string }
    | undefined;
  if (!orderRow) {
    res.status(404).json({ error: 'Pesanan tidak ditemukan.' });
    return;
  }

  if (
    orderRow.payment_method === 'gateway' ||
    ['midtrans', 'xendit'].includes(orderRow.payment_provider)
  ) {
    res.status(403).json({
      error: 'Transaksi payment gateway hanya dapat diperbarui oleh callback/webhook resmi penyedia pembayaran.',
    });
    return;
  }

  const verifiedAt = nextStatus === 'paid' ? new Date().toISOString() : null;
  const tx = db.transaction(() => {
    db.prepare('UPDATE orders SET payment_status = ? WHERE id = ?').run(nextStatus, id);
    db.prepare(
      `UPDATE payment_transactions
       SET payment_status = ?, verified_at = ?, updated_at = datetime('now', 'localtime')
       WHERE order_id = ?`
    ).run(nextStatus, verifiedAt, id);
  });
  tx();

  const updated = db
    .prepare(
      `SELECT o.*, t.name as table_name
       FROM orders o
       LEFT JOIN tables t ON o.table_code = t.code
       WHERE o.id = ?`
    )
    .get(id) as Record<string, unknown>;
  const formatted = formatOrderRow(updated, getMenuImageMap());
  broadcastAdminEvent('order:updated', formatted);
  res.json(formatted);
});

// Category CRUD
app.post('/api/admin/categories', requireAdminAuth, (req, res) => {
  const name = String(req.body?.name || '').trim();
  const sortOrder = Number(req.body?.sort_order ?? 10);
  if (name.length < 2) {
    res.status(400).json({ error: 'Nama kategori minimal 2 karakter.' });
    return;
  }
  const slug = slugify(name) || `cat-${Date.now()}`;
  try {
    const info = db
      .prepare('INSERT INTO categories (name, slug, sort_order) VALUES (?, ?, ?)')
      .run(name, slug, Number.isFinite(sortOrder) ? sortOrder : 10);
    const created = db.prepare('SELECT * FROM categories WHERE id = ?').get(info.lastInsertRowid);
    res.status(201).json(created);
  } catch {
    res.status(409).json({ error: 'Kategori dengan nama tersebut sudah ada.' });
  }
});

app.put('/api/admin/categories/:id', requireAdminAuth, (req, res) => {
  const id = Number(req.params.id);
  const name = String(req.body?.name || '').trim();
  const sortOrder = Number(req.body?.sort_order ?? 10);
  if (name.length < 2) {
    res.status(400).json({ error: 'Nama kategori minimal 2 karakter.' });
    return;
  }
  const slug = slugify(name) || `cat-${id}`;
  try {
    const result = db
      .prepare('UPDATE categories SET name = ?, slug = ?, sort_order = ? WHERE id = ?')
      .run(name, slug, Number.isFinite(sortOrder) ? sortOrder : 10, id);
    if (result.changes === 0) {
      res.status(404).json({ error: 'Kategori tidak ditemukan.' });
      return;
    }
    const updated = db.prepare('SELECT * FROM categories WHERE id = ?').get(id);
    res.json(updated);
  } catch {
    res.status(409).json({ error: 'Nama kategori bentrok dengan kategori lain.' });
  }
});

app.delete('/api/admin/categories/:id', requireAdminAuth, (req, res) => {
  const id = Number(req.params.id);
  const used = db.prepare('SELECT COUNT(*) as cnt FROM menu_items WHERE category_id = ?').get(id) as {
    cnt: number;
  };
  if (used.cnt > 0) {
    res.status(400).json({
      error: `Kategori ini masih memiliki ${used.cnt} menu. Pindahkan atau hapus menu terlebih dahulu.`,
    });
    return;
  }
  const result = db.prepare('DELETE FROM categories WHERE id = ?').run(id);
  if (result.changes === 0) {
    res.status(404).json({ error: 'Kategori tidak ditemukan.' });
    return;
  }
  res.json({ ok: true });
});

// Menu CRUD & Bulk Import
app.post('/api/admin/menu', requireAdminAuth, (req, res) => {
  const name = String(req.body?.name || '').trim();
  const categoryId = Number(req.body?.category_id);
  const description = String(req.body?.description || '').trim();
  const price = Math.round(Number(req.body?.price));
  const imageUrl = String(req.body?.image_url || '').trim();
  const isFavorite = req.body?.is_favorite ? 1 : 0;
  const rawStock = req.body?.stock;
  const stock =
    rawStock === null || rawStock === undefined || rawStock === ''
      ? null
      : Math.max(0, Math.floor(Number(rawStock)));
  const isAvailable =
    stock !== null && stock <= 0 ? 0 : req.body?.is_available === false ? 0 : 1;
  const options = Array.isArray(req.body?.options)
    ? req.body.options.map((o: unknown) => String(o).trim()).filter(Boolean)
    : [];

  if (name.length < 2) {
    res.status(400).json({ error: 'Nama menu wajib diisi.' });
    return;
  }
  if (!Number.isFinite(price) || price < 0) {
    res.status(400).json({ error: 'Harga menu tidak valid.' });
    return;
  }
  if (stock !== null && !Number.isFinite(stock)) {
    res.status(400).json({ error: 'Jumlah stok tidak valid.' });
    return;
  }
  const cat = db.prepare('SELECT id FROM categories WHERE id = ?').get(categoryId);
  if (!cat) {
    res.status(400).json({ error: 'Kategori tidak ditemukan.' });
    return;
  }

  try {
    const info = db
      .prepare(
        `INSERT INTO menu_items (category_id, name, description, price, image_url, is_favorite, is_available, stock, options_json)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(categoryId, name, description, price, imageUrl, isFavorite, isAvailable, stock, JSON.stringify(options));

    const created = db
      .prepare(
        `SELECT m.*, c.name as category_name, c.slug as category_slug
         FROM menu_items m JOIN categories c ON m.category_id = c.id
         WHERE m.id = ?`
      )
      .get(info.lastInsertRowid) as Record<string, unknown>;
    res.status(201).json(formatMenuRow(created));
  } catch {
    res.status(409).json({ error: 'Menu dengan nama tersebut sudah ada (duplikat tidak diizinkan).' });
  }
});

app.put('/api/admin/menu/:id', requireAdminAuth, (req, res) => {
  const id = Number(req.params.id);
  const name = String(req.body?.name || '').trim();
  const categoryId = Number(req.body?.category_id);
  const description = String(req.body?.description || '').trim();
  const price = Math.round(Number(req.body?.price));
  const imageUrl = String(req.body?.image_url || '').trim();
  const isFavorite = req.body?.is_favorite ? 1 : 0;
  const rawStock = req.body?.stock;
  const stock =
    rawStock === null || rawStock === undefined || rawStock === ''
      ? null
      : Math.max(0, Math.floor(Number(rawStock)));
  const isAvailable =
    stock !== null && stock <= 0 ? 0 : req.body?.is_available === false ? 0 : 1;
  const options = Array.isArray(req.body?.options)
    ? req.body.options.map((o: unknown) => String(o).trim()).filter(Boolean)
    : [];

  if (name.length < 2) {
    res.status(400).json({ error: 'Nama menu wajib diisi.' });
    return;
  }
  if (!Number.isFinite(price) || price < 0) {
    res.status(400).json({ error: 'Harga menu tidak valid.' });
    return;
  }
  if (stock !== null && !Number.isFinite(stock)) {
    res.status(400).json({ error: 'Jumlah stok tidak valid.' });
    return;
  }

  try {
    const result = db
      .prepare(
        `UPDATE menu_items
         SET category_id = ?, name = ?, description = ?, price = ?, image_url = ?,
             is_favorite = ?, is_available = ?, stock = ?, options_json = ?
         WHERE id = ?`
      )
      .run(
        categoryId,
        name,
        description,
        price,
        imageUrl,
        isFavorite,
        isAvailable,
        stock,
        JSON.stringify(options),
        id
      );

    if (result.changes === 0) {
      res.status(404).json({ error: 'Menu tidak ditemukan.' });
      return;
    }

    const updated = db
      .prepare(
        `SELECT m.*, c.name as category_name, c.slug as category_slug
         FROM menu_items m JOIN categories c ON m.category_id = c.id
         WHERE m.id = ?`
      )
      .get(id) as Record<string, unknown>;
    res.json(formatMenuRow(updated));
  } catch {
    res.status(409).json({ error: 'Nama menu sudah digunakan item lain.' });
  }
});

app.patch('/api/admin/menu/:id/stock', requireAdminAuth, (req, res) => {
  const id = Number(req.params.id);
  const rawStock = req.body?.stock;
  const stock =
    rawStock === null || rawStock === undefined || rawStock === ''
      ? null
      : Math.max(0, Math.floor(Number(rawStock)));
  const isAvailable =
    stock !== null && stock <= 0 ? 0 : req.body?.is_available === false ? 0 : 1;

  const result = db
    .prepare('UPDATE menu_items SET stock = ?, is_available = ? WHERE id = ?')
    .run(stock, isAvailable, id);
  if (result.changes === 0) {
    res.status(404).json({ error: 'Menu tidak ditemukan.' });
    return;
  }
  const updated = db
    .prepare(
      `SELECT m.*, c.name as category_name, c.slug as category_slug
       FROM menu_items m JOIN categories c ON m.category_id = c.id
       WHERE m.id = ?`
    )
    .get(id) as Record<string, unknown>;
  res.json(formatMenuRow(updated));
});

app.delete('/api/admin/menu/:id', requireAdminAuth, (req, res) => {
  const id = Number(req.params.id);
  const result = db.prepare('DELETE FROM menu_items WHERE id = ?').run(id);
  if (result.changes === 0) {
    res.status(404).json({ error: 'Menu tidak ditemukan.' });
    return;
  }
  res.json({ ok: true });
});

app.post('/api/admin/menu/bulk-import', requireAdminAuth, (req, res) => {
  const items = Array.isArray(req.body?.items) ? req.body.items : [];
  if (items.length === 0) {
    res.status(400).json({ error: 'Daftar menu impor kosong.' });
    return;
  }

  let inserted = 0;
  let skipped = 0;

  const findCatByName = db.prepare('SELECT id FROM categories WHERE LOWER(name) = LOWER(?)');
  const insertCat = db.prepare('INSERT INTO categories (name, slug, sort_order) VALUES (?, ?, ?)');
  const findMenuByName = db.prepare('SELECT id FROM menu_items WHERE LOWER(name) = LOWER(?)');
  const insertMenu = db.prepare(
    `INSERT INTO menu_items (category_id, name, description, price, image_url, is_favorite, is_available, options_json)
     VALUES (?, ?, ?, ?, ?, ?, 1, ?)`
  );

  const tx = db.transaction(() => {
    for (const raw of items) {
      const name = String(raw?.name || '').trim();
      const catName = String(raw?.category || 'Hidangan Utama').trim() || 'Hidangan Utama';
      const price = Math.round(Number(raw?.price));
      const description = String(raw?.description || '').trim();
      const imageUrl = String(raw?.image_url || '').trim();
      const isFavorite = raw?.is_favorite ? 1 : 0;
      const options = Array.isArray(raw?.options)
        ? raw.options.map((o: unknown) => String(o).trim()).filter(Boolean)
        : [];

      if (!name || !Number.isFinite(price) || price < 0) {
        skipped++;
        continue;
      }

      if (findMenuByName.get(name)) {
        skipped++;
        continue;
      }

      let cat = findCatByName.get(catName) as { id: number } | undefined;
      if (!cat) {
        const slug = slugify(catName) || `cat-${Date.now()}-${inserted}`;
        const maxOrder = (db.prepare('SELECT COALESCE(MAX(sort_order), 0) as m FROM categories').get() as { m: number })
          .m;
        const catRes = insertCat.run(catName, slug, maxOrder + 1);
        cat = { id: Number(catRes.lastInsertRowid) };
      }

      insertMenu.run(cat.id, name, description, price, imageUrl, isFavorite, JSON.stringify(options));
      inserted++;
    }
  });

  tx();
  res.json({ inserted, skipped });
});

// Table CRUD
app.get('/api/admin/tables', requireAdminAuth, (_req, res) => {
  const rows = db
    .prepare('SELECT id, code, name, area, capacity, active, created_at FROM tables ORDER BY code ASC')
    .all() as Array<Record<string, unknown>>;
  res.json(
    rows.map((r) => ({
      id: Number(r.id),
      code: String(r.code),
      name: String(r.name),
      area: String(r.area || ''),
      capacity: Number(r.capacity || 4),
      active: Boolean(r.active),
      created_at: String(r.created_at),
    }))
  );
});

app.post('/api/admin/tables', requireAdminAuth, (req, res) => {
  const code = String(req.body?.code || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '');
  const name = String(req.body?.name || '').trim();
  const area = String(req.body?.area || 'Area Utama').trim();
  const capacity = Math.max(1, Math.min(30, Math.floor(Number(req.body?.capacity || 4))));
  const active = req.body?.active === false ? 0 : 1;

  if (!code || code.length < 2) {
    res.status(400).json({ error: 'Kode meja minimal 2 karakter alfanumerik (contoh: T17).' });
    return;
  }
  if (!name) {
    res.status(400).json({ error: 'Nama meja wajib diisi.' });
    return;
  }

  try {
    const info = db
      .prepare('INSERT INTO tables (code, name, area, capacity, active) VALUES (?, ?, ?, ?, ?)')
      .run(code, name, area, capacity, active);
    const created = db.prepare('SELECT * FROM tables WHERE id = ?').get(info.lastInsertRowid) as Record<
      string,
      unknown
    >;
    const payload = {
      id: Number(created.id),
      code: String(created.code),
      name: String(created.name),
      area: String(created.area || ''),
      capacity: Number(created.capacity || 4),
      active: Boolean(created.active),
      created_at: String(created.created_at),
    };
    broadcastAdminEvent('table:updated', payload);
    res.status(201).json(payload);
  } catch {
    res.status(409).json({ error: `Kode meja ${code} sudah digunakan.` });
  }
});

app.put('/api/admin/tables/:id', requireAdminAuth, (req, res) => {
  const id = Number(req.params.id);
  const code = String(req.body?.code || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '');
  const name = String(req.body?.name || '').trim();
  const area = String(req.body?.area || 'Area Utama').trim();
  const capacity = Math.max(1, Math.min(30, Math.floor(Number(req.body?.capacity || 4))));
  const active = req.body?.active === false ? 0 : 1;

  if (!code || code.length < 2 || !name) {
    res.status(400).json({ error: 'Kode meja dan nama meja wajib diisi.' });
    return;
  }

  try {
    const result = db
      .prepare('UPDATE tables SET code = ?, name = ?, area = ?, capacity = ?, active = ? WHERE id = ?')
      .run(code, name, area, capacity, active, id);
    if (result.changes === 0) {
      res.status(404).json({ error: 'Meja tidak ditemukan.' });
      return;
    }
    const updated = db.prepare('SELECT * FROM tables WHERE id = ?').get(id) as Record<string, unknown>;
    const payload = {
      id: Number(updated.id),
      code: String(updated.code),
      name: String(updated.name),
      area: String(updated.area || ''),
      capacity: Number(updated.capacity || 4),
      active: Boolean(updated.active),
      created_at: String(updated.created_at),
    };
    broadcastAdminEvent('table:updated', payload);
    res.json(payload);
  } catch {
    res.status(409).json({ error: `Kode meja ${code} sudah digunakan meja lain.` });
  }
});

app.delete('/api/admin/tables/:id', requireAdminAuth, (req, res) => {
  const id = Number(req.params.id);
  const result = db.prepare('DELETE FROM tables WHERE id = ?').run(id);
  if (result.changes === 0) {
    res.status(404).json({ error: 'Meja tidak ditemukan.' });
    return;
  }
  broadcastAdminEvent('table:updated', { id, deleted: true });
  res.json({ ok: true });
});

// Settings Update
app.put('/api/admin/settings', requireAdminAuth, (req, res) => {
  const allowedKeys = [
    'restaurant_name',
    'tagline',
    'address',
    'whatsapp_display',
    'whatsapp_number',
    'weekday_hours',
    'weekend_hours',
    'production_url',
    'deployment_mode',
    'logo_url',
    'qris_image_url',
    'hero_image_url',
    'payment_gateway_provider',
    'payment_gateway_mode',
    'payment_gateway_enabled',
  ];

  const payload = req.body as Record<string, unknown>;

  if (typeof payload.deployment_mode === 'string') {
    const mode = payload.deployment_mode.trim();
    if (!['preview', 'production'].includes(mode)) {
      res.status(400).json({ error: 'Status deployment harus Preview atau Production.' });
      return;
    }
    payload.deployment_mode = mode;
  }

  if (typeof payload.payment_gateway_provider === 'string') {
    const provider = payload.payment_gateway_provider.trim();
    if (!['none', 'midtrans', 'xendit'].includes(provider)) {
      res.status(400).json({ error: 'Provider payment gateway harus Midtrans, Xendit, atau Nonaktif.' });
      return;
    }
    payload.payment_gateway_provider = provider;
  }

  if (typeof payload.payment_gateway_mode === 'string') {
    const gwMode = payload.payment_gateway_mode.trim();
    if (!['sandbox', 'production'].includes(gwMode)) {
      res.status(400).json({ error: 'Mode payment gateway harus Sandbox atau Production.' });
      return;
    }
    payload.payment_gateway_mode = gwMode;
  }

  if (typeof payload.payment_gateway_enabled === 'boolean') {
    payload.payment_gateway_enabled = payload.payment_gateway_enabled ? '1' : '0';
  } else if (typeof payload.payment_gateway_enabled === 'string') {
    payload.payment_gateway_enabled = payload.payment_gateway_enabled === '1' || payload.payment_gateway_enabled === 'true' ? '1' : '0';
  }

  if (typeof payload.production_url === 'string' && payload.production_url.trim() !== '') {
    const rawUrl = payload.production_url.trim().replace(/\/+$/, '');
    try {
      const parsed = new URL(rawUrl);
      if (!['http:', 'https:'].includes(parsed.protocol)) {
        res.status(400).json({ error: 'Production URL harus menggunakan protokol http:// atau https://.' });
        return;
      }
      payload.production_url = parsed.origin;
    } catch {
      res.status(400).json({ error: 'Format Production URL tidak valid (contoh: https://nirwanariver.com).' });
      return;
    }
  }

  if (typeof payload.whatsapp_number === 'string') {
    const cleaned = payload.whatsapp_number.replace(/[^0-9]/g, '');
    if (cleaned.length < 9) {
      res.status(400).json({ error: 'Nomor WhatsApp harus berisi minimal 9 digit angka (contoh: 6285881330390).' });
      return;
    }
    payload.whatsapp_number = cleaned;
  }

  const upsert = db.prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value');
  const tx = db.transaction(() => {
    for (const key of allowedKeys) {
      if (key in payload && typeof payload[key] === 'string') {
        upsert.run(key, String(payload[key]).trim());
      }
    }
  });
  tx();
  res.json(getAllSettings());
});

// Safe Image Upload
app.post('/api/admin/upload', requireAdminAuth, upload.single('file'), (req, res) => {
  if (!req.file) {
    res.status(400).json({ error: 'File gambar tidak ditemukan.' });
    return;
  }
  const extMap: Record<string, string> = {
    'image/jpeg': '.jpg',
    'image/png': '.png',
    'image/webp': '.webp',
  };
  const ext = extMap[req.file.mimetype] || '.jpg';
  const safeName = `asset-${Date.now()}-${crypto.randomBytes(4).toString('hex')}${ext}`;
  const targetPath = path.resolve(UPLOAD_DIR, safeName);
  if (!targetPath.startsWith(UPLOAD_DIR + path.sep)) {
    res.status(400).json({ error: 'Nama file tidak valid.' });
    return;
  }
  fs.writeFileSync(targetPath, req.file.buffer);
  res.status(201).json({ url: `/uploads/${safeName}` });
});

app.use((err: Error, _req: express.Request, res: express.Response, next: express.NextFunction) => {
  if (err instanceof multer.MulterError || err.message.includes('Format gambar')) {
    res.status(400).json({ error: err.message });
    return;
  }
  next(err);
});

// ---------------- VITE / STATIC SPA SERVING ----------------

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api/') || req.path.startsWith('/uploads/')) {
        next();
        return;
      }
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Nirwana River Cafe & Resto server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
