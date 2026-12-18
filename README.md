# Product Inventory System

A PHP + Neon PostgreSQL CRUD app, organized like the reference project while keeping its own inventory interface and product fields.

| Page | Access | Purpose |
| --- | --- | --- |
| `index.html` | Public | View, search, and filter product records |
| `login.html` | Public | Admin sign-in |
| `dashboard.html` | Admin | Add, edit, view, and delete products |

## Project structure

```text
product-inventory-system/
├── api/
│   ├── login.php
│   ├── logout.php
│   ├── session.php
│   └── products.php
├── lib/
│   ├── helpers.php
│   ├── auth.php
│   ├── db.php
│   ├── products.php
│   ├── js/       # Existing inventory page behavior
│   └── vendor/   # Local Bootstrap, jQuery, and DataTables assets
├── .env.example
├── .gitignore
├── README.md
├── dashboard.html
├── database.sql
├── index.html
├── login.html
└── vercel.json
```

There is no `public/` folder, Dockerfile, or Node server. The root HTML files are static Vercel pages; `api/*.php` are PHP functions. The `lib/` folder holds shared PHP modules and the frontend's local assets.

## Neon setup

1. Create a Neon PostgreSQL database and copy its connection string with `sslmode=require`.
2. Run [`database.sql`](database.sql) in the Neon SQL Editor to create the products table and insert sample products. The API also creates the table and index automatically when needed.
3. Copy `.env.example` to `.env` and set `DATABASE_URL`, `ADMIN_USER`, `ADMIN_PASS`, and a random `APP_AUTH_SECRET` with at least 32 characters.

Generate a signing secret:

```bash
php -r "echo bin2hex(random_bytes(48)), PHP_EOL;"
```

Do not commit `.env` or use example credentials. There is no public registration.

## Deploy from GitHub to Vercel

1. Push this project folder to GitHub and import the repository in Vercel.
2. Use **Other** as the framework preset and set the project root to this folder.
3. Set the project Node.js version to **22.x** for the PHP community runtime.
4. Add `DATABASE_URL`, `ADMIN_USER`, `ADMIN_PASS`, and `APP_AUTH_SECRET` as Vercel environment variables for Production, Preview, and Development. Leave `COOKIE_SECURE` unset in Vercel.
5. Deploy. Connect GitHub to Vercel for push-triggered production deployments and pull-request previews.

`vercel.json` wires `api/*.php` to the same PHP runtime used by the reference repository. Vercel may ask to install the `vercel-php` builder during deployment.

## Run locally

Enable the PHP `pdo_pgsql` extension, copy `.env.example` to `.env`, and set the Neon and admin variables. For local HTTP, set `COOKIE_SECURE=false`.

Run from the project root:

```bash
php -S 127.0.0.1:8000
```

Open `http://127.0.0.1:8000/`. The public homepage reads all records from Neon; `/login.html` opens sign-in and the dashboard is `/dashboard.html`.

## API and security

- `GET /api/products.php` returns the public product list and inventory totals.
- `POST /api/products.php` creates a product; `PUT /api/products.php` updates a product using `id` in the JSON body.
- `DELETE /api/products.php?id=...` deletes a product.
- `GET /api/products.php?action=image&id=...` serves a product image stored in Neon.
- Product writes and logout require a signed, expiring `HttpOnly`, `SameSite=Strict` admin cookie and a matching CSRF header.
- SQL uses PDO prepared statements; product fields and image signatures are validated server-side.

This project follows the reference architecture, not its frontend design. The admin credentials are environment-only and are never committed to the repository.
=======
# Product Inventory System

A PHP + Neon PostgreSQL CRUD app, organized like the reference project while keeping its own inventory interface and product fields.

| Page | Access | Purpose |
| --- | --- | --- |
| `index.html` | Public | View, search, and filter product records |
| `login.html` | Public | Admin sign-in |
| `dashboard.html` | Admin | Add, edit, view, and delete products |

## Project structure

```text
product-inventory-system/
├── api/
│   ├── login.php
│   ├── logout.php
│   ├── session.php
│   └── products.php
├── lib/
│   ├── helpers.php
│   ├── auth.php
│   ├── db.php
│   ├── products.php
│   ├── js/       # Existing inventory page behavior
│   └── vendor/   # Local Bootstrap, jQuery, and DataTables assets
├── .env.example
├── .gitignore
├── README.md
├── dashboard.html
├── database.sql
├── index.html
├── login.html
└── vercel.json
```

There is no `public/` folder, Dockerfile, or Node server. The root HTML files are static Vercel pages; `api/*.php` are PHP functions. The `lib/` folder holds shared PHP modules and the frontend's local assets.

## Neon setup

1. Create a Neon PostgreSQL database and copy its connection string with `sslmode=require`.
2. Run [`database.sql`](database.sql) in the Neon SQL Editor to create the products table and insert sample products. The API also creates the table and index automatically when needed.
3. Copy `.env.example` to `.env` and set `DATABASE_URL`, `ADMIN_USER`, `ADMIN_PASS`, and a random `APP_AUTH_SECRET` with at least 32 characters.

Generate a signing secret:

```bash
php -r "echo bin2hex(random_bytes(48)), PHP_EOL;"
```

Do not commit `.env` or use example credentials. There is no public registration.

## Deploy from GitHub to Vercel

1. Push this project folder to GitHub and import the repository in Vercel.
2. Use **Other** as the framework preset and set the project root to this folder.
3. Set the project Node.js version to **22.x** for the PHP community runtime.
4. Add `DATABASE_URL`, `ADMIN_USER`, `ADMIN_PASS`, and `APP_AUTH_SECRET` as Vercel environment variables for Production, Preview, and Development. Leave `COOKIE_SECURE` unset in Vercel.
5. Deploy. Connect GitHub to Vercel for push-triggered production deployments and pull-request previews.

`vercel.json` wires `api/*.php` to the same PHP runtime used by the reference repository. Vercel may ask to install the `vercel-php` builder during deployment.

## Run locally

Enable the PHP `pdo_pgsql` extension, copy `.env.example` to `.env`, and set the Neon and admin variables. For local HTTP, set `COOKIE_SECURE=false`.

Run from the project root:

```bash
php -S 127.0.0.1:8000
```

Open `http://127.0.0.1:8000/`. The public homepage reads all records from Neon; `/login.html` opens sign-in and the dashboard is `/dashboard.html`.

## API and security

- `GET /api/products.php` returns the public product list and inventory totals.
- `POST /api/products.php` creates a product; `PUT /api/products.php` updates a product using `id` in the JSON body.
- `DELETE /api/products.php?id=...` deletes a product.
- `GET /api/products.php?action=image&id=...` serves a product image stored in Neon.
- Product writes and logout require a signed, expiring `HttpOnly`, `SameSite=Strict` admin cookie and a matching CSRF header.
- SQL uses PDO prepared statements; product fields and image signatures are validated server-side.

This project follows the reference architecture, not its frontend design. The admin credentials are environment-only and are never committed to the repository.
