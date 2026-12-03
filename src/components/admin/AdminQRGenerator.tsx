import { useEffect, useState } from 'react';
import JSZip from 'jszip';
import QRCode from 'qrcode';
import {
  AlertTriangle,
  Archive,
  Check,
  Download,
  Edit3,
  Globe,
  Plus,
  Printer,
  QrCode as QrIcon,
  Trash2,
} from 'lucide-react';
import type { DeploymentMode, RestaurantSettings, TableRecord } from '../../types';
import { isValidProductionUrl } from '../../utils/format';

interface AdminQRGeneratorProps {
  authToken: string;
  settings: RestaurantSettings;
  onSettingsUpdated: (next: RestaurantSettings) => void;
}

type QrSize = 256 | 512 | 1024;

export function AdminQRGenerator({
  authToken,
  settings,
  onSettingsUpdated,
}: AdminQRGeneratorProps) {
  const [tables, setTables] = useState<TableRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [qrSize, setQrSize] = useState<QrSize>(512);
  const [qrPreviews, setQrPreviews] = useState<Record<string, string>>({});

  // Unified Deployment Mode + Production Base URL configuration
  const [deploymentMode, setDeploymentMode] = useState<DeploymentMode>(
    settings.deployment_mode || 'preview'
  );
  const [prodUrlInput, setProdUrlInput] = useState(settings.production_url || '');
  const [savingProdUrl, setSavingProdUrl] = useState(false);

  // Add / Edit Table state
  const [newCode, setNewCode] = useState('');
  const [newName, setNewName] = useState('');
  const [editingTable, setEditingTable] = useState<TableRecord | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [downloadingAll, setDownloadingAll] = useState(false);

  const hasValidProdUrl = isValidProductionUrl(settings.production_url);
  const isProductionActive = settings.deployment_mode === 'production';

  const activeBaseUrl = isProductionActive
    ? hasValidProdUrl
      ? settings.production_url.replace(/\/+$/, '')
      : ''
    : window.location.origin;

  const canGenerate = Boolean(activeBaseUrl);

  const loadTables = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/admin/tables', {
        headers: { Authorization: `Bearer ${authToken}` },
      });
      if (res.ok) {
        const rows = (await res.json()) as TableRecord[];
        setTables(rows);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadTables();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authToken]);

  useEffect(() => {
    setProdUrlInput(settings.production_url || '');
    setDeploymentMode(settings.deployment_mode || 'preview');
  }, [settings.production_url, settings.deployment_mode]);

  useEffect(() => {
    if (!activeBaseUrl || tables.length === 0) {
      setQrPreviews({});
      return;
    }

    let cancelled = false;
    (async () => {
      const map: Record<string, string> = {};
      for (const table of tables) {
        const targetUrl = `${activeBaseUrl}/?table=${encodeURIComponent(table.code)}`;
        map[table.code] = await QRCode.toDataURL(targetUrl, {
          width: qrSize,
          margin: 2,
          color: { dark: '#14452F', light: '#FFFFFF' },
          errorCorrectionLevel: 'H',
        });
      }
      if (!cancelled) {
        setQrPreviews(map);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [tables, activeBaseUrl, qrSize]);

  const handleSaveDeploymentConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(null);

    if (deploymentMode === 'production' && !isValidProductionUrl(prodUrlInput)) {
      setNotice({
        type: 'err',
        text: 'Untuk mengaktifkan mode Production, masukkan domain permanen yang valid (bukan localhost / URL preview sementara).',
      });
      return;
    }

    setSavingProdUrl(true);
    try {
      const res = await fetch('/api/admin/settings', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          deployment_mode: deploymentMode,
          production_url: prodUrlInput.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setNotice({ type: 'err', text: data.error || 'Gagal menyimpan konfigurasi QR Meja.' });
        return;
      }
      onSettingsUpdated(data);
      setNotice({
        type: 'ok',
        text:
          deploymentMode === 'production'
            ? 'Mode Production & Base URL permanen aktif untuk seluruh QR Meja.'
            : 'Mode Preview Testing disimpan. Gunakan mode Production sebelum mencetak QR meja fisik.',
      });
    } catch {
      setNotice({ type: 'err', text: 'Kesalahan jaringan saat menyimpan konfigurasi URL.' });
    } finally {
      setSavingProdUrl(false);
    }
  };

  const handleSaveTable = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(null);
    const code = editingTable ? editingTable.code : newCode;
    const name = editingTable ? editingTable.name : newName;
    const active = editingTable ? editingTable.active : true;

    try {
      const res = await fetch(
        editingTable ? `/api/admin/tables/${editingTable.id}` : '/api/admin/tables',
        {
          method: editingTable ? 'PUT' : 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${authToken}`,
          },
          body: JSON.stringify({ code, name, active }),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        setNotice({ type: 'err', text: data.error || 'Gagal menyimpan meja.' });
        return;
      }
      setNewCode('');
      setNewName('');
      setEditingTable(null);
      await loadTables();
      setNotice({ type: 'ok', text: `Meja ${data.code} berhasil disimpan.` });
    } catch {
      setNotice({ type: 'err', text: 'Gagal menyimpan data meja.' });
    }
  };

  const handleToggleActive = async (table: TableRecord) => {
    const res = await fetch(`/api/admin/tables/${table.id}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify({ code: table.code, name: table.name, active: !table.active }),
    });
    if (res.ok) {
      await loadTables();
    }
  };

  const handleDeleteTable = async (id: number) => {
    const res = await fetch(`/api/admin/tables/${id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${authToken}` },
    });
    if (res.ok) {
      setConfirmDeleteId(null);
      await loadTables();
      setNotice({ type: 'ok', text: 'Meja berhasil dihapus.' });
    }
  };

  const renderTableCardBlob = async (table: TableRecord): Promise<Blob> => {
    const targetUrl = `${activeBaseUrl}/?table=${encodeURIComponent(table.code)}`;
    const qrDataUrl = await QRCode.toDataURL(targetUrl, {
      width: qrSize,
      margin: 2,
      color: { dark: '#14452F', light: '#FFFFFF' },
      errorCorrectionLevel: 'H',
    });

    const cardWidth = Math.max(600, qrSize + 180);
    const cardHeight = Math.round(cardWidth * 1.32);
    const canvas = document.createElement('canvas');
    canvas.width = cardWidth;
    canvas.height = cardHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas unavailable');

    ctx.fillStyle = '#FAF9F6';
    ctx.fillRect(0, 0, cardWidth, cardHeight);

    ctx.strokeStyle = '#14452F';
    ctx.lineWidth = Math.max(4, Math.round(cardWidth * 0.008));
    ctx.strokeRect(24, 24, cardWidth - 48, cardHeight - 48);

    ctx.fillStyle = '#14452F';
    ctx.textAlign = 'center';
    ctx.font = `600 ${Math.round(cardWidth * 0.052)}px Georgia, serif`;
    ctx.fillText(settings.restaurant_name, cardWidth / 2, Math.round(cardHeight * 0.11));

    ctx.fillStyle = '#8C6D2E';
    ctx.font = `500 ${Math.round(cardWidth * 0.028)}px sans-serif`;
    ctx.fillText('SCAN QR UNTUK MEMESAN DARI MEJA', cardWidth / 2, Math.round(cardHeight * 0.155));

    const qrDrawSize = Math.round(cardWidth * 0.64);
    const qrX = (cardWidth - qrDrawSize) / 2;
    const qrY = Math.round(cardHeight * 0.21);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(qrX - 16, qrY - 16, qrDrawSize + 32, qrDrawSize + 32);
    ctx.strokeStyle = '#E2E6DF';
    ctx.lineWidth = 2;
    ctx.strokeRect(qrX - 16, qrY - 16, qrDrawSize + 32, qrDrawSize + 32);

    await new Promise<void>((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        ctx.drawImage(img, qrX, qrY, qrDrawSize, qrDrawSize);
        resolve();
      };
      img.onerror = reject;
      img.src = qrDataUrl;
    });

    ctx.fillStyle = '#1A241E';
    ctx.font = `700 ${Math.round(cardWidth * 0.075)}px Georgia, serif`;
    ctx.fillText(table.name, cardWidth / 2, qrY + qrDrawSize + Math.round(cardHeight * 0.11));

    ctx.fillStyle = '#14452F';
    ctx.font = `600 ${Math.round(cardWidth * 0.04)}px monospace`;
    ctx.fillText(`KODE MEJA: ${table.code}`, cardWidth / 2, qrY + qrDrawSize + Math.round(cardHeight * 0.165));

    ctx.fillStyle = '#5A6960';
    ctx.font = `400 ${Math.round(cardWidth * 0.024)}px monospace`;
    ctx.fillText(targetUrl, cardWidth / 2, cardHeight - 48);

    return new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((blob) => {
        if (blob) resolve(blob);
        else reject(new Error('Gagal membuat PNG'));
      }, 'image/png');
    });
  };

  const triggerDownload = (blob: Blob, filename: string) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handleDownloadSingle = async (table: TableRecord) => {
    if (!canGenerate) return;
    const blob = await renderTableCardBlob(table);
    triggerDownload(blob, `QR-${table.code}-${qrSize}px.png`);
  };

  const handleDownloadAllZip = async () => {
    if (!canGenerate || tables.length === 0) return;
    setDownloadingAll(true);
    try {
      const zip = new JSZip();
      for (const table of tables) {
        const blob = await renderTableCardBlob(table);
        zip.file(`QR-${table.code}-${table.name.replace(/[^a-zA-Z0-9_-]/g, '_')}.png`, blob);
      }
      const zipBlob = await zip.generateAsync({ type: 'blob' });
      triggerDownload(zipBlob, `QR-Meja-Nirwana-River-${qrSize}px.zip`);
    } finally {
      setDownloadingAll(false);
    }
  };

  return (
    <div className="space-y-6">
      {notice && (
        <div
          className={`no-print rounded-xl border px-4 py-3 text-sm ${
            notice.type === 'ok'
              ? 'border-[#14452F]/25 bg-[#F2F4F0] text-[#14452F]'
              : 'border-red-200 bg-red-50 text-red-800'
          }`}
        >
          {notice.text}
        </div>
      )}

      {/* Unified Production Base URL & Deployment Mode Control */}
      <section className="no-print rounded-2xl border border-[#E2E6DF] bg-white p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div className="space-y-1">
            <p className="text-xs font-medium text-[#8C6D2E]">Satu Konfigurasi Terpusat (?table=T01–T16)</p>
            <h2 className="font-display text-2xl font-semibold text-[#1A241E]">
              Base URL Produksi &amp; Mode Deployment QR Meja
            </h2>
            <p className="text-xs sm:text-sm text-[#5A6960]">
              Semua QR meja otomatis mengikuti Base URL aktif di bawah ini. Saat belum deployment permanen, gunakan Mode Preview untuk uji scan tanpa mengunci ke URL sementara.
            </p>
          </div>
          {isProductionActive && hasValidProdUrl ? (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg border border-[#14452F]/25 bg-[#F2F4F0] text-xs font-semibold text-[#14452F] shrink-0">
              <Check className="h-3.5 w-3.5" />
              <span>Mode Production Aktif</span>
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg border border-amber-200 bg-amber-50 text-xs font-semibold text-amber-800 shrink-0">
              <AlertTriangle className="h-3.5 w-3.5" />
              <span>Mode Preview (Khusus Tes)</span>
            </span>
          )}
        </div>

        <form onSubmit={handleSaveDeploymentConfig} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-12">
            <div className="md:col-span-4">
              <label className="block text-xs font-semibold text-[#1A241E] mb-1.5">
                Status Deployment QR
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setDeploymentMode('preview')}
                  className={`min-h-[42px] px-3 py-2 rounded-xl border text-xs font-semibold transition-colors cursor-pointer ${
                    deploymentMode === 'preview'
                      ? 'border-[#14452F] bg-[#14452F] text-white'
                      : 'border-[#E2E6DF] bg-[#FAF9F6] text-[#1A241E]'
                  }`}
                >
                  Preview (Tes)
                </button>
                <button
                  type="button"
                  onClick={() => setDeploymentMode('production')}
                  className={`min-h-[42px] px-3 py-2 rounded-xl border text-xs font-semibold transition-colors cursor-pointer ${
                    deploymentMode === 'production'
                      ? 'border-[#14452F] bg-[#14452F] text-white'
                      : 'border-[#E2E6DF] bg-[#FAF9F6] text-[#1A241E]'
                  }`}
                >
                  Production
                </button>
              </div>
            </div>

            <div className="md:col-span-5">
              <label htmlFor="qr-prod-url" className="block text-xs font-semibold text-[#1A241E] mb-1.5">
                Production Base URL (Domain Website Final)
              </label>
              <input
                id="qr-prod-url"
                type="url"
                value={prodUrlInput}
                onChange={(e) => setProdUrlInput(e.target.value)}
                placeholder="https://nirwanariver.com"
                className="w-full min-h-[42px] rounded-xl border border-[#E2E6DF] bg-[#FAF9F6] px-3.5 py-2 text-sm font-mono text-[#1A241E] focus:border-[#14452F] focus:bg-white focus:outline-none"
              />
            </div>

            <div className="md:col-span-3 flex items-end">
              <button
                type="submit"
                disabled={savingProdUrl}
                className="w-full min-h-[42px] px-4 py-2 rounded-xl bg-[#14452F] text-white text-sm font-semibold hover:bg-[#0E3423] cursor-pointer whitespace-nowrap"
              >
                {savingProdUrl ? 'Menyimpan...' : 'Simpan Konfigurasi'}
              </button>
            </div>
          </div>
        </form>

        <div className="rounded-xl border border-[#E2E6DF] bg-[#FAF9F6] px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 text-[#1A241E]">
            <Globe className="h-4 w-4 text-[#14452F] shrink-0" />
            <span>
              Base URL QR aktif saat ini:{' '}
              <strong className="font-mono text-[#14452F] break-all">
                {activeBaseUrl || '(Belum diatur — pilih Preview atau isi Production URL)'}
              </strong>
            </span>
          </div>
          {!isProductionActive && (
            <span className="text-amber-800 font-medium shrink-0">
              Jangan cetak fisik menggunakan URL preview sementara
            </span>
          )}
        </div>
      </section>

      {/* Table CRUD + Toolbar */}
      <section className="no-print rounded-2xl border border-[#E2E6DF] bg-white p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <h3 className="font-display text-lg font-semibold text-[#1A241E]">
            {editingTable ? `Edit Meja ${editingTable.code}` : 'Tambah Cepat Meja QR'}
          </h3>

          <form onSubmit={handleSaveTable} className="flex flex-wrap items-center gap-2.5">
            <input
              type="text"
              required
              value={editingTable ? editingTable.code : newCode}
              onChange={(e) =>
                editingTable
                  ? setEditingTable({ ...editingTable, code: e.target.value.toUpperCase() })
                  : setNewCode(e.target.value.toUpperCase())
              }
              placeholder="Kode (T17)"
              className="w-28 min-h-[42px] rounded-xl border border-[#E2E6DF] bg-[#FAF9F6] px-3 py-2 text-sm font-mono uppercase"
            />
            <input
              type="text"
              required
              value={editingTable ? editingTable.name : newName}
              onChange={(e) =>
                editingTable
                  ? setEditingTable({ ...editingTable, name: e.target.value })
                  : setNewName(e.target.value)
              }
              placeholder="Nama Meja (contoh: Meja 17 - Gazebo)"
              className="flex-1 min-w-[200px] min-h-[42px] rounded-xl border border-[#E2E6DF] bg-[#FAF9F6] px-3 py-2 text-sm"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 min-h-[42px] px-4 py-2 rounded-xl bg-[#14452F] text-white text-sm font-semibold hover:bg-[#0E3423] cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              <span>{editingTable ? 'Simpan' : 'Tambah Meja'}</span>
            </button>
            {editingTable && (
              <button
                type="button"
                onClick={() => setEditingTable(null)}
                className="min-h-[42px] px-3 py-2 rounded-xl border border-[#E2E6DF] text-sm text-[#5A6960] cursor-pointer"
              >
                Batal
              </button>
            )}
          </form>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-[#E2E6DF]">
          <div className="flex items-center gap-2 text-sm">
            <label htmlFor="qr-size-select" className="text-[#5A6960] font-medium">
              Ukuran Resolusi QR:
            </label>
            <select
              id="qr-size-select"
              value={qrSize}
              onChange={(e) => setQrSize(Number(e.target.value) as QrSize)}
              className="min-h-[40px] rounded-xl border border-[#E2E6DF] bg-[#FAF9F6] px-3 py-1.5 text-sm font-mono"
            >
              <option value={256}>256 × 256 px (Kecil)</option>
              <option value={512}>512 × 512 px (Standar Meja)</option>
              <option value={1024}>1024 × 1024 px (Cetak HD)</option>
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              disabled={!canGenerate || downloadingAll || tables.length === 0}
              onClick={handleDownloadAllZip}
              className="inline-flex items-center gap-2 min-h-[42px] px-4 py-2 rounded-xl border border-[#E2E6DF] bg-white text-sm font-semibold text-[#1A241E] hover:bg-[#F2F4F0] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
            >
              <Archive className="h-4 w-4 text-[#14452F]" />
              <span>{downloadingAll ? 'Menyiapkan ZIP...' : 'Download Semua QR (.zip)'}</span>
            </button>

            <button
              type="button"
              disabled={!canGenerate || tables.length === 0}
              onClick={() => window.print()}
              className="inline-flex items-center gap-2 min-h-[42px] px-4 py-2 rounded-xl bg-[#14452F] text-white text-sm font-semibold hover:bg-[#0E3423] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
            >
              <Printer className="h-4 w-4" />
              <span>Cetak Semua Kartu Meja</span>
            </button>
          </div>
        </div>
      </section>

      {/* QR Grid Preview & Printable Table Tents */}
      {loading ? (
        <div className="rounded-xl border border-[#E2E6DF] bg-white p-10 text-center text-sm text-[#5A6960]">
          Memuat daftar meja...
        </div>
      ) : !canGenerate ? (
        <div className="rounded-xl border border-[#E2E6DF] bg-white p-12 text-center space-y-2">
          <QrIcon className="h-10 w-10 text-[#5A6960]/50 mx-auto" />
          <p className="font-display text-lg font-semibold text-[#1A241E]">
            Production Base URL Belum Valid
          </p>
          <p className="text-sm text-[#5A6960] max-w-lg mx-auto">
            Masukkan domain website permanen pada Mode Production atau pilih Mode Preview (Tes) di atas untuk menampilkan QR Meja 01–16.
          </p>
        </div>
      ) : (
        <div className="print-tent-grid grid grid-cols-1 gap-6 md:grid-cols-2 xl:grid-cols-3">
          {tables.map((table) => {
            const targetUrl = `${activeBaseUrl}/?table=${encodeURIComponent(table.code)}`;
            return (
              <div
                key={table.id}
                className="print-tent-card flex flex-col justify-between rounded-2xl border border-[#E2E6DF] bg-white p-5 space-y-4"
              >
                <div className="rounded-xl border border-[#14452F]/25 bg-[#FAF9F6] p-5 text-center space-y-3">
                  <div>
                    <p className="font-display text-base font-semibold text-[#14452F]">
                      {settings.restaurant_name}
                    </p>
                    <p className="text-[11px] font-medium text-[#8C6D2E] tracking-wide mt-0.5">
                      PINDAI QR UNTUK MEMESAN DARI MEJA
                    </p>
                  </div>

                  <div className="mx-auto inline-block rounded-xl border border-[#E2E6DF] bg-white p-3">
                    {qrPreviews[table.code] ? (
                      <img
                        src={qrPreviews[table.code]}
                        alt={`QR ${table.name}`}
                        className="h-44 w-44 object-contain"
                      />
                    ) : (
                      <div className="h-44 w-44 flex items-center justify-center text-xs text-[#5A6960]">
                        Menghasilkan QR...
                      </div>
                    )}
                  </div>

                  <div>
                    <h4 className="font-display text-xl font-bold text-[#1A241E]">{table.name}</h4>
                    <p className="font-mono text-xs font-semibold text-[#14452F] tabular-nums mt-0.5">
                      KODE: {table.code}
                    </p>
                    <p className="mt-1.5 font-mono text-[11px] text-[#5A6960] break-all">
                      {targetUrl}
                    </p>
                  </div>
                </div>

                <div className="no-print space-y-2.5">
                  <div className="flex items-center justify-between text-xs">
                    <button
                      type="button"
                      onClick={() => handleToggleActive(table)}
                      className={`font-semibold cursor-pointer ${
                        table.active ? 'text-[#14452F]' : 'text-[#5A6960]'
                      }`}
                    >
                      Status: {table.active ? 'Aktif' : 'Nonaktif'} (Klik untuk ubah)
                    </button>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setEditingTable(table)}
                        aria-label={`Edit ${table.name}`}
                        className="p-1.5 text-[#5A6960] hover:text-[#14452F] cursor-pointer"
                      >
                        <Edit3 className="h-4 w-4" />
                      </button>
                      {confirmDeleteId === table.id ? (
                        <button
                          type="button"
                          onClick={() => handleDeleteTable(table.id)}
                          className="px-2 py-1 rounded bg-red-600 text-white font-semibold cursor-pointer"
                        >
                          Hapus?
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(table.id)}
                          aria-label={`Hapus ${table.name}`}
                          className="p-1.5 text-[#5A6960] hover:text-red-700 cursor-pointer"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => handleDownloadSingle(table)}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 min-h-[40px] px-3 py-2 rounded-lg bg-[#14452F] text-white text-xs font-semibold hover:bg-[#0E3423] cursor-pointer"
                    >
                      <Download className="h-3.5 w-3.5" />
                      <span>Download PNG</span>
                    </button>
                    <a
                      href={`/?table=${encodeURIComponent(table.code)}`}
                      className="inline-flex items-center justify-center min-h-[40px] px-3 py-2 rounded-lg border border-[#E2E6DF] bg-white text-xs font-semibold text-[#1A241E] hover:bg-[#F2F4F0]"
                    >
                      Tes Link
                    </a>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
