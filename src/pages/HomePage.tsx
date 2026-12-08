import { useState } from 'react';
import { ArrowRight, Clock, Images, MapPin, MessageCircle, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import type { Category, GalleryPhoto, MenuItem, RestaurantSettings } from '../types';
import { MenuCard } from '../components/MenuCard';
import type { AppView } from '../components/Navbar';

interface HomePageProps {
  settings: RestaurantSettings;
  categories: Category[];
  menuItems: MenuItem[];
  galleryPhotos: GalleryPhoto[];
  galleryLoading?: boolean;
  onNavigate: (view: AppView, sectionId?: string) => void;
  onSelectCategory: (categoryId: number) => void;
  onSelectDish: (item: MenuItem) => void;
  onQuickAdd: (item: MenuItem) => void;
}

function GalleryCard({
  photo,
  index,
  onOpen,
}: {
  photo: GalleryPhoto;
  index: number;
  onOpen: (photo: GalleryPhoto) => void;
}) {
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);

  return (
    <motion.figure
      initial={{ opacity: 0, y: 12 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.15 }}
      transition={{ duration: 0.32, delay: Math.min(index * 0.06, 0.24), ease: [0.16, 1, 0.3, 1] }}
      whileHover={{ y: -4 }}
      whileTap={{ scale: 0.99 }}
      onClick={() => onOpen(photo)}
      className="group overflow-hidden rounded-2xl border border-[#E2E6DF] bg-white transition-shadow duration-200 hover:shadow-[0_12px_28px_-14px_rgba(20,69,47,0.22)] cursor-pointer"
    >
      <div className="relative aspect-[4/3] overflow-hidden bg-[#F2F4F0]">
        {!loaded && !failed && <div className="absolute inset-0 skeleton-shimmer" aria-hidden="true" />}
        {!failed ? (
          <img
            src={photo.image_url}
            alt={photo.title}
            loading="lazy"
            referrerPolicy="no-referrer"
            onLoad={() => setLoaded(true)}
            onError={() => setFailed(true)}
            className={`h-full w-full object-cover transition-all duration-300 group-hover:scale-[1.03] ${
              loaded ? 'opacity-100' : 'opacity-0'
            }`}
          />
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center gap-2 text-[#14452F]/45 px-4 text-center">
            <Images className="h-7 w-7" />
            <span className="text-xs font-medium">{photo.title}</span>
          </div>
        )}
      </div>
      <figcaption className="px-5 py-4 space-y-1">
        <p className="font-display text-base font-semibold text-[#1A241E] group-hover:text-[#14452F] transition-colors">
          {photo.title}
        </p>
        {photo.description && (
          <p className="text-xs text-[#5A6960] leading-relaxed line-clamp-2">{photo.description}</p>
        )}
      </figcaption>
    </motion.figure>
  );
}

export function HomePage({
  settings,
  categories,
  menuItems,
  galleryPhotos,
  galleryLoading = false,
  onNavigate,
  onSelectCategory,
  onSelectDish,
  onQuickAdd,
}: HomePageProps) {
  const [activePhoto, setActivePhoto] = useState<GalleryPhoto | null>(null);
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

      {/* Galeri Restoran (Dynamic & Animated) */}
      <section id="galeri" className="mx-auto max-w-6xl px-4 sm:px-6 scroll-mt-24">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
          <div className="max-w-xl">
            <p className="text-xs font-semibold text-[#8C6D2E] mb-1.5">Suasana &amp; Kuliner</p>
            <h2 className="font-display text-3xl font-semibold text-[#1A241E]">Galeri Restoran</h2>
          </div>
          {galleryPhotos.length > 0 && (
            <p className="text-xs text-[#5A6960] font-mono tabular-nums">
              {galleryPhotos.length} dokumentasi restoran
            </p>
          )}
        </div>

        {galleryLoading ? (
          <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
            {[0, 1, 2].map((idx) => (
              <div
                key={idx}
                className="overflow-hidden rounded-2xl border border-[#E2E6DF] bg-white"
              >
                <div className="aspect-[4/3] skeleton-shimmer" />
                <div className="px-5 py-4 space-y-2">
                  <div className="h-4 w-2/3 rounded skeleton-shimmer" />
                  <div className="h-3 w-full rounded skeleton-shimmer" />
                </div>
              </div>
            ))}
          </div>
        ) : galleryPhotos.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[#E2E6DF] bg-white px-6 py-12 text-center space-y-2">
            <Images className="mx-auto h-7 w-7 text-[#14452F]/40" />
            <p className="font-display text-lg font-semibold text-[#1A241E]">
              Galeri Restoran Segera Hadir
            </p>
            <p className="text-sm text-[#5A6960]">
              Foto suasana restoran akan segera ditambahkan melalui dashboard pengelola.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {galleryPhotos.map((photo, idx) => (
              <GalleryCard
                key={photo.id}
                photo={photo}
                index={idx}
                onOpen={setActivePhoto}
              />
            ))}
          </div>
        )}
      </section>

      {/* Gallery Lightbox Modal */}
      <AnimatePresence>
        {activePhoto && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={() => setActivePhoto(null)}
            className="fixed inset-0 z-50 flex items-center justify-center bg-[#1A241E]/75 backdrop-blur-xs p-4"
            role="dialog"
            aria-modal="true"
            aria-label={activePhoto.title}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 8 }}
              transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-2xl overflow-hidden rounded-2xl border border-[#E2E6DF] bg-white shadow-2xl"
            >
              <div className="relative aspect-[16/10] bg-[#F2F4F0]">
                <img
                  src={activePhoto.image_url}
                  alt={activePhoto.title}
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
                <button
                  type="button"
                  onClick={() => setActivePhoto(null)}
                  aria-label="Tutup foto galeri"
                  className="absolute top-3 right-3 h-10 w-10 rounded-xl border border-white/40 bg-[#1A241E]/70 text-white flex items-center justify-center hover:bg-[#1A241E] transition-colors cursor-pointer"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              <div className="px-6 py-5 space-y-1">
                <h3 className="font-display text-xl font-semibold text-[#1A241E]">
                  {activePhoto.title}
                </h3>
                {activePhoto.description && (
                  <p className="text-sm text-[#5A6960] leading-relaxed">
                    {activePhoto.description}
                  </p>
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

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
