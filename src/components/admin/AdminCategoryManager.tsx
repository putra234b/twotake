import { useState } from 'react';
import { Edit3, FolderKanban, Plus, Trash2 } from 'lucide-react';
import type { Category, MenuItem } from '../../types';

interface AdminCategoryManagerProps {
  authToken: string;
  categories: Category[];
  menuItems: MenuItem[];
  onRefresh: () => Promise<void>;
}

export function AdminCategoryManager({
  authToken,
  categories,
  menuItems,
  onRefresh,
}: AdminCategoryManagerProps) {
  const [nameInput, setNameInput] = useState('');
  const [sortInput, setSortInput] = useState<string>(String(categories.length + 1));
  const [editingCat, setEditingCat] = useState<Category | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(null);
    const trimmedName = (editingCat ? editingCat.name : nameInput).trim();
    if (trimmedName.length < 2) {
      setNotice({ type: 'err', text: 'Nama kategori minimal 2 karakter.' });
      return;
    }

    const sortOrder = editingCat
      ? editingCat.sort_order
      : Math.max(0, Math.floor(Number(sortInput) || categories.length + 1));

    setSaving(true);
    try {
      const res = await fetch(
        editingCat ? `/api/admin/categories/${editingCat.id}` : '/api/admin/categories',
        {
          method: editingCat ? 'PUT' : 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${authToken}`,
          },
          body: JSON.stringify({ name: trimmedName, sort_order: sortOrder }),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        setNotice({ type: 'err', text: data.error || 'Gagal menyimpan kategori.' });
        return;
      }
      setEditingCat(null);
      setNameInput('');
      setSortInput(String(categories.length + 2));
      await onRefresh();
      setNotice({ type: 'ok', text: `Kategori "${data.name}" berhasil disimpan.` });
    } catch {
      setNotice({ type: 'err', text: 'Kesalahan jaringan saat menyimpan kategori.' });
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: number) => {
    setNotice(null);
    try {
      const res = await fetch(`/api/admin/categories/${id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${authToken}` },
      });
      const data = await res.json();
      if (!res.ok) {
        setNotice({ type: 'err', text: data.error || 'Gagal menghapus kategori.' });
        setConfirmDeleteId(null);
        return;
      }
      setConfirmDeleteId(null);
      await onRefresh();
      setNotice({ type: 'ok', text: 'Kategori berhasil dihapus.' });
    } catch {
      setNotice({ type: 'err', text: 'Kesalahan jaringan saat menghapus kategori.' });
    }
  };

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

      {/* Header & Add/Edit Form */}
      <section className="rounded-2xl border border-[#E2E6DF] bg-white p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-[#8C6D2E]">Struktur Katalog</p>
            <h2 className="font-display text-2xl font-semibold text-[#1A241E] mt-0.5">
              Pengelolaan Kategori Menu ({categories.length})
            </h2>
            <p className="text-xs sm:text-sm text-[#5A6960] mt-1">
              Atur nama dan urutan tampil kategori yang muncul pada halaman menu pelanggan.
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="grid grid-cols-1 sm:grid-cols-12 gap-3 pt-4 border-t border-[#E2E6DF]">
          <div className="sm:col-span-6">
            <label className="block text-xs font-semibold text-[#5A6960] mb-1">
              {editingCat ? `Ubah Nama Kategori (${editingCat.slug})` : 'Nama Kategori Baru'}
            </label>
            <input
              type="text"
              required
              value={editingCat ? editingCat.name : nameInput}
              onChange={(e) =>
                editingCat
                  ? setEditingCat({ ...editingCat, name: e.target.value })
                  : setNameInput(e.target.value)
              }
              placeholder="Contoh: Signature Coffee"
              className="w-full min-h-[42px] rounded-xl border border-[#E2E6DF] bg-[#FAF9F6] px-3.5 py-2 text-sm text-[#1A241E] focus:border-[#14452F] focus:bg-white focus:outline-none"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-[#5A6960] mb-1">Urutan</label>
            <input
              type="number"
              min={1}
              value={editingCat ? editingCat.sort_order : sortInput}
              onChange={(e) =>
                editingCat
                  ? setEditingCat({ ...editingCat, sort_order: Number(e.target.value) })
                  : setSortInput(e.target.value)
              }
              className="w-full min-h-[42px] rounded-xl border border-[#E2E6DF] bg-[#FAF9F6] px-3.5 py-2 text-sm font-mono text-[#1A241E] focus:border-[#14452F] focus:bg-white focus:outline-none"
            />
          </div>

          <div className="sm:col-span-4 flex items-end gap-2">
            <button
              type="submit"
              disabled={saving}
              className="flex-1 inline-flex items-center justify-center gap-2 min-h-[42px] px-4 py-2 rounded-xl bg-[#14452F] text-white text-sm font-semibold hover:bg-[#0E3423] cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              <span>{saving ? 'Menyimpan...' : editingCat ? 'Simpan Perubahan' : 'Tambah Kategori'}</span>
            </button>
            {editingCat && (
              <button
                type="button"
                onClick={() => setEditingCat(null)}
                className="min-h-[42px] px-3.5 py-2 rounded-xl border border-[#E2E6DF] text-xs font-semibold text-[#5A6960] hover:bg-[#FAF9F6] cursor-pointer"
              >
                Batal
              </button>
            )}
          </div>
        </form>
      </section>

      {/* Categories Table */}
      <section className="rounded-2xl border border-[#E2E6DF] bg-white overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-[#E2E6DF] bg-[#FAF9F6] text-xs font-semibold text-[#5A6960]">
              <tr>
                <th className="px-5 py-3.5">Urutan</th>
                <th className="px-4 py-3.5">Nama Kategori</th>
                <th className="px-4 py-3.5">Slug URL</th>
                <th className="px-4 py-3.5 text-right">Jumlah Menu</th>
                <th className="px-5 py-3.5 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E6DF]">
              {categories.map((cat) => {
                const count = menuItems.filter((m) => m.category_id === cat.id).length;
                return (
                  <tr key={cat.id} className="hover:bg-[#FAF9F6]/70">
                    <td className="px-5 py-3.5 font-mono text-xs font-semibold text-[#8C6D2E] tabular-nums">
                      #{String(cat.sort_order).padStart(2, '0')}
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="flex items-center gap-2.5">
                        <FolderKanban className="h-4 w-4 text-[#14452F]" />
                        <span className="font-semibold text-[#1A241E]">{cat.name}</span>
                      </div>
                    </td>
                    <td className="px-4 py-3.5 font-mono text-xs text-[#5A6960]">{cat.slug}</td>
                    <td className="px-4 py-3.5 text-right font-mono font-semibold text-[#14452F] tabular-nums">
                      {count} item
                    </td>
                    <td className="px-5 py-3.5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setEditingCat(cat)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#E2E6DF] bg-white text-xs font-medium text-[#1A241E] hover:bg-[#F2F4F0] cursor-pointer"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                          <span>Edit</span>
                        </button>
                        {confirmDeleteId === cat.id ? (
                          <button
                            type="button"
                            onClick={() => handleDelete(cat.id)}
                            className="px-2.5 py-1.5 rounded-lg bg-red-600 text-xs font-semibold text-white cursor-pointer"
                          >
                            Yakin?
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(cat.id)}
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
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
