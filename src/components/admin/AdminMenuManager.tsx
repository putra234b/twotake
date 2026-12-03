import { useMemo, useState } from 'react';
import {
  Edit3,
  FileSpreadsheet,
  Plus,
  Search,
  Trash2,
  Upload,
  Utensils,
  X,
} from 'lucide-react';
import type { Category, MenuItem } from '../../types';
import { formatRupiah } from '../../utils/format';

interface AdminMenuManagerProps {
  authToken: string;
  categories: Category[];
  menuItems: MenuItem[];
  onRefresh: () => Promise<void>;
}

export function AdminMenuManager({
  authToken,
  categories,
  menuItems,
  onRefresh,
}: AdminMenuManagerProps) {
  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState<number | 'all'>('all');
  const [stockFilter, setStockFilter] = useState<'all' | 'available' | 'low' | 'out'>('all');
  const [photoFilter, setPhotoFilter] = useState<'all' | 'ai' | 'uploaded'>('all');
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Menu form modal
  const [menuModalOpen, setMenuModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<MenuItem | null>(null);
  const [formName, setFormName] = useState('');
  const [formCategoryId, setFormCategoryId] = useState<number>(categories[0]?.id || 1);
  const [formPrice, setFormPrice] = useState('');
  const [formStock, setFormStock] = useState<string>('');
  const [formDesc, setFormDesc] = useState('');
  const [formImage, setFormImage] = useState('');
  const [formFavorite, setFormFavorite] = useState(false);
  const [formAvailable, setFormAvailable] = useState(true);
  const [formOptionsText, setFormOptionsText] = useState('');
  const [uploadingImg, setUploadingImg] = useState(false);
  const [quickUploadingId, setQuickUploadingId] = useState<number | null>(null);
  const [savingMenu, setSavingMenu] = useState(false);
  const [confirmDeleteMenuId, setConfirmDeleteMenuId] = useState<number | null>(null);
  const [updatingStockId, setUpdatingStockId] = useState<number | null>(null);

  // Bulk import modal
  const [bulkOpen, setBulkOpen] = useState(false);
  const [bulkText, setBulkText] = useState('');
  const [importing, setImporting] = useState(false);

  const authHeaders = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${authToken}`,
  };

  const isRealUploadedPhoto = (url: string) => url.startsWith('/uploads/');

  const filteredMenu = useMemo(() => {
    const q = search.trim().toLowerCase();
    return menuItems.filter((item) => {
      if (catFilter !== 'all' && item.category_id !== catFilter) return false;
      const isOut = !item.is_available || (item.stock !== null && item.stock <= 0);
      const isLow = item.is_available && item.stock !== null && item.stock > 0 && item.stock <= 10;
      if (stockFilter === 'available' && isOut) return false;
      if (stockFilter === 'low' && !isLow) return false;
      if (stockFilter === 'out' && !isOut) return false;
      if (photoFilter === 'ai' && isRealUploadedPhoto(item.image_url)) return false;
      if (photoFilter === 'uploaded' && !isRealUploadedPhoto(item.image_url)) return false;
      if (!q) return true;
      return `${item.name} ${item.description} ${item.category_name || ''}`.toLowerCase().includes(q);
    });
  }, [menuItems, catFilter, stockFilter, photoFilter, search]);

  const openAddMenu = () => {
    setEditingItem(null);
    setFormName('');
    setFormCategoryId(categories[0]?.id || 1);
    setFormPrice('');
    setFormStock('');
    setFormDesc('');
    setFormImage('');
    setFormFavorite(false);
    setFormAvailable(true);
    setFormOptionsText('');
    setMenuModalOpen(true);
  };

  const openEditMenu = (item: MenuItem) => {
    setEditingItem(item);
    setFormName(item.name);
    setFormCategoryId(item.category_id);
    setFormPrice(String(item.price));
    setFormStock(item.stock === null || item.stock === undefined ? '' : String(item.stock));
    setFormDesc(item.description);
    setFormImage(item.image_url);
    setFormFavorite(item.is_favorite);
    setFormAvailable(item.is_available);
    setFormOptionsText(item.options.join(', '));
    setMenuModalOpen(true);
  };

  const handleImageUpload = async (file: File) => {
    setUploadingImg(true);
    setNotice(null);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await fetch('/api/admin/upload', {
        method: 'POST',
        headers: { Authorization: `Bearer ${authToken}` },
        body: fd,
      });
      const data = await res.json();
      if (!res.ok) {
        setNotice({ type: 'err', text: data.error || 'Gagal mengunggah gambar.' });
        return;
      }
      setFormImage(data.url);
    } catch {
      setNotice({ type: 'err', text: 'Gagal mengunggah gambar menu.' });
    } finally {
      setUploadingImg(false);
    }
  };

  const handleSaveMenu = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingMenu(true);
    setNotice(null);
    const options = formOptionsText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    const parsedStock = formStock.trim() === '' ? null : Math.max(0, Math.floor(Number(formStock)));

    const payload = {
      name: formName.trim(),
      category_id: Number(formCategoryId),
      price: Number(formPrice),
      stock: parsedStock,
      description: formDesc.trim(),
      image_url: formImage.trim(),
      is_favorite: formFavorite,
      is_available: parsedStock !== null && parsedStock <= 0 ? false : formAvailable,
      options,
    };

    try {
      const res = await fetch(
        editingItem ? `/api/admin/menu/${editingItem.id}` : '/api/admin/menu',
        {
          method: editingItem ? 'PUT' : 'POST',
          headers: authHeaders,
          body: JSON.stringify(payload),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        setNotice({ type: 'err', text: data.error || 'Gagal menyimpan menu.' });
        return;
      }
      setMenuModalOpen(false);
      await onRefresh();
      setNotice({
        type: 'ok',
        text: editingItem ? `Menu "${data.name}" diperbarui.` : `Menu "${data.name}" ditambahkan.`,
      });
    } catch {
      setNotice({ type: 'err', text: 'Kesalahan jaringan saat menyimpan menu.' });
    } finally {
      setSavingMenu(false);
    }
  };

  const handleQuickToggleAvailability = async (item: MenuItem) => {
    setUpdatingStockId(item.id);
    try {
      const nextAvailable = !item.is_available;
      const nextStock =
        nextAvailable && item.stock !== null && item.stock <= 0 ? null : item.stock;
      const res = await fetch(`/api/admin/menu/${item.id}/stock`, {
        method: 'PATCH',
        headers: authHeaders,
        body: JSON.stringify({ is_available: nextAvailable, stock: nextStock }),
      });
      if (res.ok) {
        await onRefresh();
      }
    } finally {
      setUpdatingStockId(null);
    }
  };

  const handleQuickReplacePhoto = async (item: MenuItem, file: File) => {
    setQuickUploadingId(item.id);
    setNotice(null);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const uploadRes = await fetch('/api/admin/upload', {
        method: 'POST',
        headers: { Authorization: `Bearer ${authToken}` },
        body: fd,
      });
      const uploadData = await uploadRes.json();
      if (!uploadRes.ok) {
        setNotice({ type: 'err', text: uploadData.error || 'Gagal mengunggah foto menu.' });
        return;
      }

      const updateRes = await fetch(`/api/admin/menu/${item.id}`, {
        method: 'PUT',
        headers: authHeaders,
        body: JSON.stringify({
          name: item.name,
          category_id: item.category_id,
          price: item.price,
          stock: item.stock,
          description: item.description,
          image_url: uploadData.url,
          is_favorite: item.is_favorite,
          is_available: item.is_available,
          options: item.options,
        }),
      });
      if (!updateRes.ok) {
        const errData = await updateRes.json().catch(() => ({}));
        setNotice({ type: 'err', text: errData.error || 'Gagal memperbarui foto menu.' });
        return;
      }
      await onRefresh();
      setNotice({
        type: 'ok',
        text: `Foto asli untuk "${item.name}" berhasil diperbarui.`,
      });
    } catch {
      setNotice({ type: 'err', text: 'Kesalahan jaringan saat mengganti foto menu.' });
    } finally {
      setQuickUploadingId(null);
    }
  };

  const handleDeleteMenu = async (id: number) => {
    setNotice(null);
    try {
      const res = await fetch(`/api/admin/menu/${id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${authToken}` },
      });
      const data = await res.json();
      if (!res.ok) {
        setNotice({ type: 'err', text: data.error || 'Gagal menghapus menu.' });
        return;
      }
      setConfirmDeleteMenuId(null);
      await onRefresh();
      setNotice({ type: 'ok', text: 'Menu berhasil dihapus.' });
    } catch {
      setNotice({ type: 'err', text: 'Kesalahan jaringan saat menghapus menu.' });
    }
  };

  const handleBulkImport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bulkText.trim()) return;
    setImporting(true);
    setNotice(null);

    try {
      let parsedItems: Array<Record<string, unknown>> = [];
      const trimmed = bulkText.trim();

      if (trimmed.startsWith('[')) {
        parsedItems = JSON.parse(trimmed);
      } else {
        const lines = trimmed
          .split(/\r?\n/)
          .map((l) => l.trim())
          .filter(Boolean);
        for (const line of lines) {
          const sep = line.includes(';') ? ';' : ',';
          const cols = line.split(sep).map((c) => c.trim());
          if (cols.length < 3 || cols[0].toLowerCase() === 'nama') continue;
          const cleanPrice = Number(cols[2].replace(/[^0-9]/g, ''));
          const opts = cols[4]
            ? cols[4]
                .split('|')
                .map((o) => o.trim())
                .filter(Boolean)
            : [];
          parsedItems.push({
            name: cols[0],
            category: cols[1] || 'Hidangan Utama',
            price: cleanPrice,
            description: cols[3] || '',
            options: opts,
            is_favorite: (cols[5] || '').toLowerCase() === 'ya',
          });
        }
      }

      const res = await fetch('/api/admin/menu/bulk-import', {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({ items: parsedItems }),
      });
      const data = await res.json();
      if (!res.ok) {
        setNotice({ type: 'err', text: data.error || 'Gagal mengimpor data menu.' });
        return;
      }

      setBulkOpen(false);
      setBulkText('');
      await onRefresh();
      setNotice({
        type: 'ok',
        text: `Impor selesai: ${data.inserted} menu baru ditambahkan, ${data.skipped} dilewati (duplikat/tidak valid).`,
      });
    } catch {
      setNotice({ type: 'err', text: 'Format JSON atau CSV tidak dapat dibaca.' });
    } finally {
      setImporting(false);
    }
  };

  const availableCount = menuItems.filter((m) => m.is_available && (m.stock === null || m.stock > 0)).length;
  const outCount = menuItems.length - availableCount;

  return (
    <div className="space-y-6">
      {notice && (
        <div
          className={`rounded-xl border px-4 py-3 text-sm ${
            notice.type === 'ok'
              ? 'border-[#14452F]/25 bg-[#F2F4F0] text-[#14452F]'
              : 'border-red-200 bg-red-50 text-red-800'
          }`}
        >
          {notice.text}
        </div>
      )}

      {/* Header Summary Bar */}
      <div className="rounded-2xl border border-[#E2E6DF] bg-white p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-[#8C6D2E]">Katalog Hidangan &amp; Stok</p>
          <h2 className="font-display text-2xl font-semibold text-[#1A241E] mt-0.5">
            <span className="font-mono tabular-nums">{menuItems.length}</span> / 95 Menu Terdaftar
          </h2>
          <p className="text-xs sm:text-sm text-[#5A6960] mt-1 font-mono tabular-nums">
            {availableCount} tersedia · {outCount} habis · {menuItems.filter((m) => m.is_favorite).length} menu favorit
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => setBulkOpen(true)}
            className="inline-flex items-center gap-2 min-h-[42px] px-4 py-2 rounded-xl border border-[#E2E6DF] bg-[#FAF9F6] text-xs sm:text-sm font-semibold text-[#1A241E] hover:bg-[#F2F4F0] cursor-pointer"
          >
            <FileSpreadsheet className="h-4 w-4 text-[#14452F]" />
            <span>Impor CSV/JSON</span>
          </button>
          <button
            type="button"
            onClick={openAddMenu}
            className="inline-flex items-center gap-2 min-h-[42px] px-4 py-2 rounded-xl bg-[#14452F] text-white text-xs sm:text-sm font-semibold hover:bg-[#0E3423] cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            <span>Tambah Menu</span>
          </button>
        </div>
      </div>

      {/* Menu Table */}
      <section className="rounded-2xl border border-[#E2E6DF] bg-white overflow-hidden">
        <div className="p-4 border-b border-[#E2E6DF] flex flex-col lg:flex-row gap-3 justify-between">
          <div className="relative flex-1 max-w-md">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#5A6960]" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nama menu, kategori, atau deskripsi..."
              className="w-full min-h-[40px] rounded-xl border border-[#E2E6DF] bg-[#FAF9F6] pl-10 pr-3 py-1.5 text-sm text-[#1A241E] focus:border-[#14452F] focus:bg-white focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <select
              value={catFilter}
              onChange={(e) => setCatFilter(e.target.value === 'all' ? 'all' : Number(e.target.value))}
              aria-label="Filter kategori"
              className="min-h-[40px] rounded-xl border border-[#E2E6DF] bg-[#FAF9F6] px-3 py-1.5 text-sm text-[#1A241E]"
            >
              <option value="all">Semua Kategori ({menuItems.length})</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>

            <select
              value={stockFilter}
              onChange={(e) => setStockFilter(e.target.value as 'all' | 'available' | 'low' | 'out')}
              aria-label="Filter stok"
              className="min-h-[40px] rounded-xl border border-[#E2E6DF] bg-[#FAF9F6] px-3 py-1.5 text-sm text-[#1A241E]"
            >
              <option value="all">Semua Status Stok</option>
              <option value="available">Tersedia</option>
              <option value="low">Stok Menipis (1–10)</option>
              <option value="out">Habis / Nonaktif</option>
            </select>

            <select
              value={photoFilter}
              onChange={(e) => setPhotoFilter(e.target.value as 'all' | 'ai' | 'uploaded')}
              aria-label="Filter sumber foto"
              className="min-h-[40px] rounded-xl border border-[#E2E6DF] bg-[#FAF9F6] px-3 py-1.5 text-sm text-[#1A241E]"
            >
              <option value="all">Semua Sumber Foto</option>
              <option value="ai">Masih Foto AI</option>
              <option value="uploaded">Sudah Foto Asli</option>
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-[#E2E6DF] bg-[#FAF9F6] text-xs font-semibold text-[#5A6960]">
              <tr>
                <th className="px-5 py-3.5">Menu</th>
                <th className="px-4 py-3.5">Kategori</th>
                <th className="px-4 py-3.5 text-right">Harga</th>
                <th className="px-4 py-3.5">Stok &amp; Ketersediaan</th>
                <th className="px-5 py-3.5 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E6DF]">
              {filteredMenu.map((item) => {
                const isPoster = item.image_url.startsWith('/assets/aistudio/');
                const isOut = !item.is_available || (item.stock !== null && item.stock <= 0);
                return (
                  <tr key={item.id} className="hover:bg-[#FAF9F6]/70">
                    <td className="px-5 py-3">
                      <div className="flex items-center gap-3">
                        <div
                          className={`h-12 w-14 shrink-0 overflow-hidden rounded-lg border border-[#E2E6DF] ${
                            isPoster ? 'bg-[#111512]' : 'bg-[#F2F4F0]'
                          }`}
                        >
                          {item.image_url ? (
                            <img
                              src={item.image_url}
                              alt={item.name}
                              referrerPolicy="no-referrer"
                              className={`h-full w-full ${isPoster ? 'object-contain' : 'object-cover'}`}
                            />
                          ) : (
                            <div className="flex h-full w-full items-center justify-center text-[#14452F]/40">
                              <Utensils className="h-4 w-4" />
                            </div>
                          )}
                        </div>
                        <div className="min-w-0">
                          <p className="font-semibold text-[#1A241E]">{item.name}</p>
                          <p className="text-xs text-[#5A6960] line-clamp-1">
                            <span
                              className={
                                isRealUploadedPhoto(item.image_url)
                                  ? 'text-[#14452F] font-semibold'
                                  : 'text-[#8C6D2E] font-medium'
                              }
                            >
                              {isRealUploadedPhoto(item.image_url) ? 'Foto Asli' : 'Foto AI'}
                            </span>
                            <span aria-hidden="true"> · </span>
                            {item.is_favorite ? 'Favorit · ' : ''}
                            {item.options.length > 0 ? `${item.options.length} varian` : 'Standar'}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-[#5A6960] whitespace-nowrap">{item.category_name}</td>
                    <td className="px-4 py-3 text-right font-mono font-semibold text-[#14452F] tabular-nums whitespace-nowrap">
                      {formatRupiah(item.price)}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <button
                        type="button"
                        disabled={updatingStockId === item.id}
                        onClick={() => handleQuickToggleAvailability(item)}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-xs font-semibold cursor-pointer ${
                          isOut
                            ? 'border-red-200 bg-red-50 text-red-700'
                            : item.stock !== null && item.stock <= 10
                            ? 'border-amber-200 bg-amber-50 text-amber-800'
                            : 'border-[#14452F]/25 bg-[#F2F4F0] text-[#14452F]'
                        }`}
                      >
                        <span>
                          {isOut
                            ? 'Habis'
                            : item.stock !== null
                            ? `Tersedia (${item.stock} porsi)`
                            : 'Tersedia'}
                        </span>
                      </button>
                    </td>
                    <td className="px-5 py-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <label className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#14452F]/25 bg-[#F2F4F0] text-xs font-semibold text-[#14452F] hover:bg-[#E5ECE6] cursor-pointer">
                          <Upload className="h-3.5 w-3.5" />
                          <span>
                            {quickUploadingId === item.id ? 'Unggah...' : 'Ganti Foto'}
                          </span>
                          <input
                            type="file"
                            accept="image/jpeg,image/png,image/webp"
                            disabled={quickUploadingId === item.id}
                            className="hidden"
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              if (file) handleQuickReplacePhoto(item, file);
                              e.target.value = '';
                            }}
                          />
                        </label>
                        <button
                          type="button"
                          onClick={() => openEditMenu(item)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#E2E6DF] bg-white text-xs font-medium text-[#1A241E] hover:bg-[#F2F4F0] cursor-pointer"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                          <span>Edit</span>
                        </button>
                        {confirmDeleteMenuId === item.id ? (
                          <button
                            type="button"
                            onClick={() => handleDeleteMenu(item.id)}
                            className="px-2.5 py-1.5 rounded-lg bg-red-600 text-xs font-semibold text-white cursor-pointer"
                          >
                            Yakin?
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteMenuId(item.id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#E2E6DF] bg-white text-xs font-medium text-red-700 hover:bg-red-50 cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            <span>Hapus</span>
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
              {filteredMenu.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-4 py-12 text-center text-sm text-[#5A6960]">
                    Tidak ada menu yang cocok dengan filter saat ini.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Add/Edit Menu Modal */}
      {menuModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#1A241E]/45 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl border border-[#E2E6DF] bg-white p-6 space-y-5">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-xl font-semibold text-[#1A241E]">
                {editingItem ? 'Edit Menu' : 'Tambah Menu Baru'}
              </h3>
              <button
                type="button"
                onClick={() => setMenuModalOpen(false)}
                className="p-2 rounded-lg text-[#5A6960] hover:bg-[#F2F4F0] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveMenu} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-[#1A241E] mb-1">Nama Menu</label>
                <input
                  type="text"
                  required
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  className="w-full min-h-[42px] rounded-lg border border-[#E2E6DF] bg-[#FAF9F6] px-3 py-2 text-sm"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-sm font-medium text-[#1A241E] mb-1">Kategori</label>
                  <select
                    value={formCategoryId}
                    onChange={(e) => setFormCategoryId(Number(e.target.value))}
                    className="w-full min-h-[42px] rounded-lg border border-[#E2E6DF] bg-[#FAF9F6] px-3 py-2 text-sm"
                  >
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-medium text-[#1A241E] mb-1">Harga (Rp)</label>
                  <input
                    type="number"
                    required
                    min={0}
                    step={500}
                    value={formPrice}
                    onChange={(e) => setFormPrice(e.target.value)}
                    className="w-full min-h-[42px] rounded-lg border border-[#E2E6DF] bg-[#FAF9F6] px-3 py-2 text-sm font-mono"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-[#1A241E] mb-1">
                    Stok (Opsional)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={formStock}
                    onChange={(e) => setFormStock(e.target.value)}
                    placeholder="Tak terbatas"
                    className="w-full min-h-[42px] rounded-lg border border-[#E2E6DF] bg-[#FAF9F6] px-3 py-2 text-sm font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-[#1A241E] mb-1">Deskripsi</label>
                <textarea
                  rows={2}
                  value={formDesc}
                  onChange={(e) => setFormDesc(e.target.value)}
                  className="w-full rounded-lg border border-[#E2E6DF] bg-[#FAF9F6] px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-[#1A241E] mb-1">
                  Pilihan Kuah / Varian (pisahkan dengan koma)
                </label>
                <input
                  type="text"
                  value={formOptionsText}
                  onChange={(e) => setFormOptionsText(e.target.value)}
                  placeholder="Contoh: Kaldu Ayam, Tom Yum, Pedas"
                  className="w-full min-h-[42px] rounded-lg border border-[#E2E6DF] bg-[#FAF9F6] px-3 py-2 text-sm"
                />
              </div>

              <div className="space-y-2">
                <label className="block text-sm font-medium text-[#1A241E]">Foto Menu</label>
                <div className="flex items-center gap-3">
                  <label className="inline-flex items-center gap-2 min-h-[40px] px-4 py-2 rounded-lg border border-[#E2E6DF] bg-[#FAF9F6] text-xs font-semibold text-[#1A241E] hover:bg-[#F2F4F0] cursor-pointer">
                    <Upload className="h-4 w-4" />
                    <span>{uploadingImg ? 'Mengunggah...' : 'Upload Foto'}</span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) handleImageUpload(file);
                      }}
                    />
                  </label>
                  <input
                    type="text"
                    value={formImage}
                    onChange={(e) => setFormImage(e.target.value)}
                    placeholder="atau tempel path / URL foto..."
                    className="flex-1 min-h-[40px] rounded-lg border border-[#E2E6DF] bg-[#FAF9F6] px-3 py-1.5 text-xs"
                  />
                </div>
              </div>

              <div className="flex items-center gap-6 pt-1">
                <label className="inline-flex items-center gap-2 text-sm text-[#1A241E] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formFavorite}
                    onChange={(e) => setFormFavorite(e.target.checked)}
                    className="h-4 w-4 accent-[#14452F]"
                  />
                  <span>Tampilkan di Menu Favorit</span>
                </label>

                <label className="inline-flex items-center gap-2 text-sm text-[#1A241E] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formAvailable}
                    onChange={(e) => setFormAvailable(e.target.checked)}
                    className="h-4 w-4 accent-[#14452F]"
                  />
                  <span>Tersedia</span>
                </label>
              </div>

              <div className="flex justify-end gap-3 pt-3 border-t border-[#E2E6DF]">
                <button
                  type="button"
                  onClick={() => setMenuModalOpen(false)}
                  className="min-h-[42px] px-4 py-2 rounded-lg border border-[#E2E6DF] text-sm font-medium text-[#5A6960] cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={savingMenu}
                  className="min-h-[42px] px-5 py-2 rounded-lg bg-[#14452F] text-white text-sm font-semibold hover:bg-[#0E3423] cursor-pointer"
                >
                  {savingMenu ? 'Menyimpan...' : 'Simpan Menu'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Bulk Import Modal */}
      {bulkOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#1A241E]/45 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl border border-[#E2E6DF] bg-white p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-xl font-semibold text-[#1A241E]">
                Impor Massal Data Menu (Hingga 95 Item)
              </h3>
              <button
                type="button"
                onClick={() => setBulkOpen(false)}
                className="p-2 rounded-lg text-[#5A6960] hover:bg-[#F2F4F0] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <p className="text-xs sm:text-sm text-[#5A6960] leading-relaxed">
              Tempel daftar menu dalam format CSV (dipisah titik koma <code className="font-mono">;</code> atau koma) atau JSON array. Menu yang sudah ada tidak akan ditimpa atau digandakan.
            </p>
            <div className="rounded-lg bg-[#FAF9F6] border border-[#E2E6DF] p-3 text-xs font-mono text-[#5A6960]">
              Format CSV per baris:<br />
              Nama Menu; Kategori; Harga; Deskripsi; Opsi1|Opsi2; ya/tidak<br />
              Contoh: Es Kopi Nirwana; Minuman &amp; Kopi; 22000; Espresso dengan gula aren; Dingin|Panas; ya
            </div>

            <form onSubmit={handleBulkImport} className="space-y-4">
              <textarea
                rows={8}
                required
                value={bulkText}
                onChange={(e) => setBulkText(e.target.value)}
                placeholder="Tempel daftar menu CSV atau JSON di sini..."
                className="w-full rounded-lg border border-[#E2E6DF] bg-[#FAF9F6] p-3 text-xs font-mono text-[#1A241E] focus:border-[#14452F] focus:bg-white focus:outline-none"
              />
              <div className="flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setBulkOpen(false)}
                  className="min-h-[42px] px-4 py-2 rounded-lg border border-[#E2E6DF] text-sm font-medium text-[#5A6960] cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={importing}
                  className="min-h-[42px] px-5 py-2 rounded-lg bg-[#14452F] text-white text-sm font-semibold hover:bg-[#0E3423] cursor-pointer"
                >
                  {importing ? 'Mengimpor...' : 'Mulai Impor Menu'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
