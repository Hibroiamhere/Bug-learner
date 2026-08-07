/*
 * AuroraDrive Lab database
 * ------------------------
 * This is a real SQLite-compatible engine running in memory through sql.js.
 * Safe application paths use parameterised statements. Selected training routes
 * deliberately call raw() so learners can observe realistic SQL injection.
 */

const path = require('path');
const initSqlJs = require('sql.js');

let SQL;
let db;

const WASM_DIRECTORY = path.dirname(require.resolve('sql.js/dist/sql-wasm.js'));

function ensureReady() {
  if (!db) throw new Error('Database has not been initialised.');
}

function rowsFromResultSets(resultSets) {
  return resultSets.flatMap(result => result.values.map(values =>
    Object.fromEntries(result.columns.map((column, index) => [column, values[index]]))
  ));
}

function query(sql, params = []) {
  ensureReady();
  const statement = db.prepare(sql);
  try {
    statement.bind(params);
    const rows = [];
    while (statement.step()) rows.push(statement.getAsObject());
    return rows;
  } finally {
    statement.free();
  }
}

function get(sql, params = []) {
  return query(sql, params)[0] || null;
}

function run(sql, params = []) {
  ensureReady();
  db.run(sql, params);
  return { changes: db.getRowsModified() };
}

// Intentionally unsafe: only use this method from routes clearly marked as labs.
function raw(sql) {
  ensureReady();
  return rowsFromResultSets(db.exec(sql));
}

function scalar(sql, params = []) {
  const row = get(sql, params);
  return row ? Object.values(row)[0] : null;
}

function createSchema() {
  db.run(`
    PRAGMA foreign_keys = OFF;

    CREATE TABLE accounts (
      id INTEGER PRIMARY KEY,
      email TEXT UNIQUE NOT NULL,
      password TEXT NOT NULL,
      display_name TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'owner',
      plan TEXT NOT NULL DEFAULT 'Core',
      api_key TEXT,
      ctf_flag TEXT
    );

    CREATE TABLE owner_profiles (
      account_id INTEGER PRIMARY KEY,
      phone TEXT,
      home_city TEXT,
      vehicle_vin TEXT,
      preferred_charger TEXT,
      marketing_opt_in INTEGER DEFAULT 0
    );

    CREATE TABLE vehicles (
      id INTEGER PRIMARY KEY,
      model TEXT NOT NULL,
      trim TEXT NOT NULL,
      msrp INTEGER NOT NULL,
      range_km INTEGER NOT NULL,
      acceleration TEXT NOT NULL,
      summary TEXT NOT NULL,
      available INTEGER DEFAULT 1
    );

    -- Legacy catalogue migration table. It is not linked from the normal UI.
    -- Its matching column shape makes the UNION training exercise realistic.
    CREATE TABLE catalog_migrations (
      id INTEGER PRIMARY KEY,
      model TEXT NOT NULL,
      trim TEXT NOT NULL,
      msrp INTEGER NOT NULL,
      range_km INTEGER NOT NULL,
      acceleration TEXT NOT NULL,
      summary TEXT NOT NULL
    );

    CREATE TABLE orders (
      id INTEGER PRIMARY KEY,
      account_id INTEGER NOT NULL,
      reservation_code TEXT NOT NULL,
      vehicle_model TEXT NOT NULL,
      state TEXT NOT NULL,
      delivery_window TEXT NOT NULL
    );

    CREATE TABLE invoices (
      id INTEGER PRIMARY KEY,
      account_id INTEGER NOT NULL,
      invoice_number TEXT NOT NULL,
      amount INTEGER NOT NULL,
      status TEXT NOT NULL,
      document_name TEXT NOT NULL,
      ctf_flag TEXT
    );

    CREATE TABLE support_tickets (
      id INTEGER PRIMARY KEY,
      account_id INTEGER NOT NULL,
      subject TEXT NOT NULL,
      message TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'open',
      created_at TEXT NOT NULL
    );

    CREATE TABLE charging_sites (
      id INTEGER PRIMARY KEY,
      city TEXT NOT NULL,
      country TEXT NOT NULL,
      stalls INTEGER NOT NULL,
      power_kw INTEGER NOT NULL,
      status TEXT NOT NULL
    );

    CREATE TABLE referral_wallets (
      account_id INTEGER PRIMARY KEY,
      balance INTEGER NOT NULL DEFAULT 100,
      successful_withdrawals INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE maintenance_notices (
      id INTEGER PRIMARY KEY,
      title TEXT NOT NULL,
      body TEXT NOT NULL,
      published_at TEXT NOT NULL
    );
  `);
}

