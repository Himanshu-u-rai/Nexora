import { db } from '../db/db';
import { requireTenantId } from './tenantContext';
import { todayISO } from '../utils/formatDate';

function isValidISODate(date: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return false;
  }
  const [yearRaw, monthRaw, dayRaw] = date.split('-');
  const year = Number(yearRaw);
  const month = Number(monthRaw);
  const day = Number(dayRaw);
  if (
    !Number.isInteger(year) ||
    !Number.isInteger(month) ||
    !Number.isInteger(day)
  ) {
    return false;
  }

  const parsed = new Date(Date.UTC(year, month - 1, day));
  return (
    parsed.getUTCFullYear() === year &&
    parsed.getUTCMonth() === month - 1 &&
    parsed.getUTCDate() === day
  );
}

async function ensureVariantInTenant(
  tenantId: number,
  variantId: number
): Promise<void> {
  const variant = await db.getFirstAsync<{ id: number }>(
    'SELECT id FROM ProductVariant WHERE tenantId = ? AND id = ?;',
    [tenantId, variantId]
  );
  if (!variant) {
    throw new Error('Selected product not found for the active business');
  }
}

export type InventoryItem = {
  variantId: number;
  stock: number;
  lowStockThreshold: number;
  variantName?: string;
  unit?: string;
};

export type InventoryDiscard = {
  id: number;
  variantId: number;
  quantity: number;
  reason: string;
  note: string | null;
  date: string;
  variantName?: string;
  unit?: string;
};

export async function getAllInventory(
  tenantIdArg?: number
): Promise<InventoryItem[]> {
  const tenantId = requireTenantId(tenantIdArg);
  return await db.getAllAsync<InventoryItem>(`
    SELECT i.*, pv.name as variantName, pv.unit
    FROM Inventory i
    JOIN ProductVariant pv ON pv.id = i.variantId AND pv.tenantId = i.tenantId
    WHERE i.tenantId = ?
    ORDER BY pv.name ASC;
  `, [tenantId]);
}

export async function getInventoryByVariant(
  variantId: number,
  tenantIdArg?: number
): Promise<InventoryItem | null> {
  const tenantId = requireTenantId(tenantIdArg);
  return await db.getFirstAsync<InventoryItem>(
    'SELECT variantId, stock, lowStockThreshold FROM Inventory WHERE tenantId = ? AND variantId = ?;',
    [tenantId, variantId]
  );
}

export async function addStock(
  variantId: number,
  qty: number,
  tenantIdArg?: number
): Promise<void> {
  const tenantId = requireTenantId(tenantIdArg);
  await ensureVariantInTenant(tenantId, variantId);

  if (qty <= 0) {
    throw new Error('Stock quantity must be greater than 0');
  }

  await db.runAsync(
    `INSERT INTO Inventory (tenantId, variantId, stock)
     VALUES (?, ?, ?)
     ON CONFLICT(tenantId, variantId) DO UPDATE SET stock = stock + excluded.stock;`,
    [tenantId, variantId, qty]
  );
}

export async function deductStock(
  variantId: number,
  qty: number,
  tenantIdArg?: number
): Promise<void> {
  const tenantId = requireTenantId(tenantIdArg);
  await ensureVariantInTenant(tenantId, variantId);

  if (qty <= 0) {
    throw new Error('Stock quantity must be greater than 0');
  }

  const result = await db.runAsync(
    'UPDATE Inventory SET stock = stock - ? WHERE tenantId = ? AND variantId = ? AND stock >= ?;',
    [qty, tenantId, variantId, qty]
  );

  if ((result.changes ?? 0) === 0) {
    throw new Error(`Insufficient stock for variant ${variantId}`);
  }
}

export async function discardStock(
  variantId: number,
  qty: number,
  reason: string,
  note?: string,
  date?: string,
  tenantIdArg?: number
): Promise<void> {
  const tenantId = requireTenantId(tenantIdArg);
  await ensureVariantInTenant(tenantId, variantId);

  if (qty <= 0) {
    throw new Error('Discard quantity must be greater than 0');
  }

  const cleanReason = reason.trim();
  if (!cleanReason) {
    throw new Error('Discard reason is required');
  }

  const entryDate = date?.trim() || todayISO();
  if (!isValidISODate(entryDate)) {
    throw new Error('Discard date must be in YYYY-MM-DD format');
  }

  await db.withTransactionAsync(async () => {
    const txn = db;
    const result = await txn.runAsync(
      'UPDATE Inventory SET stock = stock - ? WHERE tenantId = ? AND variantId = ? AND stock >= ?;',
      [qty, tenantId, variantId, qty]
    );

    if ((result.changes ?? 0) === 0) {
      throw new Error('Cannot discard more than available stock');
    }

    await txn.runAsync(
      'INSERT INTO InventoryDiscard (tenantId, variantId, quantity, reason, note, date) VALUES (?, ?, ?, ?, ?, ?);',
      [
        tenantId,
        variantId,
        qty,
        cleanReason,
        note?.trim() || null,
        entryDate,
      ]
    );
  });
}

export async function setLowStockThreshold(
  variantId: number,
  threshold: number,
  tenantIdArg?: number
): Promise<void> {
  const tenantId = requireTenantId(tenantIdArg);
  await ensureVariantInTenant(tenantId, variantId);

  if (!Number.isInteger(variantId) || variantId <= 0) {
    throw new Error('Invalid variant selected');
  }
  if (!Number.isInteger(threshold) || threshold < 0) {
    throw new Error('Threshold must be 0 or more');
  }

  await db.runAsync(
    `INSERT INTO Inventory (tenantId, variantId, stock, lowStockThreshold)
     VALUES (?, ?, 0, ?)
     ON CONFLICT(tenantId, variantId) DO UPDATE SET lowStockThreshold = excluded.lowStockThreshold;`,
    [tenantId, variantId, threshold]
  );
}

export async function getLowStockItems(
  tenantIdArg?: number
): Promise<InventoryItem[]> {
  const tenantId = requireTenantId(tenantIdArg);
  return await db.getAllAsync<InventoryItem>(`
    SELECT i.*, pv.name as variantName, pv.unit
    FROM Inventory i
    JOIN ProductVariant pv ON pv.id = i.variantId AND pv.tenantId = i.tenantId
    WHERE i.stock <= i.lowStockThreshold
      AND i.tenantId = ?
    ORDER BY i.stock ASC;
  `, [tenantId]);
}

export async function getInventoryDiscardHistory(
  limit = 100,
  tenantIdArg?: number
): Promise<InventoryDiscard[]> {
  const tenantId = requireTenantId(tenantIdArg);
  return await db.getAllAsync<InventoryDiscard>(`
    SELECT d.*, pv.name as variantName, pv.unit
    FROM InventoryDiscard d
    JOIN ProductVariant pv ON pv.id = d.variantId AND pv.tenantId = d.tenantId
    WHERE d.tenantId = ?
    ORDER BY d.date DESC, d.id DESC
    LIMIT ${Math.max(1, Math.floor(limit))};
  `, [tenantId]);
}
