import { db } from '../db/db';
import dayjs from 'dayjs';
import * as FileSystem from 'expo-file-system/legacy';
import { requireTenantId } from './tenantContext';

export type SupplierPurchase = {
  id: number;
  supplierId: number;
  date: string;
  totalAmount: number;
  invoiceUri: string | null;
  supplierName?: string;
};

export type PurchaseItem = {
  id: number;
  purchaseId: number;
  variantId: number;
  quantity: number;
  price: number;
  variantName?: string;
};

export type CreatePurchasePayload = {
  supplierId: number;
  date: string;
  invoiceUri?: string | null;
  items: { variantId: number; quantity: number; price: number }[];
};

export type SupplierProductHistoryItem = {
  variantId: number;
  variantName: string;
  totalQty: number;
  totalAmount: number;
};

function isValidISODate(date: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return false;
  }
  const parsed = dayjs(date);
  return parsed.isValid() && parsed.format('YYYY-MM-DD') === date;
}

function validatePurchasePayload(payload: CreatePurchasePayload): void {
  if (!Number.isInteger(payload.supplierId) || payload.supplierId <= 0) {
    throw new Error('Please select a valid supplier');
  }
  if (!isValidISODate(payload.date)) {
    throw new Error('Purchase date must be in YYYY-MM-DD format');
  }
  if (!payload.items.length) {
    throw new Error('Purchase must contain at least one item');
  }

  for (const item of payload.items) {
    if (!Number.isInteger(item.quantity) || item.quantity <= 0) {
      throw new Error('Purchase item quantity must be greater than 0');
    }
    if (!Number.isFinite(item.price) || item.price < 0) {
      throw new Error('Purchase item price cannot be negative');
    }
  }
}

export async function getAllPurchases(): Promise<SupplierPurchase[]> {
  const tenantId = requireTenantId();
  return await db.getAllAsync<SupplierPurchase>(`
    SELECT sp.*, s.name as supplierName
    FROM SupplierPurchase sp
    LEFT JOIN Supplier s ON s.id = sp.supplierId AND s.tenantId = sp.tenantId
    WHERE sp.tenantId = ?
    ORDER BY sp.date DESC;
  `, [tenantId]);
}

export async function getPurchasesBySupplier(
  supplierId: number,
  tenantIdArg?: number
): Promise<SupplierPurchase[]> {
  const tenantId = requireTenantId(tenantIdArg);
  return await db.getAllAsync<SupplierPurchase>(`
    SELECT sp.*, s.name as supplierName
    FROM SupplierPurchase sp
    LEFT JOIN Supplier s ON s.id = sp.supplierId AND s.tenantId = sp.tenantId
    WHERE sp.tenantId = ? AND sp.supplierId = ?
    ORDER BY sp.date DESC;
  `, [tenantId, supplierId]);
}

export async function getSupplierProductHistory(
  supplierId: number,
  tenantIdArg?: number
): Promise<SupplierProductHistoryItem[]> {
  const tenantId = requireTenantId(tenantIdArg);
  return await db.getAllAsync<SupplierProductHistoryItem>(`
    SELECT
      pi.variantId as variantId,
      pv.name as variantName,
      SUM(pi.quantity) as totalQty,
      SUM(pi.quantity * pi.price) as totalAmount
    FROM PurchaseItem pi
    JOIN SupplierPurchase sp ON sp.id = pi.purchaseId AND sp.tenantId = pi.tenantId
    JOIN ProductVariant pv ON pv.id = pi.variantId AND pv.tenantId = pi.tenantId
    WHERE sp.tenantId = ? AND sp.supplierId = ?
    GROUP BY pi.variantId, pv.name
    ORDER BY totalQty DESC, pv.name ASC;
  `, [tenantId, supplierId]);
}

export async function getPurchaseById(
  id: number,
  tenantIdArg?: number
): Promise<SupplierPurchase | null> {
  const tenantId = requireTenantId(tenantIdArg);
  return await db.getFirstAsync<SupplierPurchase>(`
    SELECT sp.*, s.name as supplierName
    FROM SupplierPurchase sp
    LEFT JOIN Supplier s ON s.id = sp.supplierId AND s.tenantId = sp.tenantId
    WHERE sp.tenantId = ? AND sp.id = ?;
  `, [tenantId, id]);
}

export async function getPurchaseItems(
  purchaseId: number,
  tenantIdArg?: number
): Promise<PurchaseItem[]> {
  const tenantId = requireTenantId(tenantIdArg);
  return await db.getAllAsync<PurchaseItem>(`
    SELECT pi.*, pv.name as variantName
    FROM PurchaseItem pi
    LEFT JOIN ProductVariant pv ON pv.id = pi.variantId AND pv.tenantId = pi.tenantId
    WHERE pi.tenantId = ? AND pi.purchaseId = ?;
  `, [tenantId, purchaseId]);
}

