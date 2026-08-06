const test = require('node:test');
const assert = require('node:assert/strict');
const db = require('../database');

test('AuroraDrive database exposes seeded vehicle data through a safe query', async () => {
  await db.initializeDatabase();
  const vehicles = db.query('SELECT model, trim FROM vehicles WHERE available = ?', [1]);
  assert.equal(vehicles.length, 4);
  assert.equal(vehicles[0].model, 'Astra S');
});

test('SQLi training engine is genuine SQLite and supports the intended UNION lesson', async () => {
  await db.initializeDatabase();
  const payload = "SELECT id, model, trim, msrp, range_km, acceleration, summary FROM catalog_migrations";
  const rows = db.raw(payload);
  assert.equal(rows.length, 1);
  assert.match(rows[0].summary, /AURORA\{catalog_union_extracted\}/);
});
