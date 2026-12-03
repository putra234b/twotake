import { useMemo, useState } from 'react';
import { Calendar, CreditCard, Download, Eye, Utensils, X } from 'lucide-react';
import type { OrderRecord, PaymentTransactionRecord } from '../../types';
import {
  formatRupiah,
  getOrderMethodLabel,
  getOrderStatusLabel,
  getPaymentMethodLabel,
  getPaymentStatusLabel,
} from '../../utils/format';

interface AdminReportsPageProps {
  orders: OrderRecord[];
  transactions?: PaymentTransactionRecord[];
}

type ReportRange = 'daily' | 'weekly' | 'monthly' | 'all' | 'custom';

function toLocalDateStr(dt: Date): string {
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function PaymentBadge({ status }: { status: string }) {
  const styles: Record<string, string> = {
    pending: 'border-amber-200 bg-amber-50 text-amber-800',
    paid: 'border-emerald-200 bg-emerald-50 text-emerald-800',
    failed: 'border-red-200 bg-red-50 text-red-800',
    expired: 'border-stone-300 bg-stone-100 text-stone-700',
  };
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded-md border text-[11px] font-semibold whitespace-nowrap ${
        styles[status] || styles.pending
      }`}
    >
      {getPaymentStatusLabel(status)}
    </span>
  );
}

export function AdminReportsPage({ orders, transactions = [] }: AdminReportsPageProps) {
  const todayStr = toLocalDateStr(new Date());
  const [range, setRange] = useState<ReportRange>('monthly');
  const [customStart, setCustomStart] = useState(todayStr);
  const [customEnd, setCustomEnd] = useState(todayStr);
  const [statusFilter, setStatusFilter] = useState<'all' | 'completed' | 'active' | 'cancelled'>('all');
  const [selectedOrder, setSelectedOrder] = useState<OrderRecord | null>(null);

  const filteredOrders = useMemo(() => {
    const now = new Date();
    const weekAgo = new Date(now);
    weekAgo.setDate(now.getDate() - 6);
    const monthAgo = new Date(now);
    monthAgo.setDate(now.getDate() - 29);

    const weekStartStr = toLocalDateStr(weekAgo);
    const monthStartStr = toLocalDateStr(monthAgo);

    return orders.filter((ord) => {
      const ordDate = ord.created_at.slice(0, 10);
      if (range === 'daily' && ordDate !== todayStr) return false;
      if (range === 'weekly' && ordDate < weekStartStr) return false;
      if (range === 'monthly' && ordDate < monthStartStr) return false;
      if (range === 'custom' && (ordDate < customStart || ordDate > customEnd)) return false;

      if (statusFilter === 'completed' && ord.status !== 'completed') return false;
      if (statusFilter === 'cancelled' && ord.status !== 'cancelled') return false;
      if (
        statusFilter === 'active' &&
        !['pending', 'confirmed', 'preparing', 'ready'].includes(ord.status)
      ) {
        return false;
      }
      return true;
    });
  }, [orders, range, todayStr, customStart, customEnd, statusFilter]);

  const analytics = useMemo(() => {
    let validRevenue = 0;
    let completedCount = 0;
    let activeCount = 0;
    let cancelledCount = 0;
    let dineInRev = 0;
    let takeawayRev = 0;
    let deliveryRev = 0;
    let codRev = 0;
    let qrisRev = 0;
    let gatewayRev = 0;

    const menuTotals = new Map<string, { name: string; qty: number; revenue: number }>();

    for (const ord of filteredOrders) {
      if (ord.status === 'cancelled') {
        cancelledCount++;
        continue;
      }
      if (ord.status === 'completed') completedCount++;
      else activeCount++;

      validRevenue += ord.total;

      if (ord.order_method === 'dine_in') dineInRev += ord.total;
      else if (ord.order_method === 'delivery') deliveryRev += ord.total;
      else takeawayRev += ord.total;

      if (ord.payment_method === 'qris') qrisRev += ord.total;
      else if (ord.payment_method === 'gateway') gatewayRev += ord.total;
      else codRev += ord.total;

      for (const item of ord.items) {
        const key = String(item.menu_id || item.name);
        const prev = menuTotals.get(key);
        if (prev) {
          prev.qty += item.quantity;
          prev.revenue += item.subtotal;
        } else {
          menuTotals.set(key, {
            name: item.name,
            qty: item.quantity,
            revenue: item.subtotal,
          });
        }
      }
    }

    const validOrderCount = completedCount + activeCount;
    const avgTicket = validOrderCount > 0 ? Math.round(validRevenue / validOrderCount) : 0;
    const topMenus = Array.from(menuTotals.values())
      .sort((a, b) => b.revenue - a.revenue || b.qty - a.qty)
      .slice(0, 8);

    return {
      validRevenue,
      validOrderCount,
      completedCount,
      activeCount,
      cancelledCount,
      avgTicket,
      dineInRev,
      takeawayRev,
      deliveryRev,
      codRev,
      qrisRev,
      gatewayRev,
      topMenus,
    };
  }, [filteredOrders]);

  const handleExportCsv = () => {
    const header = [
      'No Pesanan',
      'Tanggal',
      'Pelanggan',
      'WhatsApp',
      'Metode',
      'Meja',
      'Pembayaran',
      'Status Pembayaran',
      'Status Pesanan',
      'Total (Rp)',
      'Item Menu',
    ];
    const rows = filteredOrders.map((o) => [
      o.order_number,
      o.created_at,
      `"${o.customer_name.replace(/"/g, '""')}"`,
      o.customer_whatsapp,
      getOrderMethodLabel(o.order_method),
      o.table_code || '-',
      getPaymentMethodLabel(o.payment_method, o.payment_provider),
      getPaymentStatusLabel(o.payment_status),
      getOrderStatusLabel(o.status),
      String(o.total),
      `"${o.items.map((i) => `${i.quantity}x ${i.name}`).join('; ').replace(/"/g, '""')}"`,
    ]);
    const csv = [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Laporan-Nirwana-River-${range}-${todayStr}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* Detail Modal */}
      {selectedOrder && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#1A241E]/45 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-xl max-h-[90vh] overflow-y-auto rounded-2xl border border-[#E2E6DF] bg-white p-6 space-y-4">
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-[#E2E6DF]">
              <div>
                <p className="text-xs font-semibold text-[#8C6D2E]">Arsip Transaksi</p>
                <h3 className="font-display text-xl font-semibold text-[#1A241E]">
                  {selectedOrder.order_number}
                </h3>
                <p className="text-xs font-mono text-[#5A6960] tabular-nums">
                  {selectedOrder.created_at}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedOrder(null)}
                className="h-9 w-9 rounded-lg border border-[#E2E6DF] flex items-center justify-center text-[#5A6960] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="rounded-xl border border-[#E2E6DF] bg-[#FAF9F6] p-4 text-sm space-y-1.5">
              <p>
                <span className="text-[#5A6960]">Pelanggan:</span>{' '}
                <strong className="text-[#1A241E]">{selectedOrder.customer_name}</strong> ({selectedOrder.customer_whatsapp})
              </p>
              <p>
                <span className="text-[#5A6960]">Layanan:</span>{' '}
                {getOrderMethodLabel(selectedOrder.order_method)}
                {selectedOrder.table_code ? ` · ${selectedOrder.table_code}` : ''}
              </p>
              <p className="flex flex-wrap items-center gap-2">
                <span className="text-[#5A6960]">Pembayaran:</span>
                <span>{getPaymentMethodLabel(selectedOrder.payment_method, selectedOrder.payment_provider)}</span>
                <PaymentBadge status={selectedOrder.payment_status} />
                <span className="text-[#5A6960]">· Pesanan:</span>
                <strong>{getOrderStatusLabel(selectedOrder.status)}</strong>
              </p>
            </div>

            <div className="divide-y divide-[#E2E6DF] rounded-xl border border-[#E2E6DF] px-4">
              {selectedOrder.items.map((item, idx) => (
                <div key={`${item.menu_id}-${idx}`} className="py-3 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="h-10 w-12 shrink-0 overflow-hidden rounded border border-[#E2E6DF] bg-[#F2F4F0]">
                      {item.image_url ? (
                        <img
                          src={item.image_url}
                          alt={item.name}
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center text-[#14452F]/40">
                          <Utensils className="h-4 w-4" />
                        </div>
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-[#1A241E] truncate">{item.name}</p>
                      <p className="text-xs font-mono text-[#5A6960] tabular-nums">
                        {item.quantity}x · {formatRupiah(item.price)}
                      </p>
                    </div>
                  </div>
                  <span className="font-mono text-sm font-semibold text-[#1A241E] tabular-nums shrink-0">
                    {formatRupiah(item.subtotal)}
                  </span>
                </div>
              ))}
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-[#E2E6DF]">
              <span className="text-sm font-medium text-[#5A6960]">Total Transaksi</span>
              <span className="font-mono text-xl font-semibold text-[#14452F] tabular-nums">
                {formatRupiah(selectedOrder.total)}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Period Selector & CSV Export */}
      <section className="rounded-2xl border border-[#E2E6DF] bg-white p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-[#8C6D2E]">Analitik &amp; Arsip Penjualan</p>
            <h2 className="font-display text-2xl font-semibold text-[#1A241E] mt-0.5">
              Laporan Penjualan &amp; Riwayat Transaksi Pembayaran
            </h2>
          </div>

          <button
            type="button"
            disabled={filteredOrders.length === 0}
            onClick={handleExportCsv}
            className="inline-flex items-center gap-2 self-start lg:self-auto min-h-[42px] px-4 py-2 rounded-xl bg-[#14452F] text-white text-xs sm:text-sm font-semibold hover:bg-[#0E3423] disabled:opacity-50 cursor-pointer"
          >
            <Download className="h-4 w-4" />
            <span>Ekspor Laporan CSV</span>
          </button>
        </div>

        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pt-4 border-t border-[#E2E6DF]">
          <div className="flex flex-wrap items-center gap-1 rounded-xl border border-[#E2E6DF] bg-[#FAF9F6] p-1">
            {(
              [
                { id: 'daily', label: 'Harian (Hari Ini)' },
                { id: 'weekly', label: 'Mingguan (7 Hari)' },
                { id: 'monthly', label: 'Bulanan (30 Hari)' },
                { id: 'all', label: 'Semua Waktu' },
                { id: 'custom', label: 'Rentang Tanggal' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setRange(opt.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  range === opt.id
                    ? 'bg-[#14452F] text-white'
                    : 'text-[#5A6960] hover:text-[#1A241E]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
            aria-label="Filter status laporan"
            className="min-h-[40px] rounded-xl border border-[#E2E6DF] bg-[#FAF9F6] px-3 py-1.5 text-sm text-[#1A241E]"
          >
            <option value="all">Semua Status Transaksi</option>
            <option value="completed">Hanya Selesai</option>
            <option value="active">Hanya Sedang Aktif</option>
            <option value="cancelled">Dibatalkan</option>
          </select>
        </div>

        {range === 'custom' && (
          <div className="flex flex-wrap items-center gap-3 rounded-xl border border-[#E2E6DF] bg-[#FAF9F6] p-3.5 text-xs">
            <Calendar className="h-4 w-4 text-[#14452F]" />
            <label className="flex items-center gap-2">
              <span className="text-[#5A6960] font-medium">Dari:</span>
              <input
                type="date"
                value={customStart}
                onChange={(e) => setCustomStart(e.target.value)}
                className="rounded-lg border border-[#E2E6DF] bg-white px-2.5 py-1.5 font-mono"
              />
            </label>
            <label className="flex items-center gap-2">
              <span className="text-[#5A6960] font-medium">Sampai:</span>
              <input
                type="date"
                value={customEnd}
                onChange={(e) => setCustomEnd(e.target.value)}
                className="rounded-lg border border-[#E2E6DF] bg-white px-2.5 py-1.5 font-mono"
              />
            </label>
          </div>
        )}
      </section>

      {/* Summary KPIs */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-2xl border border-[#E2E6DF] bg-white p-5">
          <p className="text-xs font-medium text-[#5A6960]">Omzet Periode Ini</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-[#14452F] tabular-nums">
            {formatRupiah(analytics.validRevenue)}
          </p>
          <p className="mt-1 text-xs text-[#5A6960] font-mono tabular-nums">
            {analytics.validOrderCount} transaksi valid
          </p>
        </div>
        <div className="rounded-2xl border border-[#E2E6DF] bg-white p-5">
          <p className="text-xs font-medium text-[#5A6960]">Rata-rata Transaksi</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-[#1A241E] tabular-nums">
            {formatRupiah(analytics.avgTicket)}
          </p>
          <p className="mt-1 text-xs text-[#5A6960] font-mono tabular-nums">
            {analytics.completedCount} selesai · {analytics.activeCount} berjalan
          </p>
        </div>
        <div className="rounded-2xl border border-[#E2E6DF] bg-white p-5">
          <p className="text-xs font-medium text-[#5A6960]">Saluran Layanan</p>
          <p className="mt-2 font-mono text-sm font-semibold text-[#1A241E] tabular-nums">
            Dine-In: {formatRupiah(analytics.dineInRev)}
          </p>
          <p className="mt-1 text-xs text-[#5A6960] font-mono tabular-nums">
            Take Away: {formatRupiah(analytics.takeawayRev)} · Delivery: {formatRupiah(analytics.deliveryRev)}
          </p>
        </div>
        <div className="rounded-2xl border border-[#E2E6DF] bg-white p-5">
          <p className="text-xs font-medium text-[#5A6960]">Metode Pembayaran</p>
          <p className="mt-2 font-mono text-sm font-semibold text-[#14452F] tabular-nums">
            QRIS: {formatRupiah(analytics.qrisRev)}
          </p>
          <p className="mt-1 text-xs text-[#5A6960] font-mono tabular-nums">
            Online Gateway: {formatRupiah(analytics.gatewayRev)} · Kasir: {formatRupiah(analytics.codRev)}
          </p>
        </div>
      </div>

      {/* Menu Sales Breakdown + Complete Transaction History */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <section className="xl:col-span-4 rounded-2xl border border-[#E2E6DF] bg-white p-5">
          <h3 className="font-display text-lg font-semibold text-[#1A241E] pb-3 border-b border-[#E2E6DF]">
            Performa Menu Periode Ini
          </h3>
          {analytics.topMenus.length === 0 ? (
            <p className="py-10 text-center text-sm text-[#5A6960]">
              Belum ada data penjualan menu pada periode ini.
            </p>
          ) : (
            <div className="divide-y divide-[#E2E6DF] mt-2">
              {analytics.topMenus.map((m, idx) => (
                <div key={m.name} className="py-3 flex items-center justify-between gap-2 text-sm">
                  <div className="min-w-0">
                    <p className="font-medium text-[#1A241E] truncate">
                      <span className="font-mono text-xs text-[#8C6D2E] mr-1.5">
                        {idx + 1}.
                      </span>
                      {m.name}
                    </p>
                    <p className="text-xs text-[#5A6960] font-mono tabular-nums">
                      {m.qty} porsi terjual
                    </p>
                  </div>
                  <span className="font-mono text-xs font-semibold text-[#14452F] tabular-nums shrink-0">
                    {formatRupiah(m.revenue)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="xl:col-span-8 rounded-2xl border border-[#E2E6DF] bg-white overflow-hidden">
          <div className="px-5 py-4 border-b border-[#E2E6DF] flex items-center justify-between">
            <h3 className="font-display text-lg font-semibold text-[#1A241E]">
              Riwayat Transaksi ({filteredOrders.length})
            </h3>
            <span className="text-xs text-[#5A6960]">
              Termasuk pesanan selesai &amp; status pembayaran
            </span>
          </div>

          {filteredOrders.length === 0 ? (
            <div className="px-6 py-14 text-center text-sm text-[#5A6960]">
              Tidak ada transaksi pada rentang periode dan filter ini.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-[#E2E6DF] bg-[#FAF9F6] text-xs font-semibold text-[#5A6960]">
                  <tr>
                    <th className="px-4 py-3">Order</th>
                    <th className="px-4 py-3">Pelanggan</th>
                    <th className="px-4 py-3">Layanan</th>
                    <th className="px-4 py-3">Pembayaran</th>
                    <th className="px-4 py-3">Pesanan</th>
                    <th className="px-4 py-3 text-right">Total</th>
                    <th className="px-4 py-3 text-right">Detail</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E6DF]">
                  {filteredOrders.map((ord) => (
                    <tr key={ord.id} className="hover:bg-[#FAF9F6]">
                      <td className="px-4 py-3">
                        <p className="font-mono text-xs font-semibold text-[#14452F] tabular-nums">
                          {ord.order_number}
                        </p>
                        <p className="font-mono text-[11px] text-[#5A6960] tabular-nums">
                          {ord.created_at}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-[#1A241E]">{ord.customer_name}</td>
                      <td className="px-4 py-3 text-xs text-[#5A6960]">
                        {ord.order_method === 'dine_in' && ord.table_code
                          ? `Dine-In (${ord.table_code})`
                          : getOrderMethodLabel(ord.order_method)}
                      </td>
                      <td className="px-4 py-3">
                        <div className="space-y-1">
                          <p className="text-[11px] text-[#5A6960]">
                            {ord.payment_method.toUpperCase()}
                          </p>
                          <PaymentBadge status={ord.payment_status} />
                        </div>
                      </td>
                      <td className="px-4 py-3 text-xs font-semibold text-[#1A241E]">
                        {getOrderStatusLabel(ord.status)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-semibold text-[#14452F] tabular-nums">
                        {formatRupiah(ord.total)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => setSelectedOrder(ord)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#E2E6DF] bg-white text-xs font-medium text-[#1A241E] hover:bg-[#F2F4F0] cursor-pointer"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          <span>Lihat</span>
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>

      {/* Dedicated Payment Gateway Transaction Ledger */}
      <section className="rounded-2xl border border-[#E2E6DF] bg-white overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E2E6DF] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <CreditCard className="h-4 w-4 text-[#14452F]" />
            <h3 className="font-display text-lg font-semibold text-[#1A241E]">
              Riwayat Transaksi Pembayaran ({transactions.length})
            </h3>
          </div>
          <span className="text-xs text-[#5A6960]">
            Tercatat otomatis di database berdasarkan nomor pesanan &amp; terverifikasi server
          </span>
        </div>

        {transactions.length === 0 ? (
          <div className="px-6 py-12 text-center text-sm text-[#5A6960]">
            Belum ada riwayat transaksi pembayaran yang tercatat di database.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[#E2E6DF] bg-[#FAF9F6] text-xs font-semibold text-[#5A6960]">
                <tr>
                  <th className="px-4 py-3">Referensi</th>
                  <th className="px-4 py-3">No. Pesanan</th>
                  <th className="px-4 py-3">Penyedia &amp; Kanal</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Terverifikasi</th>
                  <th className="px-4 py-3 text-right">Nominal</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E6DF]">
                {transactions.map((tx) => (
                  <tr key={tx.id} className="hover:bg-[#FAF9F6]">
                    <td className="px-4 py-3 font-mono text-xs text-[#1A241E]">
                      {tx.merchant_reference}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs font-semibold text-[#14452F] tabular-nums">
                      {tx.order_number}
                      {tx.table_code && (
                        <span className="ml-1.5 text-[#5A6960]">({tx.table_code})</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs text-[#5A6960]">
                      <span className="font-semibold text-[#1A241E]">{tx.provider}</span>
                      {tx.payment_channel && ` · ${tx.payment_channel}`}
                    </td>
                    <td className="px-4 py-3">
                      <PaymentBadge status={tx.payment_status} />
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-[#5A6960] tabular-nums">
                      {tx.verified_at ? tx.verified_at.slice(0, 19).replace('T', ' ') : '-'}
                    </td>
                    <td className="px-4 py-3 text-right font-mono font-semibold text-[#14452F] tabular-nums">
                      {formatRupiah(tx.amount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
