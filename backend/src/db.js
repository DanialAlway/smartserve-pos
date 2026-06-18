import { DatabaseSync } from "node:sqlite";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";

dotenv.config();

const __dirname = dirname(fileURLToPath(import.meta.url));
const dbPath = resolve(__dirname, "..", process.env.DATABASE_PATH || "./smartserve.db");
export const db = new DatabaseSync(dbPath);

db.exec("PRAGMA foreign_keys = ON;");

const reset = process.argv.includes("--reset");
if (reset) {
  db.exec(`
    DROP TABLE IF EXISTS job_applications;
    DROP TABLE IF EXISTS staff_shifts;
    DROP TABLE IF EXISTS referrals;
    DROP TABLE IF EXISTS coupons;
    DROP TABLE IF EXISTS invoices;
    DROP TABLE IF EXISTS payments;
    DROP TABLE IF EXISTS order_items;
    DROP TABLE IF EXISTS orders;
    DROP TABLE IF EXISTS recipes;
    DROP TABLE IF EXISTS stock_transactions;
    DROP TABLE IF EXISTS ingredients;
    DROP TABLE IF EXISTS menu_items;
    DROP TABLE IF EXISTS users;
  `);
}

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    email TEXT UNIQUE NOT NULL,
    phone TEXT,
    role TEXT NOT NULL DEFAULT 'customer',
    referral_code TEXT,
    reward_points INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS menu_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    category TEXT NOT NULL,
    price REAL NOT NULL,
    description TEXT,
    image_placeholder TEXT,
    available INTEGER NOT NULL DEFAULT 1,
    featured INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS ingredients (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    unit TEXT NOT NULL,
    current_quantity REAL NOT NULL DEFAULT 0,
    low_stock_threshold REAL NOT NULL DEFAULT 0
  );

  CREATE TABLE IF NOT EXISTS stock_transactions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    ingredient_id INTEGER NOT NULL,
    type TEXT NOT NULL,
    quantity REAL NOT NULL,
    note TEXT,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (ingredient_id) REFERENCES ingredients(id)
  );

  CREATE TABLE IF NOT EXISTS recipes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    menu_item_id INTEGER NOT NULL,
    ingredient_id INTEGER NOT NULL,
    quantity_used REAL NOT NULL,
    FOREIGN KEY (menu_item_id) REFERENCES menu_items(id),
    FOREIGN KEY (ingredient_id) REFERENCES ingredients(id)
  );

  CREATE TABLE IF NOT EXISTS orders (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_number TEXT UNIQUE NOT NULL,
    user_id INTEGER,
    customer_name TEXT NOT NULL,
    type TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'Pending',
    subtotal REAL NOT NULL,
    discount REAL NOT NULL DEFAULT 0,
    tax REAL NOT NULL DEFAULT 0,
    total REAL NOT NULL,
    payment_method TEXT NOT NULL DEFAULT 'Cash',
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id)
  );

  CREATE TABLE IF NOT EXISTS order_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_id INTEGER NOT NULL,
    menu_item_id INTEGER NOT NULL,
    quantity INTEGER NOT NULL,
    price REAL NOT NULL,
    FOREIGN KEY (order_id) REFERENCES orders(id),
    FOREIGN KEY (menu_item_id) REFERENCES menu_items(id)
  );

  CREATE TABLE IF NOT EXISTS payments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_id INTEGER NOT NULL,
    method TEXT NOT NULL,
    amount REAL NOT NULL,
    status TEXT NOT NULL DEFAULT 'Paid',
    paid_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (order_id) REFERENCES orders(id)
  );

  CREATE TABLE IF NOT EXISTS invoices (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_id INTEGER NOT NULL,
    invoice_number TEXT UNIQUE NOT NULL,
    subtotal REAL NOT NULL,
    discount REAL NOT NULL,
    tax REAL NOT NULL,
    total REAL NOT NULL,
    payment_status TEXT NOT NULL DEFAULT 'Paid',
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (order_id) REFERENCES orders(id)
  );

  CREATE TABLE IF NOT EXISTS coupons (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    code TEXT UNIQUE NOT NULL,
    description TEXT NOT NULL,
    discount_type TEXT NOT NULL,
    discount_value REAL NOT NULL,
    min_spend REAL NOT NULL DEFAULT 0,
    active INTEGER NOT NULL DEFAULT 1
  );

  CREATE TABLE IF NOT EXISTS referrals (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    referrer_user_id INTEGER NOT NULL,
    referred_name TEXT NOT NULL,
    reward_status TEXT NOT NULL DEFAULT 'Pending',
    reward_amount REAL NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (referrer_user_id) REFERENCES users(id)
  );

  CREATE TABLE IF NOT EXISTS staff_shifts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    staff_name TEXT NOT NULL,
    role TEXT NOT NULL,
    clock_in TEXT NOT NULL,
    clock_out TEXT,
    active INTEGER NOT NULL DEFAULT 1
  );

  CREATE TABLE IF NOT EXISTS job_applications (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    email TEXT NOT NULL,
    position TEXT NOT NULL,
    message TEXT,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
`);

function ensureColumn(table, column, definition) {
  const columns = db.prepare(`PRAGMA table_info(${table})`).all().map((row) => row.name);
  if (!columns.includes(column)) db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
}

ensureColumn("users", "username", "TEXT");
ensureColumn("users", "password", "TEXT");
ensureColumn("orders", "customer_phone", "TEXT");

db.prepare(`
  INSERT INTO users (name, email, phone, role, referral_code, reward_points, username, password)
  VALUES ('Manager Admin', 'admin@smartserve.local', '+6012-9998888', 'manager', 'ADMIN', 0, 'admin', 'admin123')
  ON CONFLICT(email) DO UPDATE SET username='admin', password='admin123', role='manager'
`).run();

function insert(sql, values = {}) {
  return Array.isArray(values) ? db.prepare(sql).run(...values) : db.prepare(sql).run(values);
}

export function seedIfEmpty() {
  const count = db.prepare("SELECT COUNT(*) as count FROM menu_items").get().count;
  if (count > 0) return;

  const users = [
    ["Aisha Tan", "aisha@example.com", "+6012-1112222", "customer", "AISHA10", 80],
    ["Daniel Lim", "daniel@example.com", "+6012-3334444", "customer", "DANIEL10", 30],
    ["Manager Admin", "admin@smartserve.local", "+6012-9998888", "manager", "ADMIN", 0]
  ];
  for (const u of users) insert("INSERT INTO users (name,email,phone,role,referral_code,reward_points) VALUES (?,?,?,?,?,?)", u);

  const menu = [
    ["Nasi Lemak Royale", "Rice", 14.9, "Coconut rice, sambal, fried chicken, egg, peanuts.", "rice-bowl", 1, 1],
    ["Chicken Rendang Bowl", "Rice", 16.5, "Slow-cooked rendang with fragrant rice.", "rendang", 1, 1],
    ["Laksa Soup", "Noodles", 15.9, "Spicy coconut broth with noodles and herbs.", "laksa", 1, 1],
    ["Teh Tarik", "Drinks", 4.5, "Pulled milk tea.", "tea", 1, 0],
    ["Mango Sago", "Dessert", 8.9, "Mango cream, sago pearls, pomelo.", "dessert", 1, 0],
    ["Iced Lemon Tea", "Drinks", 5.2, "Fresh-brewed tea with lemon.", "lemon-tea", 1, 0]
  ];
  for (const m of menu) insert("INSERT INTO menu_items (name,category,price,description,image_placeholder,available,featured) VALUES (?,?,?,?,?,?,?)", m);

  const ingredients = [
    ["Rice", "kg", 18, 8],
    ["Chicken", "kg", 6, 7],
    ["Sambal", "kg", 3, 2],
    ["Coconut Milk", "L", 4, 5],
    ["Noodles", "kg", 8, 4],
    ["Tea", "kg", 2.5, 1],
    ["Mango", "kg", 4.5, 3]
  ];
  for (const i of ingredients) insert("INSERT INTO ingredients (name,unit,current_quantity,low_stock_threshold) VALUES (?,?,?,?)", i);

  const recipes = [
    [1, 1, 0.18], [1, 2, 0.22], [1, 3, 0.05],
    [2, 1, 0.16], [2, 2, 0.3], [2, 4, 0.08],
    [3, 5, 0.2], [3, 4, 0.15], [3, 2, 0.08],
    [4, 6, 0.03], [5, 7, 0.18], [6, 6, 0.02]
  ];
  for (const r of recipes) insert("INSERT INTO recipes (menu_item_id,ingredient_id,quantity_used) VALUES (?,?,?)", r);

  const coupons = [
    ["WELCOME10", "10% off your first SmartServe order", "percent", 10, 20, 1],
    ["TEATIME", "RM3 off drinks and dessert orders above RM15", "fixed", 3, 15, 1],
    ["LOYAL5", "RM5 loyalty reward coupon", "fixed", 5, 35, 1]
  ];
  for (const c of coupons) insert("INSERT INTO coupons (code,description,discount_type,discount_value,min_spend,active) VALUES (?,?,?,?,?,?)", c);

  const createSeedOrder = (customer, userId, type, status, items, method, createdAt) => {
    const rows = items.map(([menuId, qty]) => {
      const item = db.prepare("SELECT * FROM menu_items WHERE id=?").get(menuId);
      return { ...item, qty };
    });
    const subtotal = rows.reduce((sum, item) => sum + item.price * item.qty, 0);
    const discount = subtotal > 40 ? 4 : 0;
    const tax = +(subtotal * 0.06).toFixed(2);
    const total = +(subtotal - discount + tax).toFixed(2);
    const orderNumber = `SS-${Date.now().toString().slice(-6)}-${Math.floor(Math.random() * 900 + 100)}`;
    const result = insert(
      "INSERT INTO orders (order_number,user_id,customer_name,type,status,subtotal,discount,tax,total,payment_method,created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)",
      [orderNumber, userId, customer, type, status, subtotal, discount, tax, total, method, createdAt]
    );
    const orderId = Number(result.lastInsertRowid);
    for (const item of rows) {
      insert("INSERT INTO order_items (order_id,menu_item_id,quantity,price) VALUES (?,?,?,?)", [orderId, item.id, item.qty, item.price]);
      reduceStockForItem(item.id, item.qty, `Seed order ${orderNumber}`);
    }
    insert("INSERT INTO payments (order_id,method,amount,status,paid_at) VALUES (?,?,?,?,?)", [orderId, method, total, "Paid", createdAt]);
    insert("INSERT INTO invoices (order_id,invoice_number,subtotal,discount,tax,total,payment_status,created_at) VALUES (?,?,?,?,?,?,?,?)", [orderId, `INV-${orderNumber}`, subtotal, discount, tax, total, "Paid", createdAt]);
  };

  createSeedOrder("Aisha Tan", 1, "Dine-in", "Served", [[1, 2], [4, 2]], "Card", "2026-06-18 09:20:00");
  createSeedOrder("Daniel Lim", 2, "Takeaway", "Ready", [[2, 1], [5, 1]], "E-Wallet", "2026-06-18 12:15:00");
  createSeedOrder("Walk-in Guest", null, "Dine-in", "Preparing", [[3, 2], [6, 2]], "Cash", "2026-06-18 13:05:00");
  createSeedOrder("Aisha Tan", 1, "Takeaway", "Pending", [[1, 1], [5, 1]], "E-Wallet", "2026-06-18 13:25:00");

  insert("INSERT INTO staff_shifts (staff_name,role,clock_in,clock_out,active) VALUES (?,?,?,?,?)", ["Mira", "Cashier", "2026-06-18 08:00:00", null, 1]);
  insert("INSERT INTO staff_shifts (staff_name,role,clock_in,clock_out,active) VALUES (?,?,?,?,?)", ["Hafiz", "Kitchen Lead", "2026-06-18 07:30:00", null, 1]);
  insert("INSERT INTO staff_shifts (staff_name,role,clock_in,clock_out,active) VALUES (?,?,?,?,?)", ["Joel", "Server", "2026-06-17 10:00:00", "2026-06-17 18:00:00", 0]);
  insert("INSERT INTO referrals (referrer_user_id,referred_name,reward_status,reward_amount) VALUES (?,?,?,?)", [1, "Mei Ling", "Rewarded", 10]);
  insert("INSERT INTO referrals (referrer_user_id,referred_name,reward_status,reward_amount) VALUES (?,?,?,?)", [2, "Ravi Kumar", "Pending", 0]);
}

export function reduceStockForItem(menuItemId, quantity, note = "Order usage") {
  const recipeRows = db.prepare(`
    SELECT r.ingredient_id, r.quantity_used, i.current_quantity
    FROM recipes r
    JOIN ingredients i ON i.id = r.ingredient_id
    WHERE r.menu_item_id = ?
  `).all(menuItemId);
  for (const row of recipeRows) {
    const used = row.quantity_used * quantity;
    db.prepare("UPDATE ingredients SET current_quantity = MAX(current_quantity - ?, 0) WHERE id = ?").run(used, row.ingredient_id);
    db.prepare("INSERT INTO stock_transactions (ingredient_id,type,quantity,note) VALUES (?,?,?,?)").run(row.ingredient_id, "OUT", used, note);
  }
}

export function refreshAvailabilityFromStock() {
  const items = db.prepare("SELECT id FROM menu_items").all();
  for (const item of items) {
    const risky = db.prepare(`
      SELECT COUNT(*) as count
      FROM recipes r
      JOIN ingredients i ON i.id = r.ingredient_id
      WHERE r.menu_item_id = ? AND i.current_quantity < r.quantity_used
    `).get(item.id).count;
    db.prepare("UPDATE menu_items SET available = CASE WHEN ? > 0 THEN 0 ELSE available END WHERE id = ?").run(risky, item.id);
  }
}

seedIfEmpty();
refreshAvailabilityFromStock();

if (reset) {
  console.log(`Seeded SmartServe database at ${dbPath}`);
}
