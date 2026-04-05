import { db } from '../db/db';
import { requireTenantId } from './tenantContext';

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

export type Transaction = {
  id: number;
  partyType: 'SHOP' | 'SUPPLIER' | 'BANK';
  partyId: number | null;
  partyName?: string | null;
  type: 'CREDIT' | 'DEBIT';
  amount: number;
  note: string | null;
  date: string;
};

export type CreateTransactionPayload = Omit<Transaction, 'id'>;

export async function getAllTransactions(
  tenantIdArg?: number
): Promise<Transaction[]> {
  const tenantId = requireTenantId(tenantIdArg);
  return await db.getAllAsync<Transaction>(
    `SELECT t.id, t.partyType, t.partyId, t.type, t.amount, t.note, t.date,
       CASE
         WHEN t.partyType = 'SHOP' THEN s.name
         WHEN t.partyType = 'SUPPLIER' THEN sup.name
         ELSE NULL
       END as partyName
     FROM TransactionTable t
     LEFT JOIN Shop s ON s.tenantId = t.tenantId AND s.id = t.partyId AND t.partyType = 'SHOP'
     LEFT JOIN Supplier sup ON sup.tenantId = t.tenantId AND sup.id = t.partyId AND t.partyType = 'SUPPLIER'
     WHERE t.tenantId = ?
     ORDER BY t.date DESC, t.id DESC;`,
    [tenantId]
  );
}

export async function getTransactionsByParty(
  partyType: 'SHOP' | 'SUPPLIER',
  partyId: number,
  tenantIdArg?: number
): Promise<Transaction[]> {
  const tenantId = requireTenantId(tenantIdArg);
  return await db.getAllAsync<Transaction>(
    `SELECT t.id, t.partyType, t.partyId, t.type, t.amount, t.note, t.date,
       CASE
         WHEN t.partyType = 'SHOP' THEN s.name
         WHEN t.partyType = 'SUPPLIER' THEN sup.name
         ELSE NULL
       END as partyName
     FROM TransactionTable t
     LEFT JOIN Shop s ON s.tenantId = t.tenantId AND s.id = t.partyId AND t.partyType = 'SHOP'
     LEFT JOIN Supplier sup ON sup.tenantId = t.tenantId AND sup.id = t.partyId AND t.partyType = 'SUPPLIER'
     WHERE t.tenantId = ? AND t.partyType = ? AND t.partyId = ?
     ORDER BY t.date DESC, t.id DESC;`,
    [tenantId, partyType, partyId]
  );
}

export async function getTransactionById(
  id: number,
  tenantIdArg?: number
): Promise<Transaction | null> {
  const tenantId = requireTenantId(tenantIdArg);
  return await db.getFirstAsync<Transaction>(
    `SELECT t.id, t.partyType, t.partyId, t.type, t.amount, t.note, t.date,
       CASE
         WHEN t.partyType = 'SHOP' THEN s.name
         WHEN t.partyType = 'SUPPLIER' THEN sup.name
         ELSE NULL
       END as partyName
     FROM TransactionTable t
     LEFT JOIN Shop s ON s.tenantId = t.tenantId AND s.id = t.partyId AND t.partyType = 'SHOP'
     LEFT JOIN Supplier sup ON sup.tenantId = t.tenantId AND sup.id = t.partyId AND t.partyType = 'SUPPLIER'
     WHERE t.tenantId = ? AND t.id = ?;`,
    [tenantId, id]
  );
}

export async function createTransaction(
  data: CreateTransactionPayload,
  tenantIdArg?: number
): Promise<number> {
  const tenantId = requireTenantId(tenantIdArg);
  if (!Number.isFinite(data.amount) || data.amount <= 0) {
    throw new Error('Transaction amount must be greater than 0');
  }
  if (!isValidISODate(data.date)) {
    throw new Error('Transaction date must be in YYYY-MM-DD format');
  }

  if (data.partyType === 'BANK') {
    if (data.partyId !== null && data.partyId !== undefined) {
      throw new Error('Bank transaction cannot have party id');
    }
  } else {
    if (!Number.isInteger(data.partyId) || (data.partyId ?? 0) <= 0) {
      throw new Error(
        data.partyType === 'SHOP'
          ? 'Shop is required for shop transactions'
          : 'Supplier is required for supplier transactions'
      );
    }

    const table = data.partyType === 'SHOP' ? 'Shop' : 'Supplier';
    const party = await db.getFirstAsync<{ id: number }>(
      `SELECT id FROM ${table} WHERE tenantId = ? AND id = ?;`,
      [tenantId, data.partyId]
    );
    if (!party) {
      throw new Error(
        data.partyType === 'SHOP' ? 'Shop not found' : 'Supplier not found'
      );
    }
  }

  const result = await db.runAsync(
    'INSERT INTO TransactionTable (tenantId, partyType, partyId, type, amount, note, date) VALUES (?, ?, ?, ?, ?, ?, ?);',
    [
      tenantId,
      data.partyType,
      data.partyId,
      data.type,
      data.amount,
      data.note?.trim() || null,
      data.date,
    ]
  );
  return result.lastInsertRowId;
}

