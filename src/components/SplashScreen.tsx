import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';

interface SplashScreenProps {
  logoUrl?: string;
  restaurantName: string;
  isAppReady: boolean;
  onComplete: () => void;
}

export function SplashScreen({
  logoUrl,
  restaurantName,
  isAppReady,
  onComplete,
}: SplashScreenProps) {
  const [minDelayPassed, setMinDelayPassed] = useState(false);
  const [visible, setVisible] = useState(true);
  const [logoFailed, setLogoFailed] = useState(false);

  useEffect(() => {
    const minTimer = setTimeout(() => {
      setMinDelayPassed(true);
    }, 650);

    const maxFailsafe = setTimeout(() => {
      setVisible(false);
    }, 1800);

    return () => {
      clearTimeout(minTimer);
      clearTimeout(maxFailsafe);
    };
  }, []);

  useEffect(() => {
    if (isAppReady && minDelayPassed) {
      setVisible(false);
    }
  }, [isAppReady, minDelayPassed]);

  return (
    <AnimatePresence onExitComplete={onComplete}>
      {visible && (
        <motion.div
          key="nirwana-splash"
          initial={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.32, ease: [0.16, 1, 0.3, 1] }}
          className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#FAF9F6] px-6 text-center select-none"
          aria-live="polite"
          aria-label="Memuat Nirwana River Cafe & Resto"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.92, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            transition={{ duration: 0.42, ease: [0.16, 1, 0.3, 1] }}
            className="flex flex-col items-center max-w-xs w-full"
          >
            {/* Brand Logo Container */}
            <div className="relative flex h-24 w-24 items-center justify-center rounded-3xl border border-[#14452F]/15 bg-white shadow-[0_14px_34px_-14px_rgba(20,69,47,0.22)] p-3">
              {logoUrl && !logoFailed ? (
                <img
                  src={logoUrl}
                  alt={restaurantName}
                  referrerPolicy="no-referrer"
                  onError={() => setLogoFailed(true)}
                  className="h-full w-full rounded-2xl object-contain"
                />
              ) : (
                <svg
                  viewBox="0 0 64 64"
                  fill="none"
                  xmlns="http://www.w3.org/2000/svg"
                  aria-hidden="true"
                  className="h-16 w-16"
                >
                  <rect width="64" height="64" rx="16" fill="#14452F" />
                  <path
                    d="M32 13C24.5 20.5 21 27.5 21 33.2C21 39.2 25.9 43.8 32 43.8C38.1 43.8 43 39.2 43 33.2C43 27.5 39.5 20.5 32 13Z"
                    stroke="#FAF9F6"
                    strokeWidth="2.8"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                  <path
                    d="M16 49C21.5 46.6 26.5 46.6 32 49C37.5 51.4 42.5 51.4 48 49"
                    stroke="#B59449"
                    strokeWidth="2.8"
                    strokeLinecap="round"
                  />
                  <path d="M32 23V42.5" stroke="#B59449" strokeWidth="2.4" strokeLinecap="round" />
                </svg>
              )}
            </div>

            {/* Brand Title */}
            <motion.div
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35, delay: 0.1, ease: [0.16, 1, 0.3, 1] }}
              className="mt-5 space-y-1.5"
            >
              <h2 className="font-display text-2xl font-semibold tracking-tight text-[#14452F]">
                {restaurantName}
              </h2>
              <p className="text-xs font-medium text-[#8C6D2E] tracking-wide">
                Talagahiyang · Cipanas · Lebak, Banten
              </p>
            </motion.div>

            {/* Subtle Loading Progress Bar (Compositor-only scaleX) */}
            <div className="mt-7 h-1 w-40 overflow-hidden rounded-full bg-[#E2E6DF]">
              <motion.div
                initial={{ scaleX: 0 }}
                animate={{ scaleX: isAppReady ? 1 : 0.72 }}
                transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
                className="h-full w-full origin-left rounded-full bg-[#14452F]"
              />
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
