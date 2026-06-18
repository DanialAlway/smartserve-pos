# SmartServe POS

SmartServe POS is a full-stack MVP for an AI-powered F&B management and customer ordering system. It has separate Management and Customer portals, a live kitchen queue, inventory and recipe stock deduction, invoices, staff shifts, referrals, coupons, analytics, and an AI Restaurant Co-Pilot.

## Features

- Public route-based Customer Portal, no login required
- Protected route-based Management Portal with demo staff login
- Management dashboard with sales, order, pending, low-stock, best-seller, and AI insight cards
- Customer ordering flow with cart, dine-in/takeaway choice, coupon entry, order submission, invoice creation, and live order visibility
- Inventory stock-in, balance stock warnings, recipes, and automatic stock reduction per ordered item
- Order management, live queue, status updates, cancellation, and menu availability controls
- Menu management with item creation, pricing, category, availability, and image placeholder
- Staff shift clock-in/clock-out
- Reports for daily sales, item sales, stock usage, payments, shifts, and AI business insight
- Invoice management with print-style invoice view
- Customer account, coupons, referral tracking, career application, purchase history, and menu tabs

## Tech Stack

- Frontend: React + Vite
- Backend: Node.js + Express
- Database: SQLite through Node's built-in `node:sqlite` module
- Styling: responsive CSS, mobile-friendly layouts
- AI: external chat-completions-compatible API using `AI_API_KEY`, with local rule-based fallback

## Project Structure

```text
SmartServe POS
├── backend
│   ├── src
│   │   ├── ai.js
│   │   ├── db.js
│   │   └── server.js
│   ├── .env.example
│   └── package.json
├── frontend
│   ├── src
│   │   ├── main.jsx
│   │   └── styles.css
│   ├── .env.example
│   └── package.json
└── README.md
```

## Setup

Requires Node.js 24 or newer for the built-in SQLite module.

On Windows PowerShell with script execution restrictions, use `npm.cmd` wherever the examples show `npm`.

Install backend dependencies:

```bash
cd backend
npm install
```

Install frontend dependencies:

```bash
cd frontend
npm install
```

Create environment files:

```bash
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env
```

On Windows PowerShell, use `Copy-Item` instead of `cp` if needed.

## Environment Variables

Backend `.env`:

```text
PORT=4000
DATABASE_PATH=./smartserve.db
AI_API_KEY=
AI_API_URL=https://api.openai.com/v1/chat/completions
AI_MODEL=gpt-4o-mini
```

Frontend `.env`:

```text
VITE_API_URL=http://localhost:4000/api
```

## Run

Seed or reset the SQLite database:

```bash
cd backend
npm run seed
```

Run backend:

```bash
cd backend
npm run dev
```

Run frontend in another terminal:

```bash
cd frontend
npm run dev
```

Open the Vite URL, usually `http://localhost:5173`.

For the current local demo in this workspace, the frontend is running at `http://127.0.0.1:5176` and the backend API is running at `http://localhost:4000`.

## Demo Login and Routes

Management login:

```text
Username: admin
Password: admin123
```

Customer routes:

- `/` Customer Home
- `/order` Order Now
- `/menu` Menu
- `/coupons` Coupons
- `/referral` Referral
- `/career` Career Job
- `/history` Purchase History by name, phone, or email
- `/track-order` Order Tracking by order number

Management routes:

- `/login` Staff Login
- `/management/dashboard`
- `/management/stock-in`
- `/management/balance-stock`
- `/management/orders`
- `/management/live-queue`
- `/management/recipes`
- `/management/control-order`
- `/management/staff-shift`
- `/management/reports`
- `/management/invoices`
- `/management/menu`

## AI Restaurant Co-Pilot

The backend endpoint `/api/dashboard` and `/api/reports` calls `generateAiInsight()`. It analyzes live database metrics:

- best-selling item
- low stock risk
- slow-moving item
- peak order pattern
- stock usage
- sales and order totals

If `AI_API_KEY` is set, the backend sends those metrics to the configured AI API and returns concise business recommendations. If no key exists or the AI request fails, the app returns a local rule-based insight so the dashboard and reports remain useful.

## Tradeoffs and Next Improvements

This MVP prioritizes a working end-to-end product over enterprise complexity. Authentication is represented by seeded users rather than a full login system, live queue updates poll every 15 seconds instead of using WebSockets, and payments are recorded as simulated paid payments.

Recommended next improvements:

- Add role-based authentication and customer login
- Replace polling with Socket.IO for true real-time queue updates
- Add proper payment gateway integration
- Add printable PDF invoices
- Add deeper stock availability checks before order confirmation
- Add tests for order creation, recipe stock reduction, and reports
- Add deployment configuration and production database migration tooling
