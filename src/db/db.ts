import { openDatabaseSync } from 'expo-sqlite';

const DB_NAME = 'milk_distributor.db';

export const db = openDatabaseSync(DB_NAME);

const DEFAULT_TENANT_ID = 1;
const DEFAULT_TENANT_NAME = 'Default Business';

type TableInfo = { name: string; pk: number };

const VALID_TABLE_NAMES = new Set([
  'Tenant', 'AppMeta', 'Shop', 'ProductVariant', 'OrderTable', 'OrderItem',
  'Supplier', 'SupplierPurchase', 'SupplierCrateEntry', 'ShopVariantPrice',
  'SupplierVariantPrice', 'PurchaseItem', 'Inventory', 'InventoryDiscard',
  'TransactionTable', 'Invoice', 'Settings',
]);

function assertValidTableName(tableName: string): void {
  if (!VALID_TABLE_NAMES.has(tableName)) {
    throw new Error(`Unknown table name: ${tableName}`);
  }
}

function ensureColumn(tableName: string, columnName: string, sql: string) {
  assertValidTableName(tableName);
  const columns = db.getAllSync<{ name: string }>(`PRAGMA table_info("${tableName}");`);
  const hasColumn = columns.some((column) => column.name === columnName);
  if (!hasColumn) {
    db.execSync(sql);
  }
}

function hasTable(tableName: string): boolean {
  const row = db.getFirstSync<{ name: string }>(
    `SELECT name FROM sqlite_master WHERE type = 'table' AND name = ?;`,
    [tableName]
  );
  return Boolean(row?.name);
}

function tableInfo(tableName: string): TableInfo[] {
  assertValidTableName(tableName);
  return db.getAllSync<TableInfo>(`PRAGMA table_info("${tableName}");`);
}

function hasUniqueIndex(tableName: string, expectedColumns: string[]): boolean {
  assertValidTableName(tableName);
  const indexes = db.getAllSync<{ name: string; unique: number }>(
    `PRAGMA index_list("${tableName}");`
  );

  return indexes.some((index) => {
    if (index.unique !== 1) {
      return false;
    }

    const cols = db.getAllSync<{ name: string; seqno: number }>(
      `PRAGMA index_info(${index.name});`
    );
    const sorted = [...cols].sort((a, b) => a.seqno - b.seqno);
    if (sorted.length !== expectedColumns.length) {
      return false;
    }

    return expectedColumns.every((col, idx) => sorted[idx]?.name === col);
  });
}

function ensureTenantColumn(tableName: string) {
  assertValidTableName(tableName);
  ensureColumn(
    tableName,
    'tenantId',
    `ALTER TABLE "${tableName}" ADD COLUMN tenantId INTEGER NOT NULL DEFAULT ${DEFAULT_TENANT_ID};`
  );
  db.runSync(
    `UPDATE "${tableName}" SET tenantId = ${DEFAULT_TENANT_ID} WHERE tenantId IS NULL;`
  );
}

function rebuildSettingsTableIfNeeded() {
  if (!hasTable('Settings')) {
    return;
  }

  const columns = tableInfo('Settings');
  const hasTenantId = columns.some((column) => column.name === 'tenantId');
  const hasCompositePk = columns.some(
    (column) => column.name === 'tenantId' && column.pk === 1
  );
  const hasKeyPk = columns.some(
    (column) => column.name === 'key' && column.pk === 2
  );

  if (hasTenantId && hasCompositePk && hasKeyPk) {
    return;
  }

  db.execSync('PRAGMA foreign_keys = OFF;');
  db.execSync('BEGIN;');
  try {
    db.execSync('DROP TABLE IF EXISTS Settings_new;');
    db.execSync(`
      CREATE TABLE Settings_new (
        tenantId INTEGER NOT NULL,
        key TEXT NOT NULL,
        value TEXT NOT NULL DEFAULT '',
        PRIMARY KEY (tenantId, key),
        FOREIGN KEY (tenantId) REFERENCES Tenant(id) ON DELETE CASCADE
      );
    `);

    if (hasTenantId) {
      db.execSync(`
        INSERT INTO Settings_new (tenantId, key, value)
        SELECT COALESCE(tenantId, ${DEFAULT_TENANT_ID}), key, value
        FROM Settings;
      `);
    } else {
      db.execSync(`
        INSERT INTO Settings_new (tenantId, key, value)
        SELECT ${DEFAULT_TENANT_ID}, key, value
        FROM Settings;
      `);
    }

    db.execSync('DROP TABLE Settings;');
    db.execSync('ALTER TABLE Settings_new RENAME TO Settings;');
    db.execSync('COMMIT;');
  } catch (error) {
    db.execSync('ROLLBACK;');
    throw error;
  } finally {
    db.execSync('PRAGMA foreign_keys = ON;');
  }
}

