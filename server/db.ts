import Database from 'better-sqlite3';
import fs from 'fs';
import path from 'path';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_PATH = path.join(DATA_DIR, 'nirwana.db');

if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

export const db = new Database(DB_PATH);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

export function initDatabase() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS categories (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      slug TEXT NOT NULL UNIQUE,
      sort_order INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS menu_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      category_id INTEGER NOT NULL,
      name TEXT NOT NULL UNIQUE,
      description TEXT NOT NULL DEFAULT '',
      price INTEGER NOT NULL CHECK(price >= 0),
      image_url TEXT NOT NULL DEFAULT '',
      is_favorite INTEGER NOT NULL DEFAULT 0,
      is_available INTEGER NOT NULL DEFAULT 1,
      options_json TEXT NOT NULL DEFAULT '[]',
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
      FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE RESTRICT
    );

    CREATE TABLE IF NOT EXISTS tables (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
    );

    CREATE TABLE IF NOT EXISTS orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_number TEXT NOT NULL UNIQUE,
      customer_name TEXT NOT NULL,
      customer_whatsapp TEXT NOT NULL,
      order_method TEXT NOT NULL CHECK(order_method IN ('dine_in', 'takeaway', 'delivery')),
      table_code TEXT,
      delivery_address TEXT,
      payment_method TEXT NOT NULL CHECK(payment_method IN ('cod', 'qris', 'gateway')),
      payment_status TEXT NOT NULL DEFAULT 'pending' CHECK(payment_status IN ('pending', 'paid', 'failed', 'expired')),
      payment_provider TEXT NOT NULL DEFAULT 'manual',
      status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending', 'confirmed', 'preparing', 'ready', 'completed', 'cancelled')),
      subtotal INTEGER NOT NULL DEFAULT 0,
      total INTEGER NOT NULL DEFAULT 0,
      notes TEXT NOT NULL DEFAULT '',
      items_json TEXT NOT NULL DEFAULT '[]',
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
    );

    CREATE TABLE IF NOT EXISTS payment_transactions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id INTEGER NOT NULL,
      order_number TEXT NOT NULL,
      provider TEXT NOT NULL,
      external_transaction_id TEXT NOT NULL DEFAULT '',
      merchant_reference TEXT NOT NULL UNIQUE,
      amount INTEGER NOT NULL CHECK(amount >= 0),
      currency TEXT NOT NULL DEFAULT 'IDR',
      payment_status TEXT NOT NULL DEFAULT 'pending' CHECK(payment_status IN ('pending', 'paid', 'failed', 'expired')),
      payment_channel TEXT NOT NULL DEFAULT '',
      payment_url TEXT NOT NULL DEFAULT '',
      snap_token TEXT NOT NULL DEFAULT '',
      raw_callback_json TEXT NOT NULL DEFAULT '',
      verified_at TEXT DEFAULT NULL,
      expires_at TEXT DEFAULT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
      FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS admin_users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
    );

    CREATE TABLE IF NOT EXISTS gallery_photos (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      image_url TEXT NOT NULL,
      sort_order INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
    );
  `);

  // Safe non-destructive schema migrations for existing SQLite databases
  const menuCols = db.prepare('PRAGMA table_info(menu_items)').all() as Array<{ name: string }>;
  if (!menuCols.some((c) => c.name === 'stock')) {
    db.exec('ALTER TABLE menu_items ADD COLUMN stock INTEGER DEFAULT NULL');
  }

  const tableCols = db.prepare('PRAGMA table_info(tables)').all() as Array<{ name: string }>;
  if (!tableCols.some((c) => c.name === 'area')) {
    db.exec("ALTER TABLE tables ADD COLUMN area TEXT NOT NULL DEFAULT ''");
  }
  if (!tableCols.some((c) => c.name === 'capacity')) {
    db.exec('ALTER TABLE tables ADD COLUMN capacity INTEGER NOT NULL DEFAULT 4');
  }

  // Safely migrate orders table if legacy CHECK constraint blocks 'gateway' or lacks payment_status
  const ordersSchemaRow = db
    .prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'orders'")
    .get() as { sql?: string } | undefined;
  const ordersSql = String(ordersSchemaRow?.sql || '');
  const orderCols = db.prepare('PRAGMA table_info(orders)').all() as Array<{ name: string }>;
  const needsOrderTableMigration =
    !ordersSql.includes("'gateway'") ||
    !orderCols.some((c) => c.name === 'payment_status') ||
    !orderCols.some((c) => c.name === 'payment_provider');

  if (needsOrderTableMigration) {
    const hasPaymentStatusCol = orderCols.some((c) => c.name === 'payment_status');
    const hasPaymentProviderCol = orderCols.some((c) => c.name === 'payment_provider');
    db.pragma('foreign_keys = OFF');
    const migrateOrdersTx = db.transaction(() => {
      db.exec(`
        CREATE TABLE orders_migrated (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          order_number TEXT NOT NULL UNIQUE,
          customer_name TEXT NOT NULL,
          customer_whatsapp TEXT NOT NULL,
          order_method TEXT NOT NULL CHECK(order_method IN ('dine_in', 'takeaway', 'delivery')),
          table_code TEXT,
          delivery_address TEXT,
          payment_method TEXT NOT NULL CHECK(payment_method IN ('cod', 'qris', 'gateway')),
          payment_status TEXT NOT NULL DEFAULT 'pending' CHECK(payment_status IN ('pending', 'paid', 'failed', 'expired')),
          payment_provider TEXT NOT NULL DEFAULT 'manual',
          status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending', 'confirmed', 'preparing', 'ready', 'completed', 'cancelled')),
          subtotal INTEGER NOT NULL DEFAULT 0,
          total INTEGER NOT NULL DEFAULT 0,
          notes TEXT NOT NULL DEFAULT '',
          items_json TEXT NOT NULL DEFAULT '[]',
          created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
        );

        INSERT INTO orders_migrated (
          id, order_number, customer_name, customer_whatsapp, order_method,
          table_code, delivery_address, payment_method, payment_status, payment_provider,
          status, subtotal, total, notes, items_json, created_at
        )
        SELECT
          id, order_number, customer_name, customer_whatsapp, order_method,
          table_code, delivery_address, payment_method,
          ${hasPaymentStatusCol ? 'payment_status' : "'pending'"},
          ${hasPaymentProviderCol ? 'payment_provider' : "CASE WHEN payment_method = 'qris' THEN 'manual_qris' ELSE 'manual_cod' END"},
          status, subtotal, total, notes, items_json, created_at
        FROM orders;

        DROP TABLE orders;
        ALTER TABLE orders_migrated RENAME TO orders;
      `);
    });
    migrateOrdersTx();
    db.pragma('foreign_keys = ON');
  }

  seedInitialData();
}

function seedInitialData() {
  const insertCat = db.prepare('INSERT OR IGNORE INTO categories (name, slug, sort_order) VALUES (?, ?, ?)');
  const allCategories: Array<[string, string, number]> = [
    ['Grill & Shabu', 'grill-shabu', 1],
    ['Hidangan Utama', 'hidangan-utama', 2],
    ['Traditional Soup', 'traditional-soup', 3],
    ['Garden Side Dishes', 'garden-side-dishes', 4],
    ['Extra', 'extra', 5],
    ['Menu Seafood', 'menu-seafood', 6],
    ['Noodle & Pasta', 'noodle-pasta', 7],
    ['Paket Liwet', 'paket-liwet', 8],
    ['Signature Snack', 'signature-snack', 9],
    ['Dessert', 'dessert', 10],
    ['Refreshing Beverages', 'refreshing-beverages', 11],
    ['Sajian Khas & Camilan', 'sajian-khas', 12],
    ['Minuman & Kopi', 'minuman-kopi', 13],
  ];
  for (const [name, slug, sortOrder] of allCategories) {
    insertCat.run(name, slug, sortOrder);
  }

  const getCatId = (slug: string): number => {
    const row = db.prepare('SELECT id FROM categories WHERE slug = ?').get(slug) as { id: number } | undefined;
    if (row) return row.id;
    const first = db.prepare('SELECT id FROM categories ORDER BY sort_order ASC LIMIT 1').get() as { id: number };
    return first.id;
  };

  // Verified menu items from user brief + 6 attached Nirwana River menu sheets.
  // Strictly skips any item whose name already exists in menu_items (no duplicates).
  const grillShabuId = getCatId('grill-shabu');
  const mainDishId = getCatId('hidangan-utama');
  const soupId = getCatId('traditional-soup');
  const gardenId = getCatId('garden-side-dishes');
  const extraId = getCatId('extra');
  const seafoodId = getCatId('menu-seafood');
  const noodlePastaId = getCatId('noodle-pasta');
  const liwetId = getCatId('paket-liwet');
  const snackId = getCatId('signature-snack');
  const dessertId = getCatId('dessert');
  const beveragesId = getCatId('refreshing-beverages');
  const snacksKhasId = getCatId('sajian-khas');

  const IMG_SOUP_GARDEN = '/src/assets/images/soup_iga_buntut_1796293584010.jpg';
  const IMG_SEAFOOD = '/src/assets/images/seafood_tumpah_udang_1796293584028.jpg';
  const IMG_NOODLE_PASTA = '/src/assets/images/noodle_pasta_special_1796293584528.jpg';
  const IMG_LIWET = '/src/assets/images/paket_liwet_sunda_1796293585174.jpg';
  const IMG_SNACK = '/src/assets/images/snack_mendoan_burger_1796293587458.jpg';
  const IMG_DESSERT = '/src/assets/images/dessert_banana_split_1796293587699.jpg';
  const IMG_BEVERAGES = '/src/assets/images/signature_cafe_drinks_1796281823868.jpg';

  const verifiedMenuCatalog: Array<{
    category_id: number;
    name: string;
    description: string;
    price: number;
    image_url: string;
    is_favorite: number;
    options: string[];
  }> = [
    // Initial verified items
    {
      category_id: mainDishId,
      name: 'Nasi Goreng Seafood',
      description:
        'Nasi goreng racikan khas Nirwana dengan udang panggang, cumi segar, telur mata sapi, acar, dan kerupuk renyah.',
      price: 35000,
      image_url: '/src/assets/images/nasi_goreng_seafood_1796281823744.jpg',
      is_favorite: 1,
      options: ['Pedas Sedang', 'Pedas Ekstra', 'Tidak Pedas'],
    },
    {
      category_id: grillShabuId,
      name: 'Paket Starter Grill',
      description:
        'Chiken slice, Sosis, Crab stik, Fish ball, Chicken roll Enoki, Duo Twister, Twister white. Termasuk kompor & gas portabel, alat grill, peralatan makan, serta pilihan saus cocolan.',
      price: 125000,
      image_url: '/src/assets/images/dish_grill_shabu_1796281822366.jpg',
      is_favorite: 1,
      options: ['Black Paper Sauce', 'Nirwana Garlic Dip', 'BBQ', 'Chili Oil'],
    },
    {
      category_id: grillShabuId,
      name: 'Paket Regular Grill',
      description:
        'Chiken slice, Beef slice, Saikoro, Sosis, Crab stik, Fish ball, Beef roll Enoki, Duo Twister, Twister white. Termasuk kompor & gas portabel, alat grill, dan peralatan makan.',
      price: 175000,
      image_url: '/src/assets/images/dish_grill_shabu_1796281822366.jpg',
      is_favorite: 1,
      options: ['Black Paper Sauce', 'Nirwana Garlic Dip', 'BBQ', 'Chili Oil'],
    },
    {
      category_id: grillShabuId,
      name: 'Shabu Delight',
      description:
        'Chiken slice, Beef slice, Chicken sausage, Beef sausage, Crab stik, Jamur simeji putih, Jamur simeji coklat, Enoki. Termasuk kompor & gas portabel serta alat shabu.',
      price: 170000,
      image_url: '/src/assets/images/dish_grill_shabu_1796281822366.jpg',
      is_favorite: 1,
      options: ['Kuah Tomyam (+Rp10.000)', 'Clear Soup (+Rp5.000)'],
    },
    {
      category_id: grillShabuId,
      name: 'Paket Combo Grill & Shabu',
      description:
        'Chiken slice, Beef slice, dan pelengkap. Kombinasi panggang grill & kuah shabu lengkap dengan kompor portabel, alat shabu/grill, dan saus cocolan.',
      price: 275000,
      image_url: '/src/assets/images/dish_grill_shabu_1796281822366.jpg',
      is_favorite: 1,
      options: ['Kuah Tomyam (+Rp10.000)', 'Clear Soup (+Rp5.000)'],
    },
    {
      category_id: grillShabuId,
      name: 'Paket Premium Grill & Shabu',
      description:
        'Pelengkap lengkap, daging & seafood, cumi dan udang. Termasuk kompor & gas portabel, alat shabu (panci & grill), peralatan makan, dan saus cocolan.',
      price: 375000,
      image_url: '/src/assets/images/dish_grill_shabu_1796281822366.jpg',
      is_favorite: 1,
      options: ['Kuah Tomyam (+Rp10.000)', 'Clear Soup (+Rp5.000)'],
    },
    {
      category_id: snacksKhasId,
      name: 'Tutut Nirwana',
      description:
        'Special Of The Day: Tutut bumbu rempah khas Nirwana River Cafe dimasak dengan kunyit, serai, dan daun jeruk.',
      price: 15000,
      image_url: '/src/assets/images/tutut_nirwana_bowl_1796281824133.jpg',
      is_favorite: 1,
      options: ['Original Rempah', 'Pedas'],
    },

    // Traditional Soup (IMG-20261127-WA0040)
    { category_id: soupId, name: 'Soto Daging', description: 'Traditional Soup khas Nirwana River dengan potongan daging sapi empuk.', price: 28000, image_url: IMG_SOUP_GARDEN, is_favorite: 0, options: [] },
    { category_id: soupId, name: 'Soto Ayam', description: 'Soto ayam berkuah gurih hangat dengan suwiran ayam dan pelengkap.', price: 20000, image_url: IMG_SOUP_GARDEN, is_favorite: 0, options: [] },
    { category_id: soupId, name: 'Sop Iga', description: 'Sop iga sapi berkuah bening kaya rempah dengan sayuran segar.', price: 30000, image_url: IMG_SOUP_GARDEN, is_favorite: 0, options: [] },
    { category_id: soupId, name: 'Sop Buntut', description: 'Sop buntut sapi pilihan dengan kaldu gurih dan sayuran.', price: 35000, image_url: IMG_SOUP_GARDEN, is_favorite: 1, options: [] },
    { category_id: soupId, name: 'Iga Bakar Madu', description: 'Iga sapi bakar olesan madu dan bumbu rempah khas Nirwana.', price: 35000, image_url: IMG_SOUP_GARDEN, is_favorite: 1, options: [] },
    { category_id: soupId, name: 'Buntut Bakar', description: 'Buntut sapi bakar bumbu kecap rempah disajikan hangat.', price: 38000, image_url: IMG_SOUP_GARDEN, is_favorite: 0, options: [] },

    // Garden Side Dishes (IMG-20261127-WA0040)
    { category_id: gardenId, name: 'Cah Kangkung', description: 'Tumis kangkung segar bumbu bawang dan cabai.', price: 12000, image_url: IMG_SOUP_GARDEN, is_favorite: 0, options: [] },
    { category_id: gardenId, name: 'Cap Cay Sayur', description: 'Tumis aneka sayuran segar berkuah gurih.', price: 17000, image_url: IMG_SOUP_GARDEN, is_favorite: 0, options: [] },
    { category_id: gardenId, name: 'Cap Cay Ayam', description: 'Tumis sayuran segar dengan irisan daging ayam.', price: 20000, image_url: IMG_SOUP_GARDEN, is_favorite: 0, options: [] },

    // Extra (IMG-20261127-WA0040)
    { category_id: extraId, name: 'Nasi Putih', description: 'Tambahan seporsi nasi putih pulen hangat.', price: 5000, image_url: IMG_SOUP_GARDEN, is_favorite: 0, options: [] },
    { category_id: extraId, name: 'Nasi Liwet Gonjleng', description: 'Tambahan seporsi nasi liwet gonjleng gurih wangi.', price: 7000, image_url: IMG_LIWET, is_favorite: 0, options: [] },

    // Menu Seafood (IMG-20261127-WA0039)
    { category_id: seafoodId, name: 'Seafood Tumpah', description: 'Sajian spesial seafood tumpah lengkap dengan saus racikan khas Nirwana River Cafe.', price: 75000, image_url: IMG_SEAFOOD, is_favorite: 1, options: [] },
    { category_id: seafoodId, name: 'Udang Asam Manis', description: 'Menu Udang: Udang segar dimasak saus asam manis.', price: 45000, image_url: IMG_SEAFOOD, is_favorite: 0, options: [] },
    { category_id: seafoodId, name: 'Udang Goreng Lada Garam', description: 'Menu Udang: Udang goreng renyah bumbu lada garam.', price: 37000, image_url: IMG_SEAFOOD, is_favorite: 0, options: [] },
    { category_id: seafoodId, name: 'Udang Goreng Tepung', description: 'Menu Udang: Udang goreng balut tepung renyah.', price: 40000, image_url: IMG_SEAFOOD, is_favorite: 0, options: [] },
    { category_id: seafoodId, name: 'Udang Saus Pedas', description: 'Menu Udang: Udang segar dengan siraman saus pedas nikmat.', price: 45000, image_url: IMG_SEAFOOD, is_favorite: 0, options: [] },
    { category_id: seafoodId, name: 'Cumi Saos Tiram', description: 'Menu Cumi: Cumi segar dimasak dengan saus tiram gurih.', price: 45000, image_url: IMG_SEAFOOD, is_favorite: 0, options: [] },
    { category_id: seafoodId, name: 'Cumi Saos Pedas', description: 'Menu Cumi: Cumi segar dengan siraman saus pedas.', price: 45000, image_url: IMG_SEAFOOD, is_favorite: 0, options: [] },
    { category_id: seafoodId, name: 'Cumi Goreng Tepung', description: 'Menu Cumi: Cumi cincin goreng tepung renyah.', price: 40000, image_url: IMG_SEAFOOD, is_favorite: 0, options: [] },
    { category_id: seafoodId, name: 'Cumi Goreng Lada Garam', description: 'Menu Cumi: Cumi goreng bumbu lada garam gurih.', price: 40000, image_url: IMG_SEAFOOD, is_favorite: 0, options: [] },
    { category_id: seafoodId, name: 'Kerang Tahu Saos Pedas', description: 'Menu Kerang Tahu: Kerang tahu dengan saus pedas spesial.', price: 30000, image_url: IMG_SEAFOOD, is_favorite: 0, options: [] },
    { category_id: seafoodId, name: 'Kerang Tahu Saos Tiram', description: 'Menu Kerang Tahu: Kerang tahu dimasak saus tiram.', price: 30000, image_url: IMG_SEAFOOD, is_favorite: 0, options: [] },
    { category_id: seafoodId, name: 'Kerang Tahu Tumis Jahe Bawang', description: 'Menu Kerang Tahu: Kerang tahu tumis aromatik jahe dan bawang.', price: 35000, image_url: IMG_SEAFOOD, is_favorite: 0, options: [] },
    { category_id: seafoodId, name: 'Kerang Ijo Saos Pedas', description: 'Menu Kerang Ijo: Kerang hijau dengan saus pedas menggugah selera.', price: 25000, image_url: IMG_SEAFOOD, is_favorite: 0, options: [] },
    { category_id: seafoodId, name: 'Kerang Ijo Saus Tiram', description: 'Menu Kerang Ijo: Kerang hijau dimasak saus tiram.', price: 28000, image_url: IMG_SEAFOOD, is_favorite: 0, options: [] },
    { category_id: seafoodId, name: 'Kerang Ijo Tumis Jahe Bawang', description: 'Menu Kerang Ijo: Kerang hijau tumis jahe dan bawang.', price: 35000, image_url: IMG_SEAFOOD, is_favorite: 0, options: [] },
    { category_id: seafoodId, name: 'Kerang Dara Saos Pedas', description: 'Menu Kerang Dara: Kerang dara dengan saus pedas khas.', price: 35000, image_url: IMG_SEAFOOD, is_favorite: 0, options: [] },
    { category_id: seafoodId, name: 'Kerang Dara Saos Tiram', description: 'Menu Kerang Dara: Kerang dara dimasak saus tiram.', price: 35000, image_url: IMG_SEAFOOD, is_favorite: 0, options: [] },
    { category_id: seafoodId, name: 'Kerang Dara Tumis Jahe Bawang', description: 'Menu Kerang Dara: Kerang dara tumis jahe dan bawang.', price: 38000, image_url: IMG_SEAFOOD, is_favorite: 0, options: [] },

    // Noodle & Pasta Favorites (IMG-20261127-WA0038)
    { category_id: noodlePastaId, name: 'Mie Goreng Biasa', description: 'Mie goreng klasik dengan sayuran dan bumbu gurih.', price: 18000, image_url: IMG_NOODLE_PASTA, is_favorite: 0, options: [] },
    { category_id: noodlePastaId, name: 'Mie Goreng Spesial', description: 'Mie goreng porsi spesial dengan topping lengkap dan telur.', price: 28000, image_url: IMG_NOODLE_PASTA, is_favorite: 1, options: [] },
    { category_id: noodlePastaId, name: 'Kwetiau Goreng Biasa', description: 'Kwetiau goreng lembut dengan sayuran segar.', price: 18000, image_url: IMG_NOODLE_PASTA, is_favorite: 0, options: [] },
    { category_id: noodlePastaId, name: 'Kwetiau Goreng Spesial', description: 'Kwetiau goreng spesial lengkap dengan telur mata sapi dan topping.', price: 28000, image_url: IMG_NOODLE_PASTA, is_favorite: 0, options: [] },
    { category_id: noodlePastaId, name: 'Mie Godog Jawa', description: 'Mie rebus kuah Jawa hangat gurih dengan sayuran dan tomat.', price: 23000, image_url: IMG_NOODLE_PASTA, is_favorite: 0, options: [] },
    { category_id: noodlePastaId, name: 'Spaghetti Bolognaise', description: 'Pasta spaghetti dengan saus daging bolognaise tomat gurih.', price: 30000, image_url: IMG_NOODLE_PASTA, is_favorite: 0, options: [] },
    { category_id: noodlePastaId, name: 'Spaghetti Carbonara', description: 'Pasta spaghetti creamy saus carbonara keju dan taburan herbs.', price: 30000, image_url: IMG_NOODLE_PASTA, is_favorite: 0, options: [] },
    { category_id: noodlePastaId, name: 'Spaghetti Aglio Olio', description: 'Pasta spaghetti tumis bawang putih, minyak zaitun, dan cabai.', price: 25000, image_url: IMG_NOODLE_PASTA, is_favorite: 0, options: [] },

    // Paket Liwet (IMG-20261127-WA0041)
    {
      category_id: liwetId,
      name: 'Paket Liwet 1 Orang',
      description: 'Nasi, Panggang Ayam Kampung, Ikan Asin, Sayur Asem, Karedok, Lalab, Sambal Goang + Terasi, Tahu Tempe, dan Es Teh Manis.',
      price: 50000,
      image_url: IMG_LIWET,
      is_favorite: 0,
      options: [],
    },
    {
      category_id: liwetId,
      name: 'Paket Liwet 2 Orang',
      description: 'Nasi, 2 Panggang Ayam Kampung, Ikan Asin, Sayur Asem, Karedok, Lalab, Sambal Goang + Terasi, Tahu Tempe, dan Es Teh Manis.',
      price: 85000,
      image_url: IMG_LIWET,
      is_favorite: 1,
      options: [],
    },
    {
      category_id: liwetId,
      name: 'Paket Liwet 5 Orang',
      description: 'Nasi, Bakakak Ayam Kampung, Ikan Asin, Sayur Asem, Karedok, Lalaban, Sambal Goang + Terasi, Tahu Tempe, dan Es Teh Manis.',
      price: 235000,
      image_url: IMG_LIWET,
      is_favorite: 1,
      options: [],
    },

    // Signature Snack (IMG-20261127-WA0043)
    { category_id: snackId, name: 'Tempe Mendoan 4 pcs', description: 'Tempe mendoan hangat isi 4 pcs disajikan dengan sambal kecap.', price: 12000, image_url: IMG_SNACK, is_favorite: 0, options: [] },
    { category_id: snackId, name: 'Onion Ring', description: 'Bawang bombay goreng balut tepung renyah.', price: 15000, image_url: IMG_SNACK, is_favorite: 0, options: [] },
    { category_id: snackId, name: 'Pempek', description: 'Pempek gurih lengkap dengan kuah cuko khas.', price: 20000, image_url: IMG_SNACK, is_favorite: 0, options: [] },
    { category_id: snackId, name: 'Rujak Cireng', description: 'Cireng renyah kenyal disajikan dengan bumbu rujak pedas manis.', price: 12000, image_url: IMG_SNACK, is_favorite: 0, options: [] },
    { category_id: snackId, name: 'Dimsum Gemoy 4 pcs', description: 'Dimsum kukus lembut isi 4 pcs lengkap dengan saus cocolan.', price: 20000, image_url: IMG_SNACK, is_favorite: 0, options: [] },
    { category_id: snackId, name: 'Mix Plate', description: 'Piring camilan kombinasi aneka gorengan pilihan.', price: 25000, image_url: IMG_SNACK, is_favorite: 0, options: [] },
    { category_id: snackId, name: 'Burger Ayam', description: 'Burger roti lembut isi patty ayam renyah dan sayuran.', price: 25000, image_url: IMG_SNACK, is_favorite: 0, options: [] },
    { category_id: snackId, name: 'Burger Sapi', description: 'Burger roti lembut isi patty daging sapi panggang, keju, dan saus.', price: 30000, image_url: IMG_SNACK, is_favorite: 0, options: [] },
    { category_id: snackId, name: 'Kentang Goreng', description: 'Kentang goreng renyah disajikan dengan saus sambal dan tomat.', price: 20000, image_url: IMG_SNACK, is_favorite: 0, options: [] },
    { category_id: snackId, name: 'Pisang Goreng Coklat Keju', description: 'Pisang goreng hangat dengan taburan coklat dan keju parut.', price: 15000, image_url: IMG_SNACK, is_favorite: 0, options: [] },
    { category_id: snackId, name: 'Pisang Bakar', description: 'Pisang bakar manis hangat.', price: 15000, image_url: IMG_SNACK, is_favorite: 0, options: [] },
    { category_id: snackId, name: 'Roti Bakar Coklat Keju', description: 'Roti bakar tebal dengan isian coklat dan taburan keju parut.', price: 20000, image_url: IMG_SNACK, is_favorite: 0, options: [] },
    { category_id: snackId, name: 'Singkong Goreng Keju', description: 'Singkong goreng empuk merekah dengan taburan keju.', price: 15000, image_url: IMG_SNACK, is_favorite: 0, options: [] },

    // Dessert (IMG-20261127-WA0043)
    { category_id: dessertId, name: 'Banana Split', description: 'Pisang segar dengan 3 scoop es krim, saus coklat, dan ceri.', price: 25000, image_url: IMG_DESSERT, is_favorite: 0, options: [] },
    { category_id: dessertId, name: 'Mix Fruits Es Krim', description: 'Potongan buah segar disajikan bersama es krim dingin.', price: 30000, image_url: IMG_DESSERT, is_favorite: 0, options: [] },
    { category_id: dessertId, name: 'Burger Es Cream', description: 'Roti burger lembut berisi es krim manis.', price: 25000, image_url: IMG_DESSERT, is_favorite: 0, options: [] },
    { category_id: dessertId, name: 'Es Cemil', description: 'Sajian es cemil manis segar khas Nirwana.', price: 25000, image_url: IMG_DESSERT, is_favorite: 0, options: [] },

    // Refreshing Beverages (IMG-20261127-WA0043)
    { category_id: beveragesId, name: 'Aqua', description: 'Air mineral kemasan dingin atau normal.', price: 7000, image_url: IMG_BEVERAGES, is_favorite: 0, options: ['Dingin', 'Normal'] },
    { category_id: beveragesId, name: 'Teh Pucuk', description: 'Minuman teh botol kemasan.', price: 7000, image_url: IMG_BEVERAGES, is_favorite: 0, options: ['Dingin', 'Normal'] },
    { category_id: beveragesId, name: 'Es Teh Manis', description: 'Teh manis segar disajikan dengan es batu.', price: 7000, image_url: IMG_BEVERAGES, is_favorite: 0, options: [] },
    { category_id: beveragesId, name: 'Teh Tawar', description: 'Teh tawar hangat atau dingin.', price: 5000, image_url: IMG_BEVERAGES, is_favorite: 0, options: ['Es', 'Hangat'] },
    { category_id: beveragesId, name: 'Es Coffee Mocacino', description: 'Racikan kopi mocacino dingin dengan susu.', price: 10000, image_url: IMG_BEVERAGES, is_favorite: 0, options: [] },
    { category_id: beveragesId, name: 'Es Jeruk', description: 'Perasan jeruk segar dengan es batu.', price: 12000, image_url: IMG_BEVERAGES, is_favorite: 0, options: [] },
    { category_id: beveragesId, name: 'Lemon Tea', description: 'Teh segar dengan perasan lemon.', price: 12000, image_url: IMG_BEVERAGES, is_favorite: 0, options: ['Dingin', 'Hangat'] },
    { category_id: beveragesId, name: 'Lychee Tea', description: 'Teh manis segar dengan buah leci.', price: 12000, image_url: IMG_BEVERAGES, is_favorite: 0, options: [] },
    { category_id: beveragesId, name: 'Jus Strawberry', description: 'Jus buah stroberi segar.', price: 18000, image_url: IMG_BEVERAGES, is_favorite: 0, options: [] },
    { category_id: beveragesId, name: 'Jus Tomat', description: 'Jus buah tomat segar.', price: 15000, image_url: IMG_BEVERAGES, is_favorite: 0, options: [] },
    { category_id: beveragesId, name: 'Jus Mangga', description: 'Jus buah mangga manis segar.', price: 18000, image_url: IMG_BEVERAGES, is_favorite: 0, options: [] },
    { category_id: beveragesId, name: 'Jus Naga', description: 'Jus buah naga merah segar.', price: 18000, image_url: IMG_BEVERAGES, is_favorite: 0, options: [] },
    { category_id: beveragesId, name: 'Jus Alpukat', description: 'Jus alpukat lembut dengan susu coklat.', price: 18000, image_url: IMG_BEVERAGES, is_favorite: 0, options: [] },
    { category_id: beveragesId, name: 'Sop Durian', description: 'Es sop durian daging tebal lembut dan creamy.', price: 20000, image_url: IMG_DESSERT, is_favorite: 0, options: [] },
    { category_id: beveragesId, name: 'Sop Buah', description: 'Aneka potongan buah segar dengan kuah susu dan sirup.', price: 20000, image_url: IMG_DESSERT, is_favorite: 0, options: [] },
    { category_id: beveragesId, name: 'Kiwi Mojito', description: 'Mocktail soda segar rasa buah kiwi dan mint.', price: 20000, image_url: IMG_BEVERAGES, is_favorite: 0, options: [] },
    { category_id: beveragesId, name: 'Avatar', description: 'Minuman mocktail signature Avatar segar.', price: 20000, image_url: IMG_BEVERAGES, is_favorite: 0, options: [] },
    { category_id: beveragesId, name: 'Black Pink', description: 'Minuman mocktail signature Black Pink.', price: 20000, image_url: IMG_BEVERAGES, is_favorite: 0, options: [] },
    { category_id: beveragesId, name: 'Blue Curacao', description: 'Mocktail soda biru segar rasa jeruk curacao.', price: 20000, image_url: IMG_BEVERAGES, is_favorite: 0, options: [] },
  ];

  const checkExists = db.prepare('SELECT id, image_url FROM menu_items WHERE LOWER(name) = LOWER(?)');
  const insertMenu = db.prepare(`
    INSERT INTO menu_items (category_id, name, description, price, image_url, is_favorite, is_available, options_json)
    VALUES (?, ?, ?, ?, ?, ?, 1, ?)
  `);
  const updateLegacyPosterImg = db.prepare('UPDATE menu_items SET image_url = ? WHERE id = ?');

  const syncMenusTx = db.transaction(() => {
    for (const item of verifiedMenuCatalog) {
      const existing = checkExists.get(item.name) as { id: number; image_url: string } | undefined;
      if (existing) {
        // Non-destructive upgrade: only replace legacy poster sheet/empty image with relevant AI food photo;
        // never touch custom admin-uploaded photos (/uploads/...) or name/price/category.
        if (!existing.image_url || existing.image_url.startsWith('/assets/aistudio/')) {
          updateLegacyPosterImg.run(item.image_url, existing.id);
        }
        continue;
      }
      insertMenu.run(
        item.category_id,
        item.name,
        item.description,
        item.price,
        item.image_url,
        item.is_favorite,
        JSON.stringify(item.options)
      );
    }
  });
  syncMenusTx();

  const insertTable = db.prepare(
    'INSERT OR IGNORE INTO tables (code, name, area, capacity, active) VALUES (?, ?, ?, ?, 1)'
  );
  const updateEmptyArea = db.prepare(
    "UPDATE tables SET area = ?, capacity = ? WHERE code = ? AND area = ''"
  );
  const defaultTables: Array<[string, string, string, number]> = [
    ['T01', 'Meja 01', 'Area Utama', 4],
    ['T02', 'Meja 02', 'Area Utama', 4],
    ['T03', 'Meja 03', 'Area Utama', 4],
    ['T04', 'Meja 04', 'Area Utama', 4],
    ['T05', 'Meja 05 (Tepi Sungai)', 'Tepi Sungai', 4],
    ['T06', 'Meja 06 (Tepi Sungai)', 'Tepi Sungai', 4],
    ['T07', 'Meja 07 (Saung Keluarga)', 'Saung Keluarga', 6],
    ['T08', 'Meja 08 (Saung Keluarga)', 'Saung Keluarga', 6],
    ['T09', 'Meja 09 (Tepi Sungai)', 'Tepi Sungai', 4],
    ['T10', 'Meja 10 (Tepi Sungai)', 'Tepi Sungai', 4],
    ['T11', 'Meja 11 (Saung Gazebo)', 'Saung Gazebo', 6],
    ['T12', 'Meja 12 (Saung Gazebo)', 'Saung Gazebo', 6],
    ['T13', 'Meja 13 (Teras Atas)', 'Teras Atas', 4],
    ['T14', 'Meja 14 (Teras Atas)', 'Teras Atas', 4],
    ['T15', 'Meja 15 (Paviliun Sungai)', 'Paviliun Sungai', 8],
    ['T16', 'Meja 16 (Paviliun Sungai)', 'Paviliun Sungai', 8],
  ];
  const syncTablesTx = db.transaction(() => {
    for (const [code, name, area, capacity] of defaultTables) {
      insertTable.run(code, name, area, capacity);
      updateEmptyArea.run(area, capacity, code);
    }
  });
  syncTablesTx();

  const defaultSettings: Record<string, string> = {
    restaurant_name: 'Nirwana River Cafe & Resto',
    tagline: 'Kehangatan bersantap di tepi sungai Cipanas dengan sajian Grill, Shabu, dan hidangan khas Nusantara.',
    address: 'Talagahiyang, Kecamatan Cipanas, Kabupaten Lebak, Banten 42372, Indonesia',
    whatsapp_display: '+62 858-8133-0390',
    whatsapp_number: '6285881330390',
    weekday_hours: 'Senin–Jumat: 10.00–22.00 WIB',
    weekend_hours: 'Sabtu–Minggu: 10.00–24.00 WIB',
    production_url: '',
    deployment_mode: 'preview',
    logo_url: '',
    hero_image_url: '/src/assets/images/hero_nirwana_riverside_1796281821817.jpg',
  };

  const insertSetting = db.prepare('INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)');
  for (const [key, value] of Object.entries(defaultSettings)) {
    insertSetting.run(key, value);
  }

  // Seed initial gallery photos only when table is empty (never overwrite admin edits)
  const galleryCountRow = db.prepare('SELECT COUNT(*) as cnt FROM gallery_photos').get() as { cnt: number };
  if (galleryCountRow.cnt === 0) {
    const insertGallery = db.prepare(
      'INSERT INTO gallery_photos (title, description, image_url, sort_order) VALUES (?, ?, ?, ?)'
    );
    const defaultGallery: Array<[string, string, string, number]> = [
      [
        'Teras Tepi Sungai Cipanas',
        'Suasana sejuk terbuka di tepi aliran sungai alami',
        '/src/assets/images/riverside_dining_terrace_1796281823192.jpg',
        1,
      ],
      [
        'Sajian Grill & Shabu Meja',
        'Lengkap dengan kompor portabel dan pilihan saus khas',
        '/src/assets/images/dish_grill_shabu_1796281822366.jpg',
        2,
      ],
      [
        'Racikan Kopi & Mocktail Segar',
        'Pendamping bersantap dari sore hingga malam hari',
        '/src/assets/images/signature_cafe_drinks_1796281823868.jpg',
        3,
      ],
    ];
    for (const [title, description, imageUrl, sortOrder] of defaultGallery) {
      insertGallery.run(title, description, imageUrl, sortOrder);
    }
  }
}

export function getAllSettings(): Record<string, string> {
  const rows = db.prepare('SELECT key, value FROM settings').all() as Array<{ key: string; value: string }>;
  const result: Record<string, string> = {};
  for (const row of rows) {
    result[row.key] = row.value;
  }
  return result;
}
