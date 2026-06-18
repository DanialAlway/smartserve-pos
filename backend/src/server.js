import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import { db, reduceStockForItem, refreshAvailabilityFromStock } from "./db.js";
import { generateAiInsight, buildMetrics } from "./ai.js";

dotenv.config();

const app = express();
const port = process.env.PORT || 4000;
const TAX_RATE = 0.06;

app.use(cors());
app.use(express.json());

const orderSelect = `
  SELECT o.*, u.email as customer_email
  FROM orders o
  LEFT JOIN users u ON u.id = o.user_id
`;

function all(sql, params = []) {
  return db.prepare(sql).all(...params);
}

function getOrderDetails(orderId) {
  const order = db.prepare(`${orderSelect} WHERE o.id = ?`).get(orderId);
  if (!order) return null;
  order.items = all(`
    SELECT oi.*, mi.name, mi.category
    FROM order_items oi
    JOIN menu_items mi ON mi.id = oi.menu_item_id
    WHERE oi.order_id = ?
  `, [orderId]);
  order.invoice = db.prepare("SELECT * FROM invoices WHERE order_id = ?").get(orderId);
  order.payment = db.prepare("SELECT * FROM payments WHERE order_id = ?").get(orderId);
  return order;
}

function dashboardData() {
  const metrics = buildMetrics();
  return {
    todaySales: Number(metrics.summary.todaySales || 0),
    totalOrders: Number(metrics.summary.totalOrders || 0),
    pendingOrders: Number(metrics.summary.pendingOrders || 0),
    lowStockAlerts: metrics.lowStock.length,
    bestSellingItem: metrics.bestSellingItem?.name || "No sales yet"
  };
}

app.get("/api/health", (_req, res) => res.json({ ok: true, app: "SmartServe POS" }));

app.post("/api/auth/login", (req, res) => {
  const { username = "", password = "" } = req.body;
  const user = db.prepare("SELECT id, name, email, role, username FROM users WHERE username = ? AND password = ? AND role = 'manager'").get(username, password);
  if (!user) return res.status(401).json({ error: "Invalid management login" });
  res.json({ user, session: { role: user.role, username: user.username, name: user.name } });
});

app.get("/api/dashboard", async (_req, res) => {
  const ai = await generateAiInsight();
  res.json({ cards: dashboardData(), ai });
});

app.get("/api/menu", (_req, res) => {
  res.json(all("SELECT * FROM menu_items ORDER BY category, name"));
});