function rebuildVariantTableIfNeeded() {
  if (!hasTable('ProductVariant')) {
    return;
  }

  const indexList = db.getAllSync<{ name: string; unique: number }>(
    'PRAGMA index_list("ProductVariant");'
  );

  let hasLegacyGlobalUniqueName = false;
  for (const index of indexList) {
    if (index.unique !== 1) {
      continue;
    }
    const cols = db.getAllSync<{ name: string }>(
      `PRAGMA index_info(${index.name});`
    );
    if (cols.length === 1 && cols[0]?.name === 'name') {
      hasLegacyGlobalUniqueName = true;
      break;
    }
  }

  if (!hasLegacyGlobalUniqueName) {
    return;
  }

  db.execSync('PRAGMA foreign_keys = OFF;');
  db.execSync('BEGIN;');
  try {
    db.execSync('DROP TABLE IF EXISTS ProductVariant_new;');
    db.execSync(`
      CREATE TABLE ProductVariant_new (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        tenantId INTEGER NOT NULL DEFAULT ${DEFAULT_TENANT_ID},
        name TEXT NOT NULL,
        unit TEXT NOT NULL DEFAULT 'pcs',
        size REAL,
        basePrice REAL NOT NULL DEFAULT 0,
        UNIQUE (tenantId, name),
        FOREIGN KEY (tenantId) REFERENCES Tenant(id) ON DELETE CASCADE
      );
    `);

    db.execSync(`
      INSERT INTO ProductVariant_new (id, tenantId, name, unit, size, basePrice)
      SELECT id, COALESCE(tenantId, ${DEFAULT_TENANT_ID}), name, unit, size, basePrice
      FROM ProductVariant;
    `);

    db.execSync('DROP TABLE ProductVariant;');
    db.execSync('ALTER TABLE ProductVariant_new RENAME TO ProductVariant;');
    db.execSync('COMMIT;');
  } catch (error) {
    db.execSync('ROLLBACK;');
    throw error;
  } finally {
    db.execSync('PRAGMA foreign_keys = ON;');
  }
}

function rebuildInventoryTableIfNeeded() {
  if (!hasTable('Inventory')) {
    return;
  }

  const columns = tableInfo('Inventory');
  const tenantPk = columns.find((column) => column.name === 'tenantId')?.pk ?? 0;
  const variantPk = columns.find((column) => column.name === 'variantId')?.pk ?? 0;

  if (tenantPk === 1 && variantPk === 2) {
    return;
  }

  const duplicateRows = db.getAllSync<{ tenantId: number; variantId: number; count: number }>(`
    SELECT
      COALESCE(tenantId, ${DEFAULT_TENANT_ID}) as tenantId,
      variantId,
      COUNT(*) as count
    FROM Inventory
    GROUP BY COALESCE(tenantId, ${DEFAULT_TENANT_ID}), variantId
    HAVING COUNT(*) > 1
    LIMIT 1;
  `);

  if (duplicateRows.length > 0) {
    throw new Error(
      'Inventory migration blocked: duplicate inventory rows detected for a product. Please backup data before retrying migration.'
    );
  }

  db.execSync('PRAGMA foreign_keys = OFF;');
  db.execSync('BEGIN;');
  try {
    db.execSync('DROP TABLE IF EXISTS Inventory_new;');
    db.execSync(`
      CREATE TABLE Inventory_new (
        tenantId INTEGER NOT NULL DEFAULT ${DEFAULT_TENANT_ID},
        variantId INTEGER NOT NULL,
        stock INTEGER NOT NULL DEFAULT 0,
        lowStockThreshold INTEGER NOT NULL DEFAULT 10,
        PRIMARY KEY (tenantId, variantId),
        FOREIGN KEY (variantId) REFERENCES ProductVariant(id) ON DELETE CASCADE,
        FOREIGN KEY (tenantId) REFERENCES Tenant(id) ON DELETE CASCADE
      );
    `);

    db.execSync(`
      INSERT INTO Inventory_new (tenantId, variantId, stock, lowStockThreshold)
      SELECT
        COALESCE(tenantId, ${DEFAULT_TENANT_ID}) as tenantId,
        variantId,
        SUM(stock) as stock,
        MAX(lowStockThreshold) as lowStockThreshold
      FROM Inventory
      GROUP BY COALESCE(tenantId, ${DEFAULT_TENANT_ID}), variantId;
    `);

    db.execSync('DROP TABLE Inventory;');
    db.execSync('ALTER TABLE Inventory_new RENAME TO Inventory;');
    db.execSync('COMMIT;');
  } catch (error) {
    db.execSync('ROLLBACK;');
    throw error;
  } finally {
    db.execSync('PRAGMA foreign_keys = ON;');
  }
}

