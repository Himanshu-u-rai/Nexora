import dayjs from 'dayjs';
import { db } from '../db/db';

const CURRENT_TENANT_META_KEY = 'currentTenantId';

const DEFAULT_PROFILE_SETTINGS: Array<[string, string]> = [
  ['businessName', 'Nexora'],
  ['ownerName', ''],
  ['phone', ''],
  ['address', ''],
  ['gstNumber', ''],
];

export type Tenant = {
  id: number;
  name: string;
  createdAt: string;
};

export async function getAllTenants(): Promise<Tenant[]> {
  return await db.getAllAsync<Tenant>(
    'SELECT id, name, createdAt FROM Tenant ORDER BY name COLLATE NOCASE ASC;'
  );
}

export async function createTenant(name: string): Promise<number> {
  const cleanName = name.trim();
  if (!cleanName) {
    throw new Error('Business name is required');
  }

  const existing = await db.getFirstAsync<{ id: number }>(
    'SELECT id FROM Tenant WHERE lower(name) = lower(?);',
    [cleanName]
  );
  if (existing) {
    throw new Error('A business with this name already exists');
  }

  const result = await db.runAsync(
    'INSERT INTO Tenant (name, createdAt) VALUES (?, ?);',
    [cleanName, dayjs().toISOString()]
  );

  const tenantId = result.lastInsertRowId;
  for (const [key, value] of DEFAULT_PROFILE_SETTINGS) {
    await db.runAsync(
      'INSERT OR IGNORE INTO Settings (tenantId, key, value) VALUES (?, ?, ?);',
      [tenantId, key, value]
    );
  }

  return tenantId;
}

export async function deleteTenantById(tenantId: number): Promise<void> {
  const existing = await db.getFirstAsync<{ id: number; name: string }>(
    'SELECT id, name FROM Tenant WHERE id = ?;',
    [tenantId]
  );

  if (!existing) {
    throw new Error('Business account not found');
  }

  const countRow = await db.getFirstAsync<{ total: number }>(
    'SELECT COUNT(*) AS total FROM Tenant;'
  );

  if ((countRow?.total ?? 0) <= 1) {
    throw new Error('At least one business account must remain');
  }

  await db.runAsync('DELETE FROM Tenant WHERE id = ?;', [tenantId]);
}

export async function getPersistedTenantId(): Promise<number | null> {
  const row = await db.getFirstAsync<{ value: string }>(
    'SELECT value FROM AppMeta WHERE key = ?;',
    [CURRENT_TENANT_META_KEY]
  );

  if (!row?.value) {
    return null;
  }

  const value = Number(row.value);
  return Number.isInteger(value) && value > 0 ? value : null;
}

export async function setPersistedTenantId(tenantId: number): Promise<void> {
  await db.runAsync(
    'INSERT OR REPLACE INTO AppMeta (key, value) VALUES (?, ?);',
    [CURRENT_TENANT_META_KEY, String(tenantId)]
  );
}

export async function bootstrapTenantSelection(): Promise<{
  tenants: Tenant[];
  currentTenantId: number;
}> {
  let tenants = await getAllTenants();

  if (!tenants.length) {
    const defaultTenantId = await createTenant('Default Business');
    tenants = await getAllTenants();
    await setPersistedTenantId(defaultTenantId);
    return { tenants, currentTenantId: defaultTenantId };
  }

  const persisted = await getPersistedTenantId();
  const validPersisted = persisted
    ? tenants.find((tenant) => tenant.id === persisted)?.id ?? null
    : null;

  const selectedTenantId = validPersisted ?? tenants[0].id;
  await setPersistedTenantId(selectedTenantId);

  return { tenants, currentTenantId: selectedTenantId };
}
