import { useMemo, useState } from 'react';
import {
  ClipboardList,
  Edit3,
  Plus,
  QrCode,
  Trash2,
  Users,
} from 'lucide-react';
import type { OrderRecord, TableRecord } from '../../types';
import { formatRupiah } from '../../utils/format';

interface AdminTableManagerProps {
  authToken: string;
  tables: TableRecord[];
  orders: OrderRecord[];
  onRefresh: () => Promise<void>;
  onOpenTableOrders: (tableCode: string) => void;
  onOpenQrPage: () => void;
}

const ACTIVE_STATUSES = ['pending', 'confirmed', 'preparing', 'ready'];

export function AdminTableManager({
  authToken,
  tables,
  orders,
  onRefresh,
  onOpenTableOrders,
  onOpenQrPage,
}: AdminTableManagerProps) {
  const [newCode, setNewCode] = useState('');
  const [newName, setNewName] = useState('');
  const [newArea, setNewArea] = useState('Tepi Sungai');
  const [newCapacity, setNewCapacity] = useState('4');
  const [editingTable, setEditingTable] = useState<TableRecord | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const occupancyMap = useMemo(() => {
    const map = new Map<string, { count: number; total: number }>();
    for (const ord of orders) {
      if (ord.order_method === 'dine_in' && ord.table_code && ACTIVE_STATUSES.includes(ord.status)) {
        const key = ord.table_code.toUpperCase();
        const prev = map.get(key) || { count: 0, total: 0 };
        prev.count += 1;
        prev.total += ord.total;
        map.set(key, prev);
      }
    }
    return map;
  }, [orders]);

  const sortedTables = useMemo(
    () => [...tables].sort((a, b) => a.code.localeCompare(b.code, undefined, { numeric: true })),
    [tables]
  );

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(null);
    setSaving(true);
    try {
      const payload = editingTable
        ? {
            code: editingTable.code,
            name: editingTable.name,
            area: editingTable.area,
            capacity: editingTable.capacity,
            active: editingTable.active,
          }
        : {
            code: newCode,
            name: newName,
            area: newArea,
            capacity: Number(newCapacity) || 4,
            active: true,
          };

      const res = await fetch(
        editingTable ? `/api/admin/tables/${editingTable.id}` : '/api/admin/tables',
        {
          method: editingTable ? 'PUT' : 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${authToken}`,
          },
          body: JSON.stringify(payload),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        setNotice({ type: 'err', text: data.error || 'Gagal menyimpan data meja.' });
        return;
      }

      setEditingTable(null);
      setNewCode('');
      setNewName('');
      await onRefresh();
      setNotice({ type: 'ok', text: `Meja ${data.code} (${data.name}) berhasil disimpan.` });
    } catch {
      setNotice({ type: 'err', text: 'Kesalahan jaringan saat menyimpan meja.' });
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (table: TableRecord) => {
    const res = await fetch(`/api/admin/tables/${table.id}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify({
        code: table.code,
        name: table.name,
        area: table.area,
        capacity: table.capacity,
        active: !table.active,
      }),
    });
    if (res.ok) {
      await onRefresh();
    }
  };

  const handleDelete = async (id: number) => {
    const res = await fetch(`/api/admin/tables/${id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${authToken}` },
    });
    if (res.ok) {
      setConfirmDeleteId(null);
      await onRefresh();
      setNotice({ type: 'ok', text: 'Meja berhasil dihapus.' });
    }
  };

  const activeCount = sortedTables.filter((t) => t.active).length;
  const occupiedCount = sortedTables.filter((t) => occupancyMap.has(t.code.toUpperCase())).length;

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

      {/* Header + Quick Form */}
      <section className="rounded-2xl border border-[#E2E6DF] bg-white p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-[#8C6D2E]">Manajemen Area Meja</p>
            <h2 className="font-display text-2xl font-semibold text-[#1A241E] mt-0.5">
              Meja 01 – {String(Math.max(16, sortedTables.length)).padStart(2, '0')} &amp; Status Okupansi
            </h2>
            <p className="text-xs sm:text-sm text-[#5A6960] mt-1 font-mono tabular-nums">
              {sortedTables.length} meja terdaftar · {activeCount} aktif · {occupiedCount} sedang memiliki pesanan aktif
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenQrPage}
            className="inline-flex items-center gap-2 self-start sm:self-auto min-h-[42px] px-4 py-2 rounded-xl border border-[#E2E6DF] bg-[#FAF9F6] text-xs sm:text-sm font-semibold text-[#14452F] hover:bg-[#F2F4F0] cursor-pointer"
          >
            <QrCode className="h-4 w-4" />
            <span>Buka QR Code Generator</span>
          </button>
        </div>

        <form onSubmit={handleSave} className="grid grid-cols-1 sm:grid-cols-12 gap-3 pt-4 border-t border-[#E2E6DF]">
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-[#5A6960] mb-1">Kode QR</label>
            <input
              type="text"
              required
              value={editingTable ? editingTable.code : newCode}
              onChange={(e) =>
                editingTable
                  ? setEditingTable({ ...editingTable, code: e.target.value.toUpperCase() })
                  : setNewCode(e.target.value.toUpperCase())
              }
              placeholder="T17"
              className="w-full min-h-[42px] rounded-xl border border-[#E2E6DF] bg-[#FAF9F6] px-3 py-2 text-sm font-mono uppercase"
            />
          </div>
          <div className="sm:col-span-4">
            <label className="block text-xs font-semibold text-[#5A6960] mb-1">Nama Meja</label>
            <input
              type="text"
              required
              value={editingTable ? editingTable.name : newName}
              onChange={(e) =>
                editingTable
                  ? setEditingTable({ ...editingTable, name: e.target.value })
                  : setNewName(e.target.value)
              }
              placeholder="Contoh: Meja 17 (Gazebo Atas)"
              className="w-full min-h-[42px] rounded-xl border border-[#E2E6DF] bg-[#FAF9F6] px-3 py-2 text-sm"
            />
          </div>
          <div className="sm:col-span-3">
            <label className="block text-xs font-semibold text-[#5A6960] mb-1">Zona / Area</label>
            <input
              type="text"
              value={editingTable ? editingTable.area : newArea}
              onChange={(e) =>
                editingTable
                  ? setEditingTable({ ...editingTable, area: e.target.value })
                  : setNewArea(e.target.value)
              }
              placeholder="Tepi Sungai"
              className="w-full min-h-[42px] rounded-xl border border-[#E2E6DF] bg-[#FAF9F6] px-3 py-2 text-sm"
            />
          </div>
          <div className="sm:col-span-1">
            <label className="block text-xs font-semibold text-[#5A6960] mb-1">Kursi</label>
            <input
              type="number"
              min={1}
              max={30}
              value={editingTable ? editingTable.capacity : newCapacity}
              onChange={(e) =>
                editingTable
                  ? setEditingTable({ ...editingTable, capacity: Number(e.target.value) })
                  : setNewCapacity(e.target.value)
              }
              className="w-full min-h-[42px] rounded-xl border border-[#E2E6DF] bg-[#FAF9F6] px-2.5 py-2 text-sm font-mono"
            />
          </div>
          <div className="sm:col-span-2 flex items-end gap-2">
            <button
              type="submit"
              disabled={saving}
              className="flex-1 inline-flex items-center justify-center gap-1.5 min-h-[42px] px-3 py-2 rounded-xl bg-[#14452F] text-white text-xs sm:text-sm font-semibold hover:bg-[#0E3423] cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              <span>{editingTable ? 'Simpan' : 'Tambah'}</span>
            </button>
            {editingTable && (
              <button
                type="button"
                onClick={() => setEditingTable(null)}
                className="min-h-[42px] px-2.5 py-2 rounded-xl border border-[#E2E6DF] text-xs font-semibold text-[#5A6960] cursor-pointer"
              >
                Batal
              </button>
            )}
          </div>
        </form>
      </section>

      {/* Meja 01-16 Cards Grid */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {sortedTables.map((table) => {
          const occ = occupancyMap.get(table.code.toUpperCase());
          const isOccupied = Boolean(occ && occ.count > 0);
          return (
            <div
              key={table.id}
              className={`flex flex-col justify-between rounded-2xl border bg-white p-5 space-y-4 ${
                isOccupied
                  ? 'border-[#14452F]/45'
                  : table.active
                  ? 'border-[#E2E6DF]'
                  : 'border-[#E2E6DF] opacity-75'
              }`}
            >
              <div className="space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="font-mono text-xs font-semibold text-[#14452F] tabular-nums">
                      {table.code}
                    </span>
                    <h3 className="font-display text-lg font-semibold text-[#1A241E]">
                      {table.name}
                    </h3>
                  </div>

                  <span
                    className={`px-2 py-0.5 rounded-md border text-[11px] font-semibold ${
                      !table.active
                        ? 'border-[#E2E6DF] bg-[#FAF9F6] text-[#5A6960]'
                        : isOccupied
                        ? 'border-amber-200 bg-amber-50 text-amber-800'
                        : 'border-[#14452F]/25 bg-[#F2F4F0] text-[#14452F]'
                    }`}
                  >
                    {!table.active ? 'Nonaktif' : isOccupied ? 'Terisi' : 'Tersedia'}
                  </span>
                </div>

                <div className="flex items-center gap-3 text-xs text-[#5A6960]">
                  <span>{table.area || 'Area Utama'}</span>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                    <Users className="h-3.5 w-3.5" />
                    {table.capacity} kursi
                  </span>
                </div>

                {occ ? (
                  <div className="rounded-lg border border-[#E2E6DF] bg-[#FAF9F6] px-3 py-2 text-xs">
                    <p className="font-mono font-semibold text-[#14452F] tabular-nums">
                      {occ.count} pesanan aktif · {formatRupiah(occ.total)}
                    </p>
                  </div>
                ) : (
                  <p className="text-xs text-[#5A6960] py-1">Belum ada pesanan aktif.</p>
                )}
              </div>

              <div className="pt-3 border-t border-[#E2E6DF] space-y-2.5">
                <div className="flex items-center justify-between text-xs">
                  <button
                    type="button"
                    onClick={() => handleToggleActive(table)}
                    className="font-semibold text-[#14452F] hover:underline cursor-pointer"
                  >
                    {table.active ? 'Nonaktifkan Meja' : 'Aktifkan Meja'}
                  </button>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setEditingTable(table)}
                      aria-label={`Edit ${table.name}`}
                      className="p-1.5 text-[#5A6960] hover:text-[#14452F] cursor-pointer"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                    </button>
                    {confirmDeleteId === table.id ? (
                      <button
                        type="button"
                        onClick={() => handleDelete(table.id)}
                        className="px-2 py-0.5 rounded bg-red-600 text-white text-[11px] font-semibold cursor-pointer"
                      >
                        Yakin?
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(table.id)}
                        aria-label={`Hapus ${table.name}`}
                        className="p-1.5 text-[#5A6960] hover:text-red-700 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => onOpenTableOrders(table.code)}
                  className="w-full inline-flex items-center justify-center gap-1.5 min-h-[36px] px-3 py-1.5 rounded-lg border border-[#E2E6DF] bg-[#FAF9F6] text-xs font-semibold text-[#1A241E] hover:bg-[#F2F4F0] cursor-pointer"
                >
                  <ClipboardList className="h-3.5 w-3.5 text-[#14452F]" />
                  <span>Lihat Pesanan Meja</span>
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