export async function deleteTransaction(
  id: number,
  tenantIdArg?: number
): Promise<void> {
  const tenantId = requireTenantId(tenantIdArg);

  await db.withTransactionAsync(async () => {
    const txn = db;
    const existing = await txn.getFirstAsync<Transaction>(
      `SELECT id, partyType, partyId, type, amount, note, date
       FROM TransactionTable WHERE tenantId = ? AND id = ?;`,
      [tenantId, id]
    );

    if (!existing) {
      return;
    }

    if (existing.partyType === 'SHOP' && existing.partyId) {
      // DEBIT on shop = balance increased (order delivered); reverse by subtracting
      // CREDIT on shop = balance decreased (payment received); reverse by adding
      const reversal = existing.type === 'DEBIT' ? -existing.amount : existing.amount;
      await txn.runAsync(
        'UPDATE Shop SET balance = balance + ? WHERE tenantId = ? AND id = ?;',
        [reversal, tenantId, existing.partyId]
      );
    } else if (existing.partyType === 'SUPPLIER' && existing.partyId) {
      // CREDIT on supplier = balance increased (purchase); reverse by subtracting
      // DEBIT on supplier = balance decreased (payment sent); reverse by adding
      const reversal = existing.type === 'CREDIT' ? -existing.amount : existing.amount;
      await txn.runAsync(
        'UPDATE Supplier SET balance = balance + ? WHERE tenantId = ? AND id = ?;',
        [reversal, tenantId, existing.partyId]
      );
    }

    await txn.runAsync(
      'DELETE FROM TransactionTable WHERE tenantId = ? AND id = ?;',
      [tenantId, id]
    );
  });
}

export async function recordShopPayment(
  shopId: number,
  amount: number,
  note: string,
  date: string,
  tenantIdArg?: number
): Promise<void> {
  const tenantId = requireTenantId(tenantIdArg);
  if (!Number.isFinite(amount) || amount <= 0) {
    throw new Error('Payment amount must be greater than 0');
  }
  if (!isValidISODate(date)) {
    throw new Error('Payment date must be in YYYY-MM-DD format');
  }

  await db.withTransactionAsync(async () => {
    const txn = db;
    const shop = await txn.getFirstAsync<{ balance: number }>(
      'SELECT balance FROM Shop WHERE tenantId = ? AND id = ?;',
      [tenantId, shopId]
    );

    if (!shop) {
      throw new Error('Shop not found');
    }
    if (shop.balance <= 0) {
      throw new Error('No receivable is pending from this shop');
    }
    if (amount > shop.balance) {
      throw new Error('Payment exceeds outstanding shop balance');
    }

    await txn.runAsync(
      'UPDATE Shop SET balance = balance - ? WHERE tenantId = ? AND id = ?;',
      [amount, tenantId, shopId]
    );
    await txn.runAsync(
      'INSERT INTO TransactionTable (tenantId, partyType, partyId, type, amount, note, date) VALUES (?, ?, ?, ?, ?, ?, ?);',
      [tenantId, 'SHOP', shopId, 'CREDIT', amount, note?.trim() || 'Payment received', date]
    );
  });
}