function seedData() {
  const accounts = [
    [1, 'elena.rossi@auroradrive.test', 'alpine-2026', 'Elena Rossi', 'executive', 'Signature', 'ak_live_elena_4b9d0bf0', 'AURORA{auth_boundary_bypassed}'],
    [2, 'maya.chen@auroradrive.test', 'northstar-2026', 'Maya Chen', 'owner', 'Core', 'ak_live_maya_3e11ac83', null],
    [3, 'daniel.okafor@auroradrive.test', 'charge-forward', 'Daniel Okafor', 'owner', 'Performance', 'ak_live_daniel_92ab7c11', null],
    [4, 'ops@auroradrive.test', 'ops-only-2026', 'Operations Bot', 'admin', 'Internal', 'ak_ops_17f4e2aa', 'AURORA{admin_console_exposed}']
  ];
  accounts.forEach(row => run('INSERT INTO accounts VALUES (?, ?, ?, ?, ?, ?, ?, ?)', row));

  const profiles = [
    [1, '+41 44 555 0101', 'Zürich', 'AUR-X1-ELENA-0042', 'North Loop 08', 0],
    [2, '+1 415 555 0182', 'San Francisco', 'AUR-S2-MAYA-7821', 'Mission Bay 14', 1],
    [3, '+44 20 7946 0231', 'London', 'AUR-S1-DANIEL-1924', 'Canary Wharf 06', 0],
    [4, '+1 650 555 0199', 'Palo Alto', 'AUR-OPS-FLEET-001', 'HQ Lab', 0]
  ];
  profiles.forEach(row => run('INSERT INTO owner_profiles VALUES (?, ?, ?, ?, ?, ?)', row));

  const vehicles = [
    [1, 'Astra S', 'Long Range', 64900, 672, '0–100 km/h in 4.2s', 'Grand touring electric sedan with dual-motor confidence.', 1],
    [2, 'Astra S', 'Performance', 82900, 592, '0–100 km/h in 2.9s', 'Track-tuned flagship sedan with carbon composite aero.', 1],
    [3, 'Vega X', 'Adventure', 71900, 548, '0–100 km/h in 4.7s', 'Three-row electric SUV designed for long weekends.', 1],
    [4, 'Nova 3', 'Core', 42900, 512, '0–100 km/h in 5.8s', 'The compact electric car, engineered around everyday range.', 1]
  ];
  vehicles.forEach(row => run('INSERT INTO vehicles VALUES (?, ?, ?, ?, ?, ?, ?, ?)', row));

  [
    [81, 'Migration record', 'archive-2024', 0, 0, 'internal only', 'Catalogue migration verification: AURORA{catalog_union_extracted}']
  ].forEach(row => run('INSERT INTO catalog_migrations VALUES (?, ?, ?, ?, ?, ?, ?)', row));

  const orders = [
    [101, 2, 'RSV-9M7A-28', 'Astra S Long Range', 'Production scheduled', '18–24 September'],
    [102, 3, 'RSV-8K2D-71', 'Vega X Adventure', 'Delivery planning', '2–8 October'],
    [9001, 1, 'RSV-EXEC-01', 'Astra S Performance', 'Executive delivery', 'Private handover']
  ];
  orders.forEach(row => run('INSERT INTO orders VALUES (?, ?, ?, ?, ?, ?)', row));

  const invoices = [
    [501, 2, 'INV-US-2026-0842', 64900, 'Paid', 'maya-chen-final-invoice.pdf', null],
    [502, 3, 'INV-UK-2026-0191', 71900, 'Paid', 'daniel-okafor-final-invoice.pdf', null],
    [9001, 1, 'INV-EXEC-2026-0001', 82900, 'Paid', 'executive-delivery-invoice.pdf', 'AURORA{object_level_auth_missing}']
  ];
  invoices.forEach(row => run('INSERT INTO invoices VALUES (?, ?, ?, ?, ?, ?, ?)', row));

  const tickets = [
    [1, 2, 'Charge history export', 'My home charger totals look delayed by one day. Can you confirm the next sync?', 'open', '2026-08-03T08:15:00.000Z'],
    [2, 3, 'Mobile key pairing', 'Pairing works on Wi-Fi but not via mobile data.', 'resolved', '2026-08-04T11:40:00.000Z']
  ];
  tickets.forEach(row => run('INSERT INTO support_tickets VALUES (?, ?, ?, ?, ?, ?)', row));

  const sites = [
    [1, 'San Francisco', 'United States', 20, 350, 'Available'],
    [2, 'Delhi', 'India', 16, 250, 'Available'],
    [3, 'London', 'United Kingdom', 18, 350, 'Limited'],
    [4, 'Bengaluru', 'India', 12, 250, 'Available'],
    [5, 'Zürich', 'Switzerland', 14, 350, 'Available']
  ];
  sites.forEach(row => run('INSERT INTO charging_sites VALUES (?, ?, ?, ?, ?, ?)', row));

  [[1, 100, 0], [2, 100, 0], [3, 100, 0], [4, 100, 0]].forEach(row => run('INSERT INTO referral_wallets VALUES (?, ?, ?)', row));

  const notices = [
    [1, 'AuroraDrive opens Delhi corridor', 'A new 250 kW charging corridor now connects Delhi, Jaipur, and Chandigarh.', '2026-08-02'],
    [2, 'Astra S receives over-the-air range update', 'Software 8.4 improves highway efficiency for eligible Long Range vehicles.', '2026-07-21'],
    [3, 'Owner workshop: battery care', 'Join a live session with the energy systems team.', '2026-07-10']
  ];
  notices.forEach(row => run('INSERT INTO maintenance_notices VALUES (?, ?, ?, ?)', row));
}

async function initializeDatabase() {
  if (db) return;
  SQL = await initSqlJs({ locateFile: file => path.join(WASM_DIRECTORY, file) });
  db = new SQL.Database();
  createSchema();
  seedData();
}

function reset() {
  ensureReady();
  db.close();
  db = new SQL.Database();
  createSchema();
  seedData();
}

module.exports = {
  initializeDatabase,
  query,
  get,
  run,
  raw,
  scalar,
  reset
};
