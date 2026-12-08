import type { RestaurantSettings } from '../types';
import type { AppView } from './Navbar';
import { BrandLogo } from './BrandLogo';
import { PWAInstallButton } from './PWAInstallButton';

interface FooterProps {
  settings: RestaurantSettings;
  onNavigate: (view: AppView, sectionId?: string) => void;
}

export function Footer({ settings, onNavigate }: FooterProps) {
  return (
    <footer className="no-print border-t border-[#E2E6DF] bg-white">
      <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
        <div className="grid grid-cols-1 gap-10 md:grid-cols-12">
          <div className="md:col-span-5 space-y-3">
            <BrandLogo logoUrl={settings.logo_url} restaurantName={settings.restaurant_name} />
            <p className="text-sm text-[#5A6960] leading-relaxed max-w-md">{settings.tagline}</p>
            <p className="text-xs text-[#5A6960] leading-relaxed">{settings.address}</p>
            <div className="pt-2">
              <PWAInstallButton variant="footer" />
            </div>
          </div>

          <div className="md:col-span-4 space-y-2.5 text-sm">
            <h3 className="font-display text-base font-semibold text-[#1A241E]">Jam Operasional</h3>
            <p className="text-[#5A6960]">{settings.weekday_hours}</p>
            <p className="text-[#5A6960]">{settings.weekend_hours}</p>
            <p className="pt-1 text-[#14452F] font-medium font-mono tabular-nums">
              WhatsApp: {settings.whatsapp_display}
            </p>
          </div>

          <div className="md:col-span-3 space-y-2.5 text-sm">
            <h3 className="font-display text-base font-semibold text-[#1A241E]">Navigasi</h3>
            <div className="flex flex-col items-start gap-2 text-[#5A6960]">
              <button
                type="button"
                onClick={() => onNavigate('home')}
                className="hover:text-[#14452F] transition-colors cursor-pointer"
              >
                Beranda
              </button>
              <button
                type="button"
                onClick={() => onNavigate('menu')}
                className="hover:text-[#14452F] transition-colors cursor-pointer"
              >
                Daftar Menu Lengkap
              </button>
              <button
                type="button"
                onClick={() => onNavigate('cart')}
                className="hover:text-[#14452F] transition-colors cursor-pointer"
              >
                Keranjang Pesanan
              </button>
              <button
                type="button"
                onClick={() => onNavigate('admin')}
                className="hover:text-[#14452F] transition-colors cursor-pointer"
              >
                Portal Admin
              </button>
            </div>
          </div>
        </div>

        <div className="mt-10 pt-6 border-t border-[#E2E6DF] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-xs text-[#5A6960]">
          <span>
            &copy; {new Date().getFullYear()} {settings.restaurant_name}. Seluruh hak cipta dilindungi.
          </span>
          <span>Cipanas, Kabupaten Lebak · Banten</span>
        </div>
      </div>
    </footer>
  );
}