export async function createPurchase(
  payload: CreatePurchasePayload,
  tenantIdArg?: number
): Promise<number> {
  const tenantId = requireTenantId(tenantIdArg);
  validatePurchasePayload(payload);

  const total = payload.items.reduce(
    (sum, i) => sum + i.quantity * i.price,
    0
  );

  let purchaseId = 0;
  await db.withTransactionAsync(async () => {
    const txn = db;
    const supplier = await txn.getFirstAsync<{ id: number }>(
      'SELECT id FROM Supplier WHERE tenantId = ? AND id = ?;',
      [tenantId, payload.supplierId]
    );
    if (!supplier) {
      throw new Error('Selected supplier no longer exists');
    }

    for (const item of payload.items) {
      const variant = await txn.getFirstAsync<{ id: number }>(
        'SELECT id FROM ProductVariant WHERE tenantId = ? AND id = ?;',
        [tenantId, item.variantId]
      );
      if (!variant) {
        throw new Error('One or more selected products no longer exist');
      }
    }

    const result = await txn.runAsync(
      'INSERT INTO SupplierPurchase (tenantId, supplierId, date, totalAmount, invoiceUri) VALUES (?, ?, ?, ?, ?);',
      [tenantId, payload.supplierId, payload.date, total, payload.invoiceUri ?? null]
    );
    purchaseId = result.lastInsertRowId;

    for (const item of payload.items) {
      await txn.runAsync(
        'INSERT INTO PurchaseItem (tenantId, purchaseId, variantId, quantity, price) VALUES (?, ?, ?, ?, ?);',
        [tenantId, purchaseId, item.variantId, item.quantity, item.price]
      );
      await txn.runAsync(
        `INSERT INTO Inventory (tenantId, variantId, stock)
         VALUES (?, ?, ?)
           ON CONFLICT(tenantId, variantId) DO UPDATE SET stock = stock + excluded.stock;`,
        [tenantId, item.variantId, item.quantity]
      );
    }

    await txn.runAsync(
      'UPDATE Supplier SET balance = balance + ? WHERE tenantId = ? AND id = ?;',
      [total, tenantId, payload.supplierId]
    );

    await txn.runAsync(
      'INSERT INTO TransactionTable (tenantId, partyType, partyId, type, amount, note, date) VALUES (?, ?, ?, ?, ?, ?, ?);',
      [
        tenantId,
        'SUPPLIER',
        payload.supplierId,
        'CREDIT',
        total,
        `Purchase #${purchaseId}`,
        payload.date,
      ]
    );
  });

  return purchaseId;
}

export async function deletePurchase(id: number, tenantIdArg?: number): Promise<void> {
  const tenantId = requireTenantId(tenantIdArg);
  let invoiceUriToDelete: string | null = null;

  await db.withTransactionAsync(async () => {
    const txn = db;
    const purchase = await txn.getFirstAsync<SupplierPurchase>(
      'SELECT * FROM SupplierPurchase WHERE tenantId = ? AND id = ?;',
      [tenantId, id]
    );
    if (!purchase) {
      return;
    }
    invoiceUriToDelete = purchase.invoiceUri ?? null;

    const items = await txn.getAllAsync<PurchaseItem & { variantName?: string }>(`
      SELECT pi.*, pv.name as variantName
      FROM PurchaseItem pi
      LEFT JOIN ProductVariant pv ON pv.id = pi.variantId AND pv.tenantId = pi.tenantId
      WHERE pi.tenantId = ? AND pi.purchaseId = ?;
    `, [tenantId, id]);

    for (const item of items) {
      const result = await txn.runAsync(
        'UPDATE Inventory SET stock = stock - ? WHERE tenantId = ? AND variantId = ? AND stock >= ?;',
        [item.quantity, tenantId, item.variantId, item.quantity]
      );

      if ((result.changes ?? 0) === 0) {
        const inventory = await txn.getFirstAsync<{ stock: number }>(
          'SELECT stock FROM Inventory WHERE tenantId = ? AND variantId = ?;',
          [tenantId, item.variantId]
        );
        const currentStock = inventory?.stock ?? 0;
        throw new Error(
          `Cannot delete purchase because stock is already consumed for ${item.variantName ?? `Variant ${item.variantId}`} (need ${item.quantity}, stock ${currentStock})`
        );
      }
    }

    await txn.runAsync(
      'UPDATE Supplier SET balance = balance - ? WHERE tenantId = ? AND id = ?;',
      [purchase.totalAmount, tenantId, purchase.supplierId]
    );

    await txn.runAsync(
      'INSERT INTO TransactionTable (tenantId, partyType, partyId, type, amount, note, date) VALUES (?, ?, ?, ?, ?, ?, ?);',
      [
        tenantId,
        'SUPPLIER',
        purchase.supplierId,
        'DEBIT',
        purchase.totalAmount,
        `Purchase #${id} deleted (reversal)`,
        dayjs().format('YYYY-MM-DD'),
      ]
    );

    await txn.runAsync('DELETE FROM SupplierPurchase WHERE tenantId = ? AND id = ?;', [tenantId, id]);
  });

  if (invoiceUriToDelete) {
    try {
      await FileSystem.deleteAsync(invoiceUriToDelete, { idempotent: true });
    } catch {}
  }
}
