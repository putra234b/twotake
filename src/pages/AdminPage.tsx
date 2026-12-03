import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  BarChart3,
  Bell,
  ClipboardList,
  Copy,
  CreditCard,
  ExternalLink,
  FolderKanban,
  Globe,
  LayoutDashboard,
  Lock,
  LogOut,
  Menu as MenuIcon,
  QrCode,
  Settings,
  ShieldCheck,
  Table2,
  Upload,
  UtensilsCrossed,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import type {
  AdminStats,
  Category,
  DeploymentMode,
  MenuItem,
  OrderRecord,
  OrderStatus,
  PaymentGatewayProvider,
  PaymentGatewayStatusInfo,
  PaymentTransactionRecord,
  RestaurantSettings,
  TableRecord,
} from '../types';
import type { AppView } from '../components/Navbar';
import { BrandLogo } from '../components/BrandLogo';
import { AdminCategoryManager } from '../components/admin/AdminCategoryManager';
import { AdminMenuManager } from '../components/admin/AdminMenuManager';
import { AdminOrderBoard } from '../components/admin/AdminOrderBoard';
import { AdminOverview } from '../components/admin/AdminOverview';
import { AdminQRGenerator } from '../components/admin/AdminQRGenerator';
import { AdminReportsPage } from '../components/admin/AdminReportsPage';
import { AdminTableManager } from '../components/admin/AdminTableManager';

interface AdminPageProps {
  settings: RestaurantSettings;
  categories: Category[];
  menuItems: MenuItem[];
  onRefreshPublicData: () => Promise<void>;
  onSettingsUpdated: (next: RestaurantSettings) => void;
  onNavigateStorefront: (view: AppView) => void;
}

type AdminTab =
  | 'overview'
  | 'orders'
  | 'menu'
  | 'categories'
  | 'tables'
  | 'qr'
  | 'reports'
  | 'settings';

function playOrderChime() {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    [587.33, 880].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.14);
      gain.gain.setValueAtTime(0.001, now + idx * 0.14);
      gain.gain.exponentialRampToValueAtTime(0.14, now + idx * 0.14 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.14 + 0.32);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.14);
      osc.stop(now + idx * 0.14 + 0.35);
    });
  } catch {
    // Ignore audio restrictions
  }
}

