import { db } from '../db/db';
import { requireTenantId } from './tenantContext';

export type VariantPricePreset = {
  variantId: number;
  variantName: string;
  unit: string;
  basePrice: number;
  presetPrice: number | null;
};

export type VariantPriceUpdate = {
  variantId: number;
  price: number | null;
};

function validatePrice(price: number | null) {
  if (price === null) {
    return;
  }
  if (!Number.isFinite(price) || price < 0) {
    throw new Error('Preset price must be 0 or more');
  }
}

async function ensureShopExists(tenantId: number, shopId: number) {
  const shop = await db.getFirstAsync<{ id: number }>(
    'SELECT id FROM Shop WHERE tenantId = ? AND id = ?;',
    [tenantId, shopId]
  );
  if (!shop) {
    throw new Error('Shop not found');
  }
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

async function getVariantIdSet(tenantId: number): Promise<Set<number>> {
  const rows = await db.getAllAsync<{ id: number }>(
    'SELECT id FROM ProductVariant WHERE tenantId = ?;',
    [tenantId]
  );
  return new Set(rows.map((row) => row.id));
}

export async function getShopVariantPriceMap(
  shopId: number,
  tenantIdArg?: number
): Promise<Record<number, number>> {
  const tenantId = requireTenantId(tenantIdArg);
  await ensureShopExists(tenantId, shopId);

  const rows = await db.getAllAsync<{ variantId: number; price: number }>(
    'SELECT variantId, price FROM ShopVariantPrice WHERE tenantId = ? AND shopId = ?;',
    [tenantId, shopId]
  );

  return rows.reduce<Record<number, number>>((acc, row) => {
    acc[row.variantId] = row.price;
    return acc;
  }, {});
}

export async function getSupplierVariantPriceMap(
  supplierId: number,
  tenantIdArg?: number
): Promise<Record<number, number>> {
  const tenantId = requireTenantId(tenantIdArg);
  await ensureSupplierExists(tenantId, supplierId);

  const rows = await db.getAllAsync<{ variantId: number; price: number }>(
    'SELECT variantId, price FROM SupplierVariantPrice WHERE tenantId = ? AND supplierId = ?;',
    [tenantId, supplierId]
  );

  return rows.reduce<Record<number, number>>((acc, row) => {
    acc[row.variantId] = row.price;
    return acc;
  }, {});
}

export async function getShopVariantPriceRows(
  shopId: number,
  tenantIdArg?: number
): Promise<VariantPricePreset[]> {
  const tenantId = requireTenantId(tenantIdArg);
  await ensureShopExists(tenantId, shopId);

  return await db.getAllAsync<VariantPricePreset>(
    `SELECT
      pv.id as variantId,
      pv.name as variantName,
      pv.unit as unit,
      pv.basePrice as basePrice,
      svp.price as presetPrice
    FROM ProductVariant pv
    LEFT JOIN ShopVariantPrice svp
      ON svp.tenantId = pv.tenantId
      AND svp.shopId = ?
      AND svp.variantId = pv.id
    WHERE pv.tenantId = ?
    ORDER BY pv.name ASC;`,
    [shopId, tenantId]
  );
}

export async function getSupplierVariantPriceRows(
  supplierId: number,
  tenantIdArg?: number
): Promise<VariantPricePreset[]> {
  const tenantId = requireTenantId(tenantIdArg);
  await ensureSupplierExists(tenantId, supplierId);

  return await db.getAllAsync<VariantPricePreset>(
    `SELECT
      pv.id as variantId,
      pv.name as variantName,
      pv.unit as unit,
      pv.basePrice as basePrice,
      svp.price as presetPrice
    FROM ProductVariant pv
    LEFT JOIN SupplierVariantPrice svp
      ON svp.tenantId = pv.tenantId
      AND svp.supplierId = ?
      AND svp.variantId = pv.id
    WHERE pv.tenantId = ?
    ORDER BY pv.name ASC;`,
    [supplierId, tenantId]
  );
}

export async function saveShopVariantPrices(
  shopId: number,
  updates: VariantPriceUpdate[],
  tenantIdArg?: number
): Promise<void> {
  const tenantId = requireTenantId(tenantIdArg);
  await ensureShopExists(tenantId, shopId);

  const variantIds = await getVariantIdSet(tenantId);
  const now = new Date().toISOString();

  for (const update of updates) {
    if (!variantIds.has(update.variantId)) {
      throw new Error(`Invalid product selected: ${update.variantId}`);
    }
    validatePrice(update.price);
  }

  await db.withTransactionAsync(async () => {
    for (const update of updates) {
      if (update.price === null) {
        await db.runAsync(
          'DELETE FROM ShopVariantPrice WHERE tenantId = ? AND shopId = ? AND variantId = ?;',
          [tenantId, shopId, update.variantId]
        );
      } else {
        await db.runAsync(
          `INSERT INTO ShopVariantPrice (tenantId, shopId, variantId, price, updatedAt)
           VALUES (?, ?, ?, ?, ?)
           ON CONFLICT(tenantId, shopId, variantId)
           DO UPDATE SET price = excluded.price, updatedAt = excluded.updatedAt;`,
          [tenantId, shopId, update.variantId, update.price, now]
        );
      }
    }
  });
}

export async function saveSupplierVariantPrices(
  supplierId: number,
  updates: VariantPriceUpdate[],
  tenantIdArg?: number
): Promise<void> {
  const tenantId = requireTenantId(tenantIdArg);
  await ensureSupplierExists(tenantId, supplierId);

  const variantIds = await getVariantIdSet(tenantId);
  const now = new Date().toISOString();

  for (const update of updates) {
    if (!variantIds.has(update.variantId)) {
      throw new Error(`Invalid product selected: ${update.variantId}`);
    }
    validatePrice(update.price);
  }

  await db.withTransactionAsync(async () => {
    for (const update of updates) {
      if (update.price === null) {
        await db.runAsync(
          'DELETE FROM SupplierVariantPrice WHERE tenantId = ? AND supplierId = ? AND variantId = ?;',
          [tenantId, supplierId, update.variantId]
        );
      } else {
        await db.runAsync(
          `INSERT INTO SupplierVariantPrice (tenantId, supplierId, variantId, price, updatedAt)
           VALUES (?, ?, ?, ?, ?)
           ON CONFLICT(tenantId, supplierId, variantId)
           DO UPDATE SET price = excluded.price, updatedAt = excluded.updatedAt;`,
          [tenantId, supplierId, update.variantId, update.price, now]
        );
      }
    }
  });
}
