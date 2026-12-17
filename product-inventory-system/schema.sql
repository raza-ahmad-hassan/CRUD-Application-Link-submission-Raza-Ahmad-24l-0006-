-- ============================================================================
-- Product Inventory System — PostgreSQL (Neon) Schema & Sample Data
-- Developed by Raza Ahmad (24L-0006), BS Computer Science, FAST-NUCES Lahore
-- ============================================================================
-- NOTE FOR SQL EDITORS:
--   In Neon Console SQL Editor, you may run this entire file at once, OR
--   highlight and run each numbered statement one at a time if your SQL client
--   only accepts one command per execution.
-- ============================================================================

-- [1] Create admin users table (passwords stored ONLY as bcrypt hashes)
CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  username VARCHAR(80) UNIQUE NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  full_name VARCHAR(120) NOT NULL,
  role VARCHAR(30) NOT NULL DEFAULT 'admin',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- [2] Create products table (10 domain fields + image_mime + image_data)
CREATE TABLE IF NOT EXISTS products (
  id SERIAL PRIMARY KEY,
  sku VARCHAR(40) UNIQUE NOT NULL,
  name VARCHAR(150) NOT NULL,
  category VARCHAR(80) NOT NULL,
  brand VARCHAR(100) NOT NULL,
  unit_price NUMERIC(10, 2) NOT NULL CHECK (unit_price >= 0),
  quantity INTEGER NOT NULL CHECK (quantity >= 0),
  reorder_level INTEGER NOT NULL CHECK (reorder_level >= 0),
  supplier VARCHAR(120) NOT NULL,
  warehouse_location VARCHAR(80) NOT NULL,
  status VARCHAR(30) NOT NULL CHECK (status IN ('In Stock', 'Low Stock', 'Out of Stock', 'Discontinued')),
  image_mime VARCHAR(30) NOT NULL CHECK (image_mime IN ('image/jpeg', 'image/png', 'image/webp')),
  image_data BYTEA NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- [3] Create index on status for fast filtering
CREATE INDEX IF NOT EXISTS idx_products_status ON products (status);

-- [4] Insert 8 sample products with real 64x64 PNG placeholder images
INSERT INTO products (sku, name, category, brand, unit_price, quantity, reorder_level, supplier, warehouse_location, status, image_mime, image_data)
VALUES ('SKU-1001', 'ProBook 14 Laptop', 'Electronics', 'HP', 899.99, 18, 5, 'TechSource Distributors', 'Aisle A-01', 'In Stock', 'image/png', decode('iVBORw0KGgoAAAANSUhEUgAAAEAAAABACAIAAAAlC+aJAAAAbElEQVR4nO3PwQmAMAAEwTRjZZZtB9qD+PYfWCMD+z5uxnHeSzfyBwD1g5mAbb+WCKAOoA6gDqAOoA6gDuA9MSsAAAAAAAAAAAAAAAAAAAAAAAAAgK8D2gDqAOoA6gDqAOoA6v4LWDGAuuUBD7N/IuF6XF2pAAAAAElFTkSuQmCC', 'base64'))
ON CONFLICT (sku) DO NOTHING;
INSERT INTO products (sku, name, category, brand, unit_price, quantity, reorder_level, supplier, warehouse_location, status, image_mime, image_data)
VALUES ('SKU-1002', 'MX Master 3S Wireless Mouse', 'Peripherals', 'Logitech', 99.50, 42, 10, 'Peripha Supply Co.', 'Aisle B-04', 'In Stock', 'image/png', decode('iVBORw0KGgoAAAANSUhEUgAAAEAAAABACAIAAAAlC+aJAAAAbklEQVR4nO3PMQ2AQAAEwZeAZWQhAxGYoKKm/2R5MsnWl5tx3tfSjfwBQP1gJmA79iUCqAOoA6gDqAOoA6gDeE/MCgAAAAAAAAAAAAAAAAAAAAAAAADg64A2gDqAOoA6gDqAOoC6/wJWDKBuecADF0AooxlARnIAAAAASUVORK5CYII=', 'base64'))
ON CONFLICT (sku) DO NOTHING;
INSERT INTO products (sku, name, category, brand, unit_price, quantity, reorder_level, supplier, warehouse_location, status, image_mime, image_data)
VALUES ('SKU-1003', 'Keychron K2 Mechanical Keyboard', 'Peripherals', 'Keychron', 89.00, 6, 8, 'Peripha Supply Co.', 'Aisle B-05', 'Low Stock', 'image/png', decode('iVBORw0KGgoAAAANSUhEUgAAAEAAAABACAIAAAAlC+aJAAAAbElEQVR4nO3PsQmAQAAEwc/tP7UdCxJTMTZ/WF8GNj5uxn0eSzfyBwD1g5mAa9+WCKAOoA6gDqAOoA6gDuA9MSsAAAAAAAAAAAAAAAAAAAAAAAAAgK8D2gDqAOoA6gDqAOoA6v4LWDGAuuUBD2NQYxBKjMpKAAAAAElFTkSuQmCC', 'base64'))
ON CONFLICT (sku) DO NOTHING;
INSERT INTO products (sku, name, category, brand, unit_price, quantity, reorder_level, supplier, warehouse_location, status, image_mime, image_data)
VALUES ('SKU-1004', '24-Port Gigabit Managed Switch', 'Networking', 'TP-Link', 219.00, 0, 4, 'NetCore Systems', 'Rack C-02', 'Out of Stock', 'image/png', decode('iVBORw0KGgoAAAANSUhEUgAAAEAAAABACAIAAAAlC+aJAAAAa0lEQVR4nO3PwQmAMAAEwRSX/otIA3Ygvv0H1sjAvo+bca91dCN/AFA/2Am45jwigDqAOoA6gDqAOoA6gPfErgAAAAAAAAAAAAAAAAAAAAAAAAAAvg5oA6gDqAOoA6gDqAOo+y/gxADqjgc8CB1A0V0DgZYAAAAASUVORK5CYII=', 'base64'))
ON CONFLICT (sku) DO NOTHING;
INSERT INTO products (sku, name, category, brand, unit_price, quantity, reorder_level, supplier, warehouse_location, status, image_mime, image_data)
VALUES ('SKU-1005', '990 Pro 2TB NVMe SSD', 'Storage', 'Samsung', 169.99, 25, 6, 'Silicon Vault Ltd.', 'Vault D-11', 'In Stock', 'image/png', decode('iVBORw0KGgoAAAANSUhEUgAAAEAAAABACAIAAAAlC+aJAAAAbElEQVR4nO3PsQmAQAAEwS/UjqzUwNRQjM0f1peBjY+bcR730o38AUD9YCZg364lAqgDqAOoA6gDqAOoA3hPzAoAAAAAAAAAAAAAAAAAAAAAAAAA4OuANoA6gDqAOoA6gDqAuv8CVgygbnnAAy0kZM3gdKD+AAAAAElFTkSuQmCC', 'base64'))
ON CONFLICT (sku) DO NOTHING;
INSERT INTO products (sku, name, category, brand, unit_price, quantity, reorder_level, supplier, warehouse_location, status, image_mime, image_data)
VALUES ('SKU-1006', 'ErgoMesh Executive Office Chair', 'Furniture', 'Herman Miller', 549.00, 4, 5, 'Workspace Direct', 'Zone F-03', 'Low Stock', 'image/png', decode('iVBORw0KGgoAAAANSUhEUgAAAEAAAABACAIAAAAlC+aJAAAAbklEQVR4nO3PoQ2AQAAEwS+C/iU1UATNoDFo/CfLk0lWX27GeV9LN/IHAPWDmYDt2JcIoA6gDqAOoA6gDqAO4D0xKwAAAAAAAAAAAAAAAAAAAAAAAACArwPaAOoA6gDqAOoA6gDq/gtYMYC65QEPiMvOsiKdqlAAAAAASUVORK5CYII=', 'base64'))
ON CONFLICT (sku) DO NOTHING;
INSERT INTO products (sku, name, category, brand, unit_price, quantity, reorder_level, supplier, warehouse_location, status, image_mime, image_data)
VALUES ('SKU-1007', 'Thermal Barcode Label Roll (1000pk)', 'Office Supplies', 'Brother', 24.50, 75, 15, 'Stationery Hub', 'Shelf E-08', 'In Stock', 'image/png', decode('iVBORw0KGgoAAAANSUhEUgAAAEAAAABACAIAAAAlC+aJAAAAbklEQVR4nO3PsQmAQAAEwa/A/huwL1NTCxBj84f1ZWDj42Yc1710I38AUD+YCdj2c4kA6gDqAOoA6gDqAOoA3hOzAgAAAAAAAAAAAAAAAAAAAAAAAAD4OqANoA6gDqAOoA6gDqDuv4AVA6hbHvAAzmX0MALSp3QAAAAASUVORK5CYII=', 'base64'))
ON CONFLICT (sku) DO NOTHING;
INSERT INTO products (sku, name, category, brand, unit_price, quantity, reorder_level, supplier, warehouse_location, status, image_mime, image_data)
VALUES ('SKU-1008', 'Legacy VGA 19-inch Monitor', 'Electronics', 'Dell', 110.00, 2, 0, 'TechSource Distributors', 'Aisle A-09', 'Discontinued', 'image/png', decode('iVBORw0KGgoAAAANSUhEUgAAAEAAAABACAIAAAAlC+aJAAAAbUlEQVR4nO3PsQmAQAAEwS/WEuzCLo0MLcHY/GF9Gdj4uBnndS/dyB8A1A9mArb9WCKAOoA6gDqAOoA6gDqA98SsAAAAAAAAAAAAAAAAAAAAAAAAAAC+DmgDqAOoA6gDqAOoA6j7L2DFAOqWBzxHO1KCVN8sMQAAAABJRU5ErkJggg==', 'base64'))
ON CONFLICT (sku) DO NOTHING;