export function AdminPage({
  settings,
  categories,
  menuItems,
  onRefreshPublicData,
  onSettingsUpdated,
  onNavigateStorefront,
}: AdminPageProps) {
  // Token held strictly in React memory (not localStorage)
  const [authToken, setAuthToken] = useState<string>('');
  const [adminUser, setAdminUser] = useState<string>('');
  const [needsSetup, setNeedsSetup] = useState<boolean>(false);
  const [envManaged, setEnvManaged] = useState<boolean>(false);
  const [checkingAuth, setCheckingAuth] = useState<boolean>(true);

  // Login / setup inputs
  const [username, setUsername] = useState('admin');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [authError, setAuthError] = useState('');
  const [authSubmitting, setAuthSubmitting] = useState(false);

  // Workspace state
  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [tables, setTables] = useState<TableRecord[]>([]);
  const [transactions, setTransactions] = useState<PaymentTransactionRecord[]>([]);
  const [gatewayStatus, setGatewayStatus] = useState<PaymentGatewayStatusInfo | null>(null);
  const [focusTableCode, setFocusTableCode] = useState<string | null>(null);

  // Real-Time WebSocket & notification state
  const [wsStatus, setWsStatus] = useState<'connected' | 'connecting' | 'disconnected'>('disconnected');
  const [soundEnabled, setSoundEnabled] = useState<boolean>(true);
  const [latestIncomingOrder, setLatestIncomingOrder] = useState<OrderRecord | null>(null);
  const soundEnabledRef = useRef(soundEnabled);
  soundEnabledRef.current = soundEnabled;

  // Settings form state
  const [settingsForm, setSettingsForm] = useState<RestaurantSettings>(settings);
  const [savingSettings, setSavingSettings] = useState(false);
  const [settingsNotice, setSettingsNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [copiedWebhook, setCopiedWebhook] = useState<string>('');
  const [currentPw, setCurrentPw] = useState('');
  const [newPw, setNewPw] = useState('');
  const [pwNotice, setPwNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    setSettingsForm(settings);
  }, [settings]);

  useEffect(() => {
    setCheckingAuth(true);
    fetch('/api/admin/auth/status')
      .then((res) => res.json())
      .then((data) => {
        setNeedsSetup(Boolean(data.needsSetup));
        setEnvManaged(Boolean(data.envManaged));
      })
      .catch(() => {})
      .finally(() => setCheckingAuth(false));
  }, []);

  const loadAdminData = useCallback(async () => {
    if (!authToken) return;
    const headers = { Authorization: `Bearer ${authToken}` };
    const [statsRes, ordersRes, tablesRes, txRes, gwRes] = await Promise.all([
      fetch('/api/admin/stats', { headers }),
      fetch('/api/admin/orders', { headers }),
      fetch('/api/admin/tables', { headers }),
      fetch('/api/admin/transactions', { headers }),
      fetch('/api/admin/payment-gateway/status', { headers }),
    ]);

    if (statsRes.status === 401 || ordersRes.status === 401 || tablesRes.status === 401) {
      setAuthToken('');
      setAdminUser('');
      return;
    }

    if (statsRes.ok) {
      setStats(await statsRes.json());
    }
    if (ordersRes.ok) {
      setOrders(await ordersRes.json());
    }
    if (tablesRes.ok) {
      setTables(await tablesRes.json());
    }
    if (txRes.ok) {
      setTransactions(await txRes.json());
    }
    if (gwRes.ok) {
      setGatewayStatus(await gwRes.json());
    }
  }, [authToken]);

  const loadStatsOnly = useCallback(async () => {
    if (!authToken) return;
    const res = await fetch('/api/admin/stats', {
      headers: { Authorization: `Bearer ${authToken}` },
    });
    if (res.ok) {
      setStats(await res.json());
    }
  }, [authToken]);

  useEffect(() => {
    if (authToken) {
      loadAdminData();
    }
  }, [authToken, loadAdminData]);

  // Real-time WebSocket connection (/ws/admin) with auto-reconnect and idempotent state sync
  useEffect(() => {
    if (!authToken) {
      setWsStatus('disconnected');
      return;
    }

    let closedByCleanup = false;
    let ws: WebSocket | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let attempt = 0;

    const connect = () => {
      if (closedByCleanup) return;
      setWsStatus('connecting');
      const wsProtocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      ws = new WebSocket(`${wsProtocol}//${window.location.host}/ws/admin`);

      ws.onopen = () => {
        ws?.send(JSON.stringify({ type: 'auth', token: authToken }));
      };

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data) as { type: string; data?: unknown };
          if (msg.type === 'auth:ok') {
            setWsStatus('connected');
            if (attempt > 0) {
              // Resync full authoritative server state after reconnection
              loadAdminData();
            }
            attempt = 0;
          } else if (msg.type === 'auth:error') {
            setWsStatus('disconnected');
            setAuthToken('');
            setAdminUser('');
          } else if (msg.type === 'order:created' && msg.data) {
            const incoming = msg.data as OrderRecord;
            setOrders((prev) => {
              if (prev.some((o) => o.id === incoming.id)) return prev;
              return [incoming, ...prev];
            });
            setLatestIncomingOrder(incoming);
            if (soundEnabledRef.current) {
              playOrderChime();
            }
            loadAdminData();
          } else if (msg.type === 'order:updated' && msg.data) {
            const updated = msg.data as OrderRecord;
            setOrders((prev) => prev.map((o) => (o.id === updated.id ? updated : o)));
            loadAdminData();
          } else if (msg.type === 'payment:updated' || msg.type === 'table:updated') {
            loadAdminData();
          }
        } catch {
          // Ignore malformed WS payloads
        }
      };

      ws.onclose = () => {
        if (closedByCleanup) return;
        setWsStatus('disconnected');
        attempt += 1;
        const delay = Math.min(5000, 1500 * attempt);
        reconnectTimer = setTimeout(connect, delay);
      };

      ws.onerror = () => {
        ws?.close();
      };
    };

    connect();

    return () => {
      closedByCleanup = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      if (ws) ws.close();
    };
  }, [authToken, loadAdminData, loadStatsOnly]);

  const handleRefreshAll = async () => {
    await Promise.all([onRefreshPublicData(), loadAdminData()]);
  };

  const handleSetupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    if (password !== confirmPassword) {
      setAuthError('Konfirmasi password tidak cocok.');
      return;
    }
    setAuthSubmitting(true);
    try {
      const res = await fetch('/api/admin/auth/setup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAuthError(data.error || 'Gagal membuat akun admin.');
        return;
      }
      setAuthToken(data.token);
      setAdminUser(data.username);
      setNeedsSetup(false);
      setPassword('');
      setConfirmPassword('');
    } catch {
      setAuthError('Kesalahan jaringan saat menyimpan admin.');
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setAuthSubmitting(true);
    try {
      const res = await fetch('/api/admin/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAuthError(data.error || 'Login gagal.');
        return;
      }
      setAuthToken(data.token);
      setAdminUser(data.username);
      setPassword('');
    } catch {
      setAuthError('Kesalahan jaringan saat login.');
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleLogout = () => {
    setAuthToken('');
    setAdminUser('');
    setStats(null);
    setOrders([]);
    setTables([]);
    setLatestIncomingOrder(null);
  };

  const handleUpdateOrderStatus = async (orderId: number, status: OrderStatus) => {
    const res = await fetch(`/api/admin/orders/${orderId}/status`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify({ status }),
    });
    if (res.ok) {
      const updated = (await res.json()) as OrderRecord;
      setOrders((prev) => prev.map((o) => (o.id === updated.id ? updated : o)));
      await loadStatsOnly();
    }
  };

  const handleConfirmManualPayment = async (
    orderId: number,
    paymentStatus: 'pending' | 'paid' | 'failed'
  ) => {
    const res = await fetch(`/api/admin/orders/${orderId}/payment-manual`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify({ payment_status: paymentStatus }),
    });
    if (res.ok) {
      const updated = (await res.json()) as OrderRecord;
      setOrders((prev) => prev.map((o) => (o.id === updated.id ? updated : o)));
      await loadAdminData();
    }
  };

  const handleAssetUpload = async (field: 'logo_url' | 'qris_image_url' | 'hero_image_url', file: File) => {
    setSettingsNotice(null);
    const fd = new FormData();
    fd.append('file', file);
    const res = await fetch('/api/admin/upload', {
      method: 'POST',
      headers: { Authorization: `Bearer ${authToken}` },
      body: fd,
    });
    const data = await res.json();
    if (!res.ok) {
      setSettingsNotice({ type: 'err', text: data.error || 'Gagal mengunggah file.' });
      return;
    }
    setSettingsForm((prev) => ({ ...prev, [field]: data.url }));
    setSettingsNotice({ type: 'ok', text: 'Gambar diunggah. Klik "Simpan Pengaturan" untuk menerapkan.' });
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    setSettingsNotice(null);
    try {
      const res = await fetch('/api/admin/settings', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify(settingsForm),
      });
      const data = await res.json();
      if (!res.ok) {
        setSettingsNotice({ type: 'err', text: data.error || 'Gagal menyimpan pengaturan.' });
        return;
      }
      onSettingsUpdated(data);
      const gwRes = await fetch('/api/admin/payment-gateway/status', {
        headers: { Authorization: `Bearer ${authToken}` },
      });
      if (gwRes.ok) {
        setGatewayStatus(await gwRes.json());
      }
      setSettingsNotice({ type: 'ok', text: 'Pengaturan restoran berhasil diperbarui.' });
    } catch {
      setSettingsNotice({ type: 'err', text: 'Kesalahan jaringan saat menyimpan pengaturan.' });
    } finally {
      setSavingSettings(false);
    }
  };

  const handleCopyWebhookUrl = async (label: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedWebhook(label);
      setTimeout(() => setCopiedWebhook(''), 2000);
    } catch {
      setCopiedWebhook('');
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwNotice(null);
    try {
      const res = await fetch('/api/admin/auth/change-password', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ current_password: currentPw, new_password: newPw }),
      });
      const data = await res.json();
      if (!res.ok) {
        setPwNotice({ type: 'err', text: data.error || 'Gagal memperbarui password.' });
        return;
      }
      setCurrentPw('');
      setNewPw('');
      setPwNotice({ type: 'ok', text: 'Password admin berhasil diperbarui.' });
    } catch {
      setPwNotice({ type: 'err', text: 'Kesalahan jaringan.' });
    }
  };

  if (checkingAuth) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#FAF9F6] px-4 text-sm text-[#5A6960]">
        Memeriksa status autentikasi admin...
      </div>
    );
  }

  // Dedicated Auth Gate
  if (!authToken) {
    return (
      <div className="min-h-screen flex flex-col justify-between bg-[#FAF9F6] px-4 py-8 sm:px-6">
        <div className="mx-auto w-full max-w-6xl flex items-center justify-between">
          <BrandLogo logoUrl={settings.logo_url} restaurantName={settings.restaurant_name} />
          <button
            type="button"
            onClick={() => onNavigateStorefront('home')}
            className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 rounded-xl border border-[#E2E6DF] bg-white text-xs sm:text-sm font-semibold text-[#1A241E] hover:bg-[#F2F4F0] cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Kembali ke Website</span>
          </button>
        </div>

        <div className="mx-auto w-full max-w-md my-10">
          <div className="rounded-2xl border border-[#E2E6DF] bg-white p-7 sm:p-8 space-y-6">
            <div className="flex items-center gap-3.5">
              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#14452F]/10 text-[#14452F]">
                <Lock className="h-5 w-5" />
              </div>
              <div>
                <p className="text-xs font-semibold text-[#8C6D2E]">Portal Pengelola Restoran</p>
                <h1 className="font-display text-2xl font-semibold text-[#1A241E]">
                  {needsSetup ? 'Aktivasi Akun Admin' : 'Masuk Dashboard Admin'}
                </h1>
              </div>
            </div>

            {needsSetup ? (
              <p className="text-sm text-[#5A6960] leading-relaxed">
                Belum ada password admin yang terdaftar di server. Buat username dan password admin pertama Anda untuk mulai mengelola operasional restoran.
              </p>
            ) : (
              <p className="text-sm text-[#5A6960] leading-relaxed">
                Masuk dengan kredensial admin untuk memantau pesanan real-time, mengelola menu, Meja 1–16, QR Code, laporan penjualan, dan pengaturan QRIS.
              </p>
            )}

            {authError && (
              <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-800">
                {authError}
              </div>
            )}

            <form onSubmit={needsSetup ? handleSetupSubmit : handleLoginSubmit} className="space-y-4">
              {!envManaged && (
                <div>
                  <label htmlFor="admin-user" className="block text-sm font-medium text-[#1A241E] mb-1.5">
                    Username Admin
                  </label>
                  <input
                    id="admin-user"
                    type="text"
                    required
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    className="w-full min-h-[44px] rounded-xl border border-[#E2E6DF] bg-[#FAF9F6] px-3.5 py-2 text-sm text-[#1A241E] focus:border-[#14452F] focus:bg-white focus:outline-none"
                  />
                </div>
              )}

              <div>
                <label htmlFor="admin-pass" className="block text-sm font-medium text-[#1A241E] mb-1.5">
                  Password Admin
                </label>
                <input
                  id="admin-pass"
                  type="password"
                  required
                  minLength={needsSetup ? 6 : 1}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={needsSetup ? 'Minimal 6 karakter' : 'Masukkan password'}
                  className="w-full min-h-[44px] rounded-xl border border-[#E2E6DF] bg-[#FAF9F6] px-3.5 py-2 text-sm text-[#1A241E] focus:border-[#14452F] focus:bg-white focus:outline-none"
                />
              </div>

              {needsSetup && (
                <div>
                  <label htmlFor="admin-pass-confirm" className="block text-sm font-medium text-[#1A241E] mb-1.5">
                    Konfirmasi Password
                  </label>
                  <input
                    id="admin-pass-confirm"
                    type="password"
                    required
                    minLength={6}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    className="w-full min-h-[44px] rounded-xl border border-[#E2E6DF] bg-[#FAF9F6] px-3.5 py-2 text-sm text-[#1A241E] focus:border-[#14452F] focus:bg-white focus:outline-none"
                  />
                </div>
              )}

              <button
                type="submit"
                disabled={authSubmitting}
                className="w-full min-h-[48px] rounded-xl bg-[#14452F] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#0E3423] transition-colors cursor-pointer"
              >
                {authSubmitting
                  ? 'Memproses...'
                  : needsSetup
                  ? 'Aktifkan & Masuk Dashboard'
                  : 'Masuk Dashboard'}
              </button>
            </form>
          </div>
        </div>

        <p className="text-center text-xs text-[#5A6960]">
          &copy; {new Date().getFullYear()} {settings.restaurant_name} · Sistem Manajemen Restoran
        </p>
      </div>
    );
  }

  const pendingOrdersCount = orders.filter((o) => o.status === 'pending').length;
  const activeOrdersCount = orders.filter((o) =>
    ['pending', 'confirmed', 'preparing', 'ready'].includes(o.status)
  ).length;

  const navItems: Array<{
    id: AdminTab;
    label: string;
    desc: string;
    icon: typeof LayoutDashboard;
    badge?: number;
  }> = [
    { id: 'overview', label: 'Overview', desc: 'Ringkasan performa', icon: LayoutDashboard },
    {
      id: 'orders',
      label: 'Live Pesanan',
      desc: 'Pemantauan dapur & meja',
      icon: ClipboardList,
      badge: pendingOrdersCount > 0 ? pendingOrdersCount : activeOrdersCount > 0 ? activeOrdersCount : undefined,
    },
    { id: 'menu', label: 'Menu', desc: 'Katalog 95 menu & stok', icon: UtensilsCrossed },
    { id: 'categories', label: 'Kategori', desc: 'Struktur kategori menu', icon: FolderKanban },
    { id: 'tables', label: 'Meja 1–16', desc: 'Status & kapasitas meja', icon: Table2 },
    { id: 'qr', label: 'QR Code', desc: 'Generator & cetak kartu', icon: QrCode },
    { id: 'reports', label: 'Laporan', desc: 'Omzet & riwayat transaksi', icon: BarChart3 },
    { id: 'settings', label: 'Pengaturan', desc: 'Identitas, QRIS & akun', icon: Settings },
  ];

  const activeNav = navItems.find((n) => n.id === activeTab)!;

  const selectTab = (tab: AdminTab) => {
    setActiveTab(tab);
    setMobileSidebarOpen(false);
  };

  return (
    <div className="min-h-screen flex bg-[#FAF9F6] text-[#1A241E]">
      {/* Mobile Sidebar Backdrop */}
      {mobileSidebarOpen && (
        <div
          className="no-print fixed inset-0 z-40 bg-[#1A241E]/40 lg:hidden"
          onClick={() => setMobileSidebarOpen(false)}
        />
      )}

      {/* Unified Left Admin Sidebar */}
      <aside
        className={`no-print fixed inset-y-0 left-0 z-50 w-68 flex flex-col border-r border-[#E2E6DF] bg-white transition-transform duration-200 lg:sticky lg:top-0 lg:h-screen lg:translate-x-0 ${
          mobileSidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="h-16 px-5 border-b border-[#E2E6DF] flex items-center justify-between shrink-0">
          <BrandLogo logoUrl={settings.logo_url} restaurantName={settings.restaurant_name} compact />
          <button
            type="button"
            onClick={() => setMobileSidebarOpen(false)}
            aria-label="Tutup menu admin"
            className="lg:hidden h-9 w-9 rounded-lg border border-[#E2E6DF] flex items-center justify-center text-[#5A6960] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto p-3.5 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => selectTab(item.id)}
                className={`w-full flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl text-left transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#14452F] text-white'
                    : 'text-[#5A6960] hover:bg-[#FAF9F6] hover:text-[#1A241E]'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <Icon className={`h-4 w-4 shrink-0 ${active ? 'text-[#E5C98B]' : 'text-[#14452F]'}`} />
                  <span className="text-sm font-semibold truncate">{item.label}</span>
                </div>
                {item.badge !== undefined && (
                  <span
                    className={`font-mono text-xs font-semibold tabular-nums px-2 py-0.5 rounded-md ${
                      active
                        ? 'bg-white/15 text-white'
                        : pendingOrdersCount > 0 && item.id === 'orders'
                        ? 'bg-amber-100 text-amber-800'
                        : 'bg-[#F2F4F0] text-[#14452F]'
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-3.5 border-t border-[#E2E6DF] space-y-2 shrink-0 bg-[#FAF9F6]/60">
          <button
            type="button"
            onClick={() => onNavigateStorefront('home')}
            className="w-full flex items-center justify-between gap-2 min-h-[40px] px-3.5 py-2 rounded-xl border border-[#E2E6DF] bg-white text-xs font-semibold text-[#1A241E] hover:bg-[#F2F4F0] cursor-pointer"
          >
            <span>Lihat Website Utama</span>
            <ExternalLink className="h-3.5 w-3.5 text-[#14452F]" />
          </button>

          <button
            type="button"
            onClick={handleLogout}
            className="w-full flex items-center justify-between gap-2 min-h-[40px] px-3.5 py-2 rounded-xl border border-[#E2E6DF] bg-white text-xs font-semibold text-red-700 hover:bg-red-50 cursor-pointer"
          >
            <span>Keluar ({adminUser})</span>
            <LogOut className="h-3.5 w-3.5" />
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Persistent Top Admin Header */}
        <header className="no-print sticky top-0 z-30 h-16 border-b border-[#E2E6DF] bg-white/95 backdrop-blur-sm px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileSidebarOpen(true)}
              aria-label="Buka navigasi admin"
              className="lg:hidden h-10 w-10 rounded-xl border border-[#E2E6DF] bg-white flex items-center justify-center text-[#1A241E] hover:bg-[#F2F4F0] cursor-pointer shrink-0"
            >
              <MenuIcon className="h-5 w-5" />
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-xs text-[#5A6960]">
                <span className="hidden sm:inline">Admin Restoran</span>
                <span className="hidden sm:inline" aria-hidden="true">/</span>
                <span className="text-[#8C6D2E] font-medium truncate">{activeNav.desc}</span>
              </div>
              <h1 className="font-display text-lg sm:text-xl font-semibold text-[#1A241E] truncate">
                {activeNav.label}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {/* Real-time WebSocket Connection Indicator */}
            <button
              type="button"
              onClick={() => selectTab('orders')}
              title="Status koneksi real-time pesanan"
              className={`hidden sm:inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 rounded-lg border text-xs font-medium cursor-pointer ${
                wsStatus === 'connected'
                  ? 'border-[#14452F]/25 bg-[#F2F4F0] text-[#14452F]'
                  : 'border-amber-200 bg-amber-50 text-amber-800'
              }`}
            >
              {wsStatus === 'connected' ? (
                <>
                  <span className="h-2 w-2 rounded-full bg-emerald-600 animate-pulse" />
                  <Wifi className="h-3.5 w-3.5" />
                  <span>Real-Time</span>
                </>
              ) : (
                <>
                  <WifiOff className="h-3.5 w-3.5" />
                  <span>Menyambung...</span>
                </>
              )}
            </button>

            {pendingOrdersCount > 0 && activeTab !== 'orders' && (
              <button
                type="button"
                onClick={() => selectTab('orders')}
                className="inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 rounded-lg bg-[#B59449] text-white text-xs font-semibold hover:bg-[#9C7D3A] cursor-pointer whitespace-nowrap"
              >
                <Bell className="h-3.5 w-3.5" />
                <span className="font-mono tabular-nums">{pendingOrdersCount} Baru</span>
              </button>
            )}
          </div>
        </header>

        {/* Scrollable Viewport Container */}
        <div className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto">
          {/* Global real-time incoming notification alert when working on other tabs */}
          {latestIncomingOrder && activeTab !== 'orders' && (
            <div className="no-print mb-6 rounded-2xl border border-[#B59449] bg-[#FAF6EC] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <Bell className="h-5 w-5 text-[#8C6D2E] shrink-0" />
                <p className="text-sm font-medium text-[#1A241E]">
                  Pesanan baru masuk:{' '}
                  <strong className="font-mono text-[#14452F]">{latestIncomingOrder.order_number}</strong>{' '}
                  ({latestIncomingOrder.table_code || latestIncomingOrder.order_method}) ·{' '}
                  {latestIncomingOrder.customer_name}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    if (latestIncomingOrder.order_method === 'dine_in' && latestIncomingOrder.table_code) {
                      setFocusTableCode(latestIncomingOrder.table_code.toUpperCase());
                    }
                    setActiveTab('orders');
                  }}
                  className="px-3.5 py-1.5 rounded-lg bg-[#14452F] text-white text-xs font-semibold cursor-pointer"
                >
                  Lihat di Live Pesanan
                </button>
                <button
                  type="button"
                  onClick={() => setLatestIncomingOrder(null)}
                  className="p-1.5 rounded-lg text-[#5A6960] hover:text-[#1A241E] cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
          )}

          {activeTab === 'overview' && (
            <AdminOverview
              stats={stats}
              orders={orders}
              menuItems={menuItems}
              tables={tables}
              onOpenTab={(tab) => selectTab(tab)}
            />
          )}

          {activeTab === 'orders' && (
            <AdminOrderBoard
              orders={orders}
              tables={tables}
              wsStatus={wsStatus}
              soundEnabled={soundEnabled}
              onToggleSound={() => setSoundEnabled((prev) => !prev)}
              latestIncomingOrder={latestIncomingOrder}
              onDismissIncomingOrder={() => setLatestIncomingOrder(null)}
              initialFocusTableCode={focusTableCode}
              onClearInitialFocus={() => setFocusTableCode(null)}
              onUpdateStatus={handleUpdateOrderStatus}
              onConfirmManualPayment={handleConfirmManualPayment}
              onRefresh={loadAdminData}
            />
          )}

          {activeTab === 'menu' && (
            <AdminMenuManager
              authToken={authToken}
              categories={categories}
              menuItems={menuItems}
              onRefresh={handleRefreshAll}
            />
          )}

          {activeTab === 'categories' && (
            <AdminCategoryManager
              authToken={authToken}
              categories={categories}
              menuItems={menuItems}
              onRefresh={handleRefreshAll}
            />
          )}

          {activeTab === 'tables' && (
            <AdminTableManager
              authToken={authToken}
              tables={tables}
              orders={orders}
              onRefresh={handleRefreshAll}
              onOpenTableOrders={(code) => {
                setFocusTableCode(code);
                selectTab('orders');
              }}
              onOpenQrPage={() => selectTab('qr')}
            />
          )}

          {activeTab === 'qr' && (
            <AdminQRGenerator
              authToken={authToken}
              settings={settings}
              onSettingsUpdated={onSettingsUpdated}
            />
          )}

          {activeTab === 'reports' && (
            <AdminReportsPage orders={orders} transactions={transactions} />
          )}

          {activeTab === 'settings' && (
            <div className="space-y-6">
              {settingsNotice && (
                <div
                  className={`rounded-xl border px-4 py-3 text-sm ${
                    settingsNotice.type === 'ok'
                      ? 'border-[#14452F]/25 bg-[#F2F4F0] text-[#14452F]'
                      : 'border-red-200 bg-red-50 text-red-800'
                  }`}
                >
                  {settingsNotice.text}
                </div>
              )}

              <form
                onSubmit={handleSaveSettings}
                className="rounded-2xl border border-[#E2E6DF] bg-white p-6 space-y-6"
              >
                <div>
                  <p className="text-xs font-medium text-[#8C6D2E]">Profil &amp; Operasional</p>
                  <h2 className="font-display text-2xl font-semibold text-[#1A241E] mt-0.5">
                    Identitas Restoran, Pembayaran QRIS &amp; Domain Produksi
                  </h2>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className="block text-sm font-medium text-[#1A241E] mb-1">
                      Nama Restoran
                    </label>
                    <input
                      type="text"
                      required
                      value={settingsForm.restaurant_name}
                      onChange={(e) =>
                        setSettingsForm({ ...settingsForm, restaurant_name: e.target.value })
                      }
                      className="w-full min-h-[42px] rounded-xl border border-[#E2E6DF] bg-[#FAF9F6] px-3.5 py-2 text-sm"
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-[#1A241E] mb-1">
                      Jam Operasional Senin–Jumat
                    </label>
                    <input
                      type="text"
                      value={settingsForm.weekday_hours}
                      onChange={(e) =>
                        setSettingsForm({ ...settingsForm, weekday_hours: e.target.value })
                      }
                      className="w-full min-h-[42px] rounded-xl border border-[#E2E6DF] bg-[#FAF9F6] px-3.5 py-2 text-sm"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-medium text-[#1A241E] mb-1">
                    Deskripsi Singkat Restoran
                  </label>
                  <textarea
                    rows={2}
                    value={settingsForm.tagline}
                    onChange={(e) => setSettingsForm({ ...settingsForm, tagline: e.target.value })}
                    className="w-full rounded-xl border border-[#E2E6DF] bg-[#FAF9F6] px-3.5 py-2 text-sm"
                  />
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className="block text-sm font-medium text-[#1A241E] mb-1">
                      Alamat Lengkap
                    </label>
                    <input
                      type="text"
                      value={settingsForm.address}
                      onChange={(e) => setSettingsForm({ ...settingsForm, address: e.target.value })}
                      className="w-full min-h-[42px] rounded-xl border border-[#E2E6DF] bg-[#FAF9F6] px-3.5 py-2 text-sm"
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-[#1A241E] mb-1">
                      Jam Operasional Sabtu–Minggu
                    </label>
                    <input
                      type="text"
                      value={settingsForm.weekend_hours}
                      onChange={(e) =>
                        setSettingsForm({ ...settingsForm, weekend_hours: e.target.value })
                      }
                      className="w-full min-h-[42px] rounded-xl border border-[#E2E6DF] bg-[#FAF9F6] px-3.5 py-2 text-sm"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className="block text-sm font-medium text-[#1A241E] mb-1">
                      Nomor WhatsApp Integrasi (Angka saja)
                    </label>
                    <input
                      type="text"
                      required
                      value={settingsForm.whatsapp_number}
                      onChange={(e) =>
                        setSettingsForm({ ...settingsForm, whatsapp_number: e.target.value })
                      }
                      className="w-full min-h-[42px] rounded-xl border border-[#E2E6DF] bg-[#FAF9F6] px-3.5 py-2 text-sm font-mono"
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-[#1A241E] mb-1">
                      Tampilan Nomor WhatsApp
                    </label>
                    <input
                      type="text"
                      required
                      value={settingsForm.whatsapp_display}
                      onChange={(e) =>
                        setSettingsForm({ ...settingsForm, whatsapp_display: e.target.value })
                      }
                      className="w-full min-h-[42px] rounded-xl border border-[#E2E6DF] bg-[#FAF9F6] px-3.5 py-2 text-sm font-mono"
                    />
                  </div>
                </div>

                {/* Centralized Production Base URL & Deployment Mode for QR Tables */}
                <div className="rounded-xl border border-[#E2E6DF] bg-[#FAF9F6] p-5 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Globe className="h-4 w-4 text-[#14452F]" />
                      <h3 className="font-display text-lg font-semibold text-[#1A241E]">
                        Konfigurasi Domain Website &amp; QR Meja (T01–T16)
                      </h3>
                    </div>
                    <button
                      type="button"
                      onClick={() => selectTab('qr')}
                      className="text-xs font-semibold text-[#14452F] hover:underline self-start sm:self-auto cursor-pointer"
                    >
                      Buka Generator QR Meja &rarr;
                    </button>
                  </div>

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div>
                      <label className="block text-xs font-semibold text-[#1A241E] mb-1.5">
                        Status Deployment QR
                      </label>
                      <select
                        value={settingsForm.deployment_mode || 'preview'}
                        onChange={(e) =>
                          setSettingsForm({
                            ...settingsForm,
                            deployment_mode: e.target.value as DeploymentMode,
                          })
                        }
                        className="w-full min-h-[42px] rounded-xl border border-[#E2E6DF] bg-white px-3.5 py-2 text-sm"
                      >
                        <option value="preview">Preview (Khusus Uji Coba Sebelum Domain Siap)</option>
                        <option value="production">Production (Gunakan Domain Permanen)</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-[#1A241E] mb-1.5">
                        Production Base URL (Domain Permanen)
                      </label>
                      <input
                        type="url"
                        value={settingsForm.production_url}
                        onChange={(e) =>
                          setSettingsForm({ ...settingsForm, production_url: e.target.value })
                        }
                        placeholder="https://nirwanariver.com"
                        className="w-full min-h-[42px] rounded-xl border border-[#E2E6DF] bg-white px-3.5 py-2 text-sm font-mono"
                      />
                    </div>
                  </div>
                </div>

                {/* Payment Gateway Architecture Configuration (Midtrans / Xendit) */}
                <div className="rounded-xl border border-[#E2E6DF] bg-[#FAF9F6] p-5 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <CreditCard className="h-4 w-4 text-[#14452F]" />
                      <h3 className="font-display text-lg font-semibold text-[#1A241E]">
                        Persiapan &amp; Integrasi Payment Gateway (Midtrans / Xendit)
                      </h3>
                    </div>
                    <button
                      type="button"
                      onClick={() => selectTab('reports')}
                      className="text-xs font-semibold text-[#14452F] hover:underline self-start sm:self-auto cursor-pointer"
                    >
                      Lihat Riwayat Pembayaran &rarr;
                    </button>
                  </div>

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                    <div>
                      <label className="block text-xs font-semibold text-[#1A241E] mb-1.5">
                        Penyedia Payment Gateway
                      </label>
                      <select
                        value={settingsForm.payment_gateway_provider || 'none'}
                        onChange={(e) =>
                          setSettingsForm({
                            ...settingsForm,
                            payment_gateway_provider: e.target.value as PaymentGatewayProvider,
                          })
                        }
                        className="w-full min-h-[42px] rounded-xl border border-[#E2E6DF] bg-white px-3.5 py-2 text-sm"
                      >
                        <option value="none">Belum Aktif (COD &amp; QRIS Manual)</option>
                        <option value="midtrans">Midtrans (Snap API)</option>
                        <option value="xendit">Xendit (Invoices API)</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-[#1A241E] mb-1.5">
                        Mode Lingkungan
                      </label>
                      <select
                        value={settingsForm.payment_gateway_mode || 'sandbox'}
                        onChange={(e) =>
                          setSettingsForm({
                            ...settingsForm,
                            payment_gateway_mode: e.target.value as 'sandbox' | 'production',
                          })
                        }
                        className="w-full min-h-[42px] rounded-xl border border-[#E2E6DF] bg-white px-3.5 py-2 text-sm"
                      >
                        <option value="sandbox">Sandbox (Uji Coba Developer)</option>
                        <option value="production">Production (Transaksi Nyata)</option>
                      </select>
                    </div>

                    <div className="flex items-end">
                      <label className="flex items-center gap-2.5 w-full min-h-[42px] rounded-xl border border-[#E2E6DF] bg-white px-3.5 py-2 text-xs font-semibold text-[#1A241E] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={settingsForm.payment_gateway_enabled === '1'}
                          onChange={(e) =>
                            setSettingsForm({
                              ...settingsForm,
                              payment_gateway_enabled: e.target.checked ? '1' : '0',
                            })
                          }
                          className="h-4 w-4 accent-[#14452F]"
                        />
                        <span>Aktifkan Opsi Pembayaran Online</span>
                      </label>
                    </div>
                  </div>

                  {gatewayStatus && (
                    <div className="rounded-xl border border-[#E2E6DF] bg-white p-4 space-y-3 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-semibold text-[#1A241E] flex items-center gap-1.5">
                          <ShieldCheck className="h-4 w-4 text-[#14452F]" />
                          <span>Status Kesiapan Server Gateway:</span>
                        </span>
                        <span
                          className={`px-2.5 py-0.5 rounded-md border font-semibold ${
                            gatewayStatus.configured && gatewayStatus.enabled
                              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                              : 'border-amber-200 bg-amber-50 text-amber-800'
                          }`}
                        >
                          {gatewayStatus.configured && gatewayStatus.enabled
                            ? `Terhubung (${gatewayStatus.provider.toUpperCase()} · ${gatewayStatus.mode})`
                            : 'Menunggu Kredensial Environment Server'}
                        </span>
                      </div>

                      {gatewayStatus.missing_env_vars.length > 0 && (
                        <p className="text-[#5A6960]">
                          Demi keamanan, API Key &amp; Webhook Token dibaca langsung dari Secrets server (bukan disimpan di frontend):{' '}
                          <span className="font-mono font-semibold text-[#1A241E]">
                            {gatewayStatus.missing_env_vars.join(', ')}
                          </span>
                        </p>
                      )}

                      <div className="grid grid-cols-1 gap-2 pt-2 border-t border-[#E2E6DF] sm:grid-cols-2">
                        <div className="flex items-center justify-between gap-2 rounded-lg border border-[#E2E6DF] bg-[#FAF9F6] px-3 py-2">
                          <div className="min-w-0">
                            <p className="text-[11px] font-semibold text-[#5A6960]">Webhook Midtrans</p>
                            <p className="font-mono text-[11px] text-[#1A241E] truncate">
                              {gatewayStatus.midtrans_webhook_url}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              handleCopyWebhookUrl('midtrans', gatewayStatus.midtrans_webhook_url)
                            }
                            className="shrink-0 p-1.5 rounded-md border border-[#E2E6DF] bg-white text-[#14452F] hover:bg-[#F2F4F0] cursor-pointer"
                            title="Salin Webhook Midtrans"
                          >
                            {copiedWebhook === 'midtrans' ? (
                              <span className="text-[10px] font-semibold px-1">OK</span>
                            ) : (
                              <Copy className="h-3.5 w-3.5" />
                            )}
                          </button>
                        </div>

                        <div className="flex items-center justify-between gap-2 rounded-lg border border-[#E2E6DF] bg-[#FAF9F6] px-3 py-2">
                          <div className="min-w-0">
                            <p className="text-[11px] font-semibold text-[#5A6960]">Webhook Xendit</p>
                            <p className="font-mono text-[11px] text-[#1A241E] truncate">
                              {gatewayStatus.xendit_webhook_url}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              handleCopyWebhookUrl('xendit', gatewayStatus.xendit_webhook_url)
                            }
                            className="shrink-0 p-1.5 rounded-md border border-[#E2E6DF] bg-white text-[#14452F] hover:bg-[#F2F4F0] cursor-pointer"
                            title="Salin Webhook Xendit"
                          >
                            {copiedWebhook === 'xendit' ? (
                              <span className="text-[10px] font-semibold px-1">OK</span>
                            ) : (
                              <Copy className="h-3.5 w-3.5" />
                            )}
                          </button>
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                {/* Logo, Enlarged QRIS & Hero Image Upload Areas */}
                <div className="grid grid-cols-1 gap-6 md:grid-cols-3 pt-4 border-t border-[#E2E6DF]">
                  <div className="space-y-2.5">
                    <label className="block text-sm font-semibold text-[#1A241E]">
                      Logo Asli Restoran
                    </label>
                    {settingsForm.logo_url && (
                      <img
                        src={settingsForm.logo_url}
                        alt="Preview Logo"
                        referrerPolicy="no-referrer"
                        className="h-24 w-24 rounded-xl border border-[#E2E6DF] object-contain bg-white p-1.5"
                      />
                    )}
                    <label className="inline-flex items-center gap-2 min-h-[40px] px-4 py-2 rounded-xl border border-[#E2E6DF] bg-[#FAF9F6] text-xs font-semibold text-[#1A241E] hover:bg-[#F2F4F0] cursor-pointer">
                      <Upload className="h-4 w-4" />
                      <span>Upload Logo</span>
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        className="hidden"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) handleAssetUpload('logo_url', file);
                        }}
                      />
                    </label>
                  </div>

                  <div className="space-y-2.5">
                    <label className="block text-sm font-semibold text-[#1A241E]">
                      Gambar QRIS Pembayaran (Diperbesar)
                    </label>
                    {settingsForm.qris_image_url ? (
                      <div className="inline-block rounded-2xl border-2 border-[#14452F]/20 bg-white p-3">
                        <img
                          src={settingsForm.qris_image_url}
                          alt="Preview QRIS"
                          referrerPolicy="no-referrer"
                          className="h-40 w-40 object-contain bg-white"
                        />
                      </div>
                    ) : (
                      <div className="h-36 w-36 rounded-xl border border-dashed border-[#E2E6DF] bg-[#FAF9F6] flex items-center justify-center text-xs text-[#5A6960] text-center p-3">
                        Belum ada gambar QRIS
                      </div>
                    )}
                    <label className="inline-flex items-center gap-2 min-h-[40px] px-4 py-2 rounded-xl border border-[#E2E6DF] bg-[#FAF9F6] text-xs font-semibold text-[#1A241E] hover:bg-[#F2F4F0] cursor-pointer">
                      <Upload className="h-4 w-4" />
                      <span>Ganti / Upload QRIS</span>
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        className="hidden"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) handleAssetUpload('qris_image_url', file);
                        }}
                      />
                    </label>
                  </div>

                  <div className="space-y-2.5">
                    <label className="block text-sm font-semibold text-[#1A241E]">
                      Foto Utama Restoran (Hero)
                    </label>
                    {settingsForm.hero_image_url && (
                      <img
                        src={settingsForm.hero_image_url}
                        alt="Preview Hero Restoran"
                        referrerPolicy="no-referrer"
                        className="h-24 w-36 rounded-xl border border-[#E2E6DF] object-cover bg-white"
                      />
                    )}
                    <label className="inline-flex items-center gap-2 min-h-[40px] px-4 py-2 rounded-xl border border-[#E2E6DF] bg-[#FAF9F6] text-xs font-semibold text-[#1A241E] hover:bg-[#F2F4F0] cursor-pointer">
                      <Upload className="h-4 w-4" />
                      <span>Ganti Foto Utama</span>
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        className="hidden"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) handleAssetUpload('hero_image_url', file);
                        }}
                      />
                    </label>
                  </div>
                </div>

                <div className="flex justify-end pt-2">
                  <button
                    type="submit"
                    disabled={savingSettings}
                    className="min-h-[46px] px-6 py-2.5 rounded-xl bg-[#14452F] text-white text-sm font-semibold hover:bg-[#0E3423] cursor-pointer"
                  >
                    {savingSettings ? 'Menyimpan...' : 'Simpan Pengaturan'}
                  </button>
                </div>
              </form>

              {!envManaged && (
                <form
                  onSubmit={handleChangePassword}
                  className="rounded-2xl border border-[#E2E6DF] bg-white p-6 space-y-4"
                >
                  <h3 className="font-display text-lg font-semibold text-[#1A241E]">
                    Keamanan &amp; Password Admin
                  </h3>
                  {pwNotice && (
                    <div
                      className={`rounded-xl border px-3.5 py-2 text-sm ${
                        pwNotice.type === 'ok'
                          ? 'border-[#14452F]/25 bg-[#F2F4F0] text-[#14452F]'
                          : 'border-red-200 bg-red-50 text-red-800'
                      }`}
                    >
                      {pwNotice.text}
                    </div>
                  )}
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <input
                      type="password"
                      required
                      value={currentPw}
                      onChange={(e) => setCurrentPw(e.target.value)}
                      placeholder="Password saat ini"
                      className="min-h-[42px] rounded-xl border border-[#E2E6DF] bg-[#FAF9F6] px-3.5 py-2 text-sm"
                    />
                    <input
                      type="password"
                      required
                      minLength={6}
                      value={newPw}
                      onChange={(e) => setNewPw(e.target.value)}
                      placeholder="Password baru (min. 6 karakter)"
                      className="min-h-[42px] rounded-xl border border-[#E2E6DF] bg-[#FAF9F6] px-3.5 py-2 text-sm"
                    />
                  </div>
                  <button
                    type="submit"
                    className="min-h-[42px] px-5 py-2 rounded-xl border border-[#14452F] text-sm font-semibold text-[#14452F] hover:bg-[#F2F4F0] cursor-pointer"
                  >
                    Perbarui Password
                  </button>
                </form>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
