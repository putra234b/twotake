import { ArrowRight, Clock, MapPin, MessageCircle } from 'lucide-react';
import type { Category, MenuItem, RestaurantSettings } from '../types';
import { MenuCard } from '../components/MenuCard';
import type { AppView } from '../components/Navbar';

interface HomePageProps {
  settings: RestaurantSettings;
  categories: Category[];
  menuItems: MenuItem[];
  onNavigate: (view: AppView, sectionId?: string) => void;
  onSelectCategory: (categoryId: number) => void;
  onSelectDish: (item: MenuItem) => void;
  onQuickAdd: (item: MenuItem) => void;
}

const GALLERY_PHOTOS = [
  {
    src: '/src/assets/images/riverside_dining_terrace_1796281823192.jpg',
    alt: 'Teras bersantap tepi sungai Nirwana River Cafe & Resto',
    caption: 'Teras Tepi Sungai Cipanas',
    subtitle: 'Suasana sejuk terbuka di tepi aliran sungai alami',
  },
  {
    src: '/src/assets/images/dish_grill_shabu_1796281822366.jpg',
    alt: 'Sajian Paket Grill dan Shabu Nirwana River Cafe & Resto',
    caption: 'Sajian Grill & Shabu Meja',
    subtitle: 'Lengkap dengan kompor portabel dan pilihan saus khas',
  },
  {
    src: '/src/assets/images/signature_cafe_drinks_1796281823868.jpg',
    alt: 'Minuman segar dan kopi spesial Nirwana River Cafe & Resto',
    caption: 'Racikan Kopi & Mocktail Segar',
    subtitle: 'Pendamping bersantap dari sore hingga malam hari',
  },
];

