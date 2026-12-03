import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Bell,
  Check,
  ChevronRight,
  Clock,
  Eye,
  Package,
  RefreshCw,
  Search,
  Truck,
  Utensils,
  Volume2,
  VolumeX,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import type {
  OrderItemSnapshot,
  OrderRecord,
  OrderStatus,
  PaymentStatus,
  TableRecord,
} from '../../types';
import {
  formatRupiah,
  getOrderMethodLabel,
  getOrderStatusLabel,
  getPaymentMethodLabel,
  getPaymentStatusLabel,
} from '../../utils/format';

interface AdminOrderBoardProps {
  orders: OrderRecord[];
  tables: TableRecord[];
  wsStatus: 'connected' | 'connecting' | 'disconnected';
  soundEnabled: boolean;
  onToggleSound: () => void;
  latestIncomingOrder: OrderRecord | null;
  onDismissIncomingOrder: () => void;
  initialFocusTableCode?: string | null;
  onClearInitialFocus?: () => void;
  onUpdateStatus: (orderId: number, status: OrderStatus) => Promise<void>;
  onConfirmManualPayment?: (orderId: number, paymentStatus: 'pending' | 'paid' | 'failed') => Promise<void>;
  onRefresh: () => Promise<void>;
}

const ACTIVE_STATUSES: OrderStatus[] = ['pending', 'confirmed', 'preparing', 'ready'];

function isActiveOrder(status: OrderStatus): boolean {
  return ACTIVE_STATUSES.includes(status);
}

function MenuThumb({ src, alt, size = 'md' }: { src?: string; alt: string; size?: 'sm' | 'md' | 'lg' }) {
  const [failed, setFailed] = useState(false);
  const isPoster = Boolean(src && src.startsWith('/assets/aistudio/'));
  const sizeClass =
    size === 'sm' ? 'h-10 w-12' : size === 'lg' ? 'h-16 w-20' : 'h-12 w-14';

  return (
    <div
      className={`${sizeClass} shrink-0 overflow-hidden rounded-lg border border-[#E2E6DF] ${
        isPoster ? 'bg-[#111512]' : 'bg-[#F2F4F0]'
      }`}
    >
      {src && !failed ? (
        <img
          src={src}
          alt={alt}
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className={`h-full w-full ${isPoster ? 'object-contain' : 'object-cover'}`}
        />
      ) : (
        <div className="flex h-full w-full items-center justify-center text-[#14452F]/45">
          <Utensils className="h-4 w-4" />
        </div>
      )}
    </div>
  );
}

function StatusBadge({ status }: { status: OrderStatus }) {
  const styles: Record<OrderStatus, string> = {
    pending: 'text-amber-800 bg-amber-50 border-amber-200',
    confirmed: 'text-[#14452F] bg-[#F2F4F0] border-[#14452F]/25',
    preparing: 'text-[#8C6D2E] bg-[#FAF6EC] border-[#B59449]/40',
    ready: 'text-emerald-800 bg-emerald-50 border-emerald-200',
    completed: 'text-[#5A6960] bg-[#FAF9F6] border-[#E2E6DF]',
    cancelled: 'text-red-800 bg-red-50 border-red-200',
  };

  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-md border text-xs font-semibold whitespace-nowrap ${styles[status]}`}
    >
      {getOrderStatusLabel(status)}
    </span>
  );
}

function PaymentStatusBadge({ status }: { status: PaymentStatus | string }) {
  const styles: Record<string, string> = {
    pending: 'text-amber-800 bg-amber-50 border-amber-200',
    paid: 'text-emerald-800 bg-emerald-50 border-emerald-200',
    failed: 'text-red-800 bg-red-50 border-red-200',
    expired: 'text-stone-700 bg-stone-100 border-stone-300',
  };

  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded-md border text-[11px] font-semibold whitespace-nowrap ${
        styles[status] || styles.pending
      }`}
    >
      Bayar: {getPaymentStatusLabel(status)}
    </span>
  );
}

function getNextStepAction(status: OrderStatus): { next: OrderStatus; label: string } | null {
  switch (status) {
    case 'pending':
      return { next: 'confirmed', label: 'Terima Pesanan' };
    case 'confirmed':
      return { next: 'preparing', label: 'Mulai Diproses' };
    case 'preparing':
      return { next: 'ready', label: 'Siap Disajikan' };
    case 'ready':
      return { next: 'completed', label: 'Selesaikan' };
    default:
      return null;
  }
}

function formatTimeShort(ts: string): string {
  if (!ts) return '-';
  const parts = ts.split(' ');
  if (parts.length === 2) {
    return `${parts[1].slice(0, 5)} · ${parts[0]}`;
  }
  return ts;
}

