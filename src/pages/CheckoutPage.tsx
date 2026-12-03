import { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Copy,
  CreditCard,
  ExternalLink,
  Lock,
  Maximize2,
  MessageCircle,
  QrCode,
  RefreshCw,
  ShieldCheck,
  X,
} from 'lucide-react';
import type {
  CartItem,
  OrderMethod,
  OrderRecord,
  PaymentGatewayProvider,
  PaymentMethod,
  PaymentStatus,
  RestaurantSettings,
  TableRecord,
} from '../types';
import {
  buildWhatsAppOrderMessage,
  buildWhatsAppUrl,
  formatRupiah,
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

interface PublicGatewayStatus {
  provider: PaymentGatewayProvider;
  mode: 'sandbox' | 'production';
  enabled: boolean;
  configured: boolean;
}

interface OrderPaymentTracking {
  order_number: string;
  total: number;
  payment_method: PaymentMethod;
  payment_status: PaymentStatus;
  payment_provider: string;
  status: string;
  merchant_reference: string | null;
  payment_url: string;
  verified_at: string | null;
  expires_at: string | null;
  updated_at: string | null;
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
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cod');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [confirmedOrder, setConfirmedOrder] = useState<OrderRecord | null>(null);
  const [copied, setCopied] = useState(false);

  // Gateway & enlarged QRIS state
  const [gatewayStatus, setGatewayStatus] = useState<PublicGatewayStatus>({
    provider: settings.payment_gateway_provider || 'none',
    mode: settings.payment_gateway_mode || 'sandbox',
    enabled: settings.payment_gateway_enabled === '1',
    configured: false,
  });
  const [creatingGatewayTx, setCreatingGatewayTx] = useState(false);
  const [gatewayError, setGatewayError] = useState('');
  const [paymentTracking, setPaymentTracking] = useState<OrderPaymentTracking | null>(null);
  const [checkingStatus, setCheckingStatus] = useState(false);
  const [qrisZoomOpen, setQrisZoomOpen] = useState(false);
  const [redirectOrderNumber] = useState<string>(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('order')?.trim() || '';
  });

  useEffect(() => {
    if (activeTable) {
      setOrderMethod('dine_in');
    }
  }, [activeTable]);

  useEffect(() => {
    fetch('/api/payments/public-status')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: PublicGatewayStatus | null) => {
        if (data) setGatewayStatus(data);
      })
      .catch(() => {});
  }, []);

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

  const fetchOrderPaymentStatus = useCallback(async (orderNumber: string) => {
    if (!orderNumber) return;
    setCheckingStatus(true);
    try {
      const res = await fetch(`/api/orders/${encodeURIComponent(orderNumber)}/payment`);
      if (res.ok) {
        const data = (await res.json()) as OrderPaymentTracking;
        setPaymentTracking(data);
        setConfirmedOrder((prev) =>
          prev && prev.order_number === data.order_number
            ? {
                ...prev,
                payment_status: data.payment_status,
                payment_provider: data.payment_provider,
              }
            : prev
        );
      }
    } finally {
      setCheckingStatus(false);
    }
  }, []);

  // Load tracking info if redirected back from payment gateway with ?order=NRW-...
  useEffect(() => {
    if (redirectOrderNumber && !confirmedOrder) {
      fetchOrderPaymentStatus(redirectOrderNumber);
    }
  }, [redirectOrderNumber, confirmedOrder, fetchOrderPaymentStatus]);

  const activeOrderNum = confirmedOrder?.order_number || paymentTracking?.order_number || '';
  const activePaymentStatus: PaymentStatus =
    paymentTracking?.payment_status || confirmedOrder?.payment_status || 'pending';

  // Auto-poll payment status while pending for gateway/qris
  useEffect(() => {
    if (!activeOrderNum || activePaymentStatus !== 'pending') return;
    const timer = setInterval(() => {
      fetchOrderPaymentStatus(activeOrderNum);
    }, 4500);
    return () => clearInterval(timer);
  }, [activeOrderNum, activePaymentStatus, fetchOrderPaymentStatus]);

  const initGatewaySession = async (orderNumber: string) => {
    setCreatingGatewayTx(true);
    setGatewayError('');
    try {
      const res = await fetch('/api/payments/create', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ order_number: orderNumber }),
      });
      const data = await res.json();
      if (!res.ok) {
        setGatewayError(data.error || 'Gagal membuat sesi pembayaran online.');
        return;
      }
      await fetchOrderPaymentStatus(orderNumber);
    } catch {
      setGatewayError('Kesalahan jaringan saat menghubungi payment gateway.');
    } finally {
      setCreatingGatewayTx(false);
    }
  };

  const subtotal = cart.reduce((sum, item) => sum + item.menu.price * item.quantity, 0);
  const gatewayReady = gatewayStatus.enabled && gatewayStatus.configured && gatewayStatus.provider !== 'none';
  const gatewayProviderName =
    gatewayStatus.provider === 'midtrans'
      ? 'Midtrans'
      : gatewayStatus.provider === 'xendit'
      ? 'Xendit'
      : 'Payment Gateway';

  const activeQrisAmount = confirmedOrder?.total ?? paymentTracking?.total ?? subtotal;
  const activeQrisOrderNo = confirmedOrder?.order_number ?? paymentTracking?.order_number ?? '';

  const qrisZoomModal = qrisZoomOpen && settings.qris_image_url && (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#1A241E]/75 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Perbesar QRIS Pembayaran"
    >
      <div className="w-full max-w-md rounded-2xl border border-[#E2E6DF] bg-white p-6 sm:p-8 text-center space-y-5 shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div className="text-left">
            <p className="text-xs font-semibold text-[#8C6D2E]">QRIS Resmi Restoran</p>
            <h3 className="font-display text-xl font-semibold text-[#1A241E]">
              {settings.restaurant_name}
            </h3>
          </div>
          <button
            type="button"
            onClick={() => setQrisZoomOpen(false)}
            aria-label="Tutup tampilan perbesar QRIS"
            className="h-9 w-9 rounded-lg border border-[#E2E6DF] flex items-center justify-center text-[#5A6960] hover:bg-[#F2F4F0] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mx-auto inline-block rounded-2xl border-2 border-[#14452F]/20 bg-white p-5 sm:p-6">
          <img
            src={settings.qris_image_url}
            alt="QRIS Nirwana River Cafe & Resto"
            referrerPolicy="no-referrer"
            className="h-72 w-72 sm:h-80 sm:w-80 object-contain bg-white"
          />
        </div>

        <div className="rounded-xl border border-[#E2E6DF] bg-[#FAF9F6] px-4 py-3 space-y-1">
          <p className="text-xs text-[#5A6960]">Nominal Pembayaran</p>
          <p className="font-mono text-2xl font-bold text-[#14452F] tabular-nums">
            {formatRupiah(activeQrisAmount)}
          </p>
          {activeQrisOrderNo && (
            <p className="font-mono text-xs text-[#5A6960] tabular-nums">
              Order: {activeQrisOrderNo}
            </p>
          )}
        </div>

        <button
          type="button"
          onClick={() => setQrisZoomOpen(false)}
          className="w-full min-h-[44px] rounded-xl bg-[#14452F] text-white text-sm font-semibold hover:bg-[#0E3423] cursor-pointer"
        >
          Tutup Tampilan Penuh
        </button>
      </div>
    </div>
  );

  // Redirect return status view (?order=NRW-... without active cart state)
  if (!confirmedOrder && redirectOrderNumber && paymentTracking) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-12 sm:px-6 pb-20">
        {qrisZoomModal}
        <div className="rounded-2xl border border-[#E2E6DF] bg-white p-6 sm:p-8 space-y-6">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-xs font-semibold text-[#8C6D2E]">Pelacakan Pembayaran</p>
              <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[#1A241E] mt-0.5">
                {paymentTracking.order_number}
              </h1>
            </div>
            <PaymentStatusBadge status={paymentTracking.payment_status} />
          </div>

          <div className="rounded-xl border border-[#E2E6DF] bg-[#FAF9F6] p-5 space-y-3 text-sm">
            <div className="flex justify-between gap-4">
              <span className="text-[#5A6960]">Metode</span>
              <span className="font-semibold text-[#1A241E]">
                {getPaymentMethodLabel(paymentTracking.payment_method, paymentTracking.payment_provider)}
              </span>
            </div>
            {paymentTracking.merchant_reference && (
              <div className="flex justify-between gap-4">
                <span className="text-[#5A6960]">Referensi Pembayaran</span>
                <span className="font-mono text-xs text-[#1A241E]">
                  {paymentTracking.merchant_reference}
                </span>
              </div>
            )}
            <div className="flex justify-between items-center pt-2 border-t border-[#E2E6DF]">
              <span className="font-semibold text-[#1A241E]">Nominal Tagihan</span>
              <span className="font-mono text-xl font-bold text-[#14452F] tabular-nums">
                {formatRupiah(paymentTracking.total)}
              </span>
            </div>
          </div>

          {paymentTracking.payment_method === 'qris' && settings.qris_image_url && (
            <div className="rounded-2xl border-2 border-[#14452F]/20 bg-white p-6 text-center space-y-4">
              <p className="text-sm font-semibold text-[#14452F]">Pindai QRIS Restoran</p>
              <div className="mx-auto inline-block rounded-2xl border border-[#E2E6DF] bg-white p-5">
                <img
                  src={settings.qris_image_url}
                  alt="QRIS Nirwana River Cafe & Resto"
                  referrerPolicy="no-referrer"
                  className="h-72 w-72 object-contain bg-white"
                />
              </div>
              <button
                type="button"
                onClick={() => setQrisZoomOpen(true)}
                className="inline-flex items-center gap-2 min-h-[40px] px-4 py-2 rounded-lg border border-[#E2E6DF] bg-[#FAF9F6] text-xs font-semibold text-[#14452F] hover:bg-[#F2F4F0] cursor-pointer"
              >
                <Maximize2 className="h-3.5 w-3.5" />
                <span>Perbesar QRIS</span>
              </button>
            </div>
          )}

          {paymentTracking.payment_method === 'gateway' &&
            paymentTracking.payment_url &&
            paymentTracking.payment_status === 'pending' && (
              <a
                href={paymentTracking.payment_url}
                target="_blank"
                rel="noopener noreferrer"
                className="flex w-full min-h-[48px] items-center justify-center gap-2 rounded-xl bg-[#14452F] px-6 py-3 text-sm font-semibold text-white hover:bg-[#0E3423]"
              >
                <ExternalLink className="h-4 w-4" />
                <span>Lanjutkan Pembayaran Online</span>
              </a>
            )}

          <div className="flex flex-col sm:flex-row gap-3">
            <button
              type="button"
              onClick={() => fetchOrderPaymentStatus(paymentTracking.order_number)}
              disabled={checkingStatus}
              className="flex-1 inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-[#E2E6DF] bg-white px-4 py-2.5 text-sm font-semibold text-[#1A241E] hover:bg-[#F2F4F0] cursor-pointer"
            >
              <RefreshCw className={`h-4 w-4 ${checkingStatus ? 'animate-spin' : ''}`} />
              <span>{checkingStatus ? 'Memeriksa...' : 'Perbarui Status Pembayaran'}</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('menu')}
              className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#14452F] text-white text-sm font-semibold hover:bg-[#0E3423] cursor-pointer"
            >
              Kembali ke Menu
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (confirmedOrder) {
    const waMessage = buildWhatsAppOrderMessage(confirmedOrder, settings);
    const waUrl = buildWhatsAppUrl(settings.whatsapp_number, waMessage);
    const displayedPaymentStatus = paymentTracking?.payment_status || confirmedOrder.payment_status;
    const paymentUrl = paymentTracking?.payment_url || '';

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
        {qrisZoomModal}
        <div className="rounded-2xl border border-[#E2E6DF] bg-white p-6 sm:p-10 space-y-6">
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-start gap-4">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#14452F]/10 text-[#14452F]">
                <CheckCircle2 className="h-6 w-6" />
              </div>
              <div>
                <p className="text-xs font-medium text-[#8C6D2E]">Pesanan Tersimpan</p>
                <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[#1A241E]">
                  {confirmedOrder.payment_method === 'gateway'
                    ? 'Selesaikan Pembayaran Online'
                    : confirmedOrder.payment_method === 'qris'
                    ? 'Pindai QRIS & Konfirmasi WhatsApp'
                    : 'Konfirmasi Pesanan via WhatsApp'}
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
            <PaymentStatusBadge status={displayedPaymentStatus} />
          </div>

          {/* Enlarged Dedicated QRIS Payment Section */}
          {confirmedOrder.payment_method === 'qris' && (
            <div className="rounded-2xl border-2 border-[#14452F]/25 bg-[#FAF9F6] p-6 sm:p-8 text-center space-y-5">
              <div className="space-y-1">
                <p className="text-xs font-semibold text-[#8C6D2E] uppercase tracking-wider">
                  Pembayaran QRIS · {settings.restaurant_name}
                </p>
                <p className="text-xs sm:text-sm text-[#5A6960]">
                  Pindai kode QRIS di bawah ini menggunakan aplikasi m-banking atau e-wallet Anda
                </p>
              </div>

              {settings.qris_image_url ? (
                <>
                  <div className="mx-auto inline-block rounded-2xl border-2 border-[#E2E6DF] bg-white p-5 sm:p-6 shadow-xs">
                    <img
                      src={settings.qris_image_url}
                      alt="QRIS Nirwana River Cafe & Resto"
                      referrerPolicy="no-referrer"
                      className="h-72 w-72 sm:h-80 sm:w-80 object-contain bg-white"
                    />
                  </div>

                  <div className="mx-auto max-w-sm rounded-xl border border-[#14452F]/20 bg-white px-5 py-3.5 space-y-1">
                    <p className="text-xs font-medium text-[#5A6960]">Total Nominal Pembayaran</p>
                    <p className="font-mono text-2xl sm:text-3xl font-bold text-[#14452F] tabular-nums">
                      {formatRupiah(confirmedOrder.total)}
                    </p>
                    <p className="font-mono text-xs text-[#5A6960] tabular-nums">
                      No. Pesanan: {confirmedOrder.order_number}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center justify-center gap-3">
                    <button
                      type="button"
                      onClick={() => setQrisZoomOpen(true)}
                      className="inline-flex items-center gap-2 min-h-[42px] px-4 py-2 rounded-xl border border-[#14452F]/30 bg-white text-xs sm:text-sm font-semibold text-[#14452F] hover:bg-[#F2F4F0] cursor-pointer"
                    >
                      <Maximize2 className="h-4 w-4" />
                      <span>Perbesar QRIS (Layar Penuh)</span>
                    </button>
                  </div>

                  <p className="text-xs sm:text-sm text-[#5A6960] max-w-md mx-auto">
                    Setelah berhasil transfer via QRIS, silakan kirim pesanan dan lampirkan bukti pembayaran melalui tombol WhatsApp di bawah agar kasir segera memverifikasi.
                  </p>
                </>
              ) : (
                <div className="rounded-xl border border-[#E2E6DF] bg-white p-5 text-sm text-[#5A6960] space-y-2">
                  <p className="font-semibold text-[#1A241E]">
                    Total Pembayaran: {formatRupiah(confirmedOrder.total)}
                  </p>
                  <p>
                    Gambar QRIS belum diunggah oleh admin restoran. Silakan kirim pesanan ke WhatsApp untuk meminta kode QRIS dari kasir atau lakukan pembayaran di tempat.
                  </p>
                </div>
              )}
            </div>
          )}

          {/* Dedicated Payment Gateway Session Box */}
          {confirmedOrder.payment_method === 'gateway' && (
            <div className="rounded-2xl border-2 border-[#14452F]/25 bg-[#FAF9F6] p-6 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold text-[#8C6D2E]">
                    {getPaymentMethodLabel(
                      confirmedOrder.payment_method,
                      paymentTracking?.payment_provider || confirmedOrder.payment_provider
                    )}
                  </p>
                  <p className="font-mono text-2xl font-bold text-[#14452F] tabular-nums mt-0.5">
                    {formatRupiah(confirmedOrder.total)}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <PaymentStatusBadge status={displayedPaymentStatus} />
                  <button
                    type="button"
                    onClick={() => fetchOrderPaymentStatus(confirmedOrder.order_number)}
                    disabled={checkingStatus}
                    className="inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 rounded-lg border border-[#E2E6DF] bg-white text-xs font-semibold text-[#1A241E] hover:bg-[#F2F4F0] cursor-pointer"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${checkingStatus ? 'animate-spin' : ''}`} />
                    <span>Cek Status</span>
                  </button>
                </div>
              </div>

              {paymentTracking?.merchant_reference && (
                <p className="text-xs font-mono text-[#5A6960]">
                  Referensi Gateway: {paymentTracking.merchant_reference}
                </p>
              )}

              {gatewayError && (
                <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs sm:text-sm text-red-800">
                  {gatewayError}
                </div>
              )}

              {displayedPaymentStatus === 'pending' && (
                <div className="flex flex-col sm:flex-row gap-3">
                  {paymentUrl ? (
                    <a
                      href={paymentUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex-1 inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl bg-[#14452F] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#0E3423]"
                    >
                      <ExternalLink className="h-4 w-4" />
                      <span>Bayar Sekarang via {gatewayProviderName}</span>
                    </a>
                  ) : (
                    <button
                      type="button"
                      disabled={creatingGatewayTx}
                      onClick={() => initGatewaySession(confirmedOrder.order_number)}
                      className="flex-1 inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl bg-[#14452F] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#0E3423] disabled:opacity-60 cursor-pointer"
                    >
                      <CreditCard className="h-4 w-4" />
                      <span>
                        {creatingGatewayTx
                          ? 'Membuat Tautan Pembayaran...'
                          : `Buat Tautan Pembayaran ${gatewayProviderName}`}
                      </span>
                    </button>
                  )}
                </div>
              )}

              <p className="text-xs text-[#5A6960] flex items-center gap-1.5">
                <ShieldCheck className="h-4 w-4 text-[#14452F] shrink-0" />
                <span>
                  Status pembayaran diperbarui otomatis oleh callback/webhook resmi yang diverifikasi server.
                </span>
              </p>
            </div>
          )}

          {/* Order Summary Breakdown */}
          <div className="rounded-xl border border-[#E2E6DF] bg-[#FAF9F6] p-5 space-y-3 text-sm">
            <div className="flex justify-between gap-4">
              <span className="text-[#5A6960]">Pelanggan</span>
              <span className="font-medium text-[#1A241E] text-right">
                {confirmedOrder.customer_name} · {confirmedOrder.customer_whatsapp}
              </span>
            </div>
            <div className="flex justify-between gap-4">
              <span className="text-[#5A6960]">Metode</span>
              <span className="font-medium text-[#1A241E] text-right">
                {getOrderMethodLabel(confirmedOrder.order_method)}
                {confirmedOrder.table_code
                  ? ` · ${confirmedOrder.table_name || confirmedOrder.table_code} (${confirmedOrder.table_code})`
                  : ''}
              </span>
            </div>
            {confirmedOrder.delivery_address && (
              <div className="flex justify-between gap-4">
                <span className="text-[#5A6960]">Alamat</span>
                <span className="font-medium text-[#1A241E] text-right max-w-xs">
                  {confirmedOrder.delivery_address}
                </span>
              </div>
            )}
            <div className="flex justify-between items-center gap-4">
              <span className="text-[#5A6960]">Pembayaran</span>
              <div className="flex items-center gap-2">
                <span className="font-medium text-[#1A241E]">
                  {getPaymentMethodLabel(
                    confirmedOrder.payment_method,
                    paymentTracking?.payment_provider || confirmedOrder.payment_provider
                  )}
                </span>
                <PaymentStatusBadge status={displayedPaymentStatus} />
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
            <a
              href={waUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex-1 inline-flex min-h-[48px] items-center justify-center gap-2 rounded-lg bg-[#14452F] px-6 py-3 text-sm font-semibold text-white hover:bg-[#0E3423] transition-colors"
            >
              <MessageCircle className="h-4 w-4" />
              <span>Kirim ke WhatsApp ({settings.whatsapp_display})</span>
            </a>

            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-lg border border-[#E2E6DF] bg-white px-5 py-3 text-sm font-semibold text-[#1A241E] hover:bg-[#F2F4F0] transition-colors cursor-pointer"
            >
              <Copy className="h-4 w-4" />
              <span>{copied ? 'Tersalin' : 'Salin Rincian'}</span>
            </button>
          </div>

          <div className="pt-2 text-center">
            <button
              type="button"
              onClick={() => {
                setConfirmedOrder(null);
                setPaymentTracking(null);
                onNavigate('menu');
              }}
              className="text-sm font-medium text-[#14452F] hover:underline cursor-pointer"
            >
              Kembali ke Daftar Menu
            </button>
          </div>
        </div>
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

    const finalTableCode = activeTable ? activeTable.code : orderMethod === 'dine_in' ? manualTableCode : null;

    setSubmitting(true);
    try {
      const response = await fetch('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customer_name: customerName,
          customer_whatsapp: customerWhatsapp,
          order_method: activeTable ? 'dine_in' : orderMethod,
          table_code: finalTableCode,
          delivery_address: orderMethod === 'delivery' ? deliveryAddress : null,
          payment_method: paymentMethod,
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

      const created = data as OrderRecord;
      setConfirmedOrder(created);
      onOrderComplete();

      if (created.payment_method === 'gateway') {
        await initGatewaySession(created.order_number);
      } else {
        await fetchOrderPaymentStatus(created.order_number);
      }
    } catch {
      setErrorMsg('Terjadi kesalahan jaringan saat memproses pesanan.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 pb-20">
      {qrisZoomModal}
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
                  Nomor meja terdeteksi otomatis dari QR meja Anda dan akan langsung disertakan pada pesanan WhatsApp.
                </p>
              </div>
            ) : (
              <>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  {(
                    [
                      { id: 'dine_in', label: 'Dine-In', desc: 'Makan di tempat' },
                      { id: 'takeaway', label: 'Takeaway', desc: 'Ambil di kasir' },
                      { id: 'delivery', label: 'Delivery', desc: 'Pesan antar' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setOrderMethod(opt.id)}
                      className={`min-h-[60px] rounded-xl border p-3.5 text-left transition-colors cursor-pointer ${
                        orderMethod === opt.id
                          ? 'border-[#14452F] bg-[#14452F]/5 text-[#14452F]'
                          : 'border-[#E2E6DF] bg-white text-[#1A241E] hover:bg-[#FAF9F6]'
                      }`}
                    >
                      <p className="text-sm font-semibold">{opt.label}</p>
                      <p className="text-xs text-[#5A6960] mt-0.5">{opt.desc}</p>
                    </button>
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

          {/* Payment Method */}
          <section className="rounded-xl border border-[#E2E6DF] bg-white p-6 space-y-5">
            <h2 className="font-display text-xl font-semibold text-[#1A241E]">Metode Pembayaran</h2>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <button
                type="button"
                onClick={() => setPaymentMethod('cod')}
                className={`min-h-[68px] rounded-xl border p-4 text-left transition-colors cursor-pointer ${
                  paymentMethod === 'cod'
                    ? 'border-[#14452F] bg-[#14452F]/5 text-[#14452F]'
                    : 'border-[#E2E6DF] bg-white text-[#1A241E] hover:bg-[#FAF9F6]'
                }`}
              >
                <p className="text-sm font-semibold">COD / Bayar di Kasir</p>
                <p className="text-xs text-[#5A6960] mt-0.5">Tunai saat pesanan tiba atau di kasir</p>
              </button>

              <button
                type="button"
                onClick={() => setPaymentMethod('qris')}
                className={`min-h-[68px] rounded-xl border p-4 text-left transition-colors cursor-pointer ${
                  paymentMethod === 'qris'
                    ? 'border-[#14452F] bg-[#14452F]/5 text-[#14452F]'
                    : 'border-[#E2E6DF] bg-white text-[#1A241E] hover:bg-[#FAF9F6]'
                }`}
              >
                <p className="text-sm font-semibold">QRIS Restoran</p>
                <p className="text-xs text-[#5A6960] mt-0.5">Pindai QRIS diperbesar &amp; kirim bukti</p>
              </button>

              <button
                type="button"
                onClick={() => gatewayReady && setPaymentMethod('gateway')}
                disabled={!gatewayReady}
                className={`min-h-[68px] rounded-xl border p-4 text-left transition-colors ${
                  !gatewayReady
                    ? 'border-[#E2E6DF] bg-[#FAF9F6] text-[#5A6960] opacity-70 cursor-not-allowed'
                    : paymentMethod === 'gateway'
                    ? 'border-[#14452F] bg-[#14452F]/5 text-[#14452F] cursor-pointer'
                    : 'border-[#E2E6DF] bg-white text-[#1A241E] hover:bg-[#FAF9F6] cursor-pointer'
                }`}
              >
                <p className="text-sm font-semibold flex items-center gap-1.5">
                  <CreditCard className="h-3.5 w-3.5 shrink-0" />
                  <span>Pembayaran Online</span>
                </p>
                <p className="text-xs text-[#5A6960] mt-0.5">
                  {gatewayReady
                    ? `Otomatis via ${gatewayProviderName} (${gatewayStatus.mode === 'production' ? 'Live' : 'Sandbox'})`
                    : 'Gateway belum dikonfigurasi di server'}
                </p>
              </button>
            </div>

            {paymentMethod === 'qris' && (
              <div className="rounded-2xl border-2 border-[#14452F]/20 bg-[#FAF9F6] p-6 text-center space-y-4">
                {settings.qris_image_url ? (
                  <>
                    <div className="space-y-1">
                      <p className="text-xs font-semibold text-[#8C6D2E] uppercase tracking-wider">
                        QRIS Resmi · {settings.restaurant_name}
                      </p>
                      <p className="text-xs text-[#5A6960]">
                        Nominal pembayaran mengikuti total pesanan secara otomatis
                      </p>
                    </div>

                    <div className="mx-auto inline-block rounded-2xl border-2 border-[#E2E6DF] bg-white p-5 sm:p-6 shadow-xs">
                      <img
                        src={settings.qris_image_url}
                        alt="QRIS Nirwana River Cafe & Resto"
                        referrerPolicy="no-referrer"
                        className="h-64 w-64 sm:h-72 sm:w-72 object-contain bg-white"
                      />
                    </div>

                    <div className="mx-auto max-w-sm rounded-xl border border-[#14452F]/20 bg-white px-4 py-3">
                      <p className="text-xs text-[#5A6960]">Total Pembayaran</p>
                      <p className="font-mono text-2xl font-bold text-[#14452F] tabular-nums">
                        {formatRupiah(subtotal)}
                      </p>
                    </div>

                    <div className="flex justify-center">
                      <button
                        type="button"
                        onClick={() => setQrisZoomOpen(true)}
                        className="inline-flex items-center gap-2 min-h-[40px] px-4 py-2 rounded-xl border border-[#14452F]/25 bg-white text-xs font-semibold text-[#14452F] hover:bg-[#F2F4F0] cursor-pointer"
                      >
                        <Maximize2 className="h-3.5 w-3.5" />
                        <span>Perbesar QRIS</span>
                      </button>
                    </div>

                    <p className="text-xs text-[#5A6960] max-w-md mx-auto">
                      Setelah menekan Konfirmasi Pesanan, kode QRIS juga akan tetap tampil besar bersama tautan kirim bukti ke WhatsApp kasir.
                    </p>
                  </>
                ) : (
                  <div className="flex items-start gap-3 text-left text-sm text-[#5A6960]">
                    <QrCode className="h-5 w-5 text-[#14452F] shrink-0 mt-0.5" />
                    <p>
                      Gambar QRIS belum diunggah oleh admin restoran. Anda tetap dapat memilih QRIS lalu meminta gambar QRIS langsung melalui chat WhatsApp kasir setelah konfirmasi pesanan.
                    </p>
                  </div>
                )}
              </div>
            )}

            {paymentMethod === 'gateway' && gatewayReady && (
              <div className="rounded-xl border border-[#14452F]/25 bg-[#F2F4F0] p-4 space-y-2 text-xs sm:text-sm text-[#1A241E]">
                <p className="font-semibold text-[#14452F] flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 shrink-0" />
                  <span>Pembayaran Online Terverifikasi Otomatis ({gatewayProviderName})</span>
                </p>
                <p className="text-[#5A6960]">
                  Total tagihan{' '}
                  <strong className="font-mono text-[#14452F] tabular-nums">
                    {formatRupiah(subtotal)}
                  </strong>{' '}
                  dihitung otomatis oleh server berdasarkan nomor pesanan dan hanya berubah status melalui callback webhook resmi.
                </p>
              </div>
            )}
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

            <button
              type="submit"
              disabled={submitting}
              className="flex w-full min-h-[50px] items-center justify-center gap-2 rounded-lg bg-[#14452F] px-6 py-3 text-sm font-semibold text-white hover:bg-[#0E3423] transition-colors disabled:opacity-60 cursor-pointer"
            >
              <MessageCircle className="h-4 w-4" />
              <span>{submitting ? 'Menyimpan Pesanan...' : 'Konfirmasi Pesanan'}</span>
            </button>

            <p className="text-xs text-[#5A6960] text-center leading-relaxed">
              Pesanan dicatat langsung ke sistem kasir restoran &amp; siap dikonfirmasi via WhatsApp {settings.whatsapp_display}.
            </p>
          </div>
        </aside>
      </form>
    </div>
  );
}
