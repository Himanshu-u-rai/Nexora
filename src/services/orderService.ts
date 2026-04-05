import { db } from '../db/db';
import dayjs from 'dayjs';
import * as FileSystem from 'expo-file-system/legacy';
import { requireTenantId } from './tenantContext';

export type Order = {
  id: number;
  shopId: number;
  date: string;
  status: 'draft' | 'delivered';
  shopName?: string;
  total?: number;
  invoiceFilePath?: string | null;
};

export type OrderItem = {
  id: number;
  orderId: number;
  variantId: number;
  quantity: number;
  price: number;
  variantName?: string;
};

export type CreateOrderPayload = {
  shopId: number;
  date: string;
  items: { variantId: number; quantity: number; price: number }[];
};

function isValidISODate(date: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return false;
  }
  const parsed = dayjs(date);
  return parsed.isValid() && parsed.format('YYYY-MM-DD') === date;
}

function validateOrderPayload(payload: CreateOrderPayload): void {
  if (!Number.isInteger(payload.shopId) || payload.shopId <= 0) {
    throw new Error('Please select a valid shop');
  }
  if (!isValidISODate(payload.date)) {
    throw new Error('Order date must be in YYYY-MM-DD format');
  }
  if (!payload.items.length) {
    throw new Error('Order must contain at least one item');
  }

  for (const item of payload.items) {
    if (!Number.isInteger(item.variantId) || item.variantId <= 0) {
      throw new Error('Order item product is invalid');
    }
    if (!Number.isInteger(item.quantity) || item.quantity <= 0) {
      throw new Error('Order item quantity must be greater than 0');
    }
    if (!Number.isFinite(item.price) || item.price < 0) {
      throw new Error('Order item price cannot be negative');
    }
  }
}

export async function getAllOrders(): Promise<Order[]> {
  const tenantId = requireTenantId();
  return await db.getAllAsync<Order>(`
    SELECT o.*, s.name as shopName,
      (
        SELECT SUM(oi.quantity * oi.price)
        FROM OrderItem oi
        WHERE oi.tenantId = o.tenantId AND oi.orderId = o.id
      ) as total
    FROM OrderTable o
    LEFT JOIN Shop s ON s.id = o.shopId AND s.tenantId = o.tenantId
    WHERE o.tenantId = ?
    ORDER BY o.date DESC;
  `, [tenantId]);
}

export async function getOrdersByDate(
  date: string,
  tenantIdArg?: number
): Promise<Order[]> {
  if (!isValidISODate(date)) {
    throw new Error('Order date must be in YYYY-MM-DD format');
  }
  const tenantId = requireTenantId(tenantIdArg);
  return await db.getAllAsync<Order>(`
    SELECT o.*, s.name as shopName,
      (
        SELECT SUM(oi.quantity * oi.price)
        FROM OrderItem oi
        WHERE oi.tenantId = o.tenantId AND oi.orderId = o.id
      ) as total
    FROM OrderTable o
    LEFT JOIN Shop s ON s.id = o.shopId AND s.tenantId = o.tenantId
    WHERE o.tenantId = ? AND o.date = ?
    ORDER BY s.name ASC;
  `, [tenantId, date]);
}

export async function getOrderById(
  id: number,
  tenantIdArg?: number
): Promise<Order | null> {
  const tenantId = requireTenantId(tenantIdArg);
  return await db.getFirstAsync<Order>(`
    SELECT o.*, s.name as shopName,
      (
        SELECT SUM(oi.quantity * oi.price)
        FROM OrderItem oi
        WHERE oi.tenantId = o.tenantId AND oi.orderId = o.id
      ) as total
    FROM OrderTable o
    LEFT JOIN Shop s ON s.id = o.shopId AND s.tenantId = o.tenantId
    WHERE o.tenantId = ? AND o.id = ?;
  `, [tenantId, id]);
}

export async function getOrdersByShop(
  shopId: number,
  tenantIdArg?: number
): Promise<Order[]> {
  const tenantId = requireTenantId(tenantIdArg);
  return await db.getAllAsync<Order>(`
    SELECT o.*, s.name as shopName,
      (
        SELECT SUM(oi.quantity * oi.price)
        FROM OrderItem oi
        WHERE oi.tenantId = o.tenantId AND oi.orderId = o.id
      ) as total,
      inv.filePath as invoiceFilePath
    FROM OrderTable o
    LEFT JOIN Shop s ON s.id = o.shopId AND s.tenantId = o.tenantId
    LEFT JOIN Invoice inv ON inv.orderId = o.id AND inv.tenantId = o.tenantId
    WHERE o.tenantId = ? AND o.shopId = ?
    ORDER BY o.date DESC, o.id DESC;
  `, [tenantId, shopId]);
}

