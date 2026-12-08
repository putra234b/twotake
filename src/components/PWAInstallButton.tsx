import { useState } from 'react';
import { Download, Share, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'footer' | 'drawer';
}

export function PWAInstallButton({ variant = 'footer' }: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <motion.button
        type="button"
        whileTap={{ scale: 0.97 }}
        onClick={install}
        className={
          variant === 'drawer'
            ? 'w-full inline-flex items-center justify-center gap-2 min-h-[44px] rounded-xl bg-[#14452F] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#0E3423] transition-colors cursor-pointer'
            : 'inline-flex items-center gap-2 min-h-[42px] rounded-xl border border-[#14452F]/25 bg-[#F2F4F0] px-4 py-2 text-xs font-semibold text-[#14452F] hover:bg-[#14452F] hover:text-white transition-colors cursor-pointer whitespace-nowrap'
        }
      >
        <Download className="h-4 w-4 shrink-0" />
        <span>Pasang Aplikasi (PWA)</span>
      </motion.button>
    );
  }

  if (isIOS) {
    return (
      <>
        <motion.button
          type="button"
          whileTap={{ scale: 0.97 }}
          onClick={() => setShowIOSGuide(true)}
          className={
            variant === 'drawer'
              ? 'w-full inline-flex items-center justify-center gap-2 min-h-[44px] rounded-xl border border-[#14452F]/30 bg-[#FAF9F6] px-4 py-2.5 text-sm font-semibold text-[#14452F] hover:bg-[#F2F4F0] transition-colors cursor-pointer'
              : 'inline-flex items-center gap-2 min-h-[42px] rounded-xl border border-[#E2E6DF] bg-[#FAF9F6] px-4 py-2 text-xs font-semibold text-[#14452F] hover:bg-[#F2F4F0] transition-colors cursor-pointer whitespace-nowrap'
          }
        >
          <Share className="h-3.5 w-3.5 shrink-0" />
          <span>Pasang di iPhone / iPad</span>
        </motion.button>

        <AnimatePresence>
          {showIOSGuide && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.18 }}
              className="fixed inset-0 z-50 flex items-center justify-center bg-[#1A241E]/55 backdrop-blur-xs p-4"
              role="dialog"
              aria-modal="true"
              aria-label="Panduan Instalasi PWA di iOS"
            >
              <motion.div
                initial={{ opacity: 0, scale: 0.96, y: 8 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.96, y: 8 }}
                transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                className="w-full max-w-sm rounded-2xl border border-[#E2E6DF] bg-white p-6 space-y-4 shadow-xl"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold text-[#8C6D2E]">Aplikasi Web</p>
                    <h3 className="font-display text-lg font-semibold text-[#1A241E]">
                      Pasang di iPhone / iPad
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowIOSGuide(false)}
                    aria-label="Tutup panduan"
                    className="h-9 w-9 rounded-lg border border-[#E2E6DF] flex items-center justify-center text-[#5A6960] hover:bg-[#F2F4F0] cursor-pointer"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                <ol className="space-y-2 text-sm text-[#5A6960] leading-relaxed list-decimal list-inside">
                  <li>
                    Ketuk tombol <strong className="text-[#1A241E]">Share</strong> pada bilah Safari.
                  </li>
                  <li>
                    Gulir ke bawah lalu pilih{' '}
                    <strong className="text-[#1A241E]">Add to Home Screen</strong>.
                  </li>
                </ol>

                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  className="w-full min-h-[44px] rounded-xl bg-[#14452F] py-2.5 text-sm font-semibold text-white hover:bg-[#0E3423] cursor-pointer"
                >
                  Mengerti
                </button>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>
      </>
    );
  }

  return null;
}
