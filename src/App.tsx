import { useCallback, useEffect, useState } from 'react';
import { DishDetailModal } from './components/DishDetailModal';
import { Footer } from './components/Footer';
import { Navbar, type AppView } from './components/Navbar';
import { AdminPage } from './pages/AdminPage';
import { CartPage } from './pages/CartPage';
import { CheckoutPage } from './pages/CheckoutPage';
import { HomePage } from './pages/HomePage';
import { MenuPage } from './pages/MenuPage';
import type { CartItem, Category, MenuItem, RestaurantSettings, TableRecord } from './types';

const DEFAULT_SETTINGS: RestaurantSettings = {
  restaurant_name: 'Nirwana River Cafe & Resto',
  tagline:
    'Kehangatan bersantap di tepi sungai Cipanas dengan sajian Grill, Shabu, dan hidangan khas Nusantara.',
  address: 'Talagahiyang, Kecamatan Cipanas, Kabupaten Lebak, Banten 42372, Indonesia',
  whatsapp_display: '+62 858-8133-0390',
  whatsapp_number: '6285881330390',
  weekday_hours: 'Senin–Jumat: 10.00–22.00 WIB',
  weekend_hours: 'Sabtu–Minggu: 10.00–24.00 WIB',
  production_url: '',
  deployment_mode: 'preview',
  logo_url: '',
  qris_image_url: '',
  hero_image_url: '/src/assets/images/hero_nirwana_riverside_1796281821817.jpg',
  payment_gateway_provider: 'none',
  payment_gateway_mode: 'sandbox',
  payment_gateway_enabled: '0',
};

function viewFromPath(pathname: string): AppView {
  if (pathname.startsWith('/menu')) return 'menu';
  if (pathname.startsWith('/cart')) return 'cart';
  if (pathname.startsWith('/checkout')) return 'checkout';
  if (pathname.startsWith('/admin')) return 'admin';
  return 'home';
}

function pathFromView(view: AppView): string {
  switch (view) {
    case 'menu':
      return '/menu';
    case 'cart':
      return '/cart';
    case 'checkout':
      return '/checkout';
    case 'admin':
      return '/admin';
    default:
      return '/';
  }
}

