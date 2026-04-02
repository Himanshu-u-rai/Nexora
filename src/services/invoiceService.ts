import * as Print from 'expo-print';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import { db } from '../db/db';
import { getOrderById, getOrderItems } from './orderService';
import { getShopById } from './shopService';
import { getProfile } from './settingsService';
import { buildInvoiceHtml } from '../utils/invoiceTemplate';
import dayjs from 'dayjs';
import { requireTenantId } from './tenantContext';

export type Invoice = {
  id: number;
  orderId: number;
  filePath: string;
  createdAt: string;
};

export type InvoiceRecord = Invoice & {
  orderDate: string;
  orderStatus: 'draft' | 'delivered';
  shopName: string;
  totalAmount: number;
};

const INVOICE_DIR = `${FileSystem.documentDirectory}invoices/`;

async function ensureInvoiceDir() {
  const info = await FileSystem.getInfoAsync(INVOICE_DIR);
  if (!info.exists) {
    await FileSystem.makeDirectoryAsync(INVOICE_DIR, { intermediates: true });
  }
}

export async function getInvoiceByOrderId(
  orderId: number,
  tenantIdArg?: number
): Promise<Invoice | null> {
  const tenantId = requireTenantId(tenantIdArg);
  return await db.getFirstAsync<Invoice>(
    'SELECT id, orderId, filePath, createdAt FROM Invoice WHERE tenantId = ? AND orderId = ?;',
    [tenantId, orderId]
  );
}

export async function getAllInvoices(
  tenantIdArg?: number
): Promise<InvoiceRecord[]> {
  const tenantId = requireTenantId(tenantIdArg);
  return await db.getAllAsync<InvoiceRecord>(`
    SELECT
      inv.*,
      o.date as orderDate,
      o.status as orderStatus,
      s.name as shopName,
      COALESCE(SUM(oi.quantity * oi.price), 0) as totalAmount
    FROM Invoice inv
    JOIN OrderTable o ON o.id = inv.orderId AND o.tenantId = inv.tenantId
    JOIN Shop s ON s.id = o.shopId AND s.tenantId = o.tenantId
    LEFT JOIN OrderItem oi ON oi.orderId = o.id AND oi.tenantId = o.tenantId
    WHERE inv.tenantId = ?
    GROUP BY inv.id, inv.orderId, inv.filePath, inv.createdAt, o.date, o.status, s.name
    ORDER BY inv.createdAt DESC;
  `, [tenantId]);
}

export async function generateInvoice(
  orderId: number,
  tenantIdArg?: number
): Promise<Invoice> {
  const tenantId = requireTenantId(tenantIdArg);
  await ensureInvoiceDir();

  const order = await getOrderById(orderId, tenantId);
  if (!order) throw new Error(`Order ${orderId} not found`);

  const existingInvoice = await getInvoiceByOrderId(orderId, tenantId);

  const shop = await getShopById(order.shopId, tenantId);
  if (!shop) throw new Error(`Shop not found`);

  const items = await getOrderItems(orderId, tenantId);
  const profile = await getProfile(tenantId);
  const html = buildInvoiceHtml({ order, shop, items, profile });

  const { uri } = await Print.printToFileAsync({ html });

  const fileName = `invoice_order_${orderId}_${Date.now()}.pdf`;
  const destPath = INVOICE_DIR + fileName;

  await FileSystem.moveAsync({ from: uri, to: destPath });

  const createdAt = dayjs().toISOString();

  await db.runAsync(
    `INSERT INTO Invoice (tenantId, orderId, filePath, createdAt)
     VALUES (?, ?, ?, ?)
     ON CONFLICT(tenantId, orderId) DO UPDATE SET filePath = excluded.filePath, createdAt = excluded.createdAt;`,
    [tenantId, orderId, destPath, createdAt]
  );

  if (existingInvoice?.filePath && existingInvoice.filePath !== destPath) {
    try {
      await FileSystem.deleteAsync(existingInvoice.filePath, { idempotent: true });
    } catch {}
  }

  const invoice = await db.getFirstAsync<Invoice>(
    'SELECT id, orderId, filePath, createdAt FROM Invoice WHERE tenantId = ? AND orderId = ?;',
    [tenantId, orderId]
  );
  return invoice!;
}

export async function shareInvoice(filePath: string): Promise<void> {
  const available = await Sharing.isAvailableAsync();
  if (!available) {
    throw new Error('Sharing is not available on this device');
  }
  await Sharing.shareAsync(filePath, {
    mimeType: 'application/pdf',
    dialogTitle: 'Share Invoice',
  });
}

export async function deleteInvoice(
  id: number,
  tenantIdArg?: number
): Promise<void> {
  const tenantId = requireTenantId(tenantIdArg);
  const inv = await db.getFirstAsync<Invoice>(
    'SELECT id, orderId, filePath, createdAt FROM Invoice WHERE tenantId = ? AND id = ?;',
    [tenantId, id]
  );
  if (inv) {
    try {
      await FileSystem.deleteAsync(inv.filePath, { idempotent: true });
    } catch {}
    await db.runAsync('DELETE FROM Invoice WHERE tenantId = ? AND id = ?;', [tenantId, id]);
  }
}
