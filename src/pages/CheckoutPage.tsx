import { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import {
  Banknote,
  CheckCircle2,
  Copy,
  Loader2,
  Lock,
  MessageCircle,
  Store,
  Truck,
} from 'lucide-react';
import type {
  CartItem,
  OrderMethod,
  OrderRecord,
  PaymentStatus,
  RestaurantSettings,
  TableRecord,
} from '../types';
import {
  buildWhatsAppOrderMessage,
  buildWhatsAppUrl,
  formatRupiah,
  getCashPaymentLabelByOrderMethod,
  getOrderMethodLabel,
  getPaymentMethodLabel,
  getPaymentStatusLabel,
} from '../utils/format';
import type { AppView } from '../components/Navbar';

interface CheckoutPageProps {
  cart: CartItem[];
  activeTable: TableRecord | null;
  settings: RestaurantSettings;
  onOrderComplete: () => void;
  onNavigate: (view: AppView) => void;
}

function PaymentStatusBadge({ status }: { status: PaymentStatus }) {
  const styles: Record<PaymentStatus, string> = {
    pending: 'border-amber-200 bg-amber-50 text-amber-800',
    paid: 'border-emerald-200 bg-emerald-50 text-emerald-800',
    failed: 'border-red-200 bg-red-50 text-red-800',
    expired: 'border-stone-300 bg-stone-100 text-stone-700',
  };

  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-md border text-xs font-semibold ${
        styles[status] || styles.pending
      }`}
    >
      {getPaymentStatusLabel(status)}
    </span>
  );
}

export function CheckoutPage({
  cart,
  activeTable,
  settings,
  onOrderComplete,
  onNavigate,
}: CheckoutPageProps) {
  const [customerName, setCustomerName] = useState('');
  const [customerWhatsapp, setCustomerWhatsapp] = useState('');
  const [orderMethod, setOrderMethod] = useState<OrderMethod>(activeTable ? 'dine_in' : 'takeaway');
  const [manualTableCode, setManualTableCode] = useState('');
  const [availableTables, setAvailableTables] = useState<TableRecord[]>([]);
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [confirmedOrder, setConfirmedOrder] = useState<OrderRecord | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (activeTable) {
      setOrderMethod('dine_in');
    }
  }, [activeTable]);

  useEffect(() => {
    fetch('/api/tables')
      .then((res) => (res.ok ? res.json() : []))
      .then((rows: TableRecord[]) => {
        setAvailableTables(rows);
        if (!activeTable && rows.length > 0 && !manualTableCode) {
          setManualTableCode(rows[0].code);
        }
      })
      .catch(() => {});
  }, [activeTable, manualTableCode]);

  const effectiveOrderMethod: OrderMethod = activeTable ? 'dine_in' : orderMethod;
  const cashLabel = getCashPaymentLabelByOrderMethod(effectiveOrderMethod);
  const subtotal = cart.reduce((sum, item) => sum + item.menu.price * item.quantity, 0);

  if (confirmedOrder) {
    const waMessage = buildWhatsAppOrderMessage(confirmedOrder, settings);
    const waUrl = buildWhatsAppUrl(settings.whatsapp_number, waMessage);
    const paymentLabel = getPaymentMethodLabel(
      confirmedOrder.payment_method,
      confirmedOrder.payment_provider,
      confirmedOrder.order_method
    );

    const handleCopy = async () => {
      try {
        await navigator.clipboard.writeText(waMessage);
        setCopied(true);
        setTimeout(() => setCopied(false), 2500);
      } catch {
        setCopied(false);
      }
    };

    return (
      <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6 pb-20">
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
          className="rounded-2xl border border-[#E2E6DF] bg-white p-6 sm:p-10 space-y-6"
        >
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-start gap-4">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#14452F]/10 text-[#14452F]">
                <CheckCircle2 className="h-6 w-6" />
              </div>
              <div>
                <p className="text-xs font-medium text-[#8C6D2E]">Pesanan Tersimpan</p>
                <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[#1A241E]">
                  Konfirmasi Pesanan via WhatsApp
                </h1>
                <p className="mt-1.5 text-sm text-[#5A6960]">
                  Nomor pesanan Anda adalah{' '}
                  <strong className="font-mono text-[#14452F] tabular-nums">
                    {confirmedOrder.order_number}
                  </strong>
                  .
                </p>
              </div>
            </div>
            <PaymentStatusBadge status={confirmedOrder.payment_status} />
          </div>

          {/* Cash Payment Summary Banner */}
          <div className="rounded-2xl border border-[#14452F]/25 bg-[#F2F4F0] p-5 flex items-start gap-3.5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#14452F] text-white">
              {confirmedOrder.order_method === 'delivery' ? (
                <Truck className="h-5 w-5" />
              ) : (
                <Banknote className="h-5 w-5" />
              )}
            </div>
            <div className="space-y-1">
              <p className="text-xs font-semibold text-[#8C6D2E]">Pembayaran Tunai</p>
              <p className="text-sm sm:text-base font-semibold text-[#14452F]">{paymentLabel}</p>
              <p className="text-xs sm:text-sm text-[#5A6960] leading-relaxed">
                {confirmedOrder.order_method === 'delivery'
                  ? 'Silakan siapkan pembayaran tunai saat kurir mengantarkan pesanan ke alamat Anda.'
                  : 'Silakan lakukan pembayaran tunai langsung di kasir Nirwana River Cafe & Resto.'}
              </p>
            </div>
          </div>

          {/* Order Summary Breakdown */}
          <div className="rounded-xl border border-[#E2E6DF] bg-[#FAF9F6] p-5 space-y-3 text-sm">
            <div className="flex justify-between gap-4">
              <span className="text-[#5A6960]">Pelanggan</span>
              <span className="font-medium text-[#1A241E] text-right">
                {confirmedOrder.customer_name} · {confirmedOrder.customer_whatsapp}
              </span>
            </div>
            <div className="flex justify-between gap-4">
              <span className="text-[#5A6960]">Metode Layanan</span>
              <span className="font-medium text-[#1A241E] text-right">
                {getOrderMethodLabel(confirmedOrder.order_method)}
                {confirmedOrder.table_code
                  ? ` · ${confirmedOrder.table_name || confirmedOrder.table_code} (${confirmedOrder.table_code})`
                  : ''}
              </span>
            </div>
            {confirmedOrder.delivery_address && (
              <div className="flex justify-between gap-4">
                <span className="text-[#5A6960]">Alamat Pengantaran</span>
                <span className="font-medium text-[#1A241E] text-right max-w-xs">
                  {confirmedOrder.delivery_address}
                </span>
              </div>
            )}
            <div className="flex justify-between items-center gap-4">
              <span className="text-[#5A6960]">Metode Pembayaran</span>
              <div className="flex items-center gap-2">
                <span className="font-semibold text-[#14452F]">{paymentLabel}</span>
                <PaymentStatusBadge status={confirmedOrder.payment_status} />
              </div>
            </div>

            <div className="border-t border-[#E2E6DF] pt-3 space-y-2">
              {confirmedOrder.items.map((item, idx) => (
                <div key={`${item.menu_id}-${idx}`} className="flex justify-between gap-4">
                  <div className="text-[#1A241E]">
                    <span>
                      {item.quantity}x {item.name}
                    </span>
                    {item.selected_option && (
                      <span className="text-xs text-[#5A6960]"> ({item.selected_option})</span>
                    )}
                    {item.note && (
                      <p className="text-xs text-[#5A6960]">Catatan: {item.note}</p>
                    )}
                  </div>
                  <span className="font-mono text-[#1A241E] tabular-nums shrink-0">
                    {formatRupiah(item.subtotal)}
                  </span>
                </div>
              ))}
            </div>

            <div className="border-t border-[#E2E6DF] pt-3 flex justify-between items-center">
              <span className="font-semibold text-[#1A241E]">Total Pembayaran</span>
              <span className="font-mono text-lg font-semibold text-[#14452F] tabular-nums">
                {formatRupiah(confirmedOrder.total)}
              </span>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-3">
            <motion.a
              href={waUrl}
              target="_blank"
              rel="noopener noreferrer"
              whileTap={{ scale: 0.98 }}
              className="flex-1 inline-flex min-h-[48px] items-center justify-center gap-2 rounded-lg bg-[#14452F] px-6 py-3 text-sm font-semibold text-white hover:bg-[#0E3423] transition-colors"
            >
              <MessageCircle className="h-4 w-4" />
              <span>Kirim ke WhatsApp ({settings.whatsapp_display})</span>
            </motion.a>

            <motion.button
              type="button"
              whileTap={{ scale: 0.98 }}
              onClick={handleCopy}
              className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-lg border border-[#E2E6DF] bg-white px-5 py-3 text-sm font-semibold text-[#1A241E] hover:bg-[#F2F4F0] transition-colors cursor-pointer"
            >
              <Copy className="h-4 w-4" />
              <span>{copied ? 'Tersalin' : 'Salin Rincian'}</span>
            </motion.button>
          </div>

          <div className="pt-2 text-center">
            <button
              type="button"
              onClick={() => {
                setConfirmedOrder(null);
                onNavigate('menu');
              }}
              className="text-sm font-medium text-[#14452F] hover:underline cursor-pointer"
            >
              Kembali ke Daftar Menu
            </button>
          </div>
        </motion.div>
      </div>
    );
  }

  if (cart.length === 0) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16 sm:px-6 text-center">
        <div className="rounded-2xl border border-[#E2E6DF] bg-white px-6 py-14 space-y-4">
          <h1 className="font-display text-2xl font-semibold text-[#1A241E]">
            Belum Ada Item untuk Checkout
          </h1>
          <p className="text-sm text-[#5A6960]">
            Silakan pilih hidangan dari daftar menu kami terlebih dahulu.
          </p>
          <button
            type="button"
            onClick={() => onNavigate('menu')}
            className="min-h-[46px] px-6 py-2.5 rounded-lg bg-[#14452F] text-white text-sm font-semibold hover:bg-[#0E3423] cursor-pointer"
          >
            Lihat Menu
          </button>
        </div>
      </div>
    );
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    const finalTableCode = activeTable
      ? activeTable.code
      : effectiveOrderMethod === 'dine_in'
      ? manualTableCode
      : null;

    setSubmitting(true);
    try {
      const response = await fetch('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customer_name: customerName,
          customer_whatsapp: customerWhatsapp,
          order_method: effectiveOrderMethod,
          table_code: finalTableCode,
          delivery_address: effectiveOrderMethod === 'delivery' ? deliveryAddress : null,
          payment_method: 'cod',
          notes,
          items: cart.map((entry) => ({
            menu_id: entry.menu.id,
            quantity: entry.quantity,
            selected_option: entry.selectedOption,
            note: entry.note,
          })),
        }),
      });

      const data = await response.json();
      if (!response.ok) {
        setErrorMsg(data.error || 'Gagal menyimpan pesanan.');
        return;
      }

      setConfirmedOrder(data as OrderRecord);
      onOrderComplete();
    } catch {
      setErrorMsg('Terjadi kesalahan jaringan saat memproses pesanan.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 pb-20">
      <div className="pb-6 border-b border-[#E2E6DF]">
        <p className="text-xs font-medium text-[#8C6D2E] mb-1">Langkah Terakhir</p>
        <h1 className="font-display text-3xl font-semibold text-[#1A241E]">Checkout Pesanan</h1>
      </div>

      <form onSubmit={handleSubmit} className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-12">
        <div className="lg:col-span-7 space-y-6">
          {errorMsg && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
              {errorMsg}
            </div>
          )}

          {/* Customer Info */}
          <section className="rounded-xl border border-[#E2E6DF] bg-white p-6 space-y-4">
            <h2 className="font-display text-xl font-semibold text-[#1A241E]">Data Pelanggan</h2>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="cust-name" className="block text-sm font-medium text-[#1A241E] mb-1.5">
                  Nama Pelanggan
                </label>
                <input
                  id="cust-name"
                  type="text"
                  required
                  minLength={2}
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="Nama lengkap Anda"
                  className="w-full min-h-[44px] rounded-lg border border-[#E2E6DF] bg-[#FAF9F6] px-3.5 py-2 text-sm text-[#1A241E] focus:border-[#14452F] focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="cust-wa" className="block text-sm font-medium text-[#1A241E] mb-1.5">
                  Nomor WhatsApp
                </label>
                <input
                  id="cust-wa"
                  type="tel"
                  required
                  value={customerWhatsapp}
                  onChange={(e) => setCustomerWhatsapp(e.target.value)}
                  placeholder="Contoh: 085812345678"
                  className="w-full min-h-[44px] rounded-lg border border-[#E2E6DF] bg-[#FAF9F6] px-3.5 py-2 text-sm font-mono text-[#1A241E] focus:border-[#14452F] focus:bg-white focus:outline-none"
                />
              </div>
            </div>
          </section>

          {/* Order Method & Table Identity */}
          <section className="rounded-xl border border-[#E2E6DF] bg-white p-6 space-y-4">
            <h2 className="font-display text-xl font-semibold text-[#1A241E]">Metode Pemesanan</h2>

            {activeTable ? (
              <div className="rounded-xl border border-[#14452F]/30 bg-[#F2F4F0] p-4 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-[#14452F]">
                    Dine-In · Makan di Tempat
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#14452F]">
                    <Lock className="h-3.5 w-3.5" />
                    <span>Meja Terkunci dari QR</span>
                  </span>
                </div>
                <div className="flex items-center justify-between rounded-lg border border-[#E2E6DF] bg-white px-4 py-3">
                  <span className="text-sm text-[#5A6960]">Identitas Meja</span>
                  <span className="font-mono text-sm font-semibold text-[#1A241E] tabular-nums">
                    {activeTable.name} ({activeTable.code})
                  </span>
                </div>
                <p className="text-xs text-[#5A6960]">
                  Nomor meja terdeteksi otomatis dari QR meja Anda dan akan langsung disertakan pada pesanan kasir &amp; WhatsApp.
                </p>
              </div>
            ) : (
              <>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  {(
                    [
                      { id: 'dine_in', label: 'Dine-In', desc: 'Makan di tempat' },
                      { id: 'takeaway', label: 'Take Away', desc: 'Ambil di kasir' },
                      { id: 'delivery', label: 'Delivery', desc: 'Pesan antar' },
                    ] as const
                  ).map((opt) => (
                    <motion.button
                      key={opt.id}
                      type="button"
                      whileTap={{ scale: 0.98 }}
                      onClick={() => setOrderMethod(opt.id)}
                      className={`min-h-[60px] rounded-xl border p-3.5 text-left transition-colors cursor-pointer ${
                        orderMethod === opt.id
                          ? 'border-[#14452F] bg-[#14452F]/5 text-[#14452F]'
                          : 'border-[#E2E6DF] bg-white text-[#1A241E] hover:bg-[#FAF9F6]'
                      }`}
                    >
                      <p className="text-sm font-semibold">{opt.label}</p>
                      <p className="text-xs text-[#5A6960] mt-0.5">{opt.desc}</p>
                    </motion.button>
                  ))}
                </div>

                {orderMethod === 'dine_in' && (
                  <div>
                    <label htmlFor="table-select" className="block text-sm font-medium text-[#1A241E] mb-1.5">
                      Pilih Meja
                    </label>
                    <select
                      id="table-select"
                      value={manualTableCode}
                      onChange={(e) => setManualTableCode(e.target.value)}
                      required
                      className="w-full min-h-[44px] rounded-lg border border-[#E2E6DF] bg-[#FAF9F6] px-3.5 py-2 text-sm text-[#1A241E] focus:border-[#14452F] focus:bg-white focus:outline-none"
                    >
                      {availableTables.map((t) => (
                        <option key={t.code} value={t.code}>
                          {t.name} ({t.code})
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {orderMethod === 'delivery' && (
                  <div>
                    <label htmlFor="delivery-addr" className="block text-sm font-medium text-[#1A241E] mb-1.5">
                      Alamat Lengkap Pengantaran
                    </label>
                    <textarea
                      id="delivery-addr"
                      required
                      rows={3}
                      value={deliveryAddress}
                      onChange={(e) => setDeliveryAddress(e.target.value)}
                      placeholder="Masukkan alamat lengkap, patokan lokasi, dan desa/kecamatan..."
                      className="w-full rounded-lg border border-[#E2E6DF] bg-[#FAF9F6] px-3.5 py-2.5 text-sm text-[#1A241E] focus:border-[#14452F] focus:bg-white focus:outline-none"
                    />
                  </div>
                )}
              </>
            )}
          </section>

          {/* Cash-Only Payment Method */}
          <section className="rounded-xl border border-[#E2E6DF] bg-white p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-xl font-semibold text-[#1A241E]">
                Metode Pembayaran
              </h2>
              <span className="text-xs font-semibold text-[#14452F]">Pembayaran Tunai</span>
            </div>

            <motion.div
              key={effectiveOrderMethod}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.22 }}
              className="rounded-xl border-2 border-[#14452F]/35 bg-[#F2F4F0] p-4 sm:p-5 flex items-start gap-3.5"
            >
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#14452F] text-white">
                {effectiveOrderMethod === 'delivery' ? (
                  <Truck className="h-5 w-5" />
                ) : (
                  <Store className="h-5 w-5" />
                )}
              </div>
              <div className="space-y-1 flex-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm sm:text-base font-semibold text-[#14452F]">{cashLabel}</p>
                  <span className="font-mono text-sm font-bold text-[#14452F] tabular-nums">
                    {formatRupiah(subtotal)}
                  </span>
                </div>
                <p className="text-xs sm:text-sm text-[#5A6960] leading-relaxed">
                  {effectiveOrderMethod === 'delivery'
                    ? 'Pembayaran dilakukan secara tunai (COD) kepada kurir saat pesanan tiba di lokasi Anda.'
                    : effectiveOrderMethod === 'takeaway'
                    ? 'Pembayaran dilakukan secara tunai langsung di kasir saat mengambil pesanan Take Away Anda.'
                    : 'Pembayaran dilakukan secara tunai langsung di kasir Nirwana River Cafe & Resto.'}
                </p>
              </div>
            </motion.div>
          </section>

          {/* Additional Notes */}
          <section className="rounded-xl border border-[#E2E6DF] bg-white p-6 space-y-3">
            <label htmlFor="order-notes" className="block font-display text-xl font-semibold text-[#1A241E]">
              Catatan Tambahan
            </label>
            <textarea
              id="order-notes"
              rows={2}
              maxLength={500}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Catatan umum untuk dapur atau pengantaran (opsional)..."
              className="w-full rounded-lg border border-[#E2E6DF] bg-[#FAF9F6] px-3.5 py-2.5 text-sm text-[#1A241E] focus:border-[#14452F] focus:bg-white focus:outline-none"
            />
          </section>
        </div>

        {/* Order Summary Sidebar */}
        <aside className="lg:col-span-5">
          <div className="sticky top-24 rounded-2xl border border-[#E2E6DF] bg-white p-6 space-y-5">
            <h2 className="font-display text-xl font-semibold text-[#1A241E]">Rincian Pesanan</h2>

            <div className="divide-y divide-[#E2E6DF] max-h-80 overflow-y-auto pr-1">
              {cart.map((entry) => (
                <div key={entry.cartKey} className="py-3 flex justify-between gap-3 text-sm">
                  <div>
                    <p className="font-medium text-[#1A241E]">
                      {entry.quantity}x {entry.menu.name}
                    </p>
                    {entry.selectedOption && (
                      <p className="text-xs text-[#5A6960]">{entry.selectedOption}</p>
                    )}
                    {entry.note && (
                      <p className="text-xs text-[#5A6960]">Catatan: {entry.note}</p>
                    )}
                  </div>
                  <span className="font-mono font-medium text-[#1A241E] tabular-nums shrink-0">
                    {formatRupiah(entry.menu.price * entry.quantity)}
                  </span>
                </div>
              ))}
            </div>

            <div className="border-t border-[#E2E6DF] pt-4 space-y-2 text-sm">
              <div className="flex justify-between text-[#5A6960]">
                <span>Metode Pembayaran</span>
                <span className="font-medium text-[#14452F]">{cashLabel}</span>
              </div>
              <div className="flex justify-between text-[#5A6960]">
                <span>Subtotal</span>
                <span className="font-mono tabular-nums text-[#1A241E]">
                  {formatRupiah(subtotal)}
                </span>
              </div>
              <div className="flex justify-between items-center pt-2">
                <span className="text-base font-semibold text-[#1A241E]">Total Pembayaran</span>
                <span className="font-mono text-xl font-semibold text-[#14452F] tabular-nums">
                  {formatRupiah(subtotal)}
                </span>
              </div>
            </div>

            <motion.button
              type="submit"
              disabled={submitting}
              whileTap={{ scale: 0.98 }}
              className="flex w-full min-h-[50px] items-center justify-center gap-2 rounded-lg bg-[#14452F] px-6 py-3 text-sm font-semibold text-white hover:bg-[#0E3423] transition-colors disabled:opacity-60 cursor-pointer"
            >
              {submitting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <MessageCircle className="h-4 w-4" />
              )}
              <span>{submitting ? 'Menyimpan Pesanan...' : 'Konfirmasi Pesanan'}</span>
            </motion.button>

            <p className="text-xs text-[#5A6960] text-center leading-relaxed">
              Pesanan dicatat langsung ke sistem kasir restoran &amp; siap dikonfirmasi via WhatsApp {settings.whatsapp_display}.
            </p>
          </div>
        </aside>
      </form>
    </div>
  );
}
