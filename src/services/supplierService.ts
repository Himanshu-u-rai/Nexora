import { db } from '../db/db';
import { requireTenantId } from './tenantContext';

export type Supplier = {
  id: number;
  name: string;
  phone: string;
  address: string;
  openingBalance: number;
  balance: number;
};

function toFiniteBalance(value: number, fieldName: string): number {
  if (!Number.isFinite(value)) {
    throw new Error(`${fieldName} must be a valid number`);
  }
  return Number(value);
}

export async function getAllSuppliers(tenantIdArg?: number): Promise<Supplier[]> {
  const tenantId = requireTenantId(tenantIdArg);
  return await db.getAllAsync<Supplier>(
    'SELECT id, name, phone, address, openingBalance, balance FROM Supplier WHERE tenantId = ? ORDER BY name ASC;',
    [tenantId]
  );
}

export async function getSupplierById(
  id: number,
  tenantIdArg?: number
): Promise<Supplier | null> {
  const tenantId = requireTenantId(tenantIdArg);
  return await db.getFirstAsync<Supplier>(
    'SELECT id, name, phone, address, openingBalance, balance FROM Supplier WHERE tenantId = ? AND id = ?;',
    [tenantId, id]
  );
}

export async function createSupplier(
  data: Omit<Supplier, 'id'>,
  tenantIdArg?: number
): Promise<number> {
  const tenantId = requireTenantId(tenantIdArg);
  const name = data.name.trim();
  if (!name) {
    throw new Error('Supplier name is required');
  }

  const openingBalance = toFiniteBalance(data.openingBalance, 'Opening balance');
  const closingBalance = toFiniteBalance(data.balance, 'Closing balance');

  const result = await db.runAsync(
    'INSERT INTO Supplier (tenantId, name, phone, address, openingBalance, balance) VALUES (?, ?, ?, ?, ?, ?);',
    [
      tenantId,
      name,
      data.phone?.trim() || '',
      data.address?.trim() || '',
      openingBalance,
      closingBalance,
    ]
  );
  return result.lastInsertRowId;
}

export async function updateSupplier(
  id: number,
  data: Omit<Supplier, 'id'>,
  tenantIdArg?: number
): Promise<void> {
  const tenantId = requireTenantId(tenantIdArg);
  const name = data.name.trim();
  if (!name) {
    throw new Error('Supplier name is required');
  }

  const openingBalance = toFiniteBalance(data.openingBalance, 'Opening balance');
  const closingBalance = toFiniteBalance(data.balance, 'Closing balance');

  await db.runAsync(
    'UPDATE Supplier SET name = ?, phone = ?, address = ?, openingBalance = ?, balance = ? WHERE tenantId = ? AND id = ?;',
    [
      name,
      data.phone?.trim() || '',
      data.address?.trim() || '',
      openingBalance,
      closingBalance,
      tenantId,
      id,
    ]
  );
}

export async function deleteSupplier(id: number, tenantIdArg?: number): Promise<void> {
  const tenantId = requireTenantId(tenantIdArg);
  const supplier = await db.getFirstAsync<{ balance: number }>(
    'SELECT balance FROM Supplier WHERE tenantId = ? AND id = ?;',
    [tenantId, id]
  );
  if (!supplier) {
    return;
  }
  if (supplier.balance !== 0) {
    throw new Error('Cannot delete supplier with outstanding balance');
  }

  const purchaseRef = await db.getFirstAsync<{ count: number }>(
    'SELECT COUNT(*) as count FROM SupplierPurchase WHERE tenantId = ? AND supplierId = ?;',
    [tenantId, id]
  );
  if ((purchaseRef?.count ?? 0) > 0) {
    throw new Error('Cannot delete supplier with purchase history');
  }

  const txnRef = await db.getFirstAsync<{ count: number }>(
    "SELECT COUNT(*) as count FROM TransactionTable WHERE tenantId = ? AND partyType = 'SUPPLIER' AND partyId = ?;",
    [tenantId, id]
  );
  if ((txnRef?.count ?? 0) > 0) {
    throw new Error('Cannot delete supplier with transaction history');
  }

  await db.runAsync('DELETE FROM Supplier WHERE tenantId = ? AND id = ?;', [tenantId, id]);
}

export async function adjustSupplierBalance(
  supplierId: number,
  amount: number,
  tenantIdArg?: number
): Promise<void> {
  const tenantId = requireTenantId(tenantIdArg);
  await db.runAsync(
    'UPDATE Supplier SET balance = balance + ? WHERE tenantId = ? AND id = ?;',
    [amount, tenantId, supplierId]
  );
}
