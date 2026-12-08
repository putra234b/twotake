import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  CheckCircle2,
  Edit3,
  ImagePlus,
  Images,
  Loader2,
  Plus,
  RefreshCw,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type { GalleryPhoto } from '../../types';

interface AdminGalleryManagerProps {
  authToken: string;
  photos: GalleryPhoto[];
  loading?: boolean;
  onRefresh: () => Promise<void>;
}

export function AdminGalleryManager({
  authToken,
  photos,
  loading = false,
  onRefresh,
}: AdminGalleryManagerProps) {
  const [modalOpen, setModalOpen] = useState(false);
  const [editingPhoto, setEditingPhoto] = useState<GalleryPhoto | null>(null);

  const [formTitle, setFormTitle] = useState('');
  const [formDescription, setFormDescription] = useState('');
  const [formSortOrder, setFormSortOrder] = useState('1');
  const [existingImageUrl, setExistingImageUrl] = useState('');
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [localPreviewUrl, setLocalPreviewUrl] = useState('');

  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [confirmDeletePhoto, setConfirmDeletePhoto] = useState<GalleryPhoto | null>(null);
  const [formError, setFormError] = useState('');
  const [toast, setToast] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    return () => {
      if (localPreviewUrl) {
        URL.revokeObjectURL(localPreviewUrl);
      }
    };
  }, [localPreviewUrl]);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 3200);
    return () => clearTimeout(timer);
  }, [toast]);

  const resetPreviewFile = () => {
    if (localPreviewUrl) {
      URL.revokeObjectURL(localPreviewUrl);
    }
    setLocalPreviewUrl('');
    setPendingFile(null);
  };

  const openAddModal = () => {
    resetPreviewFile();
    setEditingPhoto(null);
    setFormTitle('');
    setFormDescription('');
    setFormSortOrder(String(photos.length + 1));
    setExistingImageUrl('');
    setFormError('');
    setModalOpen(true);
  };

  const openEditModal = (photo: GalleryPhoto) => {
    resetPreviewFile();
    setEditingPhoto(photo);
    setFormTitle(photo.title);
    setFormDescription(photo.description || '');
    setFormSortOrder(String(photo.sort_order ?? 0));
    setExistingImageUrl(photo.image_url);
    setFormError('');
    setModalOpen(true);
  };

  const closeModal = () => {
    if (saving) return;
    resetPreviewFile();
    setModalOpen(false);
  };

  const handleSelectFile = (file: File | undefined) => {
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setFormError('Format foto harus JPG, PNG, atau WebP.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setFormError('Ukuran file foto maksimal 5 MB.');
      return;
    }
    setFormError('');
    if (localPreviewUrl) {
      URL.revokeObjectURL(localPreviewUrl);
    }
    setPendingFile(file);
    setLocalPreviewUrl(URL.createObjectURL(file));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    const trimmedTitle = formTitle.trim();
    if (trimmedTitle.length < 2) {
      setFormError('Judul foto minimal 2 karakter.');
      return;
    }
    if (!editingPhoto && !pendingFile && !existingImageUrl) {
      setFormError('Silakan pilih foto dari perangkat Anda terlebih dahulu.');
      return;
    }

    setSaving(true);
    try {
      let finalImageUrl = existingImageUrl;

      if (pendingFile) {
        const fd = new FormData();
        fd.append('file', pendingFile);
        const uploadRes = await fetch('/api/admin/upload', {
          method: 'POST',
          headers: { Authorization: `Bearer ${authToken}` },
          body: fd,
        });
        const uploadData = await uploadRes.json().catch(() => ({}));
        if (!uploadRes.ok || !uploadData.url) {
          setFormError(uploadData.error || 'Gagal mengunggah foto ke server.');
          return;
        }
        finalImageUrl = uploadData.url;
      }

      const sortNumber = Math.max(0, Math.floor(Number(formSortOrder) || 0));
      const payload = {
        title: trimmedTitle,
        description: formDescription.trim(),
        image_url: finalImageUrl,
        sort_order: sortNumber,
      };

      const res = await fetch(
        editingPhoto ? `/api/admin/gallery/${editingPhoto.id}` : '/api/admin/gallery',
        {
          method: editingPhoto ? 'PUT' : 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${authToken}`,
          },
          body: JSON.stringify(payload),
        }
      );

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setFormError(data.error || 'Gagal menyimpan data galeri.');
        return;
      }

      resetPreviewFile();
      setModalOpen(false);
      await onRefresh();
      setToast({
        type: 'ok',
        text: editingPhoto
          ? `Foto galeri "${trimmedTitle}" berhasil diperbarui.`
          : `Foto galeri "${trimmedTitle}" berhasil ditambahkan ke halaman utama.`,
      });
    } catch {
      setFormError('Kesalahan jaringan saat menyimpan foto galeri.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (photo: GalleryPhoto) => {
    setDeletingId(photo.id);
    try {
      const res = await fetch(`/api/admin/gallery/${photo.id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${authToken}` },
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setToast({ type: 'err', text: data.error || 'Gagal menghapus foto galeri.' });
        return;
      }
      setConfirmDeletePhoto(null);
      await onRefresh();
      setToast({
        type: 'ok',
        text: `Foto "${photo.title}" dihapus dari Galeri Restoran.`,
      });
    } catch {
      setToast({ type: 'err', text: 'Kesalahan jaringan saat menghapus foto.' });
    } finally {
      setDeletingId(null);
    }
  };

  const activePreviewSrc = localPreviewUrl || existingImageUrl;

  return (
    <div className="space-y-6">
      {/* Animated Floating Toast */}
      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: -10, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.98 }}
            transition={{ duration: 0.2 }}
            className={`rounded-xl border px-4 py-3 flex items-center justify-between gap-3 text-sm ${
              toast.type === 'ok'
                ? 'border-[#14452F]/25 bg-[#F2F4F0] text-[#14452F]'
                : 'border-red-200 bg-red-50 text-red-800'
            }`}
          >
            <div className="flex items-center gap-2.5">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span className="font-medium">{toast.text}</span>
            </div>
            <button
              type="button"
              onClick={() => setToast(null)}
              className="p-1 rounded-md hover:bg-black/5 cursor-pointer"
              aria-label="Tutup pemberitahuan"
            >
              <X className="h-4 w-4" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Header Card */}
      <section className="rounded-2xl border border-[#E2E6DF] bg-white p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#8C6D2E]">
            <Images className="h-4 w-4 text-[#14452F]" />
            <span>Sinkronisasi Langsung ke Halaman Utama</span>
          </div>
          <h2 className="font-display text-2xl font-semibold text-[#1A241E]">
            Galeri Restoran ({photos.length})
          </h2>
          <p className="text-xs sm:text-sm text-[#5A6960] max-w-2xl">
            Unggah foto suasana restoran, area tepi sungai, saung, atau hidangan pilihan. Seluruh foto tersimpan permanen di server dan langsung tampil di bagian Galeri pada halaman utama.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <motion.button
            type="button"
            whileTap={{ scale: 0.97 }}
            onClick={() => onRefresh()}
            className="inline-flex items-center gap-1.5 min-h-[42px] px-3.5 py-2 rounded-xl border border-[#E2E6DF] bg-[#FAF9F6] text-xs font-semibold text-[#1A241E] hover:bg-[#F2F4F0] cursor-pointer"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Segarkan</span>
          </motion.button>

          <motion.button
            type="button"
            whileTap={{ scale: 0.97 }}
            onClick={openAddModal}
            className="inline-flex items-center gap-2 min-h-[42px] px-4 py-2 rounded-xl bg-[#14452F] text-white text-xs sm:text-sm font-semibold hover:bg-[#0E3423] cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            <span>Tambah Foto Galeri</span>
          </motion.button>
        </div>
      </section>

      {/* Gallery Grid */}
      {loading ? (
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <div
              key={i}
              className="rounded-2xl border border-[#E2E6DF] bg-white overflow-hidden"
            >
              <div className="aspect-[4/3] skeleton-shimmer" />
              <div className="p-4 space-y-2.5">
                <div className="h-4 w-2/3 rounded skeleton-shimmer" />
                <div className="h-3 w-full rounded skeleton-shimmer" />
              </div>
            </div>
          ))}
        </div>
      ) : photos.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#E2E6DF] bg-white px-6 py-16 text-center space-y-4">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#F2F4F0] text-[#14452F]">
            <ImagePlus className="h-7 w-7" />
          </div>
          <div className="space-y-1 max-w-md mx-auto">
            <h3 className="font-display text-xl font-semibold text-[#1A241E]">
              Belum Ada Foto Galeri
            </h3>
            <p className="text-sm text-[#5A6960]">
              Tambahkan foto suasana terbaik Nirwana River Cafe &amp; Resto agar tampil elegan di halaman utama website.
            </p>
          </div>
          <motion.button
            type="button"
            whileTap={{ scale: 0.97 }}
            onClick={openAddModal}
            className="inline-flex items-center gap-2 min-h-[44px] px-5 py-2.5 rounded-xl bg-[#14452F] text-white text-sm font-semibold hover:bg-[#0E3423] cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            <span>Unggah Foto Pertama</span>
          </motion.button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {photos.map((photo, index) => (
            <motion.article
              key={photo.id}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.25, delay: Math.min(index * 0.04, 0.24) }}
              className="group flex flex-col justify-between overflow-hidden rounded-2xl border border-[#E2E6DF] bg-white hover:border-[#14452F]/40 transition-colors"
            >
              <div>
                <div className="relative aspect-[4/3] w-full overflow-hidden bg-[#F2F4F0]">
                  <img
                    src={photo.image_url}
                    alt={photo.title}
                    loading="lazy"
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.03]"
                  />
                  <span className="absolute top-3 left-3 rounded-lg bg-[#1A241E]/75 backdrop-blur-xs px-2.5 py-1 font-mono text-[11px] font-semibold text-white tabular-nums">
                    Urutan #{photo.sort_order}
                  </span>
                </div>

                <div className="p-4 space-y-1.5">
                  <h3 className="font-display text-lg font-semibold text-[#1A241E] line-clamp-1">
                    {photo.title}
                  </h3>
                  <p className="text-xs text-[#5A6960] line-clamp-2 min-h-[32px]">
                    {photo.description || 'Tanpa deskripsi tambahan.'}
                  </p>
                </div>
              </div>

              <div className="px-4 pb-4 pt-2 border-t border-[#E2E6DF]/70 flex items-center justify-between gap-2">
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.97 }}
                  onClick={() => openEditModal(photo)}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 min-h-[38px] px-3 py-1.5 rounded-xl border border-[#E2E6DF] bg-[#FAF9F6] text-xs font-semibold text-[#1A241E] hover:bg-[#F2F4F0] cursor-pointer"
                >
                  <Edit3 className="h-3.5 w-3.5 text-[#14452F]" />
                  <span>Edit / Ganti Foto</span>
                </motion.button>

                <motion.button
                  type="button"
                  whileTap={{ scale: 0.97 }}
                  onClick={() => setConfirmDeletePhoto(photo)}
                  aria-label={`Hapus foto ${photo.title}`}
                  className="inline-flex items-center justify-center h-[38px] w-[38px] rounded-xl border border-red-200 bg-red-50/70 text-red-700 hover:bg-red-100 cursor-pointer shrink-0"
                >
                  <Trash2 className="h-4 w-4" />
                </motion.button>
              </div>
            </motion.article>
          ))}
        </div>
      )}

      {/* Add / Edit Gallery Photo Modal */}
      <AnimatePresence>
        {modalOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-[#1A241E]/55 backdrop-blur-xs p-4"
            role="dialog"
            aria-modal="true"
            aria-label={editingPhoto ? 'Edit Foto Galeri' : 'Tambah Foto Galeri'}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 8 }}
              transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
              className="w-full max-w-xl max-h-[92vh] overflow-y-auto rounded-2xl border border-[#E2E6DF] bg-white p-6 space-y-5 shadow-2xl"
            >
              <div className="flex items-start justify-between gap-3 pb-3 border-b border-[#E2E6DF]">
                <div>
                  <p className="text-xs font-semibold text-[#8C6D2E]">Galeri Restoran</p>
                  <h3 className="font-display text-2xl font-semibold text-[#1A241E] mt-0.5">
                    {editingPhoto ? 'Edit & Ganti Foto Galeri' : 'Tambah Foto Galeri Baru'}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={closeModal}
                  disabled={saving}
                  aria-label="Tutup form galeri"
                  className="h-9 w-9 rounded-lg border border-[#E2E6DF] flex items-center justify-center text-[#5A6960] hover:bg-[#F2F4F0] cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {formError && (
                <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs sm:text-sm text-red-800">
                  {formError}
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-4">
                {/* Photo Upload & Live Preview Before Saving */}
                <div className="space-y-2.5">
                  <label className="block text-sm font-semibold text-[#1A241E]">
                    Preview Foto Sebelum Disimpan
                  </label>

                  <div className="overflow-hidden rounded-xl border border-[#E2E6DF] bg-[#FAF9F6]">
                    {activePreviewSrc ? (
                      <div className="relative aspect-[4/3] w-full bg-[#F2F4F0]">
                        <img
                          src={activePreviewSrc}
                          alt={formTitle || 'Preview Foto Galeri'}
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover"
                        />
                        {pendingFile && (
                          <span className="absolute top-3 right-3 rounded-lg bg-[#14452F] px-2.5 py-1 text-[11px] font-semibold text-white">
                            Foto Baru Siap Diunggah
                          </span>
                        )}
                      </div>
                    ) : (
                      <div className="aspect-[4/3] w-full flex flex-col items-center justify-center gap-2 text-[#5A6960] p-6 text-center">
                        <ImagePlus className="h-8 w-8 text-[#14452F]/50" />
                        <p className="text-xs sm:text-sm font-medium">
                          Pilih foto dari perangkat untuk melihat preview sebelum disimpan
                        </p>
                        <p className="text-[11px] text-[#5A6960]">
                          Format JPG, PNG, atau WebP (maks. 5 MB)
                        </p>
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="inline-flex items-center gap-2 min-h-[40px] px-4 py-2 rounded-xl border border-[#14452F]/30 bg-[#F2F4F0] text-xs font-semibold text-[#14452F] hover:bg-[#E7ECE5] cursor-pointer transition-colors">
                      <Upload className="h-4 w-4" />
                      <span>
                        {activePreviewSrc ? 'Ganti Foto dari Perangkat' : 'Unggah Foto dari Perangkat'}
                      </span>
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        className="hidden"
                        onChange={(e) => {
                          handleSelectFile(e.target.files?.[0]);
                          e.target.value = '';
                        }}
                      />
                    </label>

                    {pendingFile && (
                      <span className="text-xs text-[#5A6960] truncate max-w-[220px]">
                        {pendingFile.name}
                      </span>
                    )}
                  </div>
                </div>

                <div>
                  <label htmlFor="gallery-title" className="block text-sm font-medium text-[#1A241E] mb-1">
                    Judul Foto
                  </label>
                  <input
                    id="gallery-title"
                    type="text"
                    required
                    minLength={2}
                    maxLength={120}
                    value={formTitle}
                    onChange={(e) => setFormTitle(e.target.value)}
                    placeholder="Contoh: Area Makan Tepi Sungai Cipanas"
                    className="w-full min-h-[42px] rounded-xl border border-[#E2E6DF] bg-[#FAF9F6] px-3.5 py-2 text-sm text-[#1A241E] focus:border-[#14452F] focus:bg-white focus:outline-none"
                  />
                </div>

                <div>
                  <label htmlFor="gallery-desc" className="block text-sm font-medium text-[#1A241E] mb-1">
                    Deskripsi Foto
                  </label>
                  <textarea
                    id="gallery-desc"
                    rows={3}
                    maxLength={400}
                    value={formDescription}
                    onChange={(e) => setFormDescription(e.target.value)}
                    placeholder="Ceritakan suasana, sudut lokasi, atau hidangan yang ditampilkan..."
                    className="w-full rounded-xl border border-[#E2E6DF] bg-[#FAF9F6] px-3.5 py-2.5 text-sm text-[#1A241E] focus:border-[#14452F] focus:bg-white focus:outline-none"
                  />
                </div>

                <div>
                  <label htmlFor="gallery-sort" className="block text-sm font-medium text-[#1A241E] mb-1">
                    Urutan Tampil
                  </label>
                  <input
                    id="gallery-sort"
                    type="number"
                    min={0}
                    max={999}
                    value={formSortOrder}
                    onChange={(e) => setFormSortOrder(e.target.value)}
                    className="w-32 min-h-[42px] rounded-xl border border-[#E2E6DF] bg-[#FAF9F6] px-3.5 py-2 text-sm font-mono text-[#1A241E] focus:border-[#14452F] focus:bg-white focus:outline-none"
                  />
                </div>

                <div className="flex flex-col-reverse sm:flex-row justify-end gap-2.5 pt-3 border-t border-[#E2E6DF]">
                  <button
                    type="button"
                    onClick={closeModal}
                    disabled={saving}
                    className="min-h-[44px] px-4 py-2 rounded-xl border border-[#E2E6DF] bg-white text-sm font-semibold text-[#5A6960] hover:bg-[#FAF9F6] cursor-pointer"
                  >
                    Batal
                  </button>
                  <motion.button
                    type="submit"
                    disabled={saving}
                    whileTap={{ scale: 0.98 }}
                    className="inline-flex items-center justify-center gap-2 min-h-[44px] px-6 py-2 rounded-xl bg-[#14452F] text-white text-sm font-semibold hover:bg-[#0E3423] disabled:opacity-60 cursor-pointer"
                  >
                    {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                    <span>
                      {saving
                        ? 'Menyimpan ke Server...'
                        : editingPhoto
                        ? 'Simpan Perubahan'
                        : 'Simpan Foto Galeri'}
                    </span>
                  </motion.button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Delete Confirmation Modal */}
      <AnimatePresence>
        {confirmDeletePhoto && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-[#1A241E]/55 backdrop-blur-xs p-4"
            role="dialog"
            aria-modal="true"
            aria-label="Konfirmasi Hapus Foto Galeri"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.96 }}
              transition={{ duration: 0.18 }}
              className="w-full max-w-md rounded-2xl border border-[#E2E6DF] bg-white p-6 space-y-4 shadow-2xl"
            >
              <div className="space-y-1">
                <p className="text-xs font-semibold text-red-700">Hapus Foto Galeri</p>
                <h3 className="font-display text-xl font-semibold text-[#1A241E]">
                  Hapus &ldquo;{confirmDeletePhoto.title}&rdquo;?
                </h3>
                <p className="text-sm text-[#5A6960]">
                  Foto ini akan langsung dihapus dari bagian Galeri pada halaman utama website.
                </p>
              </div>

              <div className="flex justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  disabled={deletingId !== null}
                  onClick={() => setConfirmDeletePhoto(null)}
                  className="min-h-[42px] px-4 py-2 rounded-xl border border-[#E2E6DF] bg-white text-sm font-semibold text-[#5A6960] hover:bg-[#FAF9F6] cursor-pointer"
                >
                  Batal
                </button>
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.97 }}
                  disabled={deletingId !== null}
                  onClick={() => handleDelete(confirmDeletePhoto)}
                  className="inline-flex items-center gap-2 min-h-[42px] px-5 py-2 rounded-xl bg-red-700 text-white text-sm font-semibold hover:bg-red-800 disabled:opacity-60 cursor-pointer"
                >
                  {deletingId === confirmDeletePhoto.id && (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  )}
                  <span>Ya, Hapus Foto</span>
                </motion.button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
