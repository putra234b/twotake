import { useState } from 'react';
import { Plus, Utensils } from 'lucide-react';
import type { MenuItem } from '../types';
import { formatRupiah } from '../utils/format';

interface MenuCardProps {
  item: MenuItem;
  onSelect: (item: MenuItem) => void;
  onQuickAdd: (item: MenuItem) => void;
}

export function MenuCard({ item, onSelect, onQuickAdd }: MenuCardProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const isPoster = item.image_url.startsWith('/assets/aistudio/');
  const outOfStock = !item.is_available || (item.stock !== null && item.stock <= 0);
  const lowStock = item.is_available && item.stock !== null && item.stock > 0 && item.stock <= 10;

  return (
    <article className="group flex flex-col bg-white border border-[#E2E6DF] rounded-2xl overflow-hidden transition-all duration-200 hover:-translate-y-0.5 hover:border-[#14452F]/40 hover:shadow-[0_10px_28px_-14px_rgba(20,69,47,0.18)]">
      <button
        type="button"
        onClick={() => onSelect(item)}
        className={`relative aspect-[4/3] w-full overflow-hidden text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#14452F] ${
          isPoster ? 'bg-[#111512]' : 'bg-[#F2F4F0]'
        }`}
        aria-label={`Lihat detail ${item.name}`}
      >
        {item.image_url && !imgFailed ? (
          <img
            src={item.image_url}
            alt={item.name}
            loading="lazy"
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className={`h-full w-full transition-transform duration-300 group-hover:scale-[1.03] ${
              isPoster ? 'object-contain' : 'object-cover'
            }`}
          />
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-[#F2F4F0] to-[#E6ECE2] px-6 text-center">
            <Utensils className="h-7 w-7 text-[#14452F]/45 mb-2" strokeWidth={1.5} />
            <span className="font-display text-sm font-medium text-[#14452F]/80 line-clamp-2">
              {item.name}
            </span>
          </div>
        )}
        {outOfStock && (
          <div className="absolute inset-0 bg-[#FAF9F6]/80 flex items-center justify-center">
            <span className="px-3.5 py-1.5 bg-white border border-[#E2E6DF] rounded-lg text-xs font-semibold text-[#5A6960]">
              Sedang Habis
            </span>
          </div>
        )}
      </button>

      <div className="flex flex-1 flex-col p-5">
        <div className="flex items-center gap-2 text-xs text-[#5A6960] mb-1.5">
          <span className="truncate">{item.category_name || 'Menu Restoran'}</span>
          {item.is_favorite && (
            <>
              <span aria-hidden="true">·</span>
              <span className="text-[#8C6D2E] font-semibold shrink-0">Favorit</span>
            </>
          )}
          {lowStock && (
            <>
              <span aria-hidden="true">·</span>
              <span className="text-amber-700 font-mono font-medium tabular-nums shrink-0">
                Sisa {item.stock}
              </span>
            </>
          )}
        </div>

        <button
          type="button"
          onClick={() => onSelect(item)}
          className="text-left focus-visible:outline-none focus-visible:underline"
        >
          <h3 className="font-display text-lg font-semibold text-[#1A241E] leading-snug line-clamp-2 group-hover:text-[#14452F] transition-colors">
            {item.name}
          </h3>
        </button>

        {item.description && (
          <p className="mt-1.5 text-sm text-[#5A6960] line-clamp-2 leading-relaxed">
            {item.description}
          </p>
        )}

        <div className="mt-auto pt-4 flex items-center justify-between gap-3 border-t border-[#E2E6DF]/70">
          <span className="font-mono text-base font-semibold text-[#14452F] tabular-nums">
            {formatRupiah(item.price)}
          </span>

          <button
            type="button"
            disabled={outOfStock}
            onClick={() => {
              if (item.options.length > 0) {
                onSelect(item);
              } else {
                onQuickAdd(item);
              }
            }}
            className="inline-flex items-center justify-center gap-1.5 min-h-[40px] px-4 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 bg-[#14452F] text-white hover:bg-[#0E3423] disabled:bg-[#E2E6DF] disabled:text-[#5A6960] disabled:cursor-not-allowed cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>{item.options.length > 0 ? 'Pilih' : 'Tambah'}</span>
          </button>
        </div>
      </div>
    </article>
  );
}