function TransactionCard({
  order,
  indexLabel,
  onUpdateStatus,
  onInspect,
}: {
  order: OrderRecord;
  indexLabel?: string;
  onUpdateStatus: (orderId: number, status: OrderStatus) => Promise<void>;
  onInspect: (order: OrderRecord) => void;
}) {
  const [updating, setUpdating] = useState(false);
  const nextStep = getNextStepAction(order.status);

  const handleChange = async (nextStatus: OrderStatus) => {
    setUpdating(true);
    try {
      await onUpdateStatus(order.id, nextStatus);
    } finally {
      setUpdating(false);
    }
  };

  return (
    <article
      className={`rounded-2xl border bg-white p-5 space-y-4 transition-colors ${
        order.status === 'pending'
          ? 'border-[#B59449]/60 shadow-[0_6px_24px_-12px_rgba(181,148,73,0.25)]'
          : 'border-[#E2E6DF]'
      }`}
    >
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-3.5 border-b border-[#E2E6DF]">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2 text-xs text-[#5A6960]">
            {indexLabel && (
              <>
                <span className="font-semibold text-[#1A241E]">{indexLabel}</span>
                <span aria-hidden="true">·</span>
              </>
            )}
            <span className="font-mono font-semibold text-[#14452F] tabular-nums">
              {order.order_number}
            </span>
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1 font-mono tabular-nums">
              <Clock className="h-3 w-3" />
              <span>{formatTimeShort(order.created_at)}</span>
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h4 className="font-display text-lg font-semibold text-[#1A241E]">
              {order.customer_name}
            </h4>
            <span className="font-mono text-xs text-[#5A6960] tabular-nums">
              {order.customer_whatsapp}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <StatusBadge status={order.status} />

          {nextStep && (
            <button
              type="button"
              disabled={updating}
              onClick={() => handleChange(nextStep.next)}
              className="inline-flex items-center gap-1.5 min-h-[38px] px-3.5 py-1.5 rounded-lg bg-[#14452F] text-white text-xs font-semibold hover:bg-[#0E3423] transition-colors disabled:opacity-60 cursor-pointer whitespace-nowrap"
            >
              <Check className="h-3.5 w-3.5" />
              <span>{updating ? 'Memproses...' : nextStep.label}</span>
            </button>
          )}

          <select
            value={order.status}
            disabled={updating}
            onChange={(e) => handleChange(e.target.value as OrderStatus)}
            aria-label={`Ubah status pesanan ${order.order_number}`}
            className="min-h-[38px] rounded-lg border border-[#E2E6DF] bg-[#FAF9F6] px-2.5 py-1.5 text-xs font-medium text-[#1A241E] cursor-pointer disabled:opacity-60"
          >
            <option value="pending">Menunggu Konfirmasi</option>
            <option value="confirmed">Diterima / Dikonfirmasi</option>
            <option value="preparing">Sedang Diproses</option>
            <option value="ready">Siap Disajikan</option>
            <option value="completed">Selesai (Masuk Riwayat)</option>
            <option value="cancelled">Dibatalkan</option>
          </select>

          <button
            type="button"
            onClick={() => onInspect(order)}
            aria-label={`Detail pesanan ${order.order_number}`}
            className="inline-flex items-center gap-1 min-h-[38px] px-3 py-1.5 rounded-lg border border-[#E2E6DF] bg-white text-xs font-semibold text-[#1A241E] hover:bg-[#F2F4F0] cursor-pointer"
          >
            <Eye className="h-3.5 w-3.5" />
            <span>Detail</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs sm:text-sm text-[#5A6960]">
        <div>
          <span className="font-medium text-[#1A241E]">Layanan:</span>{' '}
          {getOrderMethodLabel(order.order_method)}
          {order.table_code && ` · ${order.table_name || order.table_code} (${order.table_code})`}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-medium text-[#1A241E]">Pembayaran:</span>{' '}
          <span>{getPaymentMethodLabel(order.payment_method, order.payment_provider)}</span>
          <PaymentStatusBadge status={order.payment_status} />
        </div>
        {order.delivery_address && (
          <div className="sm:col-span-2">
            <span className="font-medium text-[#1A241E]">Alamat Pengantaran:</span>{' '}
            {order.delivery_address}
          </div>
        )}
        {order.notes && (
          <div className="sm:col-span-2 rounded-lg border border-[#B59449]/30 bg-[#FAF6EC]/60 px-3 py-2 text-xs text-[#1A241E]">
            <span className="font-semibold text-[#8C6D2E]">Catatan Pelanggan:</span> {order.notes}
          </div>
        )}
      </div>

      {/* Itemized Menu List with Proportional Photos */}
      <div className="divide-y divide-[#E2E6DF] rounded-xl border border-[#E2E6DF] bg-[#FAF9F6] px-4">
        {order.items.map((item: OrderItemSnapshot, idx: number) => (
          <div key={`${item.menu_id}-${idx}`} className="py-3 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <MenuThumb src={item.image_url} alt={item.name} size="md" />
              <div className="min-w-0">
                <p className="text-sm font-semibold text-[#1A241E] truncate">
                  {item.name}
                </p>
                <div className="flex flex-wrap items-center gap-1.5 text-xs text-[#5A6960]">
                  <span className="font-mono font-semibold text-[#14452F] tabular-nums">
                    {item.quantity} porsi
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">{formatRupiah(item.price)}</span>
                  {item.selected_option && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>{item.selected_option}</span>
                    </>
                  )}
                </div>
                {item.note && (
                  <p className="text-xs text-[#8C6D2E] mt-0.5">Catatan menu: {item.note}</p>
                )}
              </div>
            </div>

            <span className="font-mono text-sm font-semibold text-[#1A241E] tabular-nums shrink-0">
              {formatRupiah(item.subtotal)}
            </span>
          </div>
        ))}
      </div>

      <div className="flex items-center justify-between pt-1">
        <span className="text-xs sm:text-sm font-medium text-[#5A6960]">Total Pembayaran Transaksi</span>
        <span className="font-mono text-lg font-semibold text-[#14452F] tabular-nums">
          {formatRupiah(order.total)}
        </span>
      </div>
    </article>
  );
}

interface TableGroup {
  code: string;
  name: string;
  area: string;
  activeInDb: boolean;
  allOrders: OrderRecord[];
  activeOrders: OrderRecord[];
  historyOrders: OrderRecord[];
  activeTotal: number;
  pendingCount: number;
}

export function AdminOrderBoard({
  orders,
  tables,
  wsStatus,
  soundEnabled,
  onToggleSound,
  latestIncomingOrder,
  onDismissIncomingOrder,
  initialFocusTableCode,
  onClearInitialFocus,
  onUpdateStatus,
  onConfirmManualPayment,
  onRefresh,
}: AdminOrderBoardProps) {
  const [selectedView, setSelectedView] = useState<string | 'TAKEAWAY' | 'DELIVERY' | 'ALL_HISTORY' | null>(null);
  const [detailScope, setDetailScope] = useState<'active' | 'all'>('active');
  const [tableFilterMode, setTableFilterMode] = useState<'all' | 'active_only'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | OrderStatus>('all');
  const [inspectedOrder, setInspectedOrder] = useState<OrderRecord | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    if (initialFocusTableCode) {
      setSelectedView(initialFocusTableCode);
      setDetailScope('active');
      onClearInitialFocus?.();
    }
  }, [initialFocusTableCode, onClearInitialFocus]);

  const {
    tableGroups,
    takeawayOrders,
    deliveryOrders,
    completedOrders,
    pendingCount,
    processingCount,
    readyCount,
  } = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const matchesSearchAndStatus = (ord: OrderRecord) => {
      if (statusFilter !== 'all' && ord.status !== statusFilter) return false;
      if (!q) return true;
      const itemsText = ord.items.map((i) => i.name).join(' ');
      const haystack = `${ord.order_number} ${ord.customer_name} ${ord.customer_whatsapp} ${ord.table_code || ''} ${ord.table_name || ''} ${itemsText}`.toLowerCase();
      return haystack.includes(q);
    };

    const groupMap = new Map<string, TableGroup>();

    for (const t of tables) {
      groupMap.set(t.code.toUpperCase(), {
        code: t.code.toUpperCase(),
        name: t.name,
        area: t.area || '',
        activeInDb: t.active,
        allOrders: [],
        activeOrders: [],
        historyOrders: [],
        activeTotal: 0,
        pendingCount: 0,
      });
    }

    const takeawayList: OrderRecord[] = [];
    const deliveryList: OrderRecord[] = [];
    const completedList: OrderRecord[] = [];

    let pend = 0;
    let proc = 0;
    let rdy = 0;

    for (const ord of orders) {
      if (ord.status === 'pending') pend++;
      else if (ord.status === 'confirmed' || ord.status === 'preparing') proc++;
      else if (ord.status === 'ready') rdy++;
      else if (ord.status === 'completed') completedList.push(ord);

      if (!matchesSearchAndStatus(ord)) continue;

      if (ord.order_method === 'dine_in' && ord.table_code) {
        const codeKey = ord.table_code.toUpperCase();
        let group = groupMap.get(codeKey);
        if (!group) {
          group = {
            code: codeKey,
            name: ord.table_name || `Meja ${codeKey}`,
            area: '',
            activeInDb: false,
            allOrders: [],
            activeOrders: [],
            historyOrders: [],
            activeTotal: 0,
            pendingCount: 0,
          };
          groupMap.set(codeKey, group);
        }
        group.allOrders.push(ord);
        if (isActiveOrder(ord.status)) {
          group.activeOrders.push(ord);
          group.activeTotal += ord.total;
          if (ord.status === 'pending') group.pendingCount++;
        } else {
          group.historyOrders.push(ord);
        }
      } else if (ord.order_method === 'delivery') {
        deliveryList.push(ord);
      } else {
        takeawayList.push(ord);
      }
    }

    const sortedGroups = Array.from(groupMap.values()).sort((a, b) =>
      a.code.localeCompare(b.code, undefined, { numeric: true })
    );

    return {
      tableGroups: sortedGroups,
      takeawayOrders: takeawayList,
      deliveryOrders: deliveryList,
      completedOrders: completedList,
      pendingCount: pend,
      processingCount: proc,
      readyCount: rdy,
    };
  }, [orders, tables, searchQuery, statusFilter]);

  const activeTakeaway = useMemo(
    () => takeawayOrders.filter((o) => isActiveOrder(o.status)),
    [takeawayOrders]
  );
  const activeDelivery = useMemo(
    () => deliveryOrders.filter((o) => isActiveOrder(o.status)),
    [deliveryOrders]
  );

  const handleManualRefresh = async () => {
    setRefreshing(true);
    try {
      await onRefresh();
    } finally {
      setRefreshing(false);
    }
  };

  // Order Receipt Inspection Modal
  const renderInspectModal = () => {
    if (!inspectedOrder) return null;
    const currentOrder = orders.find((o) => o.id === inspectedOrder.id) || inspectedOrder;
    const nextStep = getNextStepAction(currentOrder.status);

    return (
      <div
        className="fixed inset-0 z-50 flex items-center justify-center bg-[#1A241E]/50 backdrop-blur-[2px] p-4"
        role="dialog"
        aria-modal="true"
      >
        <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl border border-[#E2E6DF] bg-white p-6 space-y-5">
          <div className="flex items-start justify-between gap-4 pb-4 border-b border-[#E2E6DF]">
            <div>
              <p className="text-xs font-semibold text-[#8C6D2E]">Detail Transaksi Pesanan</p>
              <h3 className="font-display text-2xl font-semibold text-[#1A241E] mt-0.5">
                {currentOrder.order_number}
              </h3>
              <p className="text-xs font-mono text-[#5A6960] mt-1 tabular-nums">
                Masuk: {currentOrder.created_at}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setInspectedOrder(null)}
              className="h-9 w-9 rounded-lg border border-[#E2E6DF] flex items-center justify-center text-[#5A6960] hover:bg-[#F2F4F0] cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 rounded-xl border border-[#E2E6DF] bg-[#FAF9F6] p-4 text-sm">
            <div>
              <p className="text-xs text-[#5A6960]">Pelanggan</p>
              <p className="font-semibold text-[#1A241E]">{currentOrder.customer_name}</p>
              <p className="font-mono text-xs text-[#5A6960]">{currentOrder.customer_whatsapp}</p>
            </div>
            <div>
              <p className="text-xs text-[#5A6960]">Tujuan &amp; Pembayaran</p>
              <p className="font-semibold text-[#1A241E]">
                {getOrderMethodLabel(currentOrder.order_method)}
                {currentOrder.table_code ? ` · ${currentOrder.table_code}` : ''}
              </p>
              <div className="mt-1 flex flex-wrap items-center gap-2">
                <span className="text-xs text-[#5A6960]">
                  {getPaymentMethodLabel(currentOrder.payment_method, currentOrder.payment_provider)}
                </span>
                <PaymentStatusBadge status={currentOrder.payment_status} />
              </div>
              {onConfirmManualPayment && (
                currentOrder.payment_method === 'gateway' ||
                ['midtrans', 'xendit'].includes(currentOrder.payment_provider) ? (
                  <p className="mt-1.5 text-[11px] text-[#5A6960]">
                    Status pembayaran gateway diperbarui otomatis melalui callback webhook resmi.
                  </p>
                ) : (
                  <div className="mt-2 flex flex-wrap gap-2">
                    {currentOrder.payment_status !== 'paid' && (
                      <button
                        type="button"
                        onClick={() => onConfirmManualPayment(currentOrder.id, 'paid')}
                        className="px-2.5 py-1 rounded-md bg-emerald-700 text-white text-[11px] font-semibold hover:bg-emerald-800 cursor-pointer"
                      >
                        Verifikasi Lunas (Kasir)
                      </button>
                    )}
                    {currentOrder.payment_status === 'paid' && (
                      <button
                        type="button"
                        onClick={() => onConfirmManualPayment(currentOrder.id, 'pending')}
                        className="px-2.5 py-1 rounded-md border border-[#E2E6DF] bg-white text-[11px] font-medium text-[#5A6960] hover:bg-[#F2F4F0] cursor-pointer"
                      >
                        Ubah ke Menunggu
                      </button>
                    )}
                  </div>
                )
              )}
            </div>
            {currentOrder.delivery_address && (
              <div className="sm:col-span-2">
                <p className="text-xs text-[#5A6960]">Alamat Pengantaran</p>
                <p className="text-sm text-[#1A241E]">{currentOrder.delivery_address}</p>
              </div>
            )}
            {currentOrder.notes && (
              <div className="sm:col-span-2">
                <p className="text-xs text-[#8C6D2E] font-semibold">Catatan Pelanggan</p>
                <p className="text-sm text-[#1A241E]">{currentOrder.notes}</p>
              </div>
            )}
          </div>

          <div className="space-y-2">
            <h4 className="text-xs font-semibold text-[#5A6960]">Daftar Hidangan</h4>
            <div className="divide-y divide-[#E2E6DF] rounded-xl border border-[#E2E6DF] px-4">
              {currentOrder.items.map((item, idx) => (
                <div key={`${item.menu_id}-${idx}`} className="py-3 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <MenuThumb src={item.image_url} alt={item.name} size="lg" />
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#1A241E]">{item.name}</p>
                      <p className="text-xs text-[#5A6960] font-mono tabular-nums">
                        {item.quantity} × {formatRupiah(item.price)}
                      </p>
                      {item.selected_option && (
                        <p className="text-xs text-[#14452F]">{item.selected_option}</p>
                      )}
                      {item.note && <p className="text-xs text-[#8C6D2E]">Catatan: {item.note}</p>}
                    </div>
                  </div>
                  <span className="font-mono text-sm font-semibold text-[#1A241E] tabular-nums shrink-0">
                    {formatRupiah(item.subtotal)}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-3 border-t border-[#E2E6DF]">
            <div>
              <p className="text-xs text-[#5A6960]">Total Pembayaran</p>
              <p className="font-mono text-2xl font-semibold text-[#14452F] tabular-nums">
                {formatRupiah(currentOrder.total)}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge status={currentOrder.status} />
              {nextStep && (
                <button
                  type="button"
                  onClick={() => onUpdateStatus(currentOrder.id, nextStep.next)}
                  className="min-h-[42px] px-4 py-2 rounded-lg bg-[#14452F] text-white text-xs sm:text-sm font-semibold hover:bg-[#0E3423] cursor-pointer"
                >
                  {nextStep.label}
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  };

  // Detail Drilldown: Specific Table (Meja 01-16), Take Away, Delivery, or Completed History
  if (selectedView) {
    if (selectedView === 'TAKEAWAY' || selectedView === 'DELIVERY' || selectedView === 'ALL_HISTORY') {
      const isDelivery = selectedView === 'DELIVERY';
      const isHistory = selectedView === 'ALL_HISTORY';
      const baseList = isHistory ? completedOrders : isDelivery ? deliveryOrders : takeawayOrders;
      const activeSubset = baseList.filter((o) => isActiveOrder(o.status));
      const displayed = isHistory ? baseList : detailScope === 'active' ? activeSubset : baseList;

      return (
        <div className="space-y-5">
          {renderInspectModal()}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-2xl border border-[#E2E6DF] bg-white p-5">
            <div className="space-y-1">
              <button
                type="button"
                onClick={() => setSelectedView(null)}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#14452F] hover:underline cursor-pointer"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>Kembali ke Live Pesanan</span>
              </button>
              <h2 className="font-display text-2xl font-semibold text-[#1A241E]">
                {isHistory
                  ? 'Riwayat Pesanan Selesai'
                  : isDelivery
                  ? 'Pesanan Tanpa Meja · Delivery'
                  : 'Pesanan Tanpa Meja · Take Away'}
              </h2>
              <p className="text-xs sm:text-sm text-[#5A6960] font-mono tabular-nums">
                {isHistory
                  ? `${completedOrders.length} transaksi selesai tersimpan permanen`
                  : `${activeSubset.length} pesanan aktif · ${baseList.length} total transaksi`}
              </p>
            </div>

            {!isHistory && (
              <div className="inline-flex rounded-lg border border-[#E2E6DF] bg-[#FAF9F6] p-1 self-start sm:self-auto">
                <button
                  type="button"
                  onClick={() => setDetailScope('active')}
                  className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                    detailScope === 'active'
                      ? 'bg-[#14452F] text-white'
                      : 'text-[#5A6960] hover:text-[#1A241E]'
                  }`}
                >
                  Aktif ({activeSubset.length})
                </button>
                <button
                  type="button"
                  onClick={() => setDetailScope('all')}
                  className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                    detailScope === 'all'
                      ? 'bg-[#14452F] text-white'
                      : 'text-[#5A6960] hover:text-[#1A241E]'
                  }`}
                >
                  Semua ({baseList.length})
                </button>
              </div>
            )}
          </div>

          {displayed.length === 0 ? (
            <div className="rounded-2xl border border-[#E2E6DF] bg-white p-12 text-center text-sm text-[#5A6960]">
              Belum ada pesanan pada kategori ini.
            </div>
          ) : (
            <div className="space-y-4">
              {displayed.map((ord, idx) => (
                <TransactionCard
                  key={ord.id}
                  order={ord}
                  indexLabel={`Transaksi #${displayed.length - idx}`}
                  onUpdateStatus={onUpdateStatus}
                  onInspect={setInspectedOrder}
                />
              ))}
            </div>
          )}
        </div>
      );
    }

    const group = tableGroups.find((g) => g.code === selectedView);
    if (!group) {
      return (
        <div className="space-y-4">
          <button
            type="button"
            onClick={() => setSelectedView(null)}
            className="inline-flex items-center gap-2 text-sm font-semibold text-[#14452F] hover:underline cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Kembali ke Live Pesanan</span>
          </button>
          <div className="rounded-2xl border border-[#E2E6DF] bg-white p-10 text-center text-sm text-[#5A6960]">
            Meja tidak ditemukan.
          </div>
        </div>
      );
    }

    const displayedTransactions = detailScope === 'active' ? group.activeOrders : group.allOrders;

    return (
      <div className="space-y-5">
        {renderInspectModal()}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-2xl border border-[#E2E6DF] bg-white p-5">
          <div className="space-y-1">
            <button
              type="button"
              onClick={() => setSelectedView(null)}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#14452F] hover:underline cursor-pointer"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Semua Meja (Meja 01 – 16)</span>
            </button>
            <div className="flex flex-wrap items-baseline gap-2.5">
              <h2 className="font-display text-2xl font-semibold text-[#1A241E]">{group.name}</h2>
              <span className="font-mono text-xs font-semibold text-[#14452F] tabular-nums">
                {group.code}
              </span>
              {group.area && <span className="text-xs text-[#5A6960]">· {group.area}</span>}
            </div>
            <p className="text-xs sm:text-sm text-[#5A6960] font-mono tabular-nums">
              {group.activeOrders.length} transaksi aktif · Total aktif {formatRupiah(group.activeTotal)}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-lg border border-[#E2E6DF] bg-[#FAF9F6] p-1">
              <button
                type="button"
                onClick={() => setDetailScope('active')}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                  detailScope === 'active'
                    ? 'bg-[#14452F] text-white'
                    : 'text-[#5A6960] hover:text-[#1A241E]'
                }`}
              >
                Aktif ({group.activeOrders.length})
              </button>
              <button
                type="button"
                onClick={() => setDetailScope('all')}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                  detailScope === 'all'
                    ? 'bg-[#14452F] text-white'
                    : 'text-[#5A6960] hover:text-[#1A241E]'
                }`}
              >
                Semua Riwayat ({group.allOrders.length})
              </button>
            </div>

            <button
              type="button"
              onClick={handleManualRefresh}
              className="inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 rounded-lg border border-[#E2E6DF] bg-white text-xs font-semibold text-[#1A241E] hover:bg-[#F2F4F0] cursor-pointer"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              <span>Segarkan</span>
            </button>
          </div>
        </div>

        {displayedTransactions.length === 0 ? (
          <div className="rounded-2xl border border-[#E2E6DF] bg-white p-12 text-center text-sm text-[#5A6960]">
            {detailScope === 'active'
              ? `Tidak ada pesanan aktif untuk ${group.name} saat ini.`
              : `Belum ada transaksi yang tercatat untuk ${group.name}.`}
          </div>
        ) : (
          <div className="space-y-4">
            {displayedTransactions.map((ord, idx) => (
              <TransactionCard
                key={ord.id}
                order={ord}
                indexLabel={`Transaksi #${displayedTransactions.length - idx}`}
                onUpdateStatus={onUpdateStatus}
                onInspect={setInspectedOrder}
              />
            ))}
          </div>
        )}
      </div>
    );
  }

  // Master Live Pesanan Command Board
  const visibleTables =
    tableFilterMode === 'active_only'
      ? tableGroups.filter((g) => g.activeOrders.length > 0)
      : tableGroups;

  return (
    <div className="space-y-6">
      {renderInspectModal()}

      {/* Incoming Real-Time Order Visual Notification Banner */}
      {latestIncomingOrder && (
        <div className="rounded-2xl border border-[#B59449] bg-[#FAF6EC] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm">
          <div className="flex items-start gap-3">
            <div className="h-10 w-10 rounded-xl bg-[#14452F] text-white flex items-center justify-center shrink-0">
              <Bell className="h-5 w-5" />
            </div>
            <div>
              <p className="text-xs font-semibold text-[#8C6D2E]">
                Pesanan Baru Masuk Real-Time
              </p>
              <p className="font-display text-lg font-semibold text-[#1A241E]">
                {latestIncomingOrder.order_method === 'dine_in' && latestIncomingOrder.table_code
                  ? `${latestIncomingOrder.table_name || latestIncomingOrder.table_code} (${latestIncomingOrder.table_code})`
                  : getOrderMethodLabel(latestIncomingOrder.order_method)}{' '}
                · {latestIncomingOrder.customer_name}
              </p>
              <p className="text-xs text-[#5A6960] font-mono tabular-nums mt-0.5">
                {latestIncomingOrder.order_number} · {latestIncomingOrder.items.length} jenis menu ·{' '}
                <strong className="text-[#14452F]">{formatRupiah(latestIncomingOrder.total)}</strong>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                if (latestIncomingOrder.order_method === 'dine_in' && latestIncomingOrder.table_code) {
                  setSelectedView(latestIncomingOrder.table_code.toUpperCase());
                } else if (latestIncomingOrder.order_method === 'delivery') {
                  setSelectedView('DELIVERY');
                } else {
                  setSelectedView('TAKEAWAY');
                }
                setDetailScope('active');
                onDismissIncomingOrder();
              }}
              className="min-h-[40px] px-4 py-2 rounded-lg bg-[#14452F] text-white text-xs font-semibold hover:bg-[#0E3423] cursor-pointer"
            >
              Buka Pesanan
            </button>
            <button
              type="button"
              onClick={onDismissIncomingOrder}
              aria-label="Tutup notifikasi"
              className="h-10 w-10 rounded-lg border border-[#E2E6DF] bg-white flex items-center justify-center text-[#5A6960] hover:text-[#1A241E] cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* Elegant Live Orders Header Bar */}
      <section className="rounded-2xl border border-[#E2E6DF] bg-white p-5 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-3">
              <h2 className="font-display text-2xl font-semibold text-[#1A241E]">
                Live Orders · Pemantauan Dapur &amp; Meja
              </h2>
              {/* Real WebSocket Connection Telemetry Indicator */}
              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-xs font-medium ${
                  wsStatus === 'connected'
                    ? 'border-[#14452F]/25 bg-[#F2F4F0] text-[#14452F]'
                    : 'border-amber-200 bg-amber-50 text-amber-800'
                }`}
              >
                {wsStatus === 'connected' ? (
                  <>
                    <span className="h-2 w-2 rounded-full bg-emerald-600 animate-pulse" />
                    <Wifi className="h-3.5 w-3.5" />
                    <span>Real-Time Aktif</span>
                  </>
                ) : (
                  <>
                    <WifiOff className="h-3.5 w-3.5" />
                    <span>{wsStatus === 'connecting' ? 'Menyambung...' : 'Terputus'}</span>
                  </>
                )}
              </span>
            </div>
            <p className="text-xs sm:text-sm text-[#5A6960] mt-1">
              Pesanan baru masuk otomatis tanpa refresh halaman. Setiap transaksi dikelompokkan terpisah berdasarkan meja atau tipe layanan.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onToggleSound}
              className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 rounded-lg border border-[#E2E6DF] bg-[#FAF9F6] text-xs font-semibold text-[#1A241E] hover:bg-[#F2F4F0] cursor-pointer"
            >
              {soundEnabled ? (
                <>
                  <Volume2 className="h-4 w-4 text-[#14452F]" />
                  <span>Suara Aktif</span>
                </>
              ) : (
                <>
                  <VolumeX className="h-4 w-4 text-[#5A6960]" />
                  <span>Suara Senyap</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => setSelectedView('ALL_HISTORY')}
              className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 rounded-lg border border-[#E2E6DF] bg-white text-xs font-semibold text-[#1A241E] hover:bg-[#F2F4F0] cursor-pointer"
            >
              <span>Riwayat Selesai ({completedOrders.length})</span>
            </button>

            <button
              type="button"
              onClick={handleManualRefresh}
              className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 rounded-lg bg-[#14452F] text-white text-xs font-semibold hover:bg-[#0E3423] cursor-pointer"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              <span>Sinkronkan</span>
            </button>
          </div>
        </div>

        {/* Pipeline Status Summary Metrics */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-4 border-t border-[#E2E6DF]">
          <div className="rounded-xl border border-[#E2E6DF] bg-[#FAF9F6] px-4 py-3">
            <p className="text-xs text-[#5A6960]">Pesanan Baru</p>
            <p className="mt-1 font-mono text-xl font-semibold text-amber-700 tabular-nums">
              {pendingCount}
            </p>
          </div>
          <div className="rounded-xl border border-[#E2E6DF] bg-[#FAF9F6] px-4 py-3">
            <p className="text-xs text-[#5A6960]">Sedang Diproses</p>
            <p className="mt-1 font-mono text-xl font-semibold text-[#14452F] tabular-nums">
              {processingCount}
            </p>
          </div>
          <div className="rounded-xl border border-[#E2E6DF] bg-[#FAF9F6] px-4 py-3">
            <p className="text-xs text-[#5A6960]">Siap Disajikan</p>
            <p className="mt-1 font-mono text-xl font-semibold text-emerald-700 tabular-nums">
              {readyCount}
            </p>
          </div>
          <div className="rounded-xl border border-[#E2E6DF] bg-[#FAF9F6] px-4 py-3">
            <p className="text-xs text-[#5A6960]">Selesai (Riwayat)</p>
            <p className="mt-1 font-mono text-xl font-semibold text-[#1A241E] tabular-nums">
              {completedOrders.length}
            </p>
          </div>
        </div>

        {/* Search & Filter Row */}
        <div className="flex flex-col md:flex-row gap-3 pt-2">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#5A6960]" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari nomor order, nama pelanggan, meja, atau menu..."
              className="w-full min-h-[42px] rounded-xl border border-[#E2E6DF] bg-[#FAF9F6] pl-10 pr-3 py-2 text-sm text-[#1A241E] focus:border-[#14452F] focus:bg-white focus:outline-none"
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | OrderStatus)}
            aria-label="Filter status pesanan"
            className="min-h-[42px] rounded-xl border border-[#E2E6DF] bg-[#FAF9F6] px-3.5 py-2 text-sm text-[#1A241E]"
          >
            <option value="all">Semua Status</option>
            <option value="pending">Menunggu Konfirmasi</option>
            <option value="confirmed">Dikonfirmasi</option>
            <option value="preparing">Sedang Diproses</option>
            <option value="ready">Siap Disajikan</option>
            <option value="completed">Selesai</option>
            <option value="cancelled">Dibatalkan</option>
          </select>

          <div className="inline-flex rounded-xl border border-[#E2E6DF] bg-[#FAF9F6] p-1 self-start md:self-auto">
            <button
              type="button"
              onClick={() => setTableFilterMode('all')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap ${
                tableFilterMode === 'all'
                  ? 'bg-[#14452F] text-white'
                  : 'text-[#5A6960] hover:text-[#1A241E]'
              }`}
            >
              Semua Meja ({tableGroups.length})
            </button>
            <button
              type="button"
              onClick={() => setTableFilterMode('active_only')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap ${
                tableFilterMode === 'active_only'
                  ? 'bg-[#14452F] text-white'
                  : 'text-[#5A6960] hover:text-[#1A241E]'
              }`}
            >
              Ada Pesanan ({tableGroups.filter((g) => g.activeOrders.length > 0).length})
            </button>
          </div>
        </div>
      </section>

      {/* Meja 1 – 16 Grid */}
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-1">
          <h3 className="font-display text-xl font-semibold text-[#1A241E]">
            Kelompok Pesanan Meja 01 – {String(Math.max(16, tableGroups.length)).padStart(2, '0')}
          </h3>
          <span className="text-xs text-[#5A6960]">
            Klik kartu meja untuk melihat seluruh transaksi terpisah &amp; kelola status dapur
          </span>
        </div>

        {visibleTables.length === 0 ? (
          <div className="rounded-2xl border border-[#E2E6DF] bg-white p-10 text-center text-sm text-[#5A6960]">
            Tidak ada meja dengan pesanan aktif yang cocok dengan filter saat ini.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {visibleTables.map((group) => {
              const hasActive = group.activeOrders.length > 0;
              const hasPending = group.pendingCount > 0;

              return (
                <div
                  key={group.code}
                  className={`flex flex-col justify-between rounded-2xl border bg-white p-5 transition-colors ${
                    hasPending
                      ? 'border-[#B59449] shadow-[0_6px_22px_-12px_rgba(181,148,73,0.3)]'
                      : hasActive
                      ? 'border-[#14452F]/45'
                      : 'border-[#E2E6DF]'
                  }`}
                >
                  <div className="space-y-4">
                    <div className="flex items-start justify-between gap-3 pb-3 border-b border-[#E2E6DF]">
                      <div>
                        <div className="flex items-center gap-2 text-xs text-[#5A6960]">
                          <span className="font-mono font-semibold text-[#14452F] tabular-nums">
                            {group.code}
                          </span>
                          {group.area && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>{group.area}</span>
                            </>
                          )}
                        </div>
                        <h4 className="font-display text-lg font-semibold text-[#1A241E] mt-0.5">
                          {group.name}
                        </h4>
                      </div>

                      <div className="text-right shrink-0">
                        {hasPending ? (
                          <span className="inline-block px-2.5 py-0.5 rounded-md border border-amber-200 bg-amber-50 text-xs font-semibold text-amber-800">
                            {group.pendingCount} Baru Masuk
                          </span>
                        ) : hasActive ? (
                          <span className="inline-block px-2.5 py-0.5 rounded-md border border-[#14452F]/25 bg-[#F2F4F0] text-xs font-semibold text-[#14452F] tabular-nums">
                            {group.activeOrders.length} Aktif
                          </span>
                        ) : (
                          <span className="text-xs font-medium text-[#5A6960]">
                            {group.activeInDb ? 'Kosong' : 'Nonaktif'}
                          </span>
                        )}
                      </div>
                    </div>

                    {group.activeOrders.length === 0 ? (
                      <div className="py-5 text-center text-xs text-[#5A6960]">
                        Belum ada pesanan aktif di meja ini.
                      </div>
                    ) : (
                      <div className="space-y-3">
                        {group.activeOrders.map((ord, idx) => (
                          <div
                            key={ord.id}
                            className="rounded-xl border border-[#E2E6DF] bg-[#FAF9F6] p-3.5 space-y-2.5"
                          >
                            <div className="flex items-center justify-between gap-2 text-xs">
                              <span className="font-mono font-semibold text-[#14452F] tabular-nums truncate">
                                #{group.activeOrders.length - idx} · {ord.order_number}
                              </span>
                              <StatusBadge status={ord.status} />
                            </div>

                            <div className="space-y-2">
                              {ord.items.slice(0, 3).map((item, itemIdx) => (
                                <div
                                  key={`${item.menu_id}-${itemIdx}`}
                                  className="flex items-center justify-between gap-2.5"
                                >
                                  <div className="flex items-center gap-2.5 min-w-0">
                                    <MenuThumb src={item.image_url} alt={item.name} size="sm" />
                                    <div className="min-w-0">
                                      <p className="text-xs font-semibold text-[#1A241E] truncate">
                                        {item.name}
                                      </p>
                                      <p className="text-[11px] text-[#5A6960] font-mono tabular-nums">
                                        {item.quantity}x · {formatRupiah(item.subtotal)}
                                      </p>
                                    </div>
                                  </div>
                                </div>
                              ))}
                              {ord.items.length > 3 && (
                                <p className="text-[11px] font-medium text-[#14452F]">
                                  +{ord.items.length - 3} menu lainnya...
                                </p>
                              )}
                            </div>

                            {ord.notes && (
                              <p className="text-[11px] text-[#8C6D2E] line-clamp-1">
                                Catatan: {ord.notes}
                              </p>
                            )}

                            <div className="pt-2 border-t border-[#E2E6DF] flex items-center justify-between gap-2">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="font-mono text-xs font-semibold text-[#14452F] tabular-nums">
                                  {formatRupiah(ord.total)}
                                </span>
                                <PaymentStatusBadge status={ord.payment_status} />
                              </div>
                              {getNextStepAction(ord.status) && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    onUpdateStatus(ord.id, getNextStepAction(ord.status)!.next)
                                  }
                                  className="px-2.5 py-1 rounded-md bg-[#14452F] text-white text-[11px] font-semibold hover:bg-[#0E3423] cursor-pointer"
                                >
                                  {getNextStepAction(ord.status)!.label}
                                </button>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="mt-4 pt-3 border-t border-[#E2E6DF] flex items-center justify-between gap-3">
                    <div>
                      <span className="text-[11px] text-[#5A6960]">Total Meja Aktif</span>
                      <p className="font-mono text-base font-semibold text-[#14452F] tabular-nums">
                        {formatRupiah(group.activeTotal)}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setDetailScope(group.activeOrders.length > 0 ? 'active' : 'all');
                        setSelectedView(group.code);
                      }}
                      className="inline-flex items-center gap-1.5 min-h-[38px] px-3.5 py-2 rounded-lg bg-[#14452F] text-white text-xs font-semibold hover:bg-[#0E3423] transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <span>Buka Meja</span>
                      <ChevronRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Dedicated Take Away & Delivery Groups */}
      <section className="grid grid-cols-1 gap-5 lg:grid-cols-2 pt-4 border-t border-[#E2E6DF]">
        {/* Take Away Group */}
        <div className="rounded-2xl border border-[#E2E6DF] bg-white p-5 flex flex-col justify-between space-y-4">
          <div className="flex items-start justify-between gap-3 pb-3 border-b border-[#E2E6DF]">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-xl bg-[#F2F4F0] text-[#14452F] flex items-center justify-center shrink-0">
                <Package className="h-5 w-5" />
              </div>
              <div>
                <h3 className="font-display text-xl font-semibold text-[#1A241E]">
                  Pesanan Take Away
                </h3>
                <p className="text-xs text-[#5A6960]">
                  Ambil langsung di kasir ({activeTakeaway.length} aktif · {takeawayOrders.length} total)
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                setDetailScope(activeTakeaway.length > 0 ? 'active' : 'all');
                setSelectedView('TAKEAWAY');
              }}
              className="inline-flex items-center gap-1 min-h-[36px] px-3 py-1.5 rounded-lg border border-[#E2E6DF] text-xs font-semibold text-[#14452F] hover:bg-[#F2F4F0] cursor-pointer whitespace-nowrap"
            >
              <span>Kelola</span>
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>

          {activeTakeaway.length === 0 ? (
            <p className="py-6 text-center text-sm text-[#5A6960]">
              Tidak ada pesanan Take Away aktif saat ini.
            </p>
          ) : (
            <div className="space-y-3">
              {activeTakeaway.slice(0, 3).map((ord) => (
                <TransactionCard
                  key={ord.id}
                  order={ord}
                  onUpdateStatus={onUpdateStatus}
                  onInspect={setInspectedOrder}
                />
              ))}
            </div>
          )}
        </div>

        {/* Delivery Group */}
        <div className="rounded-2xl border border-[#E2E6DF] bg-white p-5 flex flex-col justify-between space-y-4">
          <div className="flex items-start justify-between gap-3 pb-3 border-b border-[#E2E6DF]">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-xl bg-[#F2F4F0] text-[#14452F] flex items-center justify-center shrink-0">
                <Truck className="h-5 w-5" />
              </div>
              <div>
                <h3 className="font-display text-xl font-semibold text-[#1A241E]">
                  Pesanan Delivery
                </h3>
                <p className="text-xs text-[#5A6960]">
                  Pesan antar ke alamat pelanggan ({activeDelivery.length} aktif · {deliveryOrders.length} total)
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                setDetailScope(activeDelivery.length > 0 ? 'active' : 'all');
                setSelectedView('DELIVERY');
              }}
              className="inline-flex items-center gap-1 min-h-[36px] px-3 py-1.5 rounded-lg border border-[#E2E6DF] text-xs font-semibold text-[#14452F] hover:bg-[#F2F4F0] cursor-pointer whitespace-nowrap"
            >
              <span>Kelola</span>
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>

          {activeDelivery.length === 0 ? (
            <p className="py-6 text-center text-sm text-[#5A6960]">
              Tidak ada pesanan Delivery aktif saat ini.
            </p>
          ) : (
            <div className="space-y-3">
              {activeDelivery.slice(0, 3).map((ord) => (
                <TransactionCard
                  key={ord.id}
                  order={ord}
                  onUpdateStatus={onUpdateStatus}
                  onInspect={setInspectedOrder}
                />
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