export async function getOrderItems(
  orderId: number,
  tenantIdArg?: number
): Promise<OrderItem[]> {
  const tenantId = requireTenantId(tenantIdArg);
  return await db.getAllAsync<OrderItem>(`
    SELECT oi.*, pv.name as variantName
    FROM OrderItem oi
    LEFT JOIN ProductVariant pv ON pv.id = oi.variantId AND pv.tenantId = oi.tenantId
    WHERE oi.tenantId = ? AND oi.orderId = ?;
  `, [tenantId, orderId]);
}

export async function createOrder(
  payload: CreateOrderPayload,
  tenantIdArg?: number
): Promise<number> {
  const tenantId = requireTenantId(tenantIdArg);
  validateOrderPayload(payload);

  let orderId = 0;
  await db.withTransactionAsync(async () => {
    const txn = db;
    const shop = await txn.getFirstAsync<{ id: number }>(
      'SELECT id FROM Shop WHERE tenantId = ? AND id = ?;',
      [tenantId, payload.shopId]
    );
    if (!shop) {
      throw new Error('Selected shop no longer exists');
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
      'INSERT INTO OrderTable (tenantId, shopId, date, status) VALUES (?, ?, ?, ?);',
      [tenantId, payload.shopId, payload.date, 'draft']
    );
    orderId = result.lastInsertRowId;

    for (const item of payload.items) {
      await txn.runAsync(
        'INSERT INTO OrderItem (tenantId, orderId, variantId, quantity, price) VALUES (?, ?, ?, ?, ?);',
        [tenantId, orderId, item.variantId, item.quantity, item.price]
      );
    }
  });

  return orderId;
}

