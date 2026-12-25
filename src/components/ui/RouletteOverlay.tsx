import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Dices, Sparkles } from 'lucide-react';
import { GAME_CATALOG } from '../../shared/constants';
import type { RoulettePublicState } from '../../shared/types';
import { soundFx } from '../../lib/sound';

interface RouletteOverlayProps {
  roulette: RoulettePublicState | null;
  serverOffsetMs?: number;
}

export const RouletteOverlay: React.FC<RouletteOverlayProps> = ({
  roulette,
  serverOffsetMs = 0,
}) => {
  const [activeIndex, setActiveIndex] = useState(0);
  const [locked, setLocked] = useState(false);

  // Key on spin identity so unrelated room:state updates never restart the roulette
  const spinKey = roulette
    ? `${roulette.chosenGameId}:${roulette.endsAt}:${roulette.eligibleGameIds.join(',')}`
    : '';

  useEffect(() => {
    if (!roulette || roulette.eligibleGameIds.length === 0) {
      setLocked(false);
      return;
    }

    const eligible = roulette.eligibleGameIds;
    const chosenIdx = Math.max(0, eligible.indexOf(roulette.chosenGameId));
    setLocked(false);

    let cancelled = false;
    let step = 0;
    const nowServer = Date.now() + serverOffsetMs;
    const totalDuration = Math.max(1600, roulette.endsAt - nowServer);
    const startTime = Date.now();
    let timerId: number | null = null;

    const tick = () => {
      if (cancelled) return;
      const elapsed = Date.now() - startTime;
      const progress = Math.min(1, elapsed / Math.max(600, totalDuration - 700));

      if (progress >= 1) {
        setActiveIndex(chosenIdx);
        setLocked(true);
        soundFx.reveal();
        return;
      }

      step++;
      setActiveIndex(step % eligible.length);
      if (step % 2 === 0 || progress > 0.65) {
        soundFx.tick();
      }
      const nextDelay = Math.round(75 + Math.pow(progress, 2.2) * 260);
      timerId = window.setTimeout(tick, nextDelay);
    };

    tick();
    return () => {
      cancelled = true;
      if (timerId !== null) window.clearTimeout(timerId);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [spinKey, serverOffsetMs]);

  return (
    <AnimatePresence>
      {roulette && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#090B14]/88 p-4 backdrop-blur-md"
        >
          <motion.div
            initial={{ scale: 0.92, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.95, opacity: 0 }}
            className="w-full max-w-lg rounded-3xl border border-[#2C3354] bg-[#171B30] p-6 shadow-2xl"
          >
            <div className="mb-5 text-center">
              <div className="mx-auto mb-2 inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-[#F5B841]/15 text-[#F5B841]">
                <Dices className={`h-6 w-6 ${locked ? '' : 'animate-spin'}`} />
              </div>
              <h2 className="font-display text-2xl font-extrabold text-white">
                {locked ? 'C’est parti pour…' : 'Roulette des jeux…'}
              </h2>
              <p className="mt-1 text-sm text-[#9AA4C7]">
                {locked ? 'Le tirage au sort est terminé !' : 'Tirage synchronisé pour tout le salon'}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
              {roulette.eligibleGameIds.map((id, idx) => {
                const game = GAME_CATALOG.find((g) => g.id === id);
                if (!game) return null;
                const isSelected = idx === activeIndex;
                return (
                  <motion.div
                    key={id}
                    animate={{
                      scale: isSelected ? (locked ? 1.06 : 1.03) : 0.96,
                      opacity: locked ? (isSelected ? 1 : 0.35) : isSelected ? 1 : 0.6,
                    }}
                    transition={{ duration: 0.14 }}
                    className={`relative overflow-hidden rounded-2xl border-2 ${
                      isSelected
                        ? 'shadow-lg'
                        : 'border-[#2C3354]'
                    }`}
                    style={{
                      borderColor: isSelected ? game.accent : '#2C3354',
                    }}
                  >
                    <div className="relative h-20 w-full overflow-hidden bg-[#101325]">
                      <img
                        src={game.coverImage}
                        alt={game.title}
                        referrerPolicy="no-referrer"
                        className={`h-full w-full object-cover ${game.coverClass || ''}`}
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-[#0E101E] via-[#0E101E]/35 to-transparent" />
                      {locked && isSelected && (
                        <div className="absolute right-1.5 top-1.5 rounded-full bg-[#F5B841] p-1 text-[#0E101E]">
                          <Sparkles className="h-3.5 w-3.5" />
                        </div>
                      )}
                    </div>
                    <div className="bg-[#131628] px-2 py-2 text-center">
                      <p className="truncate text-xs font-bold text-white">{game.title}</p>
                    </div>
                  </motion.div>
                );
              })}
            </div>

            {locked && (() => {
              const winner = GAME_CATALOG.find((g) => g.id === roulette.chosenGameId);
              if (!winner) return null;
              return (
                <motion.div
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="mt-5 rounded-2xl border px-4 py-3 text-center"
                  style={{
                    borderColor: `${winner.accent}80`,
                    backgroundColor: `${winner.accent}1A`,
                  }}
                >
                  <p className="font-display text-xl font-extrabold text-white">{winner.title}</p>
                  <p className="mt-0.5 text-xs text-[#D5DCF4]">{winner.subtitle}</p>
                </motion.div>
              );
            })()}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
