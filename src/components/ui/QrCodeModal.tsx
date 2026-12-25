import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import QRCode from 'qrcode';
import { Check, Copy, QrCode, Users, X } from 'lucide-react';

interface QrCodeModalProps {
  open: boolean;
  onClose: () => void;
  roomCode: string;
  inviteUrl: string;
  playerCount: number;
  onCopyInvite: () => void;
  copied: boolean;
}

export function QrCodeModal({
  open,
  onClose,
  roomCode,
  inviteUrl,
  playerCount,
  onCopyInvite,
  copied,
}: QrCodeModalProps) {
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setError(false);
    QRCode.toDataURL(inviteUrl, {
      width: 360,
      margin: 2,
      errorCorrectionLevel: 'M',
      color: {
        dark: '#0E101E',
        light: '#FFFFFF',
      },
    })
      .then((url) => {
        if (!cancelled) setQrDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) setError(true);
      });

    return () => {
      cancelled = true;
    };
  }, [open, inviteUrl]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="QR Code pour rejoindre le salon"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="absolute inset-0 bg-black/75 backdrop-blur-sm"
          />

          <motion.div
            initial={{ opacity: 0, scale: 0.94, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 8 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            className="relative w-full max-w-sm rounded-3xl bg-[#171B30] border border-[#2C3354] p-6 shadow-2xl space-y-5 text-center"
          >
            <button
              type="button"
              onClick={onClose}
              aria-label="Fermer le QR Code"
              className="absolute right-4 top-4 h-10 w-10 rounded-xl flex items-center justify-center text-slate-400 hover:text-white hover:bg-[#202540] transition-colors"
            >
              <X className="h-5 w-5" />
            </button>

            <div className="space-y-1">
              <div className="inline-flex items-center justify-center gap-2 text-[#F5B841] text-xs font-bold uppercase tracking-wider">
                <QrCode className="h-4 w-4" />
                Scanner pour rejoindre
              </div>
              <h2 className="font-display text-2xl font-extrabold text-white">
                Salon <span className="font-mono tracking-[0.2em] text-[#FF6B57]">{roomCode}</span>
              </h2>
            </div>

            <div className="mx-auto flex items-center justify-center rounded-2xl bg-white p-3.5 shadow-lg w-60 h-60 sm:w-64 sm:h-64">
              {qrDataUrl ? (
                <img
                  src={qrDataUrl}
                  alt={`QR Code du salon ${roomCode}`}
                  className="h-full w-full object-contain"
                />
              ) : error ? (
                <p className="text-sm font-medium text-slate-600 px-4">
                  Impossible de générer le QR code. Utilise le lien ou le code ci-dessous.
                </p>
              ) : (
                <div className="h-8 w-8 rounded-full border-4 border-slate-200 border-t-[#0E101E] animate-spin" />
              )}
            </div>

            <div className="space-y-3">
              <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-300">
                <Users className="h-3.5 w-3.5 text-[#34D399]" />
                {playerCount} / 12 joueur{playerCount > 1 ? 's' : ''} dans le salon
              </p>

              <button
                type="button"
                onClick={onCopyInvite}
                className="w-full min-h-[48px] px-4 rounded-xl bg-[#202540] hover:bg-[#2A3154] border border-[#2C3354] text-sm font-bold text-white flex items-center justify-center gap-2 transition-colors"
              >
                {copied ? (
                  <>
                    <Check className="h-4 w-4 text-[#34D399]" />
                    Lien copié !
                  </>
                ) : (
                  <>
                    <Copy className="h-4 w-4 text-slate-300" />
                    Copier le lien d’invitation
                  </>
                )}
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
