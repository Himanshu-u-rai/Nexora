import { db } from '../db/db';
import { requireTenantId } from './tenantContext';

export type ProductVariant = {
  id: number;
  name: string;
  unit: string;
  size: number | null;
  basePrice: number;
};

export async function getAllVariants(
  tenantIdArg?: number
): Promise<ProductVariant[]> {
  const tenantId = requireTenantId(tenantIdArg);
  return await db.getAllAsync<ProductVariant>(
    'SELECT id, name, unit, size, basePrice FROM ProductVariant WHERE tenantId = ? ORDER BY name ASC;',
    [tenantId]
  );
}

export async function getVariantById(
  id: number,
  tenantIdArg?: number
): Promise<ProductVariant | null> {
  const tenantId = requireTenantId(tenantIdArg);
  return await db.getFirstAsync<ProductVariant>(
    'SELECT id, name, unit, size, basePrice FROM ProductVariant WHERE tenantId = ? AND id = ?;',
    [tenantId, id]
  );
}

export async function createVariant(
  data: Omit<ProductVariant, 'id'>,
  tenantIdArg?: number
): Promise<number> {
  const tenantId = requireTenantId(tenantIdArg);
  const name = data.name.trim();
  if (!name) {
    throw new Error('Product name is required');
  }
  if (!data.unit.trim()) {
    throw new Error('Product unit is required');
  }
  if (!Number.isFinite(data.basePrice) || data.basePrice < 0) {
    throw new Error('Base price must be 0 or more');
  }

  const result = await db.runAsync(
    'INSERT INTO ProductVariant (tenantId, name, unit, size, basePrice) VALUES (?, ?, ?, ?, ?);',
    [tenantId, name, data.unit.trim(), data.size, data.basePrice]
  );
  // Also create inventory row
  await db.runAsync(
    'INSERT OR IGNORE INTO Inventory (tenantId, variantId, stock) VALUES (?, ?, 0);',
    [tenantId, result.lastInsertRowId]
  );
  return result.lastInsertRowId;
}

export async function updateVariant(
  id: number,
  data: Omit<ProductVariant, 'id'>,
  tenantIdArg?: number
): Promise<void> {
  const tenantId = requireTenantId(tenantIdArg);
  const name = data.name.trim();
  if (!name) {
    throw new Error('Product name is required');
  }
  if (!data.unit.trim()) {
    throw new Error('Product unit is required');
  }
  if (!Number.isFinite(data.basePrice) || data.basePrice < 0) {
    throw new Error('Base price must be 0 or more');
  }

  await db.runAsync(
    'UPDATE ProductVariant SET name = ?, unit = ?, size = ?, basePrice = ? WHERE tenantId = ? AND id = ?;',
    [name, data.unit.trim(), data.size, data.basePrice, tenantId, id]
  );
}

export async function deleteVariant(id: number, tenantIdArg?: number): Promise<void> {
  const tenantId = requireTenantId(tenantIdArg);
  const inventory = await db.getFirstAsync<{ stock: number }>(
    'SELECT stock FROM Inventory WHERE tenantId = ? AND variantId = ?;',
    [tenantId, id]
  );
  if ((inventory?.stock ?? 0) > 0) {
    throw new Error('Cannot delete product while stock is still available');
  }

  const orderRef = await db.getFirstAsync<{ count: number }>(
    'SELECT COUNT(*) as count FROM OrderItem WHERE tenantId = ? AND variantId = ?;',
    [tenantId, id]
  );
  if ((orderRef?.count ?? 0) > 0) {
    throw new Error('Cannot delete product with order history');
  }

  const purchaseRef = await db.getFirstAsync<{ count: number }>(
    'SELECT COUNT(*) as count FROM PurchaseItem WHERE tenantId = ? AND variantId = ?;',
    [tenantId, id]
  );
  if ((purchaseRef?.count ?? 0) > 0) {
    throw new Error('Cannot delete product with purchase history');
  }

  await db.runAsync('DELETE FROM ProductVariant WHERE tenantId = ? AND id = ?;', [tenantId, id]);
}
