import { AnimatePresence, motion } from 'framer-motion';
import { Bot, X, Trophy, RotateCcw, Crown, Coins } from 'lucide-react';
import type { PlayerPublic } from '../../shared/types';
import { PlayerAvatar } from './PlayerAvatar';

interface ScoreboardDrawerProps {
  open: boolean;
  onClose: () => void;
  players: PlayerPublic[];
  myPlayerId: string;
  isHost: boolean;
  onResetScores: () => void;
}

export function ScoreboardDrawer({
  open,
  onClose,
  players,
  myPlayerId,
  isHost,
  onResetScores,
}: ScoreboardDrawerProps) {
  const sorted = [...players].sort((a, b) => b.score - a.score || b.gold - a.gold);

  return (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-50 flex justify-end"
          role="dialog"
          aria-modal="true"
          aria-label="Classement du salon"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="absolute inset-0 bg-black/65 backdrop-blur-sm"
          />

          <motion.aside
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
            className="relative w-full max-w-sm h-dvh pt-safe pb-safe bg-[#171B30] border-l border-[#2C3354] flex flex-col shadow-2xl"
          >
            <div className="flex items-center justify-between px-5 py-4 border-b border-[#2C3354]">
              <div className="flex items-center gap-2.5">
                <Trophy className="w-5 h-5 text-[#F5B841]" />
                <h2 className="text-lg font-bold text-white">Scores du salon</h2>
              </div>
              <button
                onClick={onClose}
                aria-label="Fermer le classement"
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-400 hover:text-white hover:bg-[#202540] transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 divide-y divide-[#2C3354]/70">
              {sorted.map((p, index) => (
                <div
                  key={p.id}
                  className="flex items-center justify-between gap-3 py-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="font-mono tabular-nums text-xs font-bold text-slate-400 w-5 text-center shrink-0">
                      {index + 1}
                    </span>
                    <PlayerAvatar
                      avatar={p.avatar}
                      photoUrl={p.photoUrl}
                      frame={p.avatarFrame}
                      photoFilter={p.photoFilter}
                      isLeader={p.isLeader}
                      color={p.color}
                      name={p.name}
                      size="md"
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="font-semibold text-sm text-white truncate">
                          {p.name}
                        </span>
                        {p.isHost && <Crown className="w-3.5 h-3.5 text-[#F5B841] shrink-0" />}
                        {p.isBot && (
                          <span className="inline-flex items-center gap-0.5 text-[10px] font-bold uppercase tracking-wider text-[#38BDF8] shrink-0">
                            <Bot className="w-3 h-3" aria-hidden="true" />
                            Bot
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-400">
                        {p.id === myPlayerId
                          ? 'Toi'
                          : p.isBot
                            ? 'Bot'
                            : p.connected
                              ? 'En ligne'
                              : 'Déconnecté'}
                        {p.gold > 0 ? ` · ${p.gold} or` : ''}
                      </p>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <span className="font-mono tabular-nums text-base font-bold text-white">
                      {p.score}
                    </span>
                    <span className="text-xs text-slate-400 ml-1">pts</span>
                    {p.gold > 0 && (
                      <div className="flex items-center justify-end gap-1 text-[11px] text-[#F5B841] font-mono tabular-nums">
                        <Coins className="w-3 h-3" />
                        {p.gold}
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>

            {isHost && (
              <div className="p-4 border-t border-[#2C3354]">
                <button
                  onClick={onResetScores}
                  className="w-full min-h-[44px] flex items-center justify-center gap-2 rounded-xl border border-[#2C3354] hover:border-[#FF6B57]/60 hover:text-[#FF6B57] text-slate-300 text-sm font-semibold transition-colors"
                >
                  <RotateCcw className="w-4 h-4" />
                  Remettre les scores à zéro
                </button>
              </div>
            )}
          </motion.aside>
        </div>
      )}
    </AnimatePresence>
  );
}
