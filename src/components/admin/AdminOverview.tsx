import { useState } from 'react';
import {
  ArrowRight,
  ClipboardList,
  TrendingUp,
  Utensils,
  UtensilsCrossed,
  Wallet,
} from 'lucide-react';
import type { AdminStats, MenuItem, OrderRecord, TableRecord } from '../../types';
import {
  formatRupiah,
  getOrderMethodLabel,
  getOrderStatusLabel,
} from '../../utils/format';

interface AdminOverviewProps {
  stats: AdminStats | null;
  orders: OrderRecord[];
  menuItems: MenuItem[];
  tables: TableRecord[];
  onOpenTab: (tab: 'orders' | 'menu' | 'tables' | 'reports') => void;
}

const ACTIVE_STATUSES = ['pending', 'confirmed', 'preparing', 'ready'];

function statusTextTone(status: string): string {
  switch (status) {
    case 'pending':
      return 'text-amber-700';
    case 'confirmed':
    case 'preparing':
      return 'text-[#14452F]';
    case 'ready':
      return 'text-emerald-700';
    case 'completed':
      return 'text-[#5A6960]';
    case 'cancelled':
      return 'text-red-700';
    default:
      return 'text-[#5A6960]';
  }
}

export function AdminOverview({
  stats,
  orders,
  menuItems,
  tables,
  onOpenTab,
}: AdminOverviewProps) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const dailySales = stats?.daily_sales || [];
  const maxRevenue = Math.max(100000, ...dailySales.map((d) => d.revenue));
  const topMenus = stats?.top_menus || [];

  const occupiedTableCount = new Set(
    orders
      .filter((o) => o.order_method === 'dine_in' && o.table_code && ACTIVE_STATUSES.includes(o.status))
      .map((o) => o.table_code)
  ).size;

  const recentOrders = orders.slice(0, 7);

  return (
    <div className="space-y-6">
      {/* KPI Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-2xl border border-[#E2E6DF] bg-white p-5">
          <div className="flex items-center justify-between text-xs font-medium text-[#5A6960]">
            <span>Total Omzet</span>
            <Wallet className="h-4 w-4 text-[#14452F]" />
          </div>
          <p className="mt-3 font-mono text-2xl font-semibold text-[#14452F] tabular-nums">
            {formatRupiah(stats?.total_revenue ?? 0)}
          </p>
          <p className="mt-1.5 text-xs text-[#5A6960] font-mono tabular-nums">
            Hari ini: {formatRupiah(stats?.today_revenue ?? 0)}
          </p>
        </div>

        <div className="rounded-2xl border border-[#E2E6DF] bg-white p-5">
          <div className="flex items-center justify-between text-xs font-medium text-[#5A6960]">
            <span>Pesanan Aktif</span>
            <ClipboardList className="h-4 w-4 text-[#8C6D2E]" />
          </div>
          <p className="mt-3 font-mono text-2xl font-semibold text-[#1A241E] tabular-nums">
            {stats?.active_orders ?? 0}
          </p>
          <p className="mt-1.5 text-xs text-[#8C6D2E] font-mono tabular-nums">
            {stats?.pending_orders ?? 0} baru masuk · {stats?.total_orders ?? 0} total
          </p>
        </div>

        <div className="rounded-2xl border border-[#E2E6DF] bg-white p-5">
          <div className="flex items-center justify-between text-xs font-medium text-[#5A6960]">
            <span>Katalog Menu</span>
            <UtensilsCrossed className="h-4 w-4 text-[#14452F]" />
          </div>
          <p className="mt-3 font-mono text-2xl font-semibold text-[#1A241E] tabular-nums">
            {stats?.total_menu_count ?? menuItems.length} / 95
          </p>
          <p className="mt-1.5 text-xs text-[#5A6960] font-mono tabular-nums">
            {stats?.active_menu_count ?? menuItems.filter((m) => m.is_available).length} menu tersedia
          </p>
        </div>

        <div className="rounded-2xl border border-[#E2E6DF] bg-white p-5">
          <div className="flex items-center justify-between text-xs font-medium text-[#5A6960]">
            <span>Status Meja Restoran</span>
            <TrendingUp className="h-4 w-4 text-[#14452F]" />
          </div>
          <p className="mt-3 font-mono text-2xl font-semibold text-[#1A241E] tabular-nums">
            {occupiedTableCount} / {stats?.active_table_count ?? tables.filter((t) => t.active).length}
          </p>
          <p className="mt-1.5 text-xs text-[#5A6960] font-mono tabular-nums">
            Meja sedang terisi · {tables.length} meja terdaftar
          </p>
        </div>
      </div>

      {/* Main Analytics Split: 14-Day Sales Chart + Best Sellers */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <section className="xl:col-span-8 rounded-2xl border border-[#E2E6DF] bg-white p-6 flex flex-col justify-between">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-[#E2E6DF]">
            <div>
              <p className="text-xs font-medium text-[#8C6D2E]">Performa Penjualan</p>
              <h2 className="font-display text-xl font-semibold text-[#1A241E]">
                Grafik Omzet 14 Hari Terakhir
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onOpenTab('reports')}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#14452F] hover:underline self-start sm:self-auto cursor-pointer"
            >
              <span>Buka Laporan Lengkap</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="mt-6">
            {dailySales.every((d) => d.revenue === 0) ? (
              <div className="rounded-xl border border-dashed border-[#E2E6DF] bg-[#FAF9F6] px-6 py-14 text-center space-y-2">
                <p className="font-display text-lg font-semibold text-[#1A241E]">
                  Belum Ada Transaksi Penjualan Tercatat
                </p>
                <p className="text-sm text-[#5A6960] max-w-md mx-auto">
                  Grafik omzet harian akan terisi secara otomatis segera setelah pelanggan melakukan pemesanan melalui QR meja atau storefront.
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="h-56 flex items-end gap-1.5 sm:gap-2.5 pt-8">
                  {dailySales.map((point, idx) => {
                    const heightPct =
                      point.revenue > 0 ? Math.max(8, Math.round((point.revenue / maxRevenue) * 100)) : 4;
                    const isHovered = hoveredIdx === idx;
                    return (
                      <div
                        key={point.date}
                        onMouseEnter={() => setHoveredIdx(idx)}
                        onMouseLeave={() => setHoveredIdx(null)}
                        className="relative flex-1 flex flex-col items-center justify-end h-full group"
                      >
                        {isHovered && (
                          <div className="absolute -top-2 z-10 -translate-y-full rounded-lg border border-[#E2E6DF] bg-[#1A241E] px-2.5 py-1.5 text-[11px] text-white whitespace-nowrap shadow-md pointer-events-none">
                            <p className="font-semibold">{point.label}</p>
                            <p className="font-mono tabular-nums text-[#E5C98B]">
                              {formatRupiah(point.revenue)}
                            </p>
                            <p className="font-mono tabular-nums text-white/80">
                              {point.orders} transaksi
                            </p>
                          </div>
                        )}
                        <div
                          style={{ height: `${heightPct}%` }}
                          className={`w-full max-w-[32px] rounded-t-md transition-colors ${
                            point.revenue > 0
                              ? isHovered
                                ? 'bg-[#B59449]'
                                : 'bg-[#14452F]'
                              : 'bg-[#E2E6DF]/60'
                          }`}
                        />
                      </div>
                    );
                  })}
                </div>
                <div className="flex items-center justify-between text-[11px] font-mono text-[#5A6960] border-t border-[#E2E6DF] pt-2">
                  <span>{dailySales[0]?.label}</span>
                  <span>{dailySales[Math.floor(dailySales.length / 2)]?.label}</span>
                  <span>{dailySales[dailySales.length - 1]?.label}</span>
                </div>
              </div>
            )}
          </div>
        </section>

        {/* Best Selling Menus */}
        <section className="xl:col-span-4 rounded-2xl border border-[#E2E6DF] bg-white p-6 flex flex-col">
          <div className="flex items-center justify-between pb-4 border-b border-[#E2E6DF]">
            <div>
              <p className="text-xs font-medium text-[#8C6D2E]">Menu Terlaris</p>
              <h2 className="font-display text-xl font-semibold text-[#1A241E]">
                Paling Banyak Dipesan
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onOpenTab('menu')}
              className="text-xs font-semibold text-[#14452F] hover:underline cursor-pointer"
            >
              Lihat Menu
            </button>
          </div>

          {topMenus.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center py-12 text-center text-sm text-[#5A6960]">
              <Utensils className="h-7 w-7 text-[#14452F]/35 mb-2" />
              <p>Peringkat menu terlaris akan tampil otomatis dari pesanan masuk.</p>
            </div>
          ) : (
            <div className="divide-y divide-[#E2E6DF] mt-2">
              {topMenus.map((item, idx) => (
                <div key={item.menu_id} className="py-3 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="font-mono text-xs font-semibold text-[#8C6D2E] w-5 shrink-0 tabular-nums">
                      0{idx + 1}
                    </span>
                    <div className="h-10 w-10 shrink-0 overflow-hidden rounded-lg border border-[#E2E6DF] bg-[#F2F4F0]">
                      {item.image_url ? (
                        <img
                          src={item.image_url}
                          alt={item.name}
                          referrerPolicy="no-referrer"
                          className={`h-full w-full ${
                            item.image_url.startsWith('/assets/aistudio/') ? 'object-contain bg-[#111512]' : 'object-cover'
                          }`}
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center text-[#14452F]/40">
                          <Utensils className="h-4 w-4" />
                        </div>
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#1A241E] truncate">{item.name}</p>
                      <p className="text-xs text-[#5A6960] font-mono tabular-nums">
                        {item.quantity_sold} porsi terjual
                      </p>
                    </div>
                  </div>
                  <span className="font-mono text-xs font-semibold text-[#14452F] tabular-nums shrink-0">
                    {formatRupiah(item.revenue)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Recent Activity Table */}
      <section className="rounded-2xl border border-[#E2E6DF] bg-white overflow-hidden">
        <div className="px-6 py-4 border-b border-[#E2E6DF] flex items-center justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-[#8C6D2E]">Aktivitas Terkini</p>
            <h2 className="font-display text-xl font-semibold text-[#1A241E]">
              Pesanan Masuk Terbaru
            </h2>
          </div>
          <button
            type="button"
            onClick={() => onOpenTab('orders')}
            className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-[#14452F] hover:underline cursor-pointer whitespace-nowrap"
          >
            <span>Buka Live Pesanan</span>
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>

        {recentOrders.length === 0 ? (
          <div className="px-6 py-12 text-center text-sm text-[#5A6960]">
            Belum ada pesanan masuk saat ini. Pantau pesanan baru secara real-time di halaman Live Pesanan.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[#E2E6DF] bg-[#FAF9F6] text-xs font-semibold text-[#5A6960]">
                <tr>
                  <th className="px-5 py-3">No. Pesanan</th>
                  <th className="px-5 py-3">Pelanggan</th>
                  <th className="px-5 py-3">Meja / Metode</th>
                  <th className="px-5 py-3">Waktu</th>
                  <th className="px-5 py-3 text-right">Total</th>
                  <th className="px-5 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E6DF]">
                {recentOrders.map((ord) => (
                  <tr
                    key={ord.id}
                    onClick={() => onOpenTab('orders')}
                    className="hover:bg-[#FAF9F6] cursor-pointer transition-colors"
                  >
                    <td className="px-5 py-3.5 font-mono text-xs font-semibold text-[#14452F] tabular-nums whitespace-nowrap">
                      {ord.order_number}
                    </td>
                    <td className="px-5 py-3.5 font-medium text-[#1A241E] whitespace-nowrap">
                      {ord.customer_name}
                    </td>
                    <td className="px-5 py-3.5 text-[#5A6960] whitespace-nowrap">
                      {ord.order_method === 'dine_in' && ord.table_code
                        ? `${ord.table_name || ord.table_code} (${ord.table_code})`
                        : getOrderMethodLabel(ord.order_method)}
                    </td>
                    <td className="px-5 py-3.5 font-mono text-xs text-[#5A6960] tabular-nums whitespace-nowrap">
                      {ord.created_at}
                    </td>
                    <td className="px-5 py-3.5 text-right font-mono font-semibold text-[#1A241E] tabular-nums whitespace-nowrap">
                      {formatRupiah(ord.total)}
                    </td>
                    <td className={`px-5 py-3.5 text-xs font-semibold whitespace-nowrap ${statusTextTone(ord.status)}`}>
                      {getOrderStatusLabel(ord.status)}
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
