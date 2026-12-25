import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { GAME_CATALOG } from '../../shared/constants';
import type { CountdownPublicState, GameId } from '../../shared/types';
import { soundFx } from '../../lib/sound';

interface CountdownOverlayProps {
  countdown: CountdownPublicState | null;
  serverOffsetMs?: number;
}

type CountdownStep = 3 | 2 | 1 | 'GO';

function preloadGameChunk(gameId: GameId): void {
  switch (gameId) {
    case 'faux-artiste':
      import('../games/FauxArtisteGame').catch(() => undefined);
      break;
    case 'spectre':
      import('../games/SpectreGame').catch(() => undefined);
      break;
    case 'mega-bourse':
      import('../games/MegaBourseGame').catch(() => undefined);
      break;
    case 'qui-de-nous':
      import('../games/QuiDeNousGame').catch(() => undefined);
      break;
    case 'la-question':
      import('../games/LaQuestionGame').catch(() => undefined);
      break;
    case 'telephone-arabe':
      import('../games/TelephoneArabeGame').catch(() => undefined);
      break;
    case 'choc-des-mots':
      import('../games/ChocDesMotsGame').catch(() => undefined);
      break;
  }
}

export function CountdownOverlay({ countdown, serverOffsetMs = 0 }: CountdownOverlayProps) {
  const [step, setStep] = useState<CountdownStep | null>(null);
  const progressBarRef = useRef<HTMLDivElement | null>(null);
  const playedStepsRef = useRef<Set<string>>(new Set());

  const countdownGameId = countdown?.gameId ?? null;
  const countdownEndsAt = countdown?.endsAt ?? null;
  const countdownDurationMs = countdown?.durationMs ?? 0;
  const countdownKey = countdownGameId && countdownEndsAt ? `${countdownGameId}:${countdownEndsAt}` : '';

  useEffect(() => {
    if (!countdownGameId || !countdownEndsAt || countdownDurationMs <= 0) {
      setStep(null);
      return;
    }

    // Preload the lazy game chunk while the 3-2-1-GO plays so the transition is instant
    preloadGameChunk(countdownGameId);

    const keyPrefix = `${countdownGameId}:${countdownEndsAt}`;
    const totalMs = Math.max(1000, countdownDurationMs);
    const stepMs = totalMs / 4; // 3 · 2 · 1 · GO!
    let frameId = 0;
    let cancelled = false;
    let currentStep: CountdownStep | null = null;

    const tick = () => {
      if (cancelled) return;
      const serverNow = Date.now() + serverOffsetMs;
      const left = Math.max(0, countdownEndsAt - serverNow);
      const elapsedRatio = Math.min(1, Math.max(0, 1 - left / totalMs));

      if (progressBarRef.current) {
        progressBarRef.current.style.transform = `scaleX(${elapsedRatio})`;
      }

      let nextStep: CountdownStep;
      if (left > stepMs * 3) {
        nextStep = 3;
      } else if (left > stepMs * 2) {
        nextStep = 2;
      } else if (left > stepMs) {
        nextStep = 1;
      } else {
        nextStep = 'GO';
      }

      if (currentStep !== nextStep) {
        currentStep = nextStep;
        setStep(nextStep);
        const soundKey = `${keyPrefix}:${nextStep}`;
        if (!playedStepsRef.current.has(soundKey)) {
          playedStepsRef.current.add(soundKey);
          if (nextStep === 'GO') {
            soundFx.countdownGo();
          } else {
            soundFx.countdownBeep(nextStep);
          }
        }
      }

      if (left > 0) {
        frameId = window.requestAnimationFrame(tick);
      }
    };

    tick();
    return () => {
      cancelled = true;
      window.cancelAnimationFrame(frameId);
    };
  }, [countdownGameId, countdownEndsAt, countdownDurationMs, serverOffsetMs]);

  const game = countdown ? GAME_CATALOG.find((g) => g.id === countdown.gameId) : null;
  const accent = game?.accent || '#F5B841';
  const isGo = step === 'GO';

  return (
    <AnimatePresence>
      {countdown && game && (
        <motion.div
          key={countdownKey}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0, scale: 1.04 }}
          transition={{ duration: 0.22 }}
          className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#090B14]/92 p-6 backdrop-blur-md select-none"
          aria-live="assertive"
        >
          {/* Ambient radial glow */}
          <div
            className="pointer-events-none absolute inset-0 opacity-35 transition-colors duration-300"
            style={{
              background: `radial-gradient(circle at center, ${isGo ? '#F5B841' : accent}55 0%, transparent 62%)`,
            }}
          />

          {/* Compact game preview badge */}
          <motion.div
            initial={{ y: -14, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            transition={{ duration: 0.28 }}
            className="relative z-10 mb-8 flex items-center gap-3 rounded-2xl border border-[#2C3354] bg-[#171B30]/90 px-4 py-2.5 shadow-xl"
          >
            <img
              src={game.coverImage}
              alt={game.title}
              className={`h-10 w-12 rounded-lg object-cover shrink-0 ${game.coverClass || ''}`}
            />
            <div className="text-left min-w-0">
              <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400">
                Préparation de la partie…
              </p>
              <p className="font-display text-base sm:text-lg font-extrabold text-white truncate">
                {game.title}
              </p>
            </div>
          </motion.div>

          {/* Center 3 - 2 - 1 - GO! burst */}
          <div className="relative z-10 flex h-44 sm:h-52 w-full items-center justify-center">
            <AnimatePresence mode="wait">
              {step !== null && (
                <motion.div
                  key={step}
                  initial={{ scale: 1.55, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  exit={{ scale: 0.65, opacity: 0 }}
                  transition={{ type: 'spring', stiffness: 420, damping: 24 }}
                  className="relative flex items-center justify-center"
                >
                  {/* Expanding ripple ring */}
                  <motion.div
                    initial={{ scale: 0.6, opacity: 0.75 }}
                    animate={{ scale: 1.7, opacity: 0 }}
                    transition={{ duration: 0.7, ease: 'easeOut' }}
                    className="absolute h-36 w-36 sm:h-44 sm:w-44 rounded-full border-4"
                    style={{ borderColor: isGo ? '#F5B841' : accent }}
                  />
                  <span
                    className="font-display font-extrabold leading-none tracking-tight"
                    style={{
                      fontSize: isGo ? 'clamp(5.2rem, 22vw, 9rem)' : 'clamp(6.5rem, 26vw, 10.5rem)',
                      color: isGo ? '#F5B841' : '#FFFFFF',
                      textShadow: isGo
                        ? '0 0 42px rgba(245,184,65,0.65), 0 8px 28px rgba(0,0,0,0.6)'
                        : `0 0 38px ${accent}99, 0 8px 28px rgba(0,0,0,0.6)`,
                    }}
                  >
                    {isGo ? 'GO !' : step}
                  </span>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* Smooth loading progress strip */}
          <div className="relative z-10 mt-8 w-56 sm:w-64 space-y-2 text-center">
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#202540]">
              <div
                ref={progressBarRef}
                className="h-full origin-left rounded-full will-change-transform"
                style={{
                  backgroundColor: isGo ? '#F5B841' : accent,
                  transform: 'scaleX(0)',
                }}
              />
            </div>
            <p className="text-xs font-semibold uppercase tracking-widest text-slate-400">
              {isGo ? 'À vous de jouer !' : 'Chargement…'}
            </p>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
