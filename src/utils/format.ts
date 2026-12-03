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

export function getPaymentMethodLabel(method: string, provider?: string): string {
  if (method === 'gateway') {
    if (provider === 'midtrans') return 'Pembayaran Online (Midtrans)';
    if (provider === 'xendit') return 'Pembayaran Online (Xendit)';
    return 'Pembayaran Online (Payment Gateway)';
  }
  if (method === 'qris') return 'QRIS Restoran';
  return 'COD / Bayar di Kasir';
}

export function getPaymentStatusLabel(status: PaymentStatus | string): string {
  switch (status) {
    case 'paid':
      return 'Berhasil';
    case 'failed':
      return 'Gagal';
    case 'expired':
      return 'Kedaluwarsa';
    case 'pending':
    default:
      return 'Menunggu';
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
  lines.push(`Metode Pembayaran: ${getPaymentMethodLabel(order.payment_method, order.payment_provider)}`);
  lines.push(`Status Pembayaran: ${getPaymentStatusLabel(order.payment_status)}`);

  if (order.notes) {
    lines.push(`Catatan Tambahan: ${order.notes}`);
  }

  if (order.payment_method === 'qris') {
    lines.push('');
    lines.push('_Saya memilih pembayaran QRIS dan akan melampirkan bukti transfer di chat ini._');
  }

  return lines.join('\n');
}

export function buildWhatsAppUrl(phoneNumber: string, message: string): string {
  const cleanPhone = phoneNumber.replace(/[^0-9]/g, '') || '6285881330390';
  return `https://wa.me/${cleanPhone}?text=${encodeURIComponent(message)}`;
}