function rebuildInvoiceTableIfNeeded() {
  if (!hasTable('Invoice')) {
    return;
  }

  const hasCompositeUnique = hasUniqueIndex('Invoice', ['tenantId', 'orderId']);
  const hasLegacyUniqueOrder = hasUniqueIndex('Invoice', ['orderId']);

  if (hasCompositeUnique && !hasLegacyUniqueOrder) {
    return;
  }

  const duplicateRows = db.getAllSync<{ tenantId: number; orderId: number; count: number }>(`
    SELECT
      COALESCE(tenantId, ${DEFAULT_TENANT_ID}) as tenantId,
      orderId,
      COUNT(*) as count
    FROM Invoice
    GROUP BY COALESCE(tenantId, ${DEFAULT_TENANT_ID}), orderId
    HAVING COUNT(*) > 1
    LIMIT 1;
  `);

  if (duplicateRows.length > 0) {
    throw new Error(
      'Invoice migration blocked: duplicate invoice keys detected after tenant backfill. Please backup data before retrying migration.'
    );
  }

  db.execSync('PRAGMA foreign_keys = OFF;');
  db.execSync('BEGIN;');
  try {
    db.execSync('DROP TABLE IF EXISTS Invoice_new;');
    db.execSync(`
      CREATE TABLE Invoice_new (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        tenantId INTEGER NOT NULL DEFAULT ${DEFAULT_TENANT_ID},
        orderId INTEGER NOT NULL,
        filePath TEXT NOT NULL,
        createdAt TEXT NOT NULL,
        UNIQUE (tenantId, orderId),
        FOREIGN KEY (orderId) REFERENCES OrderTable(id) ON DELETE CASCADE,
        FOREIGN KEY (tenantId) REFERENCES Tenant(id) ON DELETE CASCADE
      );
    `);

    db.execSync(`
      INSERT INTO Invoice_new (id, tenantId, orderId, filePath, createdAt)
      SELECT
        id,
        COALESCE(tenantId, ${DEFAULT_TENANT_ID}),
        orderId,
        filePath,
        createdAt
      FROM Invoice;
    `);

    db.execSync('DROP TABLE Invoice;');
    db.execSync('ALTER TABLE Invoice_new RENAME TO Invoice;');
    db.execSync('COMMIT;');
  } catch (error) {
    db.execSync('ROLLBACK;');
    throw error;
  } finally {
    db.execSync('PRAGMA foreign_keys = ON;');
  }
}

export function seedDefaultSettings(tenantId: number) {
  const defaults = [
    ['businessName', 'Nexora'],
    ['ownerName', ''],
    ['phone', ''],
    ['address', ''],
    ['gstNumber', ''],
  ];

  for (const [key, value] of defaults) {
    db.runSync(
      'INSERT OR IGNORE INTO Settings (tenantId, key, value) VALUES (?, ?, ?);',
      [tenantId, key, value]
    );
  }
}