export async function updateOrder(
  id: number,
  payload: CreateOrderPayload,
  tenantIdArg?: number
): Promise<void> {
  const tenantId = requireTenantId(tenantIdArg);
  validateOrderPayload(payload);

  let staleInvoicePath: string | null = null;

  await db.withTransactionAsync(async () => {
    const txn = db;
    const existing = await txn.getFirstAsync<{ status: Order['status'] }>(
      'SELECT status FROM OrderTable WHERE tenantId = ? AND id = ?;',
      [tenantId, id]
    );

    if (!existing) {
      throw new Error('Order not found');
    }
    if (existing.status !== 'draft') {
      throw new Error('Only pending orders can be edited');
    }

    const existingInvoice = await txn.getFirstAsync<{ filePath: string }>(
      'SELECT filePath FROM Invoice WHERE tenantId = ? AND orderId = ?;',
      [tenantId, id]
    );
    staleInvoicePath = existingInvoice?.filePath ?? null;

    const shop = await txn.getFirstAsync<{ id: number }>(
      'SELECT id FROM Shop WHERE tenantId = ? AND id = ?;',
      [tenantId, payload.shopId]
    );
    if (!shop) {
      throw new Error('Selected shop no longer exists');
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

    await txn.runAsync(
      'UPDATE OrderTable SET shopId = ?, date = ? WHERE tenantId = ? AND id = ?;',
      [payload.shopId, payload.date, tenantId, id]
    );
    await txn.runAsync('DELETE FROM OrderItem WHERE tenantId = ? AND orderId = ?;', [tenantId, id]);
    for (const item of payload.items) {
      await txn.runAsync(
        'INSERT INTO OrderItem (tenantId, orderId, variantId, quantity, price) VALUES (?, ?, ?, ?, ?);',
        [tenantId, id, item.variantId, item.quantity, item.price]
      );
    }

    await txn.runAsync('DELETE FROM Invoice WHERE tenantId = ? AND orderId = ?;', [tenantId, id]);
  });

  if (staleInvoicePath) {
    try {
      await FileSystem.deleteAsync(staleInvoicePath, { idempotent: true });
    } catch {}
  }
}

export async function deleteOrder(id: number, tenantIdArg?: number): Promise<void> {
  const tenantId = requireTenantId(tenantIdArg);
  let invoicePathToDelete: string | null = null;

  await db.withTransactionAsync(async () => {
    const txn = db;
    const existing = await txn.getFirstAsync<{ status: Order['status'] }>(
      'SELECT status FROM OrderTable WHERE tenantId = ? AND id = ?;',
      [tenantId, id]
    );

    if (!existing) {
      return;
    }
    if (existing.status !== 'draft') {
      throw new Error('Delivered orders cannot be deleted');
    }

    const invoice = await txn.getFirstAsync<{ filePath: string }>(
      'SELECT filePath FROM Invoice WHERE tenantId = ? AND orderId = ?;',
      [tenantId, id]
    );
    invoicePathToDelete = invoice?.filePath ?? null;

    await txn.runAsync('DELETE FROM OrderTable WHERE tenantId = ? AND id = ?;', [tenantId, id]);
  });

  if (invoicePathToDelete) {
    try {
      await FileSystem.deleteAsync(invoicePathToDelete, { idempotent: true });
    } catch {}
  }
}

export async function markOrderDelivered(
  orderId: number,
  tenantIdArg?: number
): Promise<void> {
  const tenantId = requireTenantId(tenantIdArg);
  await db.withTransactionAsync(async () => {
    const txn = db;
    const order = await txn.getFirstAsync<Order>(`
      SELECT o.*, s.name as shopName,
        (
          SELECT SUM(oi.quantity * oi.price)
          FROM OrderItem oi
          WHERE oi.tenantId = o.tenantId AND oi.orderId = o.id
        ) as total
      FROM OrderTable o
      LEFT JOIN Shop s ON s.id = o.shopId AND s.tenantId = o.tenantId
      WHERE o.tenantId = ? AND o.id = ?;
    `, [tenantId, orderId]);

    if (!order || order.status === 'delivered') {
      return;
    }

    const items = await txn.getAllAsync<OrderItem>(`
      SELECT oi.*, pv.name as variantName
      FROM OrderItem oi
      LEFT JOIN ProductVariant pv ON pv.id = oi.variantId AND pv.tenantId = oi.tenantId
      WHERE oi.tenantId = ? AND oi.orderId = ?;
    `, [tenantId, orderId]);

    if (!items.length) {
      throw new Error('Order has no items');
    }

    for (const item of items) {
      const updateResult = await txn.runAsync(
        'UPDATE Inventory SET stock = stock - ? WHERE tenantId = ? AND variantId = ? AND stock >= ?;',
        [item.quantity, tenantId, item.variantId, item.quantity]
      );

      if ((updateResult.changes ?? 0) === 0) {
        const inv = await txn.getFirstAsync<{ stock: number }>(
          'SELECT stock FROM Inventory WHERE tenantId = ? AND variantId = ?;',
          [tenantId, item.variantId]
        );
        const stock = inv?.stock ?? 0;
        throw new Error(
          `Insufficient stock: ${item.variantName ?? `Variant ${item.variantId}`} (need ${item.quantity}, stock ${stock})`
        );
      }
    }

    const total = items.reduce((sum, i) => sum + i.quantity * i.price, 0);

    await txn.runAsync(
      'UPDATE OrderTable SET status = ? WHERE tenantId = ? AND id = ?;',
      ['delivered', tenantId, orderId]
    );

    await txn.runAsync(
      'UPDATE Shop SET balance = balance + ? WHERE tenantId = ? AND id = ?;',
      [total, tenantId, order.shopId]
    );

    await txn.runAsync(
      'INSERT INTO TransactionTable (tenantId, partyType, partyId, type, amount, note, date) VALUES (?, ?, ?, ?, ?, ?, ?);',
      [
        tenantId,
        'SHOP',
        order.shopId,
        'DEBIT',
        total,
        `Order #${orderId} delivered`,
        dayjs().format('YYYY-MM-DD'),
      ]
    );
  });
}

export async function getAggregatedOrderItems(date: string): Promise<
  { variantName: string; unit: string; totalQty: number }[]
> {
  if (!isValidISODate(date)) {
    throw new Error('Order date must be in YYYY-MM-DD format');
  }
  const tenantId = requireTenantId();
  return await db.getAllAsync(`
    SELECT pv.name as variantName, pv.unit, SUM(oi.quantity) as totalQty
    FROM OrderItem oi
    JOIN OrderTable o ON o.id = oi.orderId AND o.tenantId = oi.tenantId
    JOIN ProductVariant pv ON pv.id = oi.variantId AND pv.tenantId = oi.tenantId
    WHERE o.tenantId = ? AND o.date = ? AND o.status = 'draft'
    GROUP BY oi.variantId
    ORDER BY pv.name ASC;
  `, [tenantId, date]);
}

export async function getTodayOrderStats(
  tenantIdArg?: number
): Promise<{
  total: number;
  pending: number;
}> {
  const tenantId = requireTenantId(tenantIdArg);
  const today = dayjs().format('YYYY-MM-DD');
  const rows = await db.getAllAsync<{ status: string; count: number }>(`
    SELECT status, COUNT(*) as count
    FROM OrderTable
    WHERE tenantId = ? AND date = ?
    GROUP BY status;
  `, [tenantId, today]);
  let total = 0;
  let pending = 0;
  for (const row of rows) {
    total += row.count;
    if (row.status === 'draft') pending += row.count;
  }
  return { total, pending };
}
