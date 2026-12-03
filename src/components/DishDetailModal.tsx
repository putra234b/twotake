import { useState } from 'react';
import { Minus, Plus, Utensils, X } from 'lucide-react';
import type { MenuItem } from '../types';
import { formatRupiah } from '../utils/format';

interface DishDetailModalProps {
  item: MenuItem;
  onClose: () => void;
  onAddToCart: (item: MenuItem, quantity: number, selectedOption?: string, note?: string) => void;
}

export function DishDetailModal({ item, onClose, onAddToCart }: DishDetailModalProps) {
  const [quantity, setQuantity] = useState(1);
  const [selectedOption, setSelectedOption] = useState<string>(item.options[0] || '');
  const [note, setNote] = useState('');
  const [imgFailed, setImgFailed] = useState(false);

  const outOfStock = !item.is_available || (item.stock !== null && item.stock <= 0);
  const maxQty = item.stock !== null ? Math.min(50, Math.max(1, item.stock)) : 50;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (outOfStock) return;
    onAddToCart(item, Math.min(quantity, maxQty), selectedOption || undefined, note.trim());
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#1A241E]/45 backdrop-blur-[2px] p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="dish-modal-title"
    >
      <div className="relative w-full max-w-xl max-h-[92vh] overflow-y-auto bg-white border border-[#E2E6DF] rounded-t-2xl sm:rounded-2xl">
        <button
          type="button"
          onClick={onClose}
          aria-label="Tutup detail menu"
          className="absolute right-4 top-4 z-10 flex h-10 w-10 items-center justify-center rounded-full bg-white/95 border border-[#E2E6DF] text-[#1A241E] hover:bg-[#F2F4F0] transition-colors cursor-pointer"
        >
          <X className="h-4 w-4" />
        </button>

        <div
          className={`aspect-[4/3] w-full overflow-hidden ${
            item.image_url.startsWith('/assets/aistudio/') ? 'bg-[#111512]' : 'bg-[#F2F4F0]'
          }`}
        >
          {item.image_url && !imgFailed ? (
            <img
              src={item.image_url}
              alt={item.name}
              referrerPolicy="no-referrer"
              onError={() => setImgFailed(true)}
              className={`h-full w-full ${
                item.image_url.startsWith('/assets/aistudio/') ? 'object-contain' : 'object-cover'
              }`}
            />
          ) : (
            <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-[#F2F4F0] to-[#E6ECE2] px-6 text-center">
              <Utensils className="h-10 w-10 text-[#14452F]/40 mb-2" strokeWidth={1.5} />
              <span className="font-display text-base text-[#14452F]/70">{item.name}</span>
            </div>
          )}
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5">
          <div>
            <div className="flex items-center gap-2 text-xs text-[#5A6960] mb-1">
              <span>{item.category_name || 'Menu'}</span>
              {item.is_favorite && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-[#8C6D2E] font-medium">Menu Favorit</span>
                </>
              )}
            </div>
            <div className="flex items-start justify-between gap-4">
              <h2 id="dish-modal-title" className="font-display text-2xl font-semibold text-[#1A241E]">
                {item.name}
              </h2>
              <span className="font-mono text-xl font-semibold text-[#14452F] tabular-nums shrink-0">
                {formatRupiah(item.price)}
              </span>
            </div>
            {item.description && (
              <p className="mt-2.5 text-sm text-[#5A6960] leading-relaxed">{item.description}</p>
            )}
          </div>

          {item.options.length > 0 && (
            <div className="pt-4 border-t border-[#E2E6DF]">
              <label className="block text-sm font-semibold text-[#1A241E] mb-2.5">
                Pilihan Kuah / Varian
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {item.options.map((opt) => {
                  const active = selectedOption === opt;
                  return (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => setSelectedOption(opt)}
                      className={`min-h-[44px] px-3.5 py-2.5 text-left text-sm rounded-lg border transition-colors cursor-pointer ${
                        active
                          ? 'border-[#14452F] bg-[#14452F]/5 text-[#14452F] font-semibold'
                          : 'border-[#E2E6DF] bg-white text-[#1A241E] hover:bg-[#FAF9F6]'
                      }`}
                    >
                      {opt}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="pt-4 border-t border-[#E2E6DF]">
            <label htmlFor="dish-note" className="block text-sm font-semibold text-[#1A241E] mb-2">
              Catatan Menu (Opsional)
            </label>
            <input
              id="dish-note"
              type="text"
              maxLength={200}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Contoh: tanpa bawang goreng, sambal dipisah..."
              className="w-full min-h-[44px] rounded-lg border border-[#E2E6DF] bg-[#FAF9F6] px-3.5 py-2 text-sm text-[#1A241E] placeholder:text-[#5A6960]/70 focus:border-[#14452F] focus:bg-white focus:outline-none"
            />
          </div>

          <div className="pt-4 border-t border-[#E2E6DF] flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4">
            <div className="flex items-center justify-between sm:justify-start gap-3">
              <span className="text-sm font-medium text-[#5A6960]">Jumlah</span>
              <div className="flex items-center border border-[#E2E6DF] rounded-lg bg-[#FAF9F6]">
                <button
                  type="button"
                  onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                  aria-label="Kurangi jumlah"
                  className="h-11 w-11 flex items-center justify-center text-[#1A241E] hover:bg-[#E2E6DF]/40 rounded-l-lg cursor-pointer"
                >
                  <Minus className="h-4 w-4" />
                </button>
                <span className="w-10 text-center font-mono text-sm font-semibold tabular-nums">
                  {quantity}
                </span>
                <button
                  type="button"
                  onClick={() => setQuantity((q) => Math.min(maxQty, q + 1))}
                  disabled={outOfStock || quantity >= maxQty}
                  aria-label="Tambah jumlah"
                  className="h-11 w-11 flex items-center justify-center text-[#1A241E] hover:bg-[#E2E6DF]/40 rounded-r-lg disabled:opacity-40 cursor-pointer"
                >
                  <Plus className="h-4 w-4" />
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={outOfStock}
              className="min-h-[48px] px-6 py-3 rounded-lg bg-[#14452F] text-white text-sm font-semibold hover:bg-[#0E3423] transition-colors disabled:bg-[#E2E6DF] disabled:text-[#5A6960] cursor-pointer whitespace-nowrap"
            >
              {!outOfStock
                ? `Tambah ke Keranjang · ${formatRupiah(item.price * quantity)}`
                : 'Menu Sedang Habis'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
