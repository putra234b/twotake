import { ArrowRight, Minus, Plus, ShoppingBag, Trash2, Utensils } from 'lucide-react';
import type { CartItem, TableRecord } from '../types';
import { formatRupiah } from '../utils/format';
import type { AppView } from '../components/Navbar';

interface CartPageProps {
  cart: CartItem[];
  activeTable: TableRecord | null;
  onUpdateQty: (cartKey: string, delta: number) => void;
  onUpdateNote: (cartKey: string, note: string) => void;
  onRemoveItem: (cartKey: string) => void;
  onNavigate: (view: AppView) => void;
}

export function CartPage({
  cart,
  activeTable,
  onUpdateQty,
  onUpdateNote,
  onRemoveItem,
  onNavigate,
}: CartPageProps) {
  const subtotal = cart.reduce((sum, item) => sum + item.menu.price * item.quantity, 0);
  const totalItems = cart.reduce((sum, item) => sum + item.quantity, 0);

  if (cart.length === 0) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16 sm:px-6">
        <div className="rounded-2xl border border-[#E2E6DF] bg-white px-6 py-16 text-center">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-[#F2F4F0] text-[#14452F]">
            <ShoppingBag className="h-6 w-6" />
          </div>
          <h1 className="font-display text-2xl font-semibold text-[#1A241E]">
            Keranjang Pesanan Masih Kosong
          </h1>
          <p className="mt-2 text-sm text-[#5A6960] max-w-md mx-auto">
            Pilih hidangan favorit dari menu kami untuk dinikmati di meja tepi sungai atau dipesan antar.
          </p>
          <button
            type="button"
            onClick={() => onNavigate('menu')}
            className="mt-6 inline-flex items-center gap-2 min-h-[46px] px-6 py-3 rounded-lg bg-[#14452F] text-white text-sm font-semibold hover:bg-[#0E3423] cursor-pointer"
          >
            <span>Jelajahi Menu</span>
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 pb-20">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-[#E2E6DF]">
        <div>
          <p className="text-xs font-medium text-[#8C6D2E] mb-1">
            {activeTable ? `Dine-In · ${activeTable.name} (${activeTable.code})` : 'Tinjau Pesanan Anda'}
          </p>
          <h1 className="font-display text-3xl font-semibold text-[#1A241E]">Keranjang Pesanan</h1>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('menu')}
          className="text-sm font-semibold text-[#14452F] hover:underline self-start sm:self-auto cursor-pointer"
        >
          + Tambah Menu Lain
        </button>
      </div>

      <div className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-12">
        <div className="lg:col-span-8 space-y-4">
          {cart.map((entry) => (
            <div
              key={entry.cartKey}
              className="rounded-xl border border-[#E2E6DF] bg-white p-4 sm:p-5 space-y-4"
            >
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                <div className="flex items-start gap-4">
                  <div className="h-20 w-24 shrink-0 overflow-hidden rounded-lg border border-[#E2E6DF] bg-[#F2F4F0]">
                    {entry.menu.image_url ? (
                      <img
                        src={entry.menu.image_url}
                        alt={entry.menu.name}
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center text-[#14452F]/40">
                        <Utensils className="h-5 w-5" />
                      </div>
                    )}
                  </div>

                  <div className="space-y-1">
                    <h2 className="font-display text-lg font-semibold text-[#1A241E]">
                      {entry.menu.name}
                    </h2>
                    {entry.selectedOption && (
                      <p className="text-xs font-medium text-[#14452F]">{entry.selectedOption}</p>
                    )}
                    <p className="font-mono text-sm text-[#5A6960] tabular-nums">
                      {formatRupiah(entry.menu.price)} / porsi
                    </p>
                  </div>
                </div>

                <div className="flex items-center justify-between sm:justify-end gap-4">
                  <div className="flex items-center rounded-lg border border-[#E2E6DF] bg-[#FAF9F6]">
                    <button
                      type="button"
                      onClick={() => onUpdateQty(entry.cartKey, -1)}
                      aria-label={`Kurangi ${entry.menu.name}`}
                      className="h-11 w-11 flex items-center justify-center text-[#1A241E] hover:bg-[#E2E6DF]/40 rounded-l-lg cursor-pointer"
                    >
                      <Minus className="h-4 w-4" />
                    </button>
                    <span className="w-9 text-center font-mono text-sm font-semibold tabular-nums">
                      {entry.quantity}
                    </span>
                    <button
                      type="button"
                      onClick={() => onUpdateQty(entry.cartKey, 1)}
                      aria-label={`Tambah ${entry.menu.name}`}
                      className="h-11 w-11 flex items-center justify-center text-[#1A241E] hover:bg-[#E2E6DF]/40 rounded-r-lg cursor-pointer"
                    >
                      <Plus className="h-4 w-4" />
                    </button>
                  </div>

                  <div className="text-right min-w-[100px]">
                    <p className="font-mono text-base font-semibold text-[#14452F] tabular-nums">
                      {formatRupiah(entry.menu.price * entry.quantity)}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => onRemoveItem(entry.cartKey)}
                    aria-label={`Hapus ${entry.menu.name}`}
                    className="h-11 w-11 flex items-center justify-center rounded-lg text-[#5A6960] hover:bg-red-50 hover:text-red-700 transition-colors cursor-pointer"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>

              <div className="pt-3 border-t border-[#E2E6DF]/70">
                <input
                  type="text"
                  maxLength={200}
                  value={entry.note}
                  onChange={(e) => onUpdateNote(entry.cartKey, e.target.value)}
                  placeholder="Tambahkan catatan khusus untuk menu ini (opsional)..."
                  aria-label={`Catatan untuk ${entry.menu.name}`}
                  className="w-full min-h-[40px] rounded-lg border border-[#E2E6DF] bg-[#FAF9F6] px-3 py-1.5 text-xs sm:text-sm text-[#1A241E] placeholder:text-[#5A6960]/70 focus:border-[#14452F] focus:bg-white focus:outline-none"
                />
              </div>
            </div>
          ))}
        </div>

        <aside className="lg:col-span-4">
          <div className="sticky top-24 rounded-2xl border border-[#E2E6DF] bg-white p-6 space-y-5">
            <h2 className="font-display text-xl font-semibold text-[#1A241E]">
              Ringkasan Pesanan
            </h2>

            <div className="space-y-3 text-sm border-b border-[#E2E6DF] pb-4">
              <div className="flex justify-between text-[#5A6960]">
                <span>Total Item</span>
                <span className="font-mono tabular-nums text-[#1A241E] font-medium">
                  {totalItems} porsi
                </span>
              </div>
              <div className="flex justify-between text-[#5A6960]">
                <span>Subtotal</span>
                <span className="font-mono tabular-nums text-[#1A241E] font-medium">
                  {formatRupiah(subtotal)}
                </span>
              </div>
            </div>

            <div className="flex items-center justify-between">
              <span className="text-base font-semibold text-[#1A241E]">Total Pembayaran</span>
              <span className="font-mono text-xl font-semibold text-[#14452F] tabular-nums">
                {formatRupiah(subtotal)}
              </span>
            </div>

            <button
              type="button"
              onClick={() => onNavigate('checkout')}
              className="flex w-full min-h-[48px] items-center justify-center gap-2 rounded-lg bg-[#14452F] px-5 py-3 text-sm font-semibold text-white hover:bg-[#0E3423] transition-colors cursor-pointer"
            >
              <span>Lanjut ke Checkout</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </aside>
      </div>
    </div>
  );
}
