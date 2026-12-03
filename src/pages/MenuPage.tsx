import { useMemo, useState } from 'react';
import { Search, ShoppingBag, X } from 'lucide-react';
import type { Category, MenuItem, TableRecord } from '../types';
import { MenuCard } from '../components/MenuCard';
import { formatRupiah } from '../utils/format';
import type { AppView } from '../components/Navbar';

interface MenuPageProps {
  categories: Category[];
  menuItems: MenuItem[];
  selectedCategoryId: number | 'all';
  onSelectCategoryId: (catId: number | 'all') => void;
  onSelectDish: (item: MenuItem) => void;
  onQuickAdd: (item: MenuItem) => void;
  activeTable: TableRecord | null;
  cartCount: number;
  cartTotal: number;
  onNavigate: (view: AppView) => void;
}

export function MenuPage({
  categories,
  menuItems,
  selectedCategoryId,
  onSelectCategoryId,
  onSelectDish,
  onQuickAdd,
  activeTable,
  cartCount,
  cartTotal,
  onNavigate,
}: MenuPageProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [favoritesOnly, setFavoritesOnly] = useState(false);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return menuItems.filter((item) => {
      if (selectedCategoryId !== 'all' && item.category_id !== selectedCategoryId) {
        return false;
      }
      if (favoritesOnly && !item.is_favorite) {
        return false;
      }
      if (!q) return true;
      const haystack = `${item.name} ${item.description} ${item.category_name || ''} ${item.options.join(' ')}`.toLowerCase();
      return haystack.includes(q);
    });
  }, [menuItems, selectedCategoryId, favoritesOnly, searchQuery]);

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 pb-28">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-6 border-b border-[#E2E6DF]">
        <div>
          <p className="text-xs font-medium text-[#8C6D2E] mb-1">
            {activeTable ? `Dine-In · ${activeTable.name} (${activeTable.code})` : 'Katalog Hidangan Restoran'}
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#1A241E]">
            Daftar Menu Nirwana River
          </h1>
        </div>
        <p className="text-xs sm:text-sm text-[#5A6960] font-mono tabular-nums">
          Menampilkan {filteredItems.length} dari {menuItems.length} menu
        </p>
      </div>

      {/* Search & Filter Toolbar */}
      <div className="mt-6 space-y-4">
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#5A6960]" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari nama menu, paket grill, shabu, atau minuman..."
              aria-label="Cari menu"
              className="w-full min-h-[46px] rounded-xl border border-[#E2E6DF] bg-white pl-10 pr-10 py-2.5 text-sm text-[#1A241E] placeholder:text-[#5A6960]/70 focus:border-[#14452F] focus:outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Hapus pencarian"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-[#5A6960] hover:text-[#1A241E] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => setFavoritesOnly((prev) => !prev)}
            className={`min-h-[46px] px-4 py-2.5 rounded-xl border text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              favoritesOnly
                ? 'border-[#14452F] bg-[#14452F] text-white'
                : 'border-[#E2E6DF] bg-white text-[#1A241E] hover:bg-[#F2F4F0]'
            }`}
          >
            Hanya Favorit
          </button>
        </div>

        {/* Category Tabs */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          <button
            type="button"
            onClick={() => onSelectCategoryId('all')}
            className={`min-h-[40px] px-4 py-2 rounded-lg text-xs sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              selectedCategoryId === 'all'
                ? 'bg-[#14452F] text-white'
                : 'bg-white border border-[#E2E6DF] text-[#5A6960] hover:text-[#1A241E]'
            }`}
          >
            Semua Kategori
          </button>
          {categories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => onSelectCategoryId(cat.id)}
              className={`min-h-[40px] px-4 py-2 rounded-lg text-xs sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                selectedCategoryId === cat.id
                  ? 'bg-[#14452F] text-white'
                  : 'bg-white border border-[#E2E6DF] text-[#5A6960] hover:text-[#1A241E]'
              }`}
            >
              {cat.name}
            </button>
          ))}
        </div>
      </div>

      {/* Menu Grid */}
      {filteredItems.length > 0 ? (
        <div className="mt-8 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {filteredItems.map((item) => (
            <MenuCard key={item.id} item={item} onSelect={onSelectDish} onQuickAdd={onQuickAdd} />
          ))}
        </div>
      ) : (
        <div className="mt-12 rounded-2xl border border-[#E2E6DF] bg-white px-6 py-14 text-center">
          <p className="font-display text-xl font-semibold text-[#1A241E]">
            Menu Tidak Ditemukan
          </p>
          <p className="mt-2 text-sm text-[#5A6960]">
            Tidak ada hidangan yang cocok dengan kata kunci atau filter kategori saat ini.
          </p>
          <button
            type="button"
            onClick={() => {
              setSearchQuery('');
              setFavoritesOnly(false);
              onSelectCategoryId('all');
            }}
            className="mt-5 min-h-[44px] px-5 py-2.5 rounded-lg bg-[#14452F] text-white text-sm font-semibold hover:bg-[#0E3423] cursor-pointer"
          >
            Reset Filter Menu
          </button>
        </div>
      )}

      {/* Floating Cart Action Bar when items exist (compact <= 64px height) */}
      {cartCount > 0 && (
        <div className="fixed bottom-4 left-4 right-4 z-30 mx-auto max-w-xl">
          <button
            type="button"
            onClick={() => onNavigate('cart')}
            className="flex w-full min-h-[54px] items-center justify-between gap-4 rounded-xl bg-[#14452F] px-5 py-3 text-white shadow-lg hover:bg-[#0E3423] transition-colors cursor-pointer"
          >
            <div className="flex items-center gap-3 text-sm font-semibold">
              <ShoppingBag className="h-4 w-4 shrink-0" />
              <span>{cartCount} Item di Keranjang</span>
            </div>
            <div className="flex items-center gap-2 font-mono text-sm font-semibold tabular-nums">
              <span>{formatRupiah(cartTotal)}</span>
              <span aria-hidden="true">→</span>
            </div>
          </button>
        </div>
      )}
    </div>
  );
}