export function HomePage({
  settings,
  categories,
  menuItems,
  onNavigate,
  onSelectCategory,
  onSelectDish,
  onQuickAdd,
}: HomePageProps) {
  const favorites = menuItems.filter((item) => item.is_favorite).slice(0, 6);
  const displayFavorites = favorites.length > 0 ? favorites : menuItems.slice(0, 6);

  return (
    <div className="space-y-20 pb-20">
      {/* Hero Section */}
      <section className="border-b border-[#E2E6DF] bg-white">
        <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 lg:py-16">
          <div className="grid grid-cols-1 items-stretch gap-8 lg:grid-cols-12 lg:gap-12">
            <div className="flex flex-col justify-center lg:col-span-6">
              <div className="flex items-center gap-3 mb-4">
                <span className="h-[1px] w-8 bg-[#B59449]" aria-hidden="true" />
                <p className="text-xs font-semibold text-[#8C6D2E] tracking-wide">
                  Talagahiyang · Cipanas · Lebak, Banten
                </p>
              </div>
              <h1 className="font-display text-4xl sm:text-5xl font-semibold tracking-tight text-[#1A241E] leading-[1.12]">
                {settings.restaurant_name}
              </h1>
              <p className="mt-5 text-base sm:text-lg text-[#5A6960] leading-relaxed max-w-xl">
                {settings.tagline}
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-3.5">
                <button
                  type="button"
                  onClick={() => onNavigate('menu')}
                  className="inline-flex items-center gap-2 min-h-[48px] px-6 py-3 rounded-xl bg-[#14452F] text-white text-sm font-semibold hover:bg-[#0E3423] transition-colors whitespace-nowrap cursor-pointer"
                >
                  <span>Lihat Menu</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('menu')}
                  className="inline-flex items-center gap-2 min-h-[48px] px-6 py-3 rounded-xl border border-[#14452F]/30 bg-[#FAF9F6] text-[#14452F] text-sm font-semibold hover:bg-[#F2F4F0] transition-colors whitespace-nowrap cursor-pointer"
                >
                  <span>Pesan Sekarang</span>
                </button>
              </div>
            </div>

            <div className="lg:col-span-6">
              <div className="h-full min-h-[280px] sm:min-h-[380px] overflow-hidden rounded-2xl border border-[#E2E6DF] bg-[#F2F4F0]">
                <img
                  src={settings.hero_image_url || '/src/assets/images/hero_nirwana_riverside_1796281821817.jpg'}
                  alt={settings.restaurant_name}
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
              </div>
            </div>
          </div>

          {/* 4-column info strip placed cleanly below the hero split */}
          <div className="mt-10 grid grid-cols-1 gap-6 border-t border-[#E2E6DF] pt-8 sm:grid-cols-2 lg:grid-cols-4">
            <div className="space-y-1">
              <span className="text-xs font-medium text-[#5A6960]">Senin – Jumat</span>
              <p className="font-mono text-sm font-semibold text-[#1A241E] tabular-nums">
                {settings.weekday_hours.replace(/^Senin–Jumat:\s*/i, '')}
              </p>
            </div>
            <div className="space-y-1">
              <span className="text-xs font-medium text-[#5A6960]">Sabtu – Minggu</span>
              <p className="font-mono text-sm font-semibold text-[#1A241E] tabular-nums">
                {settings.weekend_hours.replace(/^Sabtu–Minggu:\s*/i, '')}
              </p>
            </div>
            <div className="space-y-1">
              <span className="text-xs font-medium text-[#5A6960]">Alamat Restoran</span>
              <p className="text-sm font-medium text-[#1A241E]">
                Talagahiyang, Cipanas, Lebak
              </p>
            </div>
            <div className="space-y-1">
              <span className="text-xs font-medium text-[#5A6960]">WhatsApp Pemesanan</span>
              <a
                href={`https://wa.me/${settings.whatsapp_number}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-block font-mono text-sm font-semibold text-[#14452F] hover:underline tabular-nums"
              >
                {settings.whatsapp_display}
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* Menu Favorit */}
      <section className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
          <div>
            <p className="text-xs font-semibold text-[#8C6D2E] mb-1.5">Pilihan Koki &amp; Pelanggan</p>
            <h2 className="font-display text-3xl font-semibold text-[#1A241E]">Menu Favorit</h2>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('menu')}
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#14452F] hover:underline whitespace-nowrap cursor-pointer"
          >
            <span>Lihat Semua Menu ({menuItems.length})</span>
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {displayFavorites.map((item) => (
            <MenuCard key={item.id} item={item} onSelect={onSelectDish} onQuickAdd={onQuickAdd} />
          ))}
        </div>
      </section>

      {/* Kategori Menu */}
      <section className="border-y border-[#E2E6DF] bg-[#F2F4F0]/65 py-16">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="max-w-xl mb-8">
            <p className="text-xs font-semibold text-[#8C6D2E] mb-1.5">Eksplorasi Hidangan</p>
            <h2 className="font-display text-3xl font-semibold text-[#1A241E]">Kategori Menu</h2>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {categories.map((cat) => {
              const count = menuItems.filter((m) => m.category_id === cat.id).length;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => {
                    onSelectCategory(cat.id);
                    onNavigate('menu');
                  }}
                  className="group flex flex-col justify-between rounded-2xl border border-[#E2E6DF] bg-white p-6 text-left transition-all hover:border-[#14452F]/45 hover:-translate-y-0.5 cursor-pointer"
                >
                  <div>
                    <h3 className="font-display text-xl font-semibold text-[#1A241E] group-hover:text-[#14452F]">
                      {cat.name}
                    </h3>
                    <p className="mt-1.5 text-xs text-[#5A6960] font-mono tabular-nums">
                      {count} item tersedia
                    </p>
                  </div>
                  <div className="mt-6 inline-flex items-center gap-1.5 text-xs font-semibold text-[#14452F]">
                    <span>Buka Kategori</span>
                    <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Galeri Restoran */}
      <section id="galeri" className="mx-auto max-w-6xl px-4 sm:px-6 scroll-mt-24">
        <div className="max-w-xl mb-8">
          <p className="text-xs font-semibold text-[#8C6D2E] mb-1.5">Suasana &amp; Kuliner</p>
          <h2 className="font-display text-3xl font-semibold text-[#1A241E]">Galeri Restoran</h2>
        </div>

        <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
          {GALLERY_PHOTOS.map((photo) => (
            <figure
              key={photo.src}
              className="overflow-hidden rounded-2xl border border-[#E2E6DF] bg-white"
            >
              <div className="aspect-[4/3] overflow-hidden bg-[#F2F4F0]">
                <img
                  src={photo.src}
                  alt={photo.alt}
                  loading="lazy"
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
              </div>
              <figcaption className="px-5 py-4 space-y-0.5">
                <p className="font-display text-base font-semibold text-[#1A241E]">{photo.caption}</p>
                <p className="text-xs text-[#5A6960]">{photo.subtitle}</p>
              </figcaption>
            </figure>
          ))}
        </div>
      </section>

      {/* Informasi Lokasi & Jam Operasional */}
      <section id="lokasi" className="mx-auto max-w-6xl px-4 sm:px-6 scroll-mt-24">
        <div className="rounded-2xl border border-[#E2E6DF] bg-white p-6 sm:p-10">
          <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-center">
            <div className="lg:col-span-7 space-y-5">
              <div>
                <p className="text-xs font-semibold text-[#8C6D2E] mb-1.5">Kunjungi Kami</p>
                <h2 className="font-display text-3xl font-semibold text-[#1A241E]">
                  Lokasi &amp; Jam Operasional
                </h2>
              </div>

              <div className="space-y-4 pt-2 text-sm text-[#1A241E]">
                <div className="flex items-start gap-3">
                  <MapPin className="h-5 w-5 text-[#14452F] shrink-0 mt-0.5" />
                  <div>
                    <p className="font-semibold">Alamat Lengkap</p>
                    <p className="text-[#5A6960] leading-relaxed mt-0.5">{settings.address}</p>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <Clock className="h-5 w-5 text-[#14452F] shrink-0 mt-0.5" />
                  <div>
                    <p className="font-semibold">Jam Buka Restoran</p>
                    <p className="text-[#5A6960] mt-0.5">{settings.weekday_hours}</p>
                    <p className="text-[#5A6960]">{settings.weekend_hours}</p>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <MessageCircle className="h-5 w-5 text-[#14452F] shrink-0 mt-0.5" />
                  <div>
                    <p className="font-semibold">Reservasi &amp; Pemesanan WhatsApp</p>
                    <p className="font-mono text-[#14452F] font-semibold mt-0.5 tabular-nums">
                      {settings.whatsapp_display}
                    </p>
                  </div>
                </div>
              </div>
            </div>

            <div className="lg:col-span-5 flex flex-col justify-between rounded-2xl border border-[#E2E6DF] bg-[#FAF9F6] p-6 space-y-5">
              <div className="space-y-2">
                <h3 className="font-display text-xl font-semibold text-[#1A241E]">
                  Siap Bersantap Bersama?
                </h3>
                <p className="text-sm text-[#5A6960] leading-relaxed">
                  Pilih hidangan langsung dari website kami untuk pemesanan Dine-In di meja, Takeaway, atau Delivery.
                </p>
              </div>
              <div className="flex flex-col gap-3">
                <button
                  type="button"
                  onClick={() => onNavigate('menu')}
                  className="min-h-[46px] w-full rounded-xl bg-[#14452F] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#0E3423] transition-colors cursor-pointer"
                >
                  Mulai Pesan Menu
                </button>
                <a
                  href={`https://wa.me/${settings.whatsapp_number}?text=${encodeURIComponent(
                    `Halo ${settings.restaurant_name}, saya ingin bertanya mengenai reservasi/pemesanan.`
                  )}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[46px] w-full items-center justify-center rounded-xl border border-[#E2E6DF] bg-white px-5 py-2.5 text-sm font-semibold text-[#1A241E] hover:bg-[#F2F4F0] transition-colors"
                >
                  Hubungi via WhatsApp
                </a>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
