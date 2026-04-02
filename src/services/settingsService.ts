import { db } from '../db/db';
import { requireTenantId } from './tenantContext';

export type UserProfile = {
  businessName: string;
  ownerName: string;
  phone: string;
  address: string;
  gstNumber: string;
};

export async function getProfile(tenantIdArg?: number): Promise<UserProfile> {
  const tenantId = requireTenantId(tenantIdArg);

  const rows = await db.getAllAsync<{ key: string; value: string }>(
    'SELECT key, value FROM Settings WHERE tenantId = ?;',
    [tenantId]
  );
  const map: Record<string, string> = {};
  for (const row of rows) {
    map[row.key] = row.value;
  }
  return {
    businessName: map['businessName'] ?? 'Nexora',
    ownerName: map['ownerName'] ?? '',
    phone: map['phone'] ?? '',
    address: map['address'] ?? '',
    gstNumber: map['gstNumber'] ?? '',
  };
}

export async function updateProfile(
  profile: UserProfile,
  tenantIdArg?: number
): Promise<void> {
  const tenantId = requireTenantId(tenantIdArg);
  const entries = Object.entries(profile) as [string, string][];
  for (const [key, value] of entries) {
    await db.runAsync(
      'INSERT OR REPLACE INTO Settings (tenantId, key, value) VALUES (?, ?, ?);',
      [tenantId, key, value]
    );
  }
}

export async function getSetting(
  key: string,
  tenantIdArg?: number
): Promise<string> {
  const tenantId = requireTenantId(tenantIdArg);
  const row = await db.getFirstAsync<{ value: string }>(
    'SELECT value FROM Settings WHERE tenantId = ? AND key = ?;',
    [tenantId, key]
  );
  return row?.value ?? '';
}

export async function setSetting(
  key: string,
  value: string,
  tenantIdArg?: number
): Promise<void> {
  const tenantId = requireTenantId(tenantIdArg);
  await db.runAsync(
    'INSERT OR REPLACE INTO Settings (tenantId, key, value) VALUES (?, ?, ?);',
    [tenantId, key, value]
  );
}
