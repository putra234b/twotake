import { useState } from 'react';
import { Menu, ShoppingBag, X } from 'lucide-react';
import type { RestaurantSettings, TableRecord } from '../types';
import { BrandLogo } from './BrandLogo';
import { PWAInstallButton } from './PWAInstallButton';

export type AppView = 'home' | 'menu' | 'cart' | 'checkout' | 'admin';

interface NavbarProps {
  currentView: AppView;
  onNavigate: (view: AppView, sectionId?: string) => void;
  cartCount: number;
  settings: RestaurantSettings;
  activeTable: TableRecord | null;
}

export function Navbar({
  currentView,
  onNavigate,
  cartCount,
  settings,
  activeTable,
}: NavbarProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleNavClick = (view: AppView, sectionId?: string) => {
    setMobileOpen(false);
    onNavigate(view, sectionId);
  };

  return (
    <>
      <header className="no-print sticky top-0 z-40 border-b border-[#E2E6DF] bg-[#FAF9F6]/95 backdrop-blur-sm">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-8 px-4 sm:px-6">
          <button
            type="button"
            onClick={() => handleNavClick('home')}
            className="text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#14452F] rounded-lg cursor-pointer"
          >
            <BrandLogo logoUrl={settings.logo_url} restaurantName={settings.restaurant_name} compact />
          </button>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-[#5A6960]">
            <button
              type="button"
              onClick={() => handleNavClick('home')}
              className={`whitespace-nowrap shrink-0 transition-colors cursor-pointer hover:text-[#14452F] ${
                currentView === 'home' ? 'text-[#14452F] font-semibold' : ''
              }`}
            >
              Beranda
            </button>
            <button
              type="button"
              onClick={() => handleNavClick('menu')}
              className={`whitespace-nowrap shrink-0 transition-colors cursor-pointer hover:text-[#14452F] ${
                currentView === 'menu' ? 'text-[#14452F] font-semibold' : ''
              }`}
            >
              Menu
            </button>
            <button
              type="button"
              onClick={() => handleNavClick('home', 'galeri')}
              className="whitespace-nowrap shrink-0 transition-colors cursor-pointer hover:text-[#14452F]"
            >
              Galeri
            </button>
            <button
              type="button"
              onClick={() => handleNavClick('home', 'lokasi')}
              className="whitespace-nowrap shrink-0 transition-colors cursor-pointer hover:text-[#14452F]"
            >
              Lokasi
            </button>
            <button
              type="button"
              onClick={() => handleNavClick('admin')}
              className={`whitespace-nowrap shrink-0 transition-colors cursor-pointer hover:text-[#14452F] ${
                currentView === 'admin' ? 'text-[#14452F] font-semibold' : ''
              }`}
            >
              Admin
            </button>
          </nav>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => handleNavClick('cart')}
              className="inline-flex items-center gap-2 min-h-[40px] px-4 py-2 rounded-lg bg-[#14452F] text-white text-xs sm:text-sm font-semibold hover:bg-[#0E3423] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ShoppingBag className="h-4 w-4" />
              <span>Keranjang</span>
              <span className="font-mono tabular-nums text-xs opacity-90">({cartCount})</span>
            </button>

            <button
              type="button"
              onClick={() => setMobileOpen((prev) => !prev)}
              aria-label={mobileOpen ? 'Tutup navigasi' : 'Buka navigasi'}
              className="md:hidden inline-flex h-10 w-10 items-center justify-center rounded-lg border border-[#E2E6DF] bg-white text-[#1A241E] hover:bg-[#F2F4F0] cursor-pointer"
            >
              {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>

        {mobileOpen && (
          <div className="md:hidden border-t border-[#E2E6DF] bg-white px-4 py-3 space-y-1">
            <button
              type="button"
              onClick={() => handleNavClick('home')}
              className="w-full min-h-[44px] px-3 text-left text-sm font-medium text-[#1A241E] rounded-lg hover:bg-[#F2F4F0] cursor-pointer"
            >
              Beranda
            </button>
            <button
              type="button"
              onClick={() => handleNavClick('menu')}
              className="w-full min-h-[44px] px-3 text-left text-sm font-medium text-[#1A241E] rounded-lg hover:bg-[#F2F4F0] cursor-pointer"
            >
              Menu Restoran
            </button>
            <button
              type="button"
              onClick={() => handleNavClick('home', 'galeri')}
              className="w-full min-h-[44px] px-3 text-left text-sm font-medium text-[#1A241E] rounded-lg hover:bg-[#F2F4F0] cursor-pointer"
            >
              Galeri
            </button>
            <button
              type="button"
              onClick={() => handleNavClick('home', 'lokasi')}
              className="w-full min-h-[44px] px-3 text-left text-sm font-medium text-[#1A241E] rounded-lg hover:bg-[#F2F4F0] cursor-pointer"
            >
              Lokasi &amp; Jam Buka
            </button>
            <button
              type="button"
              onClick={() => handleNavClick('checkout')}
              className="w-full min-h-[44px] px-3 text-left text-sm font-medium text-[#1A241E] rounded-lg hover:bg-[#F2F4F0] cursor-pointer"
            >
              Checkout
            </button>
            <button
              type="button"
              onClick={() => handleNavClick('admin')}
              className="w-full min-h-[44px] px-3 text-left text-sm font-medium text-[#14452F] rounded-lg hover:bg-[#F2F4F0] cursor-pointer"
            >
              Dashboard Admin
            </button>
            <div className="pt-2 border-t border-[#E2E6DF]">
              <PWAInstallButton variant="drawer" />
            </div>
          </div>
        )}
      </header>

      {activeTable && currentView !== 'admin' && (
        <div className="no-print border-b border-[#14452F]/15 bg-[#F2F4F0]">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-4 py-2 sm:px-6 text-xs sm:text-sm text-[#14452F]">
            <div className="flex items-center gap-2 font-medium">
              <span>Dine-In Terdeteksi Otomatis:</span>
              <strong className="font-semibold">{activeTable.name}</strong>
              <span aria-hidden="true">·</span>
              <span className="font-mono font-semibold tabular-nums">{activeTable.code}</span>
            </div>
            <span className="text-xs text-[#5A6960]">
              Nomor meja terkunci otomatis untuk pesanan Anda
            </span>
          </div>
        </div>
      )}
    </>
  );
}
