import type { OrderRecord, PaymentStatus, RestaurantSettings } from '../types';

export function formatRupiah(amount: number): string {
  const num = Number.isFinite(amount) ? Math.round(amount) : 0;
  return `Rp${num.toLocaleString('id-ID')}`;
}

export function isValidProductionUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    if (!['http:', 'https:'].includes(parsed.protocol)) return false;
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host.startsWith('ais-dev-') ||
      host.startsWith('ais-pre-')
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

export function getOrderMethodLabel(method: string): string {
  switch (method) {
    case 'dine_in':
      return 'Dine-In (Makan di Tempat)';
    case 'takeaway':
      return 'Takeaway (Bawa Pulang)';
    case 'delivery':
      return 'Delivery (Pesan Antar)';
    default:
      return method;
  }
}

export function getOrderStatusLabel(status: string): string {
  switch (status) {
    case 'pending':
      return 'Menunggu Konfirmasi';
    case 'confirmed':
      return 'Dikonfirmasi';
    case 'preparing':
      return 'Sedang Disiapkan';
    case 'ready':
      return 'Siap Disajikan';
    case 'completed':
      return 'Selesai';
    case 'cancelled':
      return 'Dibatalkan';
    default:
      return status;
  }
}

export function getCashPaymentLabelByOrderMethod(orderMethod: string): string {
  if (orderMethod === 'delivery') {
    return 'COD (Bayar di Tempat)';
  }
  return 'Bayar di Kasir';
}

export function getPaymentMethodLabel(
  method: string,
  provider?: string,
  orderMethod?: string
): string {
  if (method === 'gateway') {
    if (provider === 'midtrans') return 'Pembayaran Online (Midtrans · Arsip)';
    if (provider === 'xendit') return 'Pembayaran Online (Xendit · Arsip)';
    return 'Pembayaran Online (Arsip)';
  }
  if (method === 'qris') return 'QRIS Restoran (Arsip)';

  if (orderMethod === 'delivery' || provider === 'cod') {
    return 'COD (Bayar di Tempat)';
  }
  if (orderMethod === 'dine_in' || orderMethod === 'takeaway' || provider === 'cashier') {
    return 'Bayar di Kasir';
  }
  return 'Bayar di Kasir / COD';
}

export function getPaymentStatusLabel(status: PaymentStatus | string): string {
  switch (status) {
    case 'paid':
      return 'Lunas';
    case 'failed':
      return 'Gagal';
    case 'expired':
      return 'Kedaluwarsa';
    case 'pending':
    default:
      return 'Menunggu Pembayaran';
  }
}

export function buildWhatsAppOrderMessage(order: OrderRecord, settings: RestaurantSettings): string {
  const lines: string[] = [
    `*PESANAN BARU — ${settings.restaurant_name.toUpperCase()}*`,
    `No. Pesanan: *${order.order_number}*`,
    `--------------------------------`,
    `Nama Pelanggan: ${order.customer_name}`,
    `No. WhatsApp: ${order.customer_whatsapp}`,
    `Metode Pemesanan: ${getOrderMethodLabel(order.order_method)}`,
  ];

  if (order.order_method === 'dine_in' && order.table_code) {
    const tableLabel = order.table_name
      ? `${order.table_name} (${order.table_code})`
      : `Meja ${order.table_code}`;
    lines.push(`Nomor Meja: *${tableLabel}*`);
  }

  if (order.order_method === 'delivery' && order.delivery_address) {
    lines.push(`Alamat Pengantaran: ${order.delivery_address}`);
  }

  lines.push(`--------------------------------`);
  lines.push(`*RINCIAN MENU:*`);

  order.items.forEach((item, idx) => {
    const variantPart = item.selected_option ? ` (${item.selected_option})` : '';
    lines.push(`${idx + 1}. ${item.name}${variantPart}`);
    lines.push(`   ${item.quantity} x ${formatRupiah(item.price)} = ${formatRupiah(item.subtotal)}`);
    if (item.note) {
      lines.push(`   Catatan: _${item.note}_`);
    }
  });

  lines.push(`--------------------------------`);
  lines.push(`Subtotal: ${formatRupiah(order.subtotal)}`);
  lines.push(`*Total Pembayaran: ${formatRupiah(order.total)}*`);
  lines.push(
    `Metode Pembayaran: ${getPaymentMethodLabel(
      order.payment_method,
      order.payment_provider,
      order.order_method
    )}`
  );
  lines.push(`Status Pembayaran: ${getPaymentStatusLabel(order.payment_status)}`);

  if (order.notes) {
    lines.push(`Catatan Tambahan: ${order.notes}`);
  }

  return lines.join('\n');
}

export function buildWhatsAppUrl(phoneNumber: string, message: string): string {
  const cleanPhone = phoneNumber.replace(/[^0-9]/g, '') || '6285881330390';
  return `https://wa.me/${cleanPhone}?text=${encodeURIComponent(message)}`;
}
