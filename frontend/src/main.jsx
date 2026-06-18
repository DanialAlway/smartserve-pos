import React, { useEffect, useMemo, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  BadgeDollarSign,
  BarChart3,
  Briefcase,
  Clock,
  ClipboardList,
  Gift,
  Home,
  LayoutDashboard,
  LogOut,
  PackagePlus,
  ReceiptText,
  RefreshCw,
  Search,
  ShoppingCart,
  Sparkles,
  Store,
  User,
  Users,
  Utensils
} from "lucide-react";
import "./styles.css";

const API = import.meta.env.VITE_API_URL || "http://localhost:4000/api";
const SESSION_KEY = "smartserve_management_session";
const defaultCustomerId = 1;

async function api(path, options = {}) {
  const response = await fetch(`${API}${path}`, {
    headers: { "Content-Type": "application/json" },
    ...options
  });
  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(err.error || "Request failed");
  }
  return response.json();
}

function money(value) {
  return `RM ${Number(value || 0).toFixed(2)}`;
}

function navigate(path) {
  window.history.pushState({}, "", path);
  window.dispatchEvent(new PopStateEvent("popstate"));
}

function currentSession() {
  try {
    return JSON.parse(localStorage.getItem(SESSION_KEY) || "null");
  } catch {
    return null;
  }
}

function AppLink({ to, children, className = "" }) {
  return (
    <a
      className={className}
      href={to}
      onClick={(event) => {
        event.preventDefault();
        navigate(to);
      }}
    >
      {children}
    </a>
  );
}

function StatusPill({ status }) {
  return <span className={`pill status-${String(status).toLowerCase()}`}>{status}</span>;
}

function Empty({ text }) {
  return <div className="empty">{text}</div>;
}

