import { db } from '../db/db';
import { requireTenantId } from './tenantContext';

export type Shop = {
  id: number;
  name: string;
  contactName: string | null;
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

export async function getAllShops(tenantIdArg?: number): Promise<Shop[]> {
  const tenantId = requireTenantId(tenantIdArg);
  return await db.getAllAsync<Shop>(
    'SELECT id, name, contactName, phone, address, openingBalance, balance FROM Shop WHERE tenantId = ? ORDER BY name ASC;',
    [tenantId]
  );
}

export async function getShopById(
  id: number,
  tenantIdArg?: number
): Promise<Shop | null> {
  const tenantId = requireTenantId(tenantIdArg);
  return await db.getFirstAsync<Shop>(
    'SELECT id, name, contactName, phone, address, openingBalance, balance FROM Shop WHERE tenantId = ? AND id = ?;',
    [tenantId, id]
  );
}

export async function createShop(
  data: Omit<Shop, 'id'>,
  tenantIdArg?: number
): Promise<number> {
  const tenantId = requireTenantId(tenantIdArg);
  const name = data.name.trim();
  if (!name) {
    throw new Error('Shop name is required');
  }

  const openingBalance = toFiniteBalance(data.openingBalance, 'Opening balance');
  const closingBalance = toFiniteBalance(data.balance, 'Closing balance');

  const result = await db.runAsync(
    'INSERT INTO Shop (tenantId, name, contactName, phone, address, openingBalance, balance) VALUES (?, ?, ?, ?, ?, ?, ?);',
    [
      tenantId,
      name,
      data.contactName?.trim() || null,
      data.phone?.trim() || '',
      data.address?.trim() || '',
      openingBalance,
      closingBalance,
    ]
  );
  return result.lastInsertRowId;
}

export async function updateShop(
  id: number,
  data: Omit<Shop, 'id'>,
  tenantIdArg?: number
): Promise<void> {
  const tenantId = requireTenantId(tenantIdArg);
  const name = data.name.trim();
  if (!name) {
    throw new Error('Shop name is required');
  }

  const openingBalance = toFiniteBalance(data.openingBalance, 'Opening balance');
  const closingBalance = toFiniteBalance(data.balance, 'Closing balance');

  await db.runAsync(
    'UPDATE Shop SET name = ?, contactName = ?, phone = ?, address = ?, openingBalance = ?, balance = ? WHERE tenantId = ? AND id = ?;',
    [
      name,
      data.contactName?.trim() || null,
      data.phone?.trim() || '',
      data.address?.trim() || '',
      openingBalance,
      closingBalance,
      tenantId,
      id,
    ]
  );
}

export async function deleteShop(id: number, tenantIdArg?: number): Promise<void> {
  const tenantId = requireTenantId(tenantIdArg);
  const shop = await db.getFirstAsync<{ balance: number }>(
    'SELECT balance FROM Shop WHERE tenantId = ? AND id = ?;',
    [tenantId, id]
  );
  if (!shop) {
    return;
  }
  if (shop.balance !== 0) {
    throw new Error('Cannot delete shop with outstanding balance');
  }

  const orderRef = await db.getFirstAsync<{ count: number }>(
    'SELECT COUNT(*) as count FROM OrderTable WHERE tenantId = ? AND shopId = ?;',
    [tenantId, id]
  );
  if ((orderRef?.count ?? 0) > 0) {
    throw new Error('Cannot delete shop with order history');
  }

  const txnRef = await db.getFirstAsync<{ count: number }>(
    "SELECT COUNT(*) as count FROM TransactionTable WHERE tenantId = ? AND partyType = 'SHOP' AND partyId = ?;",
    [tenantId, id]
  );
  if ((txnRef?.count ?? 0) > 0) {
    throw new Error('Cannot delete shop with transaction history');
  }

  await db.runAsync('DELETE FROM Shop WHERE tenantId = ? AND id = ?;', [tenantId, id]);
}

export async function adjustShopBalance(
  shopId: number,
  amount: number,
  tenantIdArg?: number
): Promise<void> {
  const tenantId = requireTenantId(tenantIdArg);
  await db.runAsync(
    'UPDATE Shop SET balance = balance + ? WHERE tenantId = ? AND id = ?;',
    [amount, tenantId, shopId]
  );
}

export async function getShopsWithOutstandingBalance(
  tenantIdArg?: number
): Promise<Shop[]> {
  const tenantId = requireTenantId(tenantIdArg);
  return await db.getAllAsync<Shop>(
    'SELECT id, name, contactName, phone, address, openingBalance, balance FROM Shop WHERE tenantId = ? AND balance != 0 ORDER BY balance ASC;',
    [tenantId]
  );
}
