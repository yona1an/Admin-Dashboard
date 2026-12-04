const { Pool } = require('pg');

if (!process.env.DATABASE_URL) {
  throw new Error('DATABASE_URL is required. Configure your PostgreSQL connection in .env.');
}

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.PGSSL === 'true' ? { rejectUnauthorized: process.env.PGSSL_REJECT_UNAUTHORIZED !== 'false' } : undefined,
  max: Number(process.env.PGPOOL_MAX || 10),
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 10000
});

async function initializeDatabase() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS users (
      id BIGSERIAL PRIMARY KEY,
      name VARCHAR(80) NOT NULL,
      email VARCHAR(254) NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      role VARCHAR(32) NOT NULL CHECK (role IN ('administrator','warehouse_manager','warehouse_staff','viewer')),
      active BOOLEAN NOT NULL DEFAULT TRUE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE INDEX IF NOT EXISTS idx_users_email ON users (LOWER(email));
    CREATE TABLE IF NOT EXISTS sessions (
      sid VARCHAR(255) PRIMARY KEY,
      sess JSON NOT NULL,
      expire TIMESTAMPTZ NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_sessions_expire ON sessions (expire);
    CREATE TABLE IF NOT EXISTS suppliers (
      id BIGSERIAL PRIMARY KEY, name VARCHAR(100) NOT NULL UNIQUE, contact VARCHAR(80) NOT NULL,
      phone VARCHAR(30) NOT NULL, email VARCHAR(120), address VARCHAR(120) NOT NULL, notes VARCHAR(500) NOT NULL DEFAULT '',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE UNIQUE INDEX IF NOT EXISTS idx_suppliers_email_unique ON suppliers(LOWER(email)) WHERE email IS NOT NULL AND email <> '';
    CREATE TABLE IF NOT EXISTS materials (
      id BIGSERIAL PRIMARY KEY, name VARCHAR(80) NOT NULL, sku VARCHAR(30) NOT NULL UNIQUE,
      category VARCHAR(40) NOT NULL, unit VARCHAR(20) NOT NULL, quantity BIGINT NOT NULL CHECK(quantity >= 0),
      reorder_level BIGINT NOT NULL CHECK(reorder_level >= 0), location VARCHAR(60) NOT NULL DEFAULT '', icon VARCHAR(40) NOT NULL DEFAULT 'package',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS material_suppliers (
      material_id BIGINT NOT NULL REFERENCES materials(id) ON DELETE CASCADE,
      supplier_id BIGINT NOT NULL REFERENCES suppliers(id) ON DELETE CASCADE,
      PRIMARY KEY(material_id,supplier_id)
    );
    -- Earlier builds accidentally created this name as a table. Remove that
    -- obsolete table only when it is empty; never discard unexpected data.
    DO $$
    DECLARE
      has_legacy_table BOOLEAN;
      has_rows BOOLEAN;
    BEGIN
      SELECT EXISTS (
        SELECT 1 FROM pg_class c
        JOIN pg_namespace n ON n.oid = c.relnamespace
        WHERE n.nspname = current_schema()
          AND c.relname = 'purchase_order_number_seq'
          AND c.relkind IN ('r', 'p')
      ) INTO has_legacy_table;

      IF has_legacy_table THEN
        EXECUTE 'SELECT EXISTS (SELECT 1 FROM ' || quote_ident(current_schema()) || '.purchase_order_number_seq)'
          INTO has_rows;
        IF has_rows THEN
          RAISE EXCEPTION 'Found a non-empty legacy purchase_order_number_seq table. No data was changed; inspect it before continuing.';
        END IF;
        EXECUTE 'DROP TABLE ' || quote_ident(current_schema()) || '.purchase_order_number_seq';
      END IF;
    END $$;
    CREATE SEQUENCE IF NOT EXISTS purchase_order_number_seq START 1;
    CREATE TABLE IF NOT EXISTS purchase_orders (
      id BIGSERIAL PRIMARY KEY, order_number VARCHAR(20) NOT NULL UNIQUE, supplier_id BIGINT REFERENCES suppliers(id) ON DELETE SET NULL,
      supplier_name_snapshot VARCHAR(100) NOT NULL, order_date DATE NOT NULL, expected_date DATE,
      items JSONB NOT NULL, total NUMERIC(14,2) NOT NULL CHECK(total >= 0),
      status VARCHAR(20) NOT NULL CHECK(status IN ('Pending','Approved','Received','Cancelled')),
      notes VARCHAR(500) NOT NULL DEFAULT '', created_by BIGINT REFERENCES users(id) ON DELETE SET NULL,
      received_at TIMESTAMPTZ, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE INDEX IF NOT EXISTS idx_purchase_orders_created ON purchase_orders(created_at DESC);
    CREATE TABLE IF NOT EXISTS stock_transactions (
      id BIGSERIAL PRIMARY KEY, material_id BIGINT REFERENCES materials(id) ON DELETE SET NULL,
      material_name_snapshot VARCHAR(80) NOT NULL, sku_snapshot VARCHAR(30) NOT NULL, unit_snapshot VARCHAR(20) NOT NULL,
      type VARCHAR(10) NOT NULL CHECK(type IN ('received','issued')), quantity BIGINT NOT NULL CHECK(quantity > 0),
      previous_quantity BIGINT NOT NULL CHECK(previous_quantity >= 0), new_quantity BIGINT NOT NULL CHECK(new_quantity >= 0),
      reference VARCHAR(200) NOT NULL DEFAULT '', source VARCHAR(40) NOT NULL DEFAULT 'Manual',
      created_by BIGINT REFERENCES users(id) ON DELETE SET NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE INDEX IF NOT EXISTS idx_stock_transactions_created ON stock_transactions(created_at DESC);
    CREATE TABLE IF NOT EXISTS activities (
      id BIGSERIAL PRIMARY KEY, type VARCHAR(20) NOT NULL, title VARCHAR(160) NOT NULL, detail VARCHAR(300) NOT NULL DEFAULT '',
      created_by BIGINT REFERENCES users(id) ON DELETE SET NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE INDEX IF NOT EXISTS idx_activities_created ON activities(created_at DESC);
  `);
}

module.exports = { pool, initializeDatabase };
