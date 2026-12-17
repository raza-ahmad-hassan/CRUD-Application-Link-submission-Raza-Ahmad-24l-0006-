# Product Inventory System

A full-stack CRUD web application for managing **products**, built with **HTML, Bootstrap 5, jQuery, jQuery DataTables**, **Vercel Serverless Functions (Node.js)**, and **Neon PostgreSQL**.

**Developed by:** Raza Ahmad (`24L-0006`), BS Computer Science, FAST-NUCES Lahore

---

## Features & Architecture

- **10 Product Fields + 1 Image (stored in PostgreSQL):**
  1. `sku` — Unique Product SKU
  2. `name` — Product Name
  3. `category` — Category (`Electronics`, `Peripherals`, `Networking`, `Storage`, `Furniture`, `Office Supplies`)
  4. `brand` — Brand / Manufacturer
  5. `unit_price` — Unit Price ($)
  6. `quantity` — Stock Quantity
  7. `reorder_level` — Reorder Threshold
  8. `supplier` — Supplier Name
  9. `warehouse_location` — Warehouse Location
  10. `status` — Stock Status (`In Stock`, `Low Stock`, `Out of Stock`, `Discontinued`)
  - **Image:** JPG, PNG, or WebP, automatically resized in the browser under **500 KB**, verified on the server (MIME, size, and binary magic bytes), and stored in PostgreSQL `BYTEA`.
- **Frontend (No CDN, No `styles.css`, No inline styles):**
  - Local vendor assets in `public/vendor/` (`bootstrap.min.css`, `bootstrap.bundle.min.js`, `jquery.min.js`, `dataTables.min.js`, `dataTables.bootstrap5.min.css`, `dataTables.bootstrap5.min.js`).
  - Main screen DataTable with thumbnail previews, image lightbox modal, Add/Edit popup modal with live preview, View details modal, and Delete confirmation modal.
  - Search, multi-column sorting, pagination, status filter buttons, summary cards, filtered CSV export, print view, and persistent Dark Mode.
- **Security:**
  - Separate login page (`/login.html`) and logout endpoint; no public sign-up.
  - Passwords hashed with `bcryptjs`; sessions stored in HMAC-SHA256 signed, `HttpOnly`, `Secure`, `SameSite=Lax` cookies.
  - Every API route enforces session verification (`401` if unauthenticated), parameterized SQL (`$1, $2, ...`), server-side validation, strict CSP headers, and HTML escaping against XSS.

---

## 1. Local Setup

### Prerequisites
- [Node.js](https://nodejs.org/) v18+
- A [Neon](https://neon.tech/) PostgreSQL database

### Step 1: Install Dependencies
```bash
npm install
```

### Step 2: Configure Environment Variables
Copy `.env.example` to `.env` and fill in your values (never commit `.env`):
```bash
cp .env.example .env
```
Generate a strong random `SESSION_SECRET` (at least 32 characters):
```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```
Set in `.env`:
- `DATABASE_URL` — Your Neon connection string (`postgresql://...?sslmode=require`)
- `SESSION_SECRET` — The generated random hex string

### Step 3: Create Database Schema & Sample Records
1. Open your **Neon Console -> SQL Editor**.
2. Paste the contents of [`schema.sql`](schema.sql) and click **Run**.
   - **SQL Editor Note:** Neon's web SQL Editor supports running all statements in `schema.sql` together in one run. If you use a single-statement SQL client that rejects multiple commands at once, highlight and run sections `[1]`, `[2]`, `[3]`, and each `INSERT` under `[4]` one command at a time.

### Step 4: Create the Admin Account (No Public Sign-Up)
There is no sign-up page. Create your administrator account using the included script (which hashes the password with `bcryptjs` and inserts it into `users`):

```bash
# Option A: Interactive prompt (recommended so password is not saved in shell history)
npm run create-admin

# Option B: Via environment variables
ADMIN_USERNAME=admin ADMIN_PASSWORD="YourStrongPassword123!" ADMIN_FULL_NAME="Raza Ahmad" npm run create-admin
```

*(Alternatively, generate a bcrypt hash with `node -e "console.log(require('bcryptjs').hashSync('YourStrongPassword', 12))"` and insert it manually in Neon SQL Editor: `INSERT INTO users (username, password_hash, full_name, role) VALUES ('admin', '<HASH>', 'Raza Ahmad', 'admin');`.)*

### Step 5: Run Locally & Run Tests
Start the local development server:
```bash
npm run dev
```
Open `http://localhost:3000` (which redirects to `/login.html` when signed out).

Run the automated test suite:
```bash
npm test
```

---

## 2. Deployment to Vercel

### Option A: Deploy via Vercel CLI
1. Install Vercel CLI if needed: `npm i -g vercel`
2. Link and configure environment variables in the Vercel project:
   - `DATABASE_URL` = your Neon Postgres connection string
   - `SESSION_SECRET` = your 64+ char random secret
   *(Add them in **Vercel Dashboard -> Project Settings -> Environment Variables** for Production, Preview, and Development.)*
3. Deploy to production:
   ```bash
   vercel --prod
   ```

### Option B: Deploy via GitHub + Vercel Dashboard
1. Push the `product-inventory-system` folder to a GitHub repository (make sure `.env` and `node_modules` are ignored via `.gitignore`).
2. In **Vercel Dashboard -> Add New Project**, import your repository.
3. Leave Build Command empty (static `public/` + serverless `api/` functions) and Output Directory default (`public` or automatic).
4. Add `DATABASE_URL` and `SESSION_SECRET` under **Environment Variables**.
5. Click **Deploy**.

---

## 3. Redeployment

Whenever you update code, static assets, or environment variables:
1. **If deploying via Git:** Commit and push to your main branch — Vercel automatically builds and redeploys:
   ```bash
   git add .
   git commit -m "Update inventory app"
   git push
   ```
2. **If deploying via CLI:** Run:
   ```bash
   vercel --prod
   ```
3. **If you only changed Environment Variables** in Vercel Dashboard: Go to **Deployments -> ... menu on latest deployment -> Redeploy** so the serverless functions pick up the new values.
4. **If you updated `schema.sql`:** Run the new SQL migration statements in Neon SQL Editor before redeploying.
