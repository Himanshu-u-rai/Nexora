import dayjs from 'dayjs';
import { db } from '../db/db';
import { requireTenantId } from './tenantContext';

export type CrateMovement = 'IN' | 'OUT';

export type SupplierCrateEntry = {
  id: number;
  supplierId: number;
  date: string;
  movement: CrateMovement;
  quantity: number;
  note: string | null;
  createdAt: string;
};

export type SupplierCrateStats = {
  totalReceived: number;
  totalReturned: number;
  outstanding: number;
};

export type SupplierCrateDailySummary = {
  date: string;
  received: number;
  returned: number;
  opening: number;
  closing: number;
};

export type SupplierCrateOutstanding = {
  supplierId: number;
  supplierName: string;
  totalReceived: number;
  totalReturned: number;
  outstanding: number;
};

export type CreateCrateEntryPayload = {
  supplierId: number;
  date: string;
  movement: CrateMovement;
  quantity: number;
  note?: string;
};

function isValidISODate(date: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return false;
  }
  const parsed = dayjs(date);
  return parsed.isValid() && parsed.format('YYYY-MM-DD') === date;
}

async function ensureSupplierExists(tenantId: number, supplierId: number) {
  const supplier = await db.getFirstAsync<{ id: number }>(
    'SELECT id FROM Supplier WHERE tenantId = ? AND id = ?;',
    [tenantId, supplierId]
  );
  if (!supplier) {
    throw new Error('Supplier not found');
  }
}

export async function getSupplierCrateStats(
  supplierId: number,
  tenantIdArg?: number
): Promise<SupplierCrateStats> {
  const tenantId = requireTenantId(tenantIdArg);
  await ensureSupplierExists(tenantId, supplierId);

  const row = await db.getFirstAsync<{
    totalReceived: number;
    totalReturned: number;
    outstanding: number;
  }>(
    `SELECT
       COALESCE(SUM(CASE WHEN movement = 'IN' THEN quantity ELSE 0 END), 0) as totalReceived,
       COALESCE(SUM(CASE WHEN movement = 'OUT' THEN quantity ELSE 0 END), 0) as totalReturned,
       COALESCE(SUM(CASE WHEN movement = 'IN' THEN quantity ELSE -quantity END), 0) as outstanding
     FROM SupplierCrateEntry
     WHERE tenantId = ? AND supplierId = ?;`,
    [tenantId, supplierId]
  );

  return {
    totalReceived: row?.totalReceived ?? 0,
    totalReturned: row?.totalReturned ?? 0,
    outstanding: row?.outstanding ?? 0,
  };
}

export async function getTotalOutstandingCrates(
  tenantIdArg?: number
): Promise<number> {
  const tenantId = requireTenantId(tenantIdArg);
  const row = await db.getFirstAsync<{ outstanding: number }>(
    `SELECT COALESCE(SUM(CASE WHEN movement = 'IN' THEN quantity ELSE -quantity END), 0) as outstanding
     FROM SupplierCrateEntry
     WHERE tenantId = ?;`,
    [tenantId]
  );
  return row?.outstanding ?? 0;
}

export async function getSupplierCrateOutstandingList(
  tenantIdArg?: number
): Promise<SupplierCrateOutstanding[]> {
  const tenantId = requireTenantId(tenantIdArg);
  return await db.getAllAsync<SupplierCrateOutstanding>(
    `SELECT
       s.id as supplierId,
       s.name as supplierName,
       COALESCE(SUM(CASE WHEN e.movement = 'IN' THEN e.quantity ELSE 0 END), 0) as totalReceived,
       COALESCE(SUM(CASE WHEN e.movement = 'OUT' THEN e.quantity ELSE 0 END), 0) as totalReturned,
       COALESCE(SUM(CASE WHEN e.movement = 'IN' THEN e.quantity ELSE -e.quantity END), 0) as outstanding
     FROM Supplier s
     LEFT JOIN SupplierCrateEntry e
       ON e.tenantId = s.tenantId
       AND e.supplierId = s.id
     WHERE s.tenantId = ?
     GROUP BY s.id, s.name
     ORDER BY s.name ASC;`,
    [tenantId]
  );
}

