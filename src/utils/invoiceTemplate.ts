import { Order, OrderItem } from '../services/orderService';
import { Shop } from '../services/shopService';
import { UserProfile } from '../services/settingsService';
import dayjs from 'dayjs';

type InvoiceData = {
  order: Order;
  shop: Shop;
  items: OrderItem[];
  profile: UserProfile;
};

function escapeHtml(value: string | number | null | undefined): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function money(value: number): string {
  return `₹${value.toFixed(2)}`;
}

export function buildInvoiceHtml({ order, shop, items, profile }: InvoiceData): string {
  const total = items.reduce((sum, i) => sum + i.quantity * i.price, 0);
  const rows = items
    .map(
      (item, idx) => `
    <tr>
      <td class="center">${idx + 1}</td>
      <td>${escapeHtml(item.variantName ?? `Item ${item.variantId}`)}</td>
      <td style="text-align:center">${item.quantity}</td>
      <td class="right">${money(item.price)}</td>
      <td class="right">${money(item.quantity * item.price)}</td>
    </tr>`
    )
    .join('');

  const bizName = profile.businessName || 'Nexora';
  const fromLines = [
    profile.ownerName ? `Proprietor: ${escapeHtml(profile.ownerName)}` : '',
    profile.phone ? `Phone: ${escapeHtml(profile.phone)}` : '',
    profile.address ? `Address: ${escapeHtml(profile.address)}` : '',
    profile.gstNumber ? `GST: ${escapeHtml(profile.gstNumber)}` : '',
  ].filter(Boolean).join('<br/>');

  const billToLines = [
    `Shop: ${escapeHtml(shop.name)}`,
    shop.contactName ? `Retailer: ${escapeHtml(shop.contactName)}` : '',
    shop.phone ? `Phone: ${escapeHtml(shop.phone)}` : '',
    shop.address ? `Address: ${escapeHtml(shop.address)}` : '',
  ].filter(Boolean).join('<br/>');

  const generatedAt = dayjs().format('DD MMM YYYY, h:mm A');
  const deliveryDate = dayjs(order.date).format('DD MMM YYYY');
  const statusLabel = order.status === 'delivered' ? 'Delivered' : 'Pending';
  const statusClass = order.status === 'delivered' ? 'status-delivered' : 'status-pending';

  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <style>
    * { box-sizing: border-box; }
    body {
      font-family: "Helvetica Neue", Arial, sans-serif;
      margin: 28px;
      color: #111827;
      line-height: 1.35;
      font-size: 13px;
    }
    .header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      border-bottom: 2px solid #111827;
      padding-bottom: 12px;
      margin-bottom: 16px;
    }
    .company-name {
      font-size: 22px;
      font-weight: 700;
      margin: 0 0 4px;
      letter-spacing: 0.3px;
    }
    .invoice-title {
      font-size: 18px;
      font-weight: 700;
      margin: 0;
      text-transform: uppercase;
      letter-spacing: 1.2px;
    }
    .meta {
      text-align: right;
    }
    .meta-row {
      margin-bottom: 4px;
    }
    .meta-label {
      color: #4b5563;
      margin-right: 6px;
      font-weight: 600;
    }
    .status {
      display: inline-block;
      padding: 2px 10px;
      border-radius: 999px;
      font-size: 11px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.4px;
    }
    .status-delivered {
      background: #dcfce7;
      color: #166534;
    }
    .status-pending {
      background: #fef9c3;
      color: #854d0e;
    }
    .party-row {
      display: flex;
      gap: 16px;
      margin-bottom: 16px;
    }
    .party-box {
      flex: 1;
      border: 1px solid #d1d5db;
      border-radius: 8px;
      padding: 10px 12px;
      min-height: 88px;
    }
    .party-title {
      font-size: 11px;
      font-weight: 700;
      color: #4b5563;
      margin-bottom: 6px;
      text-transform: uppercase;
      letter-spacing: 0.5px;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      margin-top: 4px;
    }
    thead th {
      background: #f3f4f6;
      color: #111827;
      font-size: 12px;
      text-align: left;
      padding: 8px;
      border: 1px solid #d1d5db;
    }
    tbody td {
      padding: 8px;
      border: 1px solid #d1d5db;
      vertical-align: top;
    }
    .center { text-align: center; }
    .right { text-align: right; }
    .summary {
      margin-top: 10px;
      width: 260px;
      margin-left: auto;
      border: 1px solid #d1d5db;
      border-radius: 8px;
      overflow: hidden;
    }
    .summary-row {
      display: flex;
      justify-content: space-between;
      padding: 8px 10px;
      border-bottom: 1px solid #e5e7eb;
      background: #fff;
    }
    .summary-row:last-child {
      border-bottom: 0;
      background: #f3f4f6;
      font-weight: 700;
      font-size: 14px;
    }
    .notes {
      margin-top: 14px;
      font-size: 12px;
      color: #4b5563;
    }
    .footer {
      margin-top: 18px;
      border-top: 1px solid #e5e7eb;
      padding-top: 10px;
      font-size: 11px;
      color: #6b7280;
      text-align: center;
    }
  </style>
</head>
<body>
  <div class="header">
    <div>
      <p class="company-name">${escapeHtml(bizName)}</p>
      <p class="invoice-title">Tax Invoice</p>
    </div>
    <div class="meta">
      <div class="meta-row"><span class="meta-label">Invoice No:</span><strong>#${order.id}</strong></div>
      <div class="meta-row"><span class="meta-label">Delivery Date:</span>${deliveryDate}</div>
      <div class="meta-row"><span class="meta-label">Generated:</span>${generatedAt}</div>
      <div class="meta-row"><span class="meta-label">Status:</span><span class="status ${statusClass}">${statusLabel}</span></div>
    </div>
  </div>

  <div class="party-row">
    <div class="party-box">
      <div class="party-title">From</div>
      ${fromLines || escapeHtml(bizName)}
    </div>
    <div class="party-box">
      <div class="party-title">Bill To</div>
      ${billToLines}
    </div>
  </div>

  <table>
    <thead>
      <tr>
        <th class="center" style="width:40px">#</th>
        <th>Product</th>
        <th class="center" style="width:80px">Qty</th>
        <th class="right" style="width:120px">Rate</th>
        <th class="right" style="width:130px">Amount</th>
      </tr>
    </thead>
    <tbody>
      ${rows}
    </tbody>
  </table>

  <div class="summary">
    <div class="summary-row"><span>Subtotal</span><span>${money(total)}</span></div>
    <div class="summary-row"><span>Total Amount</span><span>${money(total)}</span></div>
  </div>

  <div class="notes">
    This is a computer-generated invoice for delivery accounting records.
  </div>

  <div class="footer">
    ${escapeHtml(bizName)} | Thank you for your business.
  </div>
</body>
</html>`;
}