app.post("/api/menu", (req, res) => {
  const { name, category, price, description = "", image_placeholder = "plate", available = 1, featured = 0 } = req.body;
  const result = db.prepare(`
    INSERT INTO menu_items (name, category, price, description, image_placeholder, available, featured)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(name, category, Number(price), description, image_placeholder, Number(available), Number(featured));
  res.status(201).json(db.prepare("SELECT * FROM menu_items WHERE id = ?").get(result.lastInsertRowid));
});

app.patch("/api/menu/:id", (req, res) => {
  const current = db.prepare("SELECT * FROM menu_items WHERE id = ?").get(req.params.id);
  if (!current) return res.status(404).json({ error: "Menu item not found" });
  const next = { ...current, ...req.body };
  db.prepare(`
    UPDATE menu_items SET name=?, category=?, price=?, description=?, image_placeholder=?, available=?, featured=? WHERE id=?
  `).run(next.name, next.category, Number(next.price), next.description, next.image_placeholder, Number(next.available), Number(next.featured), req.params.id);
  res.json(db.prepare("SELECT * FROM menu_items WHERE id = ?").get(req.params.id));
});

app.get("/api/ingredients", (_req, res) => {
  res.json(all("SELECT * FROM ingredients ORDER BY name"));
});

app.post("/api/stock-in", (req, res) => {
  const { ingredient_id, quantity, note = "Stock in" } = req.body;
  db.prepare("UPDATE ingredients SET current_quantity = current_quantity + ? WHERE id = ?").run(Number(quantity), ingredient_id);
  db.prepare("INSERT INTO stock_transactions (ingredient_id,type,quantity,note) VALUES (?,?,?,?)").run(ingredient_id, "IN", Number(quantity), note);
  refreshAvailabilityFromStock();
  res.status(201).json(db.prepare("SELECT * FROM ingredients WHERE id = ?").get(ingredient_id));
});

app.get("/api/recipes", (_req, res) => {
  res.json(all(`
    SELECT r.*, mi.name as menu_item_name, i.name as ingredient_name, i.unit
    FROM recipes r
    JOIN menu_items mi ON mi.id = r.menu_item_id
    JOIN ingredients i ON i.id = r.ingredient_id
    ORDER BY mi.name, i.name
  `));
});

app.post("/api/recipes", (req, res) => {
  const { menu_item_id, ingredient_id, quantity_used } = req.body;
  const result = db.prepare("INSERT INTO recipes (menu_item_id, ingredient_id, quantity_used) VALUES (?, ?, ?)").run(menu_item_id, ingredient_id, Number(quantity_used));
  res.status(201).json(db.prepare("SELECT * FROM recipes WHERE id = ?").get(result.lastInsertRowid));
});

app.get("/api/orders", (_req, res) => {
  const orders = all(`${orderSelect} ORDER BY o.created_at DESC`);
  res.json(orders.map((order) => getOrderDetails(order.id)));
});

app.get("/api/orders/live", (_req, res) => {
  res.json(all(`${orderSelect} WHERE o.status NOT IN ('Served','Cancelled') ORDER BY o.created_at ASC`).map((order) => getOrderDetails(order.id)));
});

app.get("/api/orders/track", (req, res) => {
  const orderNumber = String(req.query.order_number || "").trim();
  if (!orderNumber) return res.status(400).json({ error: "Order number is required" });
  const order = db.prepare(`${orderSelect} WHERE lower(o.order_number) = lower(?)`).get(orderNumber);
  if (!order) return res.status(404).json({ error: "Order not found" });
  res.json(getOrderDetails(order.id));
});

app.get("/api/orders/history", (req, res) => {
  const query = `%${String(req.query.query || "").trim()}%`;
  if (query === "%%") return res.json([]);
  const rows = all(`
    ${orderSelect}
    WHERE o.customer_name LIKE ? OR o.customer_phone LIKE ? OR u.phone LIKE ? OR u.email LIKE ?
    ORDER BY o.created_at DESC
  `, [query, query, query, query]);
  res.json(rows.map((order) => getOrderDetails(order.id)));
});

app.post("/api/orders", (req, res) => {
  const { user_id = null, customer_name = "Guest", customer_phone = "", type = "Dine-in", items = [], payment_method = "Cash", coupon_code = "" } = req.body;
  if (!items.length) return res.status(400).json({ error: "At least one item is required" });

  const createOrder = () => {
    const menuRows = items.map((item) => {
      const row = db.prepare("SELECT * FROM menu_items WHERE id = ?").get(item.menu_item_id);
      if (!row || !row.available) throw new Error(`Menu item ${item.menu_item_id} is unavailable`);
      return { ...row, quantity: Number(item.quantity) };
    });
    const subtotal = menuRows.reduce((sum, item) => sum + item.price * item.quantity, 0);
    const coupon = coupon_code ? db.prepare("SELECT * FROM coupons WHERE code = ? AND active = 1").get(coupon_code) : null;
    let discount = 0;
    if (coupon && subtotal >= coupon.min_spend) {
      discount = coupon.discount_type === "percent" ? subtotal * (coupon.discount_value / 100) : coupon.discount_value;
    }
    discount = Math.min(discount, subtotal);
    const tax = Number((subtotal * TAX_RATE).toFixed(2));
    const total = Number((subtotal - discount + tax).toFixed(2));
    const orderNumber = `SS-${Date.now().toString().slice(-6)}-${Math.floor(Math.random() * 900 + 100)}`;
    const result = db.prepare(`
      INSERT INTO orders (order_number,user_id,customer_name,customer_phone,type,status,subtotal,discount,tax,total,payment_method)
      VALUES (?,?,?,?,?,?,?,?,?,?,?)
    `).run(orderNumber, user_id, customer_name, customer_phone, type, "Pending", subtotal, discount, tax, total, payment_method);
    const orderId = Number(result.lastInsertRowid);
    for (const item of menuRows) {
      db.prepare("INSERT INTO order_items (order_id,menu_item_id,quantity,price) VALUES (?,?,?,?)").run(orderId, item.id, item.quantity, item.price);
      reduceStockForItem(item.id, item.quantity, `Order ${orderNumber}`);
    }
    db.prepare("INSERT INTO payments (order_id,method,amount,status) VALUES (?,?,?,?)").run(orderId, payment_method, total, "Paid");
    db.prepare("INSERT INTO invoices (order_id,invoice_number,subtotal,discount,tax,total,payment_status) VALUES (?,?,?,?,?,?,?)").run(orderId, `INV-${orderNumber}`, subtotal, discount, tax, total, "Paid");
    refreshAvailabilityFromStock();
    return getOrderDetails(orderId);
  };

  try {
    db.exec("BEGIN");
    const order = createOrder();
    db.exec("COMMIT");
    res.status(201).json(order);
  } catch (error) {
    try {
      db.exec("ROLLBACK");
    } catch {
      // No open transaction.
    }
    res.status(400).json({ error: error.message });
  }
});

app.patch("/api/orders/:id/status", (req, res) => {
  const { status } = req.body;
  db.prepare("UPDATE orders SET status = ? WHERE id = ?").run(status, req.params.id);
  res.json(getOrderDetails(req.params.id));
});

app.get("/api/invoices", (_req, res) => {
  res.json(all(`
    SELECT inv.*, o.order_number, o.customer_name, o.payment_method, o.status as order_status
    FROM invoices inv
    JOIN orders o ON o.id = inv.order_id
    ORDER BY inv.created_at DESC
  `));
});

app.get("/api/invoices/:id", (req, res) => {
  const invoice = db.prepare("SELECT * FROM invoices WHERE id = ?").get(req.params.id);
  if (!invoice) return res.status(404).json({ error: "Invoice not found" });
  res.json(getOrderDetails(invoice.order_id));
});

app.get("/api/coupons", (_req, res) => res.json(all("SELECT * FROM coupons WHERE active = 1 ORDER BY code")));

app.get("/api/customers/:id", (req, res) => {
  const user = db.prepare("SELECT * FROM users WHERE id = ?").get(req.params.id);
  if (!user) return res.status(404).json({ error: "Customer not found" });
  user.orders = all("SELECT * FROM orders WHERE user_id = ? ORDER BY created_at DESC", [req.params.id]);
  user.referrals = all("SELECT * FROM referrals WHERE referrer_user_id = ? ORDER BY created_at DESC", [req.params.id]);
  res.json(user);
});

app.get("/api/staff-shifts", (_req, res) => res.json(all("SELECT * FROM staff_shifts ORDER BY clock_in DESC")));

app.post("/api/staff-shifts", (req, res) => {
  const { staff_name, role } = req.body;
  const result = db.prepare("INSERT INTO staff_shifts (staff_name,role,clock_in,active) VALUES (?,?,CURRENT_TIMESTAMP,1)").run(staff_name, role);
  res.status(201).json(db.prepare("SELECT * FROM staff_shifts WHERE id = ?").get(result.lastInsertRowid));
});

app.patch("/api/staff-shifts/:id/clock-out", (req, res) => {
  db.prepare("UPDATE staff_shifts SET clock_out = CURRENT_TIMESTAMP, active = 0 WHERE id = ?").run(req.params.id);
  res.json(db.prepare("SELECT * FROM staff_shifts WHERE id = ?").get(req.params.id));
});

app.post("/api/job-applications", (req, res) => {
  const { name, email, position, message = "" } = req.body;
  const result = db.prepare("INSERT INTO job_applications (name,email,position,message) VALUES (?,?,?,?)").run(name, email, position, message);
  res.status(201).json(db.prepare("SELECT * FROM job_applications WHERE id = ?").get(result.lastInsertRowid));
});

app.get("/api/reports", async (_req, res) => {
  const ai = await generateAiInsight();
  res.json({
    dailySales: all("SELECT date(created_at) as date, COUNT(*) as orders, SUM(total) as sales FROM orders GROUP BY date(created_at) ORDER BY date DESC"),
    itemSales: all(`
      SELECT mi.name, SUM(oi.quantity) as quantity, SUM(oi.quantity * oi.price) as revenue
      FROM order_items oi JOIN menu_items mi ON mi.id = oi.menu_item_id
      GROUP BY mi.id ORDER BY quantity DESC
    `),
    stockUsage: all(`
      SELECT i.name, i.unit, SUM(st.quantity) as quantity
      FROM stock_transactions st JOIN ingredients i ON i.id = st.ingredient_id
      WHERE st.type = 'OUT'
      GROUP BY i.id ORDER BY quantity DESC
    `),
    payments: all("SELECT method, status, COUNT(*) as count, SUM(amount) as amount FROM payments GROUP BY method, status"),
    staffShifts: all("SELECT staff_name, role, clock_in, clock_out, active FROM staff_shifts ORDER BY clock_in DESC"),
    ai
  });
});

app.listen(port, () => {
  console.log(`SmartServe POS API running on http://localhost:${port}`);
});