function DataTable({ columns, rows }) {
  return (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>{columns.map((col) => <th key={col.key}>{col.label}</th>)}</tr>
        </thead>
        <tbody>
          {rows.map((row, index) => (
            <tr key={row.id || index}>
              {columns.map((col) => <td key={col.key}>{col.render ? col.render(row) : row[col.key]}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
      {!rows.length && <Empty text="No records found." />}
    </div>
  );
}

function CustomerNav({ path }) {
  const links = [
    ["/", "Home", Home],
    ["/order", "Order", ShoppingCart],
    ["/menu", "Menu", Utensils],
    ["/coupons", "Coupons", Gift],
    ["/track-order", "Track", Search],
    ["/history", "History", ReceiptText],
    ["/referral", "Referral", Users],
    ["/career", "Career", Briefcase]
  ];
  return (
    <nav className="public-nav">
      <AppLink to="/" className="brand-mini"><Utensils /> SmartServe</AppLink>
      <div>
        {links.map(([to, label, Icon]) => (
          <AppLink className={path === to ? "active" : ""} to={to} key={to}><Icon size={17} />{label}</AppLink>
        ))}
      </div>
    </nav>
  );
}

function CustomerShell({ data, reload, path }) {
  const pageTitle = {
    "/order": "Order now",
    "/menu": "Menu",
    "/coupons": "Coupons",
    "/referral": "Referral",
    "/career": "Career",
    "/history": "Purchase history",
    "/track-order": "Track order"
  }[path];

  return (
    <div className="customer-shell">
      <CustomerNav path={path} />
      <main className="customer-main public-main">
        {path === "/" && <CustomerHome data={data} />}
        {path !== "/" && <PublicPageHeader title={pageTitle || "SmartServe"} />}
        {path === "/order" && <QuickOrder data={data} reload={reload} />}
        {path === "/menu" && <MenuByCategory data={data} />}
        {path === "/coupons" && <Coupons data={data} />}
        {path === "/referral" && <Referral data={data} />}
        {path === "/career" && <Career />}
        {path === "/history" && <PurchaseHistory />}
        {path === "/track-order" && <TrackOrder />}
      </main>
    </div>
  );
}

function PublicPageHeader({ title }) {
  return (
    <header className="public-page-head">
      <p className="eyebrow">Customer Portal</p>
      <h1>{title}</h1>
    </header>
  );
}

function CustomerHome({ data }) {
  return (
    <>
      <section className="hero">
        <div>
          <p className="eyebrow">AI-powered F&B ordering</p>
          <h1>SmartServe POS</h1>
          <p>Fresh Malaysian comfort food with a connected kitchen queue, loyalty rewards, coupons, and digital invoices.</p>
          <div className="hero-actions">
            <AppLink className="primary link-button" to="/order"><ShoppingCart size={18} />Order now</AppLink>
            <AppLink className="link-button light" to="/menu"><Utensils size={18} />View menu</AppLink>
            <AppLink className="staff-link" to="/login">Staff Login</AppLink>
          </div>
        </div>
      </section>
      <section className="stack">
        <div className="section-head">
          <h2>Featured menu</h2>
          <AppLink to="/menu">Browse all</AppLink>
        </div>
        <div className="menu-grid">{data.menu.filter((m) => m.featured).map((item) => <MenuCard key={item.id} item={item} />)}</div>
      </section>
    </>
  );
}

function LoginPage({ onLogin }) {
  const [form, setForm] = useState({ username: "admin", password: "admin123" });
  const [error, setError] = useState("");

  async function submit(event) {
    event.preventDefault();
    try {
      setError("");
      const result = await api("/auth/login", { method: "POST", body: JSON.stringify(form) });
      localStorage.setItem(SESSION_KEY, JSON.stringify(result.session));
      onLogin(result.session);
      navigate("/management/dashboard");
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <main className="login-page">
      <section className="login-card">
        <div className="brand-mini"><Utensils /> SmartServe POS</div>
        <p className="eyebrow">Management Portal</p>
        <h1>Staff login</h1>
        <form className="form-grid single" onSubmit={submit}>
          <label>Username<input value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value })} autoComplete="username" required /></label>
          <label>Password<input type="password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} autoComplete="current-password" required /></label>
          <button className="primary full">Login</button>
          {error && <p className="error">{error}</p>}
        </form>
        <AppLink to="/" className="fineprint">Back to customer portal</AppLink>
      </section>
    </main>
  );
}

const managementRoutes = [
  ["/management/dashboard", "Dashboard", LayoutDashboard],
  ["/management/stock-in", "Stock In", PackagePlus],
  ["/management/balance-stock", "Balance Stock", Store],
  ["/management/orders", "Orders", ClipboardList],
  ["/management/live-queue", "Live Queue", Clock],
  ["/management/recipes", "Recipes", Utensils],
  ["/management/control-order", "Control Order", RefreshCw],
  ["/management/staff-shift", "Staff Shift", Users],
  ["/management/reports", "Reports", BarChart3],
  ["/management/invoices", "Invoices", ReceiptText],
  ["/management/menu", "Menu", ReceiptText]
];

function ManagementPortal({ data, reload, path, onLogout }) {
  const active = managementRoutes.find(([route]) => route === path) || managementRoutes[0];
  const page = active[1];
  return (
    <div className="portal-shell">
      <aside className="sidebar">
        <div className="brand-mini"><Utensils /> SmartServe</div>
        {managementRoutes.map(([route, label, Icon]) => (
          <AppLink className={path === route ? "active" : ""} to={route} key={route}><Icon size={18} /> {label}</AppLink>
        ))}
        <button className="logout-button" onClick={onLogout}><LogOut size={18} /> Logout</button>
      </aside>
      <main className="workspace">
        <PortalHeader title={page} subtitle="Management Portal" reload={reload} />
        {path === "/management/dashboard" && <Dashboard data={data} />}
        {path === "/management/stock-in" && <StockIn data={data} reload={reload} />}
        {path === "/management/balance-stock" && <BalanceStock data={data} />}
        {path === "/management/orders" && <OrdersPanel data={data} reload={reload} />}
        {path === "/management/live-queue" && <LiveQueue data={data} reload={reload} />}
        {path === "/management/recipes" && <Recipes data={data} reload={reload} />}
        {path === "/management/control-order" && <ControlOrder data={data} reload={reload} />}
        {path === "/management/staff-shift" && <StaffShift data={data} reload={reload} />}
        {path === "/management/reports" && <Reports data={data} />}
        {path === "/management/invoices" && <Invoices data={data} />}
        {path === "/management/menu" && <MenuManagement data={data} reload={reload} />}
      </main>
    </div>
  );
}

function PortalHeader({ title, subtitle, reload }) {
  return (
    <header className="portal-header">
      <div>
        <p className="eyebrow">{subtitle}</p>
        <h1>{title}</h1>
      </div>
      <button className="icon-button" onClick={reload} title="Refresh data"><RefreshCw size={18} /></button>
    </header>
  );
}

function AiPanel({ ai }) {
  const bullets = ai?.insight?.bullets || [];
  return (
    <section className="ai-panel">
      <div className="section-head">
        <div>
          <p className="eyebrow">AI Restaurant Co-Pilot</p>
          <h2>Operational insight</h2>
        </div>
        <Sparkles size={22} />
      </div>
      <div className="insight-grid">
        {bullets.map((bullet, index) => (
          <article className="insight" key={index}>
            <span>{index + 1}</span>
            <p>{bullet}</p>
          </article>
        ))}
      </div>
      <p className="fineprint">{ai?.insight?.source || "Loading insight"} - uses live orders, sales, stock, and menu data.</p>
    </section>
  );
}

function Dashboard({ data }) {
  const cards = data.dashboard?.cards || {};
  const stats = [
    ["Today sales", money(cards.todaySales), BadgeDollarSign],
    ["Total orders", cards.totalOrders || 0, ReceiptText],
    ["Pending orders", cards.pendingOrders || 0, Clock],
    ["Low stock alerts", cards.lowStockAlerts || 0, Store],
    ["Best-selling item", cards.bestSellingItem || "-", Utensils]
  ];
  return (
    <>
      <div className="stats-grid">
        {stats.map(([label, value, Icon]) => (
          <article className="stat" key={label}>
            <Icon size={20} />
            <span>{label}</span>
            <strong>{value}</strong>
          </article>
        ))}
      </div>
      <AiPanel ai={data.dashboard?.ai} />
      <LiveQueue data={data} compact />
    </>
  );
}

function StockIn({ data, reload }) {
  const [form, setForm] = useState({ ingredient_id: data.ingredients[0]?.id || "", quantity: 1, note: "Supplier delivery" });
  async function submit(event) {
    event.preventDefault();
    await api("/stock-in", { method: "POST", body: JSON.stringify(form) });
    await reload();
  }
  return (
    <section className="panel">
      <form className="form-grid" onSubmit={submit}>
        <label>Ingredient<select value={form.ingredient_id} onChange={(e) => setForm({ ...form, ingredient_id: e.target.value })}>{data.ingredients.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}</select></label>
        <label>Quantity<input type="number" min="0.1" step="0.1" value={form.quantity} onChange={(e) => setForm({ ...form, quantity: e.target.value })} /></label>
        <label>Note<input value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} /></label>
        <button className="primary">Add Stock</button>
      </form>
    </section>
  );
}

function BalanceStock({ data }) {
  return (
    <DataTable
      columns={[
        { key: "name", label: "Ingredient" },
        { key: "current_quantity", label: "Balance", render: (r) => `${r.current_quantity.toFixed(2)} ${r.unit}` },
        { key: "low_stock_threshold", label: "Low threshold", render: (r) => `${r.low_stock_threshold} ${r.unit}` },
        { key: "risk", label: "Warning", render: (r) => r.current_quantity <= r.low_stock_threshold ? <span className="pill danger">Low stock</span> : <span className="pill ok">Healthy</span> }
      ]}
      rows={data.ingredients}
    />
  );
}

function OrdersPanel({ data, reload }) {
  return (
    <div className="stack">
      <QuickOrder data={data} reload={reload} staff />
      <DataTable
        columns={[
          { key: "order_number", label: "Order" },
          { key: "customer_name", label: "Customer" },
          { key: "type", label: "Type" },
          { key: "status", label: "Status", render: (r) => <StatusPill status={r.status} /> },
          { key: "total", label: "Total", render: (r) => money(r.total) }
        ]}
        rows={data.orders}
      />
    </div>
  );
}

function LiveQueue({ data, reload, compact = false }) {
  const orders = data.liveOrders || [];
  return (
    <section className={compact ? "panel compact" : "panel"}>
      <div className="section-head"><h2>Live order queue</h2>{reload && <button onClick={reload}>Refresh</button>}</div>
      <div className="queue-grid">
        {orders.map((order) => (
          <article className="queue-card" key={order.id}>
            <div><strong>{order.order_number}</strong><StatusPill status={order.status} /></div>
            <p>{order.customer_name} - {order.type}</p>
            <ul>{order.items.map((item) => <li key={item.id}>{item.quantity}x {item.name}</li>)}</ul>
          </article>
        ))}
      </div>
      {!orders.length && <Empty text="No active orders." />}
    </section>
  );
}

function Recipes({ data, reload }) {
  const [form, setForm] = useState({ menu_item_id: data.menu[0]?.id || "", ingredient_id: data.ingredients[0]?.id || "", quantity_used: 0.1 });
  async function submit(event) {
    event.preventDefault();
    await api("/recipes", { method: "POST", body: JSON.stringify(form) });
    await reload();
  }
  return (
    <div className="stack">
      <section className="panel">
        <form className="form-grid" onSubmit={submit}>
          <label>Menu item<select value={form.menu_item_id} onChange={(e) => setForm({ ...form, menu_item_id: e.target.value })}>{data.menu.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</select></label>
          <label>Ingredient<select value={form.ingredient_id} onChange={(e) => setForm({ ...form, ingredient_id: e.target.value })}>{data.ingredients.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}</select></label>
          <label>Usage per item<input type="number" min="0.01" step="0.01" value={form.quantity_used} onChange={(e) => setForm({ ...form, quantity_used: e.target.value })} /></label>
          <button className="primary">Link Recipe</button>
        </form>
      </section>
      <DataTable columns={[
        { key: "menu_item_name", label: "Menu item" },
        { key: "ingredient_name", label: "Ingredient" },
        { key: "quantity_used", label: "Usage", render: (r) => `${r.quantity_used} ${r.unit}` }
      ]} rows={data.recipes} />
    </div>
  );
}

function ControlOrder({ data, reload }) {
  const statuses = ["Pending", "Preparing", "Ready", "Served", "Cancelled"];
  async function setStatus(id, status) {
    await api(`/orders/${id}/status`, { method: "PATCH", body: JSON.stringify({ status }) });
    await reload();
  }
  async function toggleMenu(item) {
    await api(`/menu/${item.id}`, { method: "PATCH", body: JSON.stringify({ available: item.available ? 0 : 1 }) });
    await reload();
  }
  return (
    <div className="two-col">
      <section className="panel">
        <h2>Update order status</h2>
        <div className="control-list">
          {data.orders.slice(0, 8).map((order) => (
            <div className="control-row" key={order.id}>
              <div><strong>{order.order_number}</strong><p>{order.customer_name}</p></div>
              <select value={order.status} onChange={(e) => setStatus(order.id, e.target.value)}>{statuses.map((s) => <option key={s}>{s}</option>)}</select>
            </div>
          ))}
        </div>
      </section>
      <section className="panel">
        <h2>Menu availability</h2>
        <div className="control-list">
          {data.menu.map((item) => (
            <div className="control-row" key={item.id}>
              <div><strong>{item.name}</strong><p>{item.category}</p></div>
              <button onClick={() => toggleMenu(item)}>{item.available ? "Available" : "Unavailable"}</button>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

function StaffShift({ data, reload }) {
  const [form, setForm] = useState({ staff_name: "", role: "Server" });
  async function submit(event) {
    event.preventDefault();
    await api("/staff-shifts", { method: "POST", body: JSON.stringify(form) });
    setForm({ staff_name: "", role: "Server" });
    await reload();
  }
  async function clockOut(id) {
    await api(`/staff-shifts/${id}/clock-out`, { method: "PATCH" });
    await reload();
  }
  return (
    <div className="stack">
      <section className="panel">
        <form className="form-grid" onSubmit={submit}>
          <label>Staff name<input value={form.staff_name} onChange={(e) => setForm({ ...form, staff_name: e.target.value })} required /></label>
          <label>Role<input value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })} required /></label>
          <button className="primary">Clock In</button>
        </form>
      </section>
      <DataTable columns={[
        { key: "staff_name", label: "Staff" },
        { key: "role", label: "Role" },
        { key: "clock_in", label: "Clock-in" },
        { key: "active", label: "Status", render: (r) => r.active ? <span className="pill ok">Active</span> : "Closed" },
        { key: "action", label: "Action", render: (r) => r.active ? <button onClick={() => clockOut(r.id)}>Clock Out</button> : r.clock_out }
      ]} rows={data.shifts} />
    </div>
  );
}

function Reports({ data }) {
  const report = data.reports || {};
  return (
    <div className="stack">
      <AiPanel ai={report.ai} />
      <div className="report-grid">
        <ReportTable title="Daily sales" rows={report.dailySales || []} cols={["date", "orders", "sales"]} />
        <ReportTable title="Item sales" rows={report.itemSales || []} cols={["name", "quantity", "revenue"]} />
        <ReportTable title="Stock usage" rows={report.stockUsage || []} cols={["name", "quantity", "unit"]} />
        <ReportTable title="Payments" rows={report.payments || []} cols={["method", "status", "amount"]} />
      </div>
    </div>
  );
}

function ReportTable({ title, rows, cols }) {
  return (
    <section className="panel">
      <h2>{title}</h2>
      <DataTable columns={cols.map((key) => ({ key, label: key.replace("_", " "), render: (r) => key.includes("sales") || key.includes("amount") || key.includes("revenue") ? money(r[key]) : r[key] }))} rows={rows} />
    </section>
  );
}

function Invoices({ data }) {
  const [selected, setSelected] = useState(null);
  const invoice = selected ? data.orders.find((o) => o.id === selected.order_id) : data.orders[0];
  return (
    <div className="two-col">
      <DataTable columns={[
        { key: "invoice_number", label: "Invoice" },
        { key: "customer_name", label: "Customer" },
        { key: "payment_status", label: "Payment" },
        { key: "total", label: "Total", render: (r) => money(r.total) },
        { key: "open", label: "View", render: (r) => <button onClick={() => setSelected(r)}>Open</button> }
      ]} rows={data.invoices} />
      <InvoiceView order={invoice} />
    </div>
  );
}

function InvoiceView({ order }) {
  return (
    <section className="invoice-print panel">
      <h2>{order?.invoice?.invoice_number || "Invoice"}</h2>
      <p>{order?.order_number} - {order?.customer_name}</p>
      {order?.items?.map((item) => <div className="invoice-line" key={item.id}><span>{item.quantity}x {item.name}</span><span>{money(item.price * item.quantity)}</span></div>)}
      <div className="invoice-total"><span>Subtotal</span><strong>{money(order?.subtotal)}</strong></div>
      <div className="invoice-total"><span>Discount</span><strong>{money(order?.discount)}</strong></div>
      <div className="invoice-total"><span>Tax</span><strong>{money(order?.tax)}</strong></div>
      <div className="invoice-grand"><span>Total</span><strong>{money(order?.total)}</strong></div>
    </section>
  );
}

function MenuManagement({ data, reload }) {
  const [form, setForm] = useState({ name: "", category: "Rice", price: 9.9, description: "", image_placeholder: "chef-special" });
  async function submit(event) {
    event.preventDefault();
    await api("/menu", { method: "POST", body: JSON.stringify(form) });
    setForm({ name: "", category: "Rice", price: 9.9, description: "", image_placeholder: "chef-special" });
    await reload();
  }
  return (
    <div className="stack">
      <section className="panel">
        <form className="form-grid" onSubmit={submit}>
          <label>Name<input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required /></label>
          <label>Category<input value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} required /></label>
          <label>Price<input type="number" min="1" step="0.1" value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })} /></label>
          <label>Description<input value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></label>
          <button className="primary">Add Menu Item</button>
        </form>
      </section>
      <div className="menu-grid">{data.menu.map((item) => <MenuCard key={item.id} item={item} management />)}</div>
    </div>
  );
}

function MenuCard({ item, management = false, onAdd }) {
  return (
    <article className="menu-card">
      <div className="food-art">{item.image_placeholder?.slice(0, 2).toUpperCase()}</div>
      <div>
        <div className="card-title"><h3>{item.name}</h3><strong>{money(item.price)}</strong></div>
        <p>{item.description}</p>
        <div className="card-actions">
          <span className="pill">{item.category}</span>
          <span className={item.available ? "pill ok" : "pill danger"}>{item.available ? "Available" : "Unavailable"}</span>
          {onAdd && item.available ? <button onClick={() => onAdd(item)}>Add</button> : null}
          {management ? <span className="fineprint">Image: {item.image_placeholder}</span> : null}
        </div>
      </div>
    </article>
  );
}

function QuickOrder({ data, reload, staff = false }) {
  const [cart, setCart] = useState([]);
  const [type, setType] = useState("Dine-in");
  const [coupon, setCoupon] = useState("");
  const [customer, setCustomer] = useState({ name: staff ? "Counter Guest" : "", phone: "" });
  const [message, setMessage] = useState("");
  const subtotal = cart.reduce((sum, item) => sum + item.price * item.quantity, 0);

  function add(item) {
    setCart((items) => {
      const found = items.find((i) => i.id === item.id);
      if (found) return items.map((i) => i.id === item.id ? { ...i, quantity: i.quantity + 1 } : i);
      return [...items, { ...item, quantity: 1 }];
    });
  }

  async function submit() {
    const order = await api("/orders", {
      method: "POST",
      body: JSON.stringify({
        user_id: staff ? null : defaultCustomerId,
        customer_name: staff ? "Counter Guest" : customer.name || "Guest Customer",
        customer_phone: staff ? "" : customer.phone,
        type,
        coupon_code: coupon,
        payment_method: staff ? "Cash" : "E-Wallet",
        items: cart.map((item) => ({ menu_item_id: item.id, quantity: item.quantity }))
      })
    });
    setCart([]);
    setMessage(`Order ${order.order_number} sent to kitchen.`);
    await reload();
  }

  return (
    <div className="two-col wide-left">
      <section className="menu-grid">{data.menu.map((item) => <MenuCard key={item.id} item={item} onAdd={add} />)}</section>
      <section className="panel sticky">
        <h2>{staff ? "Create counter order" : "Your cart"}</h2>
        {!staff && (
          <div className="form-grid single compact-form">
            <label>Name<input value={customer.name} onChange={(e) => setCustomer({ ...customer, name: e.target.value })} placeholder="Guest name" /></label>
            <label>Phone<input value={customer.phone} onChange={(e) => setCustomer({ ...customer, phone: e.target.value })} placeholder="+6012..." /></label>
          </div>
        )}
        <div className="segmented">
          {["Dine-in", "Takeaway"].map((option) => <button className={type === option ? "active" : ""} onClick={() => setType(option)} key={option}>{option}</button>)}
        </div>
        {cart.map((item) => <div className="cart-line" key={item.id}><span>{item.quantity}x {item.name}</span><strong>{money(item.price * item.quantity)}</strong></div>)}
        {!cart.length && <Empty text="Add menu items to start an order." />}
        <label>Coupon<input value={coupon} onChange={(e) => setCoupon(e.target.value.toUpperCase())} placeholder="WELCOME10" /></label>
        <div className="invoice-grand"><span>Subtotal</span><strong>{money(subtotal)}</strong></div>
        <button className="primary full" disabled={!cart.length} onClick={submit}>Submit Order</button>
        {message && <p className="success">{message}</p>}
      </section>
    </div>
  );
}

function Coupons({ data }) {
  return <div className="coupon-grid">{data.coupons.map((c) => <article className="coupon" key={c.id}><Gift /><h3>{c.code}</h3><p>{c.description}</p><span>Minimum spend {money(c.min_spend)}</span></article>)}</div>;
}

function Referral({ data }) {
  const c = data.customer || {};
  return (
    <section className="panel">
      <h2>Referral rewards</h2>
      <p className="ref-code">{c.referral_code || "AISHA10"}</p>
      <p className="fineprint">Share this code with a friend. Demo rewards are shown below from the seeded customer profile.</p>
      <DataTable columns={[
        { key: "referred_name", label: "Friend" },
        { key: "reward_status", label: "Reward" },
        { key: "reward_amount", label: "Amount", render: (r) => money(r.reward_amount) }
      ]} rows={c.referrals || []} />
    </section>
  );
}

function Career() {
  const [sent, setSent] = useState(false);
  const [form, setForm] = useState({ name: "", email: "", position: "Service Crew", message: "" });
  async function submit(event) {
    event.preventDefault();
    await api("/job-applications", { method: "POST", body: JSON.stringify(form) });
    setSent(true);
  }
  return (
    <div className="two-col">
      <section className="panel">
        <h2>Open roles</h2>
        {["Service Crew", "Kitchen Assistant", "Shift Supervisor"].map((role) => <div className="job" key={role}><Briefcase size={18} /><strong>{role}</strong><p>Flexible shifts, meals provided, growth pathway.</p></div>)}
      </section>
      <section className="panel">
        <h2>Apply</h2>
        <form className="form-grid single" onSubmit={submit}>
          <label>Name<input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required /></label>
          <label>Email<input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required /></label>
          <label>Position<select value={form.position} onChange={(e) => setForm({ ...form, position: e.target.value })}>{["Service Crew", "Kitchen Assistant", "Shift Supervisor"].map((r) => <option key={r}>{r}</option>)}</select></label>
          <label>Message<textarea value={form.message} onChange={(e) => setForm({ ...form, message: e.target.value })} /></label>
          <button className="primary">Submit Application</button>
          {sent && <p className="success">Application received.</p>}
        </form>
      </section>
    </div>
  );
}

function PurchaseHistory() {
  const [query, setQuery] = useState("");
  const [rows, setRows] = useState([]);
  const [error, setError] = useState("");
  async function submit(event) {
    event.preventDefault();
    try {
      setError("");
      setRows(await api(`/orders/history?query=${encodeURIComponent(query)}`));
    } catch (err) {
      setError(err.message);
    }
  }
  return (
    <div className="stack">
      <section className="panel">
        <form className="form-grid" onSubmit={submit}>
          <label>Guest/customer name, phone, or email<input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Aisha Tan or +6012..." required /></label>
          <button className="primary"><Search size={18} />Find history</button>
        </form>
        {error && <p className="error">{error}</p>}
      </section>
      <DataTable columns={[
        { key: "order_number", label: "Order" },
        { key: "customer_name", label: "Customer" },
        { key: "created_at", label: "Date" },
        { key: "status", label: "Status", render: (r) => <StatusPill status={r.status} /> },
        { key: "total", label: "Total", render: (r) => money(r.total) }
      ]} rows={rows} />
    </div>
  );
}

function TrackOrder() {
  const [orderNumber, setOrderNumber] = useState("");
  const [order, setOrder] = useState(null);
  const [error, setError] = useState("");
  async function submit(event) {
    event.preventDefault();
    try {
      setError("");
      setOrder(await api(`/orders/track?order_number=${encodeURIComponent(orderNumber)}`));
    } catch (err) {
      setOrder(null);
      setError(err.message);
    }
  }
  return (
    <div className="two-col">
      <section className="panel">
        <form className="form-grid single" onSubmit={submit}>
          <label>Order number<input value={orderNumber} onChange={(e) => setOrderNumber(e.target.value)} placeholder="SS-123456-789" required /></label>
          <button className="primary"><Search size={18} />Track order</button>
        </form>
        {error && <p className="error">{error}</p>}
      </section>
      {order ? (
        <section className="panel">
          <div className="section-head"><h2>{order.order_number}</h2><StatusPill status={order.status} /></div>
          <p>{order.customer_name} - {order.type}</p>
          {order.items.map((item) => <div className="cart-line" key={item.id}><span>{item.quantity}x {item.name}</span><strong>{money(item.price * item.quantity)}</strong></div>)}
          <div className="invoice-grand"><span>Total</span><strong>{money(order.total)}</strong></div>
        </section>
      ) : <section className="panel"><Empty text="Enter an order number to see live kitchen status." /></section>}
    </div>
  );
}

function MenuByCategory({ data }) {
  const groups = useMemo(() => data.menu.filter((m) => m.available).reduce((acc, item) => {
    acc[item.category] = [...(acc[item.category] || []), item];
    return acc;
  }, {}), [data.menu]);
  return <div className="stack">{Object.entries(groups).map(([category, items]) => <section key={category}><h2>{category}</h2><div className="menu-grid">{items.map((item) => <MenuCard key={item.id} item={item} />)}</div></section>)}</div>;
}

function App() {
  const [path, setPath] = useState(window.location.pathname);
  const [session, setSession] = useState(currentSession());
  const [data, setData] = useState(null);
  const [error, setError] = useState("");

  async function load() {
    try {
      setError("");
      const [dashboard, menu, ingredients, recipes, orders, liveOrders, invoices, coupons, customer, shifts, reports] = await Promise.all([
        api("/dashboard"),
        api("/menu"),
        api("/ingredients"),
        api("/recipes"),
        api("/orders"),
        api("/orders/live"),
        api("/invoices"),
        api("/coupons"),
        api(`/customers/${defaultCustomerId}`),
        api("/staff-shifts"),
        api("/reports")
      ]);
      setData({ dashboard, menu, ingredients, recipes, orders, liveOrders, invoices, coupons, customer, shifts, reports });
    } catch (err) {
      setError(err.message);
    }
  }

  useEffect(() => {
    const syncPath = () => setPath(window.location.pathname);
    window.addEventListener("popstate", syncPath);
    return () => window.removeEventListener("popstate", syncPath);
  }, []);

  useEffect(() => {
    load();
    const timer = setInterval(load, 15000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (path.startsWith("/management") && !session) navigate("/login");
    if (path === "/login" && session) navigate("/management/dashboard");
  }, [path, session]);

  function logout() {
    localStorage.removeItem(SESSION_KEY);
    setSession(null);
    navigate("/login");
  }

  if (path === "/login") return <LoginPage onLogin={setSession} />;
  if (path.startsWith("/management") && !session) return <LoginPage onLogin={setSession} />;
  if (error) return <div className="fatal"><h1>SmartServe POS</h1><p>{error}</p><p>Start the backend API on port 4000, then refresh.</p></div>;
  if (!data) return <div className="loading"><Utensils /> Loading SmartServe POS...</div>;
  if (path.startsWith("/management")) return <ManagementPortal data={data} reload={load} path={path} onLogout={logout} />;

  const customerPaths = ["/", "/order", "/menu", "/coupons", "/referral", "/career", "/history", "/track-order"];
  return <CustomerShell data={data} reload={load} path={customerPaths.includes(path) ? path : "/"} />;
}

createRoot(document.getElementById("root")).render(<App />);
