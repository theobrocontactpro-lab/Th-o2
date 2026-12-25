import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';

interface PhaseBannerProps {
  phaseKey: string | number;
  label: string;
  accent?: string;
  durationMs?: number;
}

export function PhaseBanner({
  phaseKey,
  label,
  accent = '#F5B841',
  durationMs = 1150,
}: PhaseBannerProps) {
  const [visibleKey, setVisibleKey] = useState<string | number | null>(phaseKey);

  useEffect(() => {
    setVisibleKey(phaseKey);
    const t = window.setTimeout(() => setVisibleKey(null), durationMs);
    return () => window.clearTimeout(t);
  }, [phaseKey, durationMs]);

  return (
    <AnimatePresence>
      {visibleKey === phaseKey && (
        <>
          <motion.div
            key={`curtain-${phaseKey}`}
            aria-hidden="true"
            initial={{ scaleX: 0, opacity: 0.42 }}
            animate={{ scaleX: 1, opacity: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.48, ease: [0.22, 1, 0.36, 1] }}
            className="pointer-events-none fixed inset-x-0 top-0 h-1.5 z-40 origin-left"
            style={{ backgroundColor: accent }}
          />
          <motion.div
            key={`banner-${phaseKey}`}
            initial={{ opacity: 0, scale: 0.86, y: -12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 1.06, y: -10 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            className="pointer-events-none fixed inset-x-0 top-20 z-40 flex justify-center px-4"
          >
            <div
              className="rounded-2xl bg-[#0E101E]/95 border-2 px-6 py-2.5 shadow-2xl"
              style={{ borderColor: accent }}
            >
              <span
                className="font-display text-lg sm:text-2xl font-extrabold tracking-wide uppercase"
                style={{ color: accent }}
              >
                {label}
              </span>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
