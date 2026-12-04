require('dotenv').config();
const fs = require('fs');
const path = require('path');
const { pool, initializeDatabase } = require('../server/db');

const backupPath = process.argv[2]
  ? path.resolve(process.argv[2])
  : path.join(__dirname, '..', 'migration', 'stockroom_backup.json');

function requiredArray(data, key) {
  if (!Array.isArray(data[key])) throw new Error(`Backup field "${key}" must be an array.`);
  return data[key];
}
function safeDate(value, label) {
  const d = new Date(value);
  if (!value || Number.isNaN(d.getTime())) throw new Error(`Invalid or missing date for ${label}.`);
  return d;
}
function dayFromLegacyLabel(label, anchorDate) {
  const match = String(label || '').match(/^(Today|Yesterday)(?:,\s*(\d{1,2}):(\d{2}))?$/i);
  if (!match) return null;
  const d = new Date(anchorDate);
  if (match[1].toLowerCase() === 'yesterday') d.setUTCDate(d.getUTCDate() - 1);
  if (match[2]) {
    d.setUTCHours(Number(match[2]), Number(match[3]), 0, 0);
  }
  return d;
}
async function main() {
  if (!fs.existsSync(backupPath)) throw new Error(`Backup file not found: ${backupPath}`);
  const data = JSON.parse(fs.readFileSync(backupPath, 'utf8'));
  const materials = requiredArray(data, 'stockroom_materials');
  const suppliers = requiredArray(data, 'stockroom_suppliers');
  const orders = requiredArray(data, 'stockroom_purchase_orders');
  const transactions = requiredArray(data, 'stockroom_transactions');
  const activities = requiredArray(data, 'stockroom_activities');

  await initializeDatabase();
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const counts = await client.query(`
      SELECT
        (SELECT COUNT(*) FROM materials) AS materials,
        (SELECT COUNT(*) FROM suppliers) AS suppliers,
        (SELECT COUNT(*) FROM purchase_orders) AS purchase_orders,
        (SELECT COUNT(*) FROM stock_transactions) AS transactions,
        (SELECT COUNT(*) FROM activities) AS activities
    `);
    const existing = Object.entries(counts.rows[0]).filter(([, count]) => Number(count) > 0);
    if (existing.length) {
      throw new Error(
        `Import stopped safely because PostgreSQL already contains inventory data (${existing.map(([k,v]) => `${k}: ${v}`).join(', ')}). No rows were imported. Do not clear the database; review/merge existing records first.`
      );
    }

    for (const s of suppliers) {
      await client.query(
        `INSERT INTO suppliers(id,name,contact,phone,email,address,notes)
         VALUES($1,$2,$3,$4,$5,$6,$7)`,
        [s.id, s.name, s.contact || '', s.phone || '', s.email || null, s.address || '', s.notes || '']
      );
    }

    for (const m of materials) {
      await client.query(
        `INSERT INTO materials(id,name,sku,category,unit,quantity,reorder_level,location,icon)
         VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
        [m.id, m.name, m.sku, m.category, m.unit, m.quantity, m.min, m.location || '', m.icon || 'package']
      );
      for (const supplierId of (m.supplierIds || [])) {
        await client.query(
          'INSERT INTO material_suppliers(material_id,supplier_id) VALUES($1,$2)',
          [m.id, supplierId]
        );
      }
    }

    for (const p of orders) {
      const createdAt = p.createdAt ? safeDate(p.createdAt, `purchase order ${p.orderNumber}`) : new Date();
      const receivedAt = p.receivedAt ? safeDate(p.receivedAt, `purchase order ${p.orderNumber} receivedAt`) : null;
      const items = (p.items || []).map(item => ({
        materialId: Number(item.materialId),
        materialName: String(item.materialName || ''),
        sku: String(item.sku || ''),
        unit: String(item.unit || ''),
        quantity: Number(item.quantity),
        unitPrice: Number(item.unitPrice || 0),
        lineTotal: Number(item.lineTotal ?? (Number(item.quantity) * Number(item.unitPrice || 0)))
      }));
      await client.query(
        `INSERT INTO purchase_orders
         (id,order_number,supplier_id,supplier_name_snapshot,order_date,expected_date,items,total,status,notes,created_at,updated_at,received_at)
         VALUES($1,$2,$3,$4,$5,$6,$7::jsonb,$8,$9,$10,$11,$11,$12)`,
        [p.id, p.orderNumber, p.supplierId || null, p.supplierName || '', p.date, p.expectedDate || null,
         JSON.stringify(items), Number(p.total || 0), p.status, p.notes || '', createdAt, receivedAt]
      );
    }

    for (const t of transactions) {
      await client.query(
        `INSERT INTO stock_transactions
         (id,material_id,material_name_snapshot,sku_snapshot,unit_snapshot,type,quantity,previous_quantity,new_quantity,reference,source,created_at)
         VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,
        [t.id, t.materialId || null, t.materialName, t.sku, t.unit, t.type, t.quantity,
         t.before, t.after, t.reference || '', t.source || 'Manual', safeDate(t.date, `transaction ${t.id}`)]
      );
    }

    // The old activity feed had four entries with display labels ("Today"/"Yesterday")
    // instead of timestamps. Anchor those labels to the date of the timestamped backup
    // records, preserving the displayed clock time where one was provided.
    const timestampDates = [
      ...orders.map(p => p.createdAt).filter(Boolean),
      ...transactions.map(t => t.date).filter(Boolean),
      ...activities.map(a => a.createdAt).filter(Boolean)
    ].map(v => safeDate(v, 'backup timestamp'));
    const anchor = timestampDates.length
      ? new Date(Math.max(...timestampDates.map(d => d.getTime())))
      : new Date();
    for (const a of activities) {
      let createdAt;
      if (a.createdAt) createdAt = safeDate(a.createdAt, 'activity createdAt');
      else if (a.time) createdAt = dayFromLegacyLabel(a.time, anchor) || anchor;
      else createdAt = anchor;
      const detail = a.time ? `${a.detail || ''}${a.detail ? ' · ' : ''}Legacy display time: ${a.time}` : (a.detail || '');
      await client.query(
        `INSERT INTO activities(type,title,detail,created_at) VALUES($1,$2,$3,$4)`,
        [String(a.type || 'activity').slice(0,20), String(a.title || 'Imported activity').slice(0,160),
         detail.slice(0,300), createdAt]
      );
    }

    await client.query(`SELECT setval(pg_get_serial_sequence('suppliers','id'), COALESCE((SELECT MAX(id) FROM suppliers),1), true)`);
    await client.query(`SELECT setval(pg_get_serial_sequence('materials','id'), COALESCE((SELECT MAX(id) FROM materials),1), true)`);
    await client.query(`SELECT setval(pg_get_serial_sequence('purchase_orders','id'), COALESCE((SELECT MAX(id) FROM purchase_orders),1), true)`);
    await client.query(`SELECT setval(pg_get_serial_sequence('stock_transactions','id'), COALESCE((SELECT MAX(id) FROM stock_transactions),1), true)`);
    await client.query(`SELECT setval(pg_get_serial_sequence('activities','id'), COALESCE((SELECT MAX(id) FROM activities),1), true)`);
    const maxOrder = orders.reduce((max, p) => {
      const n = Number(String(p.orderNumber || '').match(/(\d+)$/)?.[1] || 0);
      return Math.max(max, n);
    }, 0);
    await client.query(`SELECT setval('purchase_order_number_seq', $1, true)`, [Math.max(maxOrder, 1)]);

    await client.query('COMMIT');
    console.log('Migration completed successfully.');
    console.log(`Imported: ${suppliers.length} suppliers, ${materials.length} materials, ${orders.length} purchase orders, ${transactions.length} transactions, and ${activities.length} activity records.`);
    console.log('Material quantities were imported as current balances. Historical transactions were imported without applying them again.');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
    await pool.end();
  }
}
main().catch(error => {
  console.error(`Migration failed: ${error.message}`);
  process.exitCode = 1;
});
