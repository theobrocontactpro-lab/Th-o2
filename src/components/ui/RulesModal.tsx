import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { X, BookOpen, Trophy } from 'lucide-react';
import { GAME_CATALOG } from '../../shared/constants';
import type { GameId } from '../../shared/types';

interface RulesModalProps {
  open: boolean;
  onClose: () => void;
  initialGameId: GameId;
}

export function RulesModal({ open, onClose, initialGameId }: RulesModalProps) {
  const [tab, setTab] = useState<GameId>(initialGameId);

  useEffect(() => {
    if (open) setTab(initialGameId);
  }, [open, initialGameId]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const game = GAME_CATALOG.find((g) => g.id === tab) || GAME_CATALOG[0];

  return (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="rules-modal-title"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="absolute inset-0 bg-black/70 backdrop-blur-sm"
          />

          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 12 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            className="relative w-full max-w-2xl max-h-[88dvh] overflow-y-auto overscroll-contain rounded-2xl bg-[#171B30] border border-[#2C3354] p-4 sm:p-6 pb-[calc(1rem+env(safe-area-inset-bottom))] sm:pb-6 shadow-2xl"
          >
            <div className="flex items-center justify-between gap-4 pb-4 border-b border-[#2C3354]">
              <div className="flex items-center gap-2.5">
                <BookOpen className="w-5 h-5 text-[#F5B841]" />
                <h2 id="rules-modal-title" className="text-xl font-bold text-white">
                  Règles du jeu
                </h2>
              </div>
              <button
                onClick={onClose}
                aria-label="Fermer les règles"
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-400 hover:text-white hover:bg-[#202540] transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex items-center gap-1 p-1 rounded-xl bg-[#0E101E] mt-4 overflow-x-auto">
              {GAME_CATALOG.map((item) => (
                <button
                  key={item.id}
                  onClick={() => setTab(item.id)}
                  className={`flex-1 min-w-fit px-3 py-2 text-xs sm:text-sm font-semibold rounded-lg whitespace-nowrap shrink-0 transition-colors ${
                    tab === item.id
                      ? 'bg-[#202540] text-white'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {item.title}
                </button>
              ))}
            </div>

            <div className="mt-5 space-y-5">
              <div>
                <p className="text-xs text-slate-400 mb-1">
                  {game.players} · Environ {game.duration}
                </p>
                <h3 className="text-lg font-bold text-white">{game.title}</h3>
                <p className="text-sm text-slate-300 mt-1 leading-relaxed">{game.subtitle}</p>
              </div>

              <div>
                <h4 className="text-sm font-semibold text-white mb-2.5">Déroulement</h4>
                <ol className="space-y-2.5">
                  {game.rules.map((step, i) => (
                    <li key={i} className="flex items-start gap-3 text-sm text-slate-300 leading-relaxed">
                      <span className="font-mono tabular-nums text-xs font-bold text-[#F5B841] mt-0.5 shrink-0">
                        {i + 1}.
                      </span>
                      <span>{step}</span>
                    </li>
                  ))}
                </ol>
              </div>

              <div className="pt-4 border-t border-[#2C3354]">
                <h4 className="text-sm font-semibold text-white mb-2 flex items-center gap-2">
                  <Trophy className="w-4 h-4 text-[#F5B841]" />
                  Attribution des points
                </h4>
                <ul className="space-y-1.5">
                  {game.scoring.map((line, i) => (
                    <li key={i} className="text-sm text-slate-300 leading-relaxed">
                      {line}
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            <div className="mt-6 flex justify-end">
              <button
                onClick={onClose}
                className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#FF6B57] hover:bg-[#FF8270] text-[#0E101E] font-bold text-sm transition-colors"
              >
                Compris
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