export function initDB() {
  db.execSync('PRAGMA journal_mode = WAL;');
  db.execSync('PRAGMA foreign_keys = ON;');

  db.execSync(`
    CREATE TABLE IF NOT EXISTS Tenant (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      createdAt TEXT NOT NULL
    );
  `);

  db.execSync(`
    CREATE TABLE IF NOT EXISTS AppMeta (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );
  `);

  db.runSync(
    'INSERT OR IGNORE INTO Tenant (id, name, createdAt) VALUES (?, ?, datetime(\'now\'));',
    [DEFAULT_TENANT_ID, DEFAULT_TENANT_NAME]
  );

  db.execSync(`
    CREATE TABLE IF NOT EXISTS Shop (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      tenantId INTEGER NOT NULL DEFAULT 1,
      name TEXT NOT NULL,
      contactName TEXT,
      phone TEXT,
      address TEXT,
      openingBalance REAL NOT NULL DEFAULT 0,
      balance REAL NOT NULL DEFAULT 0,
      FOREIGN KEY (tenantId) REFERENCES Tenant(id) ON DELETE CASCADE
    );
  `);

  ensureTenantColumn('Shop');

  ensureColumn(
    'Shop',
    'contactName',
    'ALTER TABLE Shop ADD COLUMN contactName TEXT;'
  );

  ensureColumn(
    'Shop',
    'openingBalance',
    'ALTER TABLE Shop ADD COLUMN openingBalance REAL NOT NULL DEFAULT 0;'
  );

  db.execSync(`
    CREATE TABLE IF NOT EXISTS ProductVariant (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      tenantId INTEGER NOT NULL DEFAULT 1,
      name TEXT NOT NULL,
      unit TEXT NOT NULL DEFAULT 'pcs',
      size REAL,
      basePrice REAL NOT NULL DEFAULT 0,
      UNIQUE (tenantId, name),
      FOREIGN KEY (tenantId) REFERENCES Tenant(id) ON DELETE CASCADE
    );
  `);

  ensureTenantColumn('ProductVariant');
  rebuildVariantTableIfNeeded();

  db.execSync(`
    CREATE TABLE IF NOT EXISTS OrderTable (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      tenantId INTEGER NOT NULL DEFAULT 1,
      shopId INTEGER NOT NULL,
      date TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'draft'
        CHECK(status IN ('draft','delivered')),
      FOREIGN KEY (shopId) REFERENCES Shop(id) ON DELETE CASCADE,
      FOREIGN KEY (tenantId) REFERENCES Tenant(id) ON DELETE CASCADE
    );
  `);

  ensureTenantColumn('OrderTable');

  db.execSync(`
    CREATE TABLE IF NOT EXISTS OrderItem (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      tenantId INTEGER NOT NULL DEFAULT 1,
      orderId INTEGER NOT NULL,
      variantId INTEGER NOT NULL,
      quantity INTEGER NOT NULL,
      price REAL NOT NULL,
      FOREIGN KEY (orderId) REFERENCES OrderTable(id) ON DELETE CASCADE,
      FOREIGN KEY (variantId) REFERENCES ProductVariant(id) ON DELETE RESTRICT,
      FOREIGN KEY (tenantId) REFERENCES Tenant(id) ON DELETE CASCADE
    );
  `);

  ensureTenantColumn('OrderItem');

  db.execSync(`
    CREATE TABLE IF NOT EXISTS Supplier (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      tenantId INTEGER NOT NULL DEFAULT 1,
      name TEXT NOT NULL,
      phone TEXT,
      address TEXT,
      openingBalance REAL NOT NULL DEFAULT 0,
      balance REAL NOT NULL DEFAULT 0,
      FOREIGN KEY (tenantId) REFERENCES Tenant(id) ON DELETE CASCADE
    );
  `);

  ensureTenantColumn('Supplier');

  ensureColumn(
    'Supplier',
    'openingBalance',
    'ALTER TABLE Supplier ADD COLUMN openingBalance REAL NOT NULL DEFAULT 0;'
  );

  db.execSync(`
    CREATE TABLE IF NOT EXISTS SupplierPurchase (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      tenantId INTEGER NOT NULL DEFAULT 1,
      supplierId INTEGER NOT NULL,
      date TEXT NOT NULL,
      totalAmount REAL NOT NULL DEFAULT 0,
      invoiceUri TEXT,
      FOREIGN KEY (supplierId) REFERENCES Supplier(id) ON DELETE CASCADE,
      FOREIGN KEY (tenantId) REFERENCES Tenant(id) ON DELETE CASCADE
    );
  `);

  ensureTenantColumn('SupplierPurchase');

  db.execSync(`
    CREATE TABLE IF NOT EXISTS SupplierCrateEntry (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      tenantId INTEGER NOT NULL DEFAULT 1,
      supplierId INTEGER NOT NULL,
      date TEXT NOT NULL,
      movement TEXT NOT NULL CHECK(movement IN ('IN', 'OUT')),
      quantity INTEGER NOT NULL CHECK(quantity > 0),
      note TEXT,
      createdAt TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (supplierId) REFERENCES Supplier(id) ON DELETE CASCADE,
      FOREIGN KEY (tenantId) REFERENCES Tenant(id) ON DELETE CASCADE
    );
  `);

  ensureTenantColumn('SupplierCrateEntry');

  ensureColumn(
    'SupplierCrateEntry',
    'createdAt',
    "ALTER TABLE SupplierCrateEntry ADD COLUMN createdAt TEXT NOT NULL DEFAULT '';"
  );

  db.execSync(`
    CREATE TABLE IF NOT EXISTS ShopVariantPrice (
      tenantId INTEGER NOT NULL DEFAULT 1,
      shopId INTEGER NOT NULL,
      variantId INTEGER NOT NULL,
      price REAL NOT NULL CHECK(price >= 0),
      updatedAt TEXT NOT NULL DEFAULT (datetime('now')),
      PRIMARY KEY (tenantId, shopId, variantId),
      FOREIGN KEY (shopId) REFERENCES Shop(id) ON DELETE CASCADE,
      FOREIGN KEY (variantId) REFERENCES ProductVariant(id) ON DELETE CASCADE,
      FOREIGN KEY (tenantId) REFERENCES Tenant(id) ON DELETE CASCADE
    );
  `);

  ensureColumn(
    'ShopVariantPrice',
    'updatedAt',
    "ALTER TABLE ShopVariantPrice ADD COLUMN updatedAt TEXT NOT NULL DEFAULT '';"
  );

  db.execSync(`
    CREATE TABLE IF NOT EXISTS SupplierVariantPrice (
      tenantId INTEGER NOT NULL DEFAULT 1,
      supplierId INTEGER NOT NULL,
      variantId INTEGER NOT NULL,
      price REAL NOT NULL CHECK(price >= 0),
      updatedAt TEXT NOT NULL DEFAULT (datetime('now')),
      PRIMARY KEY (tenantId, supplierId, variantId),
      FOREIGN KEY (supplierId) REFERENCES Supplier(id) ON DELETE CASCADE,
      FOREIGN KEY (variantId) REFERENCES ProductVariant(id) ON DELETE CASCADE,
      FOREIGN KEY (tenantId) REFERENCES Tenant(id) ON DELETE CASCADE
    );
  `);

  ensureColumn(
    'SupplierVariantPrice',
    'updatedAt',
    "ALTER TABLE SupplierVariantPrice ADD COLUMN updatedAt TEXT NOT NULL DEFAULT '';"
  );

  db.execSync(`
    CREATE TABLE IF NOT EXISTS PurchaseItem (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      tenantId INTEGER NOT NULL DEFAULT 1,
      purchaseId INTEGER NOT NULL,
      variantId INTEGER NOT NULL,
      quantity INTEGER NOT NULL,
      price REAL NOT NULL,
      FOREIGN KEY (purchaseId) REFERENCES SupplierPurchase(id) ON DELETE CASCADE,
      FOREIGN KEY (variantId) REFERENCES ProductVariant(id) ON DELETE RESTRICT,
      FOREIGN KEY (tenantId) REFERENCES Tenant(id) ON DELETE CASCADE
    );
  `);

  ensureTenantColumn('PurchaseItem');

  db.execSync(`
    CREATE TABLE IF NOT EXISTS Inventory (
      tenantId INTEGER NOT NULL DEFAULT 1,
      variantId INTEGER NOT NULL,
      stock INTEGER NOT NULL DEFAULT 0,
      lowStockThreshold INTEGER NOT NULL DEFAULT 10,
      PRIMARY KEY (tenantId, variantId),
      FOREIGN KEY (variantId) REFERENCES ProductVariant(id) ON DELETE CASCADE,
      FOREIGN KEY (tenantId) REFERENCES Tenant(id) ON DELETE CASCADE
    );
  `);

  ensureTenantColumn('Inventory');
  rebuildInventoryTableIfNeeded();

  db.execSync(`
    CREATE TABLE IF NOT EXISTS InventoryDiscard (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      tenantId INTEGER NOT NULL DEFAULT 1,
      variantId INTEGER NOT NULL,
      quantity INTEGER NOT NULL CHECK(quantity > 0),
      reason TEXT NOT NULL,
      note TEXT,
      date TEXT NOT NULL,
      FOREIGN KEY (variantId) REFERENCES ProductVariant(id) ON DELETE RESTRICT,
      FOREIGN KEY (tenantId) REFERENCES Tenant(id) ON DELETE CASCADE
    );
  `);

  ensureTenantColumn('InventoryDiscard');

  db.execSync(`
    CREATE TABLE IF NOT EXISTS TransactionTable (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      tenantId INTEGER NOT NULL DEFAULT 1,
      partyType TEXT NOT NULL
        CHECK(partyType IN ('SHOP','SUPPLIER','BANK')),
      partyId INTEGER,
      type TEXT NOT NULL
        CHECK(type IN ('CREDIT','DEBIT')),
      amount REAL NOT NULL,
      note TEXT,
      date TEXT NOT NULL,
      FOREIGN KEY (tenantId) REFERENCES Tenant(id) ON DELETE CASCADE
    );
  `);

  ensureTenantColumn('TransactionTable');

  db.execSync(`
    CREATE TABLE IF NOT EXISTS Invoice (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      tenantId INTEGER NOT NULL DEFAULT 1,
      orderId INTEGER NOT NULL,
      filePath TEXT NOT NULL,
      createdAt TEXT NOT NULL,
      UNIQUE (tenantId, orderId),
      FOREIGN KEY (orderId) REFERENCES OrderTable(id) ON DELETE CASCADE,
      FOREIGN KEY (tenantId) REFERENCES Tenant(id) ON DELETE CASCADE
    );
  `);

  ensureTenantColumn('Invoice');
  rebuildInvoiceTableIfNeeded();

  db.execSync(`
    CREATE TABLE IF NOT EXISTS Settings (
      tenantId INTEGER NOT NULL,
      key TEXT NOT NULL,
      value TEXT NOT NULL DEFAULT '',
      PRIMARY KEY (tenantId, key),
      FOREIGN KEY (tenantId) REFERENCES Tenant(id) ON DELETE CASCADE
    );
  `);

  rebuildSettingsTableIfNeeded();

  seedDefaultSettings(DEFAULT_TENANT_ID);

  db.execSync('CREATE INDEX IF NOT EXISTS idx_shop_tenant ON Shop(tenantId);');
  db.execSync(
    'CREATE INDEX IF NOT EXISTS idx_variant_tenant ON ProductVariant(tenantId);'
  );
  db.execSync(
    'CREATE INDEX IF NOT EXISTS idx_order_tenant_date ON OrderTable(tenantId, date);'
  );
  db.execSync(
    'CREATE INDEX IF NOT EXISTS idx_order_item_tenant_order ON OrderItem(tenantId, orderId);'
  );
  db.execSync(
    'CREATE INDEX IF NOT EXISTS idx_supplier_tenant ON Supplier(tenantId);'
  );
  db.execSync(
    'CREATE INDEX IF NOT EXISTS idx_purchase_tenant_date ON SupplierPurchase(tenantId, date);'
  );
  db.execSync(
    'CREATE INDEX IF NOT EXISTS idx_crate_entry_tenant_supplier_date ON SupplierCrateEntry(tenantId, supplierId, date);'
  );
  db.execSync(
    'CREATE INDEX IF NOT EXISTS idx_purchase_item_tenant_purchase ON PurchaseItem(tenantId, purchaseId);'
  );
  db.execSync(
    'CREATE INDEX IF NOT EXISTS idx_inventory_tenant ON Inventory(tenantId, variantId);'
  );
  db.execSync(
    'CREATE INDEX IF NOT EXISTS idx_discard_tenant_date ON InventoryDiscard(tenantId, date);'
  );
  db.execSync(
    'CREATE INDEX IF NOT EXISTS idx_txn_tenant_date ON TransactionTable(tenantId, date);'
  );
  db.execSync(
    'CREATE INDEX IF NOT EXISTS idx_invoice_tenant_order ON Invoice(tenantId, orderId);'
  );
  db.execSync(
    'CREATE UNIQUE INDEX IF NOT EXISTS idx_invoice_tenant_order_unique ON Invoice(tenantId, orderId);'
  );
  db.execSync(
    'CREATE UNIQUE INDEX IF NOT EXISTS idx_settings_tenant_key ON Settings(tenantId, key);'
  );
  db.execSync(
    'CREATE INDEX IF NOT EXISTS idx_shop_variant_price_tenant_shop ON ShopVariantPrice(tenantId, shopId);'
  );
  db.execSync(
    'CREATE INDEX IF NOT EXISTS idx_supplier_variant_price_tenant_supplier ON SupplierVariantPrice(tenantId, supplierId);'
  );
}