export async function recordShopPayout(
  shopId: number,
  amount: number,
  note: string,
  date: string,
  tenantIdArg?: number
): Promise<void> {
  const tenantId = requireTenantId(tenantIdArg);
  if (!Number.isFinite(amount) || amount <= 0) {
    throw new Error('Payout amount must be greater than 0');
  }
  if (!isValidISODate(date)) {
    throw new Error('Payout date must be in YYYY-MM-DD format');
  }

  await db.withTransactionAsync(async () => {
    const txn = db;
    const shop = await txn.getFirstAsync<{ balance: number }>(
      'SELECT balance FROM Shop WHERE tenantId = ? AND id = ?;',
      [tenantId, shopId]
    );

    if (!shop) {
      throw new Error('Shop not found');
    }
    if (shop.balance >= 0) {
      throw new Error('No payable is pending to this shop');
    }

    const payable = Math.abs(shop.balance);
    if (amount > payable) {
      throw new Error('Payout exceeds amount payable to this shop');
    }

    await txn.runAsync(
      'UPDATE Shop SET balance = balance + ? WHERE tenantId = ? AND id = ?;',
      [amount, tenantId, shopId]
    );
    await txn.runAsync(
      'INSERT INTO TransactionTable (tenantId, partyType, partyId, type, amount, note, date) VALUES (?, ?, ?, ?, ?, ?, ?);',
      [tenantId, 'SHOP', shopId, 'DEBIT', amount, note?.trim() || 'Payment sent to shop', date]
    );
  });
}

export async function recordSupplierPayment(
  supplierId: number,
  amount: number,
  note: string,
  date: string,
  tenantIdArg?: number
): Promise<void> {
  const tenantId = requireTenantId(tenantIdArg);
  if (!Number.isFinite(amount) || amount <= 0) {
    throw new Error('Payment amount must be greater than 0');
  }
  if (!isValidISODate(date)) {
    throw new Error('Payment date must be in YYYY-MM-DD format');
  }

  await db.withTransactionAsync(async () => {
    const txn = db;
    const supplier = await txn.getFirstAsync<{ balance: number }>(
      'SELECT balance FROM Supplier WHERE tenantId = ? AND id = ?;',
      [tenantId, supplierId]
    );

    if (!supplier) {
      throw new Error('Supplier not found');
    }
    if (supplier.balance <= 0) {
      throw new Error('No payable is pending to this supplier');
    }
    if (amount > supplier.balance) {
      throw new Error('Payment exceeds outstanding supplier balance');
    }

    await txn.runAsync(
      'UPDATE Supplier SET balance = balance - ? WHERE tenantId = ? AND id = ?;',
      [amount, tenantId, supplierId]
    );
    await txn.runAsync(
      'INSERT INTO TransactionTable (tenantId, partyType, partyId, type, amount, note, date) VALUES (?, ?, ?, ?, ?, ?, ?);',
      [tenantId, 'SUPPLIER', supplierId, 'DEBIT', amount, note?.trim() || 'Supplier payment', date]
    );
  });
}

export async function recordSupplierCollection(
  supplierId: number,
  amount: number,
  note: string,
  date: string,
  tenantIdArg?: number
): Promise<void> {
  const tenantId = requireTenantId(tenantIdArg);
  if (!Number.isFinite(amount) || amount <= 0) {
    throw new Error('Collection amount must be greater than 0');
  }
  if (!isValidISODate(date)) {
    throw new Error('Collection date must be in YYYY-MM-DD format');
  }

  await db.withTransactionAsync(async () => {
    const txn = db;
    const supplier = await txn.getFirstAsync<{ balance: number }>(
      'SELECT balance FROM Supplier WHERE tenantId = ? AND id = ?;',
      [tenantId, supplierId]
    );

    if (!supplier) {
      throw new Error('Supplier not found');
    }
    if (supplier.balance >= 0) {
      throw new Error('No receivable is pending from this supplier');
    }

    const receivable = Math.abs(supplier.balance);
    if (amount > receivable) {
      throw new Error('Collection exceeds amount receivable from this supplier');
    }

    await txn.runAsync(
      'UPDATE Supplier SET balance = balance + ? WHERE tenantId = ? AND id = ?;',
      [amount, tenantId, supplierId]
    );
    await txn.runAsync(
      'INSERT INTO TransactionTable (tenantId, partyType, partyId, type, amount, note, date) VALUES (?, ?, ?, ?, ?, ?, ?);',
      [tenantId, 'SUPPLIER', supplierId, 'CREDIT', amount, note?.trim() || 'Payment received from supplier', date]
    );
  });
}

export async function getTotalPendingFromShops(
  tenantIdArg?: number
): Promise<number> {
  const tenantId = requireTenantId(tenantIdArg);
  const result = await db.getFirstAsync<{ total: number }>(
    'SELECT COALESCE(SUM(balance), 0) as total FROM Shop WHERE tenantId = ? AND balance > 0;',
    [tenantId]
  );
  return result?.total ?? 0;
}