export default function App() {
  const [currentView, setCurrentView] = useState<AppView>(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('table')) return 'menu';
    return viewFromPath(window.location.pathname);
  });

  const [settings, setSettings] = useState<RestaurantSettings>(DEFAULT_SETTINGS);
  const [categories, setCategories] = useState<Category[]>([]);
  const [menuItems, setMenuItems] = useState<MenuItem[]>([]);
  const [loadingInitial, setLoadingInitial] = useState(true);
  const [loadError, setLoadError] = useState('');

  // Locked table identity from ?table=T01
  const [activeTable, setActiveTable] = useState<TableRecord | null>(null);
  const [tableError, setTableError] = useState('');

  // Menu browse filters & modal
  const [selectedCategoryId, setSelectedCategoryId] = useState<number | 'all'>('all');
  const [selectedDish, setSelectedDish] = useState<MenuItem | null>(null);
  const [toastText, setToastText] = useState('');

  // Ephemeral cart state synced across page reloads via sessionStorage
  const [cart, setCart] = useState<CartItem[]>(() => {
    try {
      const saved = sessionStorage.getItem('nirwana_cart_v1');
      return saved ? (JSON.parse(saved) as CartItem[]) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    try {
      sessionStorage.setItem('nirwana_cart_v1', JSON.stringify(cart));
    } catch {
      // Ignore storage quota errors
    }
  }, [cart]);

  const loadPublicData = useCallback(async () => {
    try {
      const [settingsRes, categoriesRes, menuRes] = await Promise.all([
        fetch('/api/settings'),
        fetch('/api/categories'),
        fetch('/api/menu'),
      ]);

      if (!settingsRes.ok || !categoriesRes.ok || !menuRes.ok) {
        throw new Error('Gagal memuat data restoran.');
      }

      const [settingsData, categoriesData, menuData] = await Promise.all([
        settingsRes.json(),
        categoriesRes.json(),
        menuRes.json(),
      ]);

      setSettings((prev) => ({ ...prev, ...settingsData }));
      setCategories(categoriesData);
      setMenuItems(menuData);
      setLoadError('');
    } catch {
      setLoadError('Tidak dapat terhubung ke server restoran. Silakan muat ulang halaman.');
    } finally {
      setLoadingInitial(false);
    }
  }, []);

  useEffect(() => {
    loadPublicData();
  }, [loadPublicData]);

  // Detect & lock table code from URL ?table=T01
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const tableCode = params.get('table')?.trim().toUpperCase();
    if (!tableCode) return;

    fetch(`/api/tables/${encodeURIComponent(tableCode)}`)
      .then(async (res) => {
        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          throw new Error(err.error || `Meja ${tableCode} tidak ditemukan.`);
        }
        return res.json();
      })
      .then((table: TableRecord) => {
        setActiveTable(table);
        setTableError('');
        setCurrentView((prev) => (prev === 'home' ? 'menu' : prev));
      })
      .catch((err: Error) => {
        setActiveTable(null);
        setTableError(err.message);
      });
  }, []);

  // Browser back/forward support
  useEffect(() => {
    const onPopState = () => {
      setCurrentView(viewFromPath(window.location.pathname));
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigate = (view: AppView, sectionId?: string) => {
    setCurrentView(view);
    const nextPath = pathFromView(view);
    const currentParams = new URLSearchParams(window.location.search);
    const tableParam = activeTable?.code || currentParams.get('table');
    const queryStr = tableParam && view !== 'admin' ? `?table=${encodeURIComponent(tableParam)}` : '';

    if (window.location.pathname + window.location.search !== nextPath + queryStr) {
      window.history.pushState({}, '', nextPath + queryStr);
    }

    if (sectionId) {
      setTimeout(() => {
        const el = document.getElementById(sectionId);
        if (el) el.scrollIntoView({ behavior: 'smooth' });
      }, 60);
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const showToast = (msg: string) => {
    setToastText(msg);
    setTimeout(() => {
      setToastText((curr) => (curr === msg ? '' : curr));
    }, 2400);
  };

  const handleAddToCart = (
    item: MenuItem,
    quantity = 1,
    selectedOption?: string,
    note = ''
  ) => {
    if (!item.is_available) return;
    const optionKey = selectedOption || '';
    const cartKey = `${item.id}::${optionKey}`;

    setCart((prev) => {
      const existingIdx = prev.findIndex((c) => c.cartKey === cartKey);
      if (existingIdx >= 0) {
        const updated = [...prev];
        updated[existingIdx] = {
          ...updated[existingIdx],
          quantity: updated[existingIdx].quantity + quantity,
          note: note || updated[existingIdx].note,
        };
        return updated;
      }
      return [
        ...prev,
        {
          cartKey,
          menu: item,
          quantity,
          selectedOption: selectedOption || undefined,
          note,
        },
      ];
    });

    showToast(`${item.name} ditambahkan ke keranjang`);
  };

  const handleUpdateQty = (cartKey: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((entry) =>
          entry.cartKey === cartKey
            ? { ...entry, quantity: entry.quantity + delta }
            : entry
        )
        .filter((entry) => entry.quantity > 0)
    );
  };

  const handleUpdateNote = (cartKey: string, note: string) => {
    setCart((prev) =>
      prev.map((entry) => (entry.cartKey === cartKey ? { ...entry, note } : entry))
    );
  };

  const handleRemoveItem = (cartKey: string) => {
    setCart((prev) => prev.filter((entry) => entry.cartKey !== cartKey));
  };

  const cartCount = cart.reduce((sum, item) => sum + item.quantity, 0);
  const cartTotal = cart.reduce((sum, item) => sum + item.menu.price * item.quantity, 0);

  return (
    <div className="min-h-screen flex flex-col bg-[#FAF9F6] text-[#1A241E]">
      {currentView !== 'admin' && (
        <Navbar
          currentView={currentView}
          onNavigate={navigate}
          cartCount={cartCount}
          settings={settings}
          activeTable={activeTable}
        />
      )}

      {tableError && currentView !== 'admin' && (
        <div className="no-print border-b border-red-200 bg-red-50 px-4 py-2.5 text-center text-xs sm:text-sm text-red-800">
          {tableError}
        </div>
      )}

      {loadError && (
        <div className="mx-auto max-w-4xl px-4 pt-6">
          <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
            {loadError}
          </div>
        </div>
      )}

      <main className="flex-1">
        {loadingInitial ? (
          <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6 text-center text-sm text-[#5A6960]">
            Memuat Nirwana River Cafe &amp; Resto...
          </div>
        ) : (
          <>
            {currentView === 'home' && (
              <HomePage
                settings={settings}
                categories={categories}
                menuItems={menuItems}
                onNavigate={navigate}
                onSelectCategory={(catId) => setSelectedCategoryId(catId)}
                onSelectDish={(item) => setSelectedDish(item)}
                onQuickAdd={(item) => handleAddToCart(item, 1)}
              />
            )}

            {currentView === 'menu' && (
              <MenuPage
                categories={categories}
                menuItems={menuItems}
                selectedCategoryId={selectedCategoryId}
                onSelectCategoryId={setSelectedCategoryId}
                onSelectDish={(item) => setSelectedDish(item)}
                onQuickAdd={(item) => handleAddToCart(item, 1)}
                activeTable={activeTable}
                cartCount={cartCount}
                cartTotal={cartTotal}
                onNavigate={navigate}
              />
            )}

            {currentView === 'cart' && (
              <CartPage
                cart={cart}
                activeTable={activeTable}
                onUpdateQty={handleUpdateQty}
                onUpdateNote={handleUpdateNote}
                onRemoveItem={handleRemoveItem}
                onNavigate={navigate}
              />
            )}

            {currentView === 'checkout' && (
              <CheckoutPage
                cart={cart}
                activeTable={activeTable}
                settings={settings}
                onOrderComplete={() => setCart([])}
                onNavigate={navigate}
              />
            )}

            {currentView === 'admin' && (
              <AdminPage
                settings={settings}
                categories={categories}
                menuItems={menuItems}
                onRefreshPublicData={loadPublicData}
                onSettingsUpdated={(next) => setSettings(next)}
                onNavigateStorefront={(view) => navigate(view)}
              />
            )}
          </>
        )}
      </main>

      {currentView !== 'admin' && <Footer settings={settings} onNavigate={navigate} />}

      {selectedDish && (
        <DishDetailModal
          item={selectedDish}
          onClose={() => setSelectedDish(null)}
          onAddToCart={handleAddToCart}
        />
      )}

      {toastText && (
        <div
          role="status"
          className="no-print fixed top-20 right-4 z-50 rounded-xl border border-[#14452F]/25 bg-[#14452F] px-4 py-3 text-xs sm:text-sm font-medium text-white shadow-lg"
        >
          {toastText}
        </div>
      )}
    </div>
  );
}