export async function getSupplierCrateEntries(
  supplierId: number,
  tenantIdArg?: number
): Promise<SupplierCrateEntry[]> {
  const tenantId = requireTenantId(tenantIdArg);
  await ensureSupplierExists(tenantId, supplierId);

  return await db.getAllAsync<SupplierCrateEntry>(
    `SELECT id, supplierId, date, movement, quantity, note, createdAt
     FROM SupplierCrateEntry
     WHERE tenantId = ? AND supplierId = ?
     ORDER BY date DESC, id DESC;`,
    [tenantId, supplierId]
  );
}

export async function getSupplierCrateDailySummary(
  supplierId: number,
  tenantIdArg?: number
): Promise<SupplierCrateDailySummary[]> {
  const tenantId = requireTenantId(tenantIdArg);
  await ensureSupplierExists(tenantId, supplierId);

  const rows = await db.getAllAsync<{
    date: string;
    received: number;
    returned: number;
  }>(
    `SELECT
       date,
       COALESCE(SUM(CASE WHEN movement = 'IN' THEN quantity ELSE 0 END), 0) as received,
       COALESCE(SUM(CASE WHEN movement = 'OUT' THEN quantity ELSE 0 END), 0) as returned
     FROM SupplierCrateEntry
     WHERE tenantId = ? AND supplierId = ?
     GROUP BY date
     ORDER BY date ASC;`,
    [tenantId, supplierId]
  );

  let running = 0;
  const withRunning = rows.map((row) => {
    const opening = running;
    const closing = opening + row.received - row.returned;
    running = closing;
    return {
      date: row.date,
      received: row.received,
      returned: row.returned,
      opening,
      closing,
    };
  });

  return withRunning.reverse();
}

export async function createSupplierCrateEntry(
  payload: CreateCrateEntryPayload,
  tenantIdArg?: number
): Promise<number> {
  const tenantId = requireTenantId(tenantIdArg);

  if (!Number.isInteger(payload.supplierId) || payload.supplierId <= 0) {
    throw new Error('Please select a valid supplier');
  }
  if (!isValidISODate(payload.date)) {
    throw new Error('Entry date must be in YYYY-MM-DD format');
  }
  if (!Number.isInteger(payload.quantity) || payload.quantity <= 0) {
    throw new Error('Crate quantity must be greater than 0');
  }

  let entryId = 0;
  await db.withTransactionAsync(async () => {
    const txn = db;
    const supplier = await txn.getFirstAsync<{ id: number }>(
      'SELECT id FROM Supplier WHERE tenantId = ? AND id = ?;',
      [tenantId, payload.supplierId]
    );
    if (!supplier) {
      throw new Error('Supplier not found');
    }

    if (payload.movement === 'OUT') {
      const stats = await txn.getFirstAsync<{ outstanding: number }>(
        `SELECT COALESCE(SUM(CASE WHEN movement = 'IN' THEN quantity ELSE -quantity END), 0) as outstanding
         FROM SupplierCrateEntry
         WHERE tenantId = ? AND supplierId = ? AND date <= ?;`,
        [tenantId, payload.supplierId, payload.date]
      );

      const outstanding = stats?.outstanding ?? 0;
      if (payload.quantity > outstanding) {
        throw new Error(
          `Cannot return ${payload.quantity} crates on ${payload.date}. Only ${outstanding} crates were available with you as of that date.`
        );
      }
    }

    const result = await txn.runAsync(
      `INSERT INTO SupplierCrateEntry
       (tenantId, supplierId, date, movement, quantity, note, createdAt)
       VALUES (?, ?, ?, ?, ?, ?, ?);`,
      [
        tenantId,
        payload.supplierId,
        payload.date,
        payload.movement,
        payload.quantity,
        payload.note?.trim() || null,
        new Date().toISOString(),
      ]
    );

    entryId = result.lastInsertRowId;
  });

  return entryId;
}
