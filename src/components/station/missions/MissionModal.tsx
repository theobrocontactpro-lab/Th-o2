import { memo, useCallback, useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import confetti from 'canvas-confetti';
import { CheckCircle2, X } from 'lucide-react';
import { soundFx } from '../../../lib/sound';
import { MAP_ROOMS, ROOM_NAME_MAP } from '../../../shared/station/mapData';
import { getMissionDef } from '../../../shared/station/missionsData';
import type { MissionId } from '../../../shared/station/types';
import { renderMissionPart1 } from './MissionsPart1';
import { renderMissionPart2 } from './MissionsPart2';

interface MissionModalProps {
  missionId: MissionId;
  isSaboteur: boolean;
  completedCount?: number;
  onClose: () => void;
  onComplete: (missionId: MissionId, proof: Record<string, unknown>) => Promise<string | null>;
}

export const MissionModal = memo(function MissionModal({
  missionId,
  isSaboteur,
  completedCount = 0,
  onClose,
  onComplete,
}: MissionModalProps) {
  const def = getMissionDef(missionId);
  const room = MAP_ROOMS.find((r) => r.id === def.roomId);
  const accent = room?.stripColor || '#38BDF8';
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [shaking, setShaking] = useState(false);
  const doneRef = useRef(false);
  const shakeTimerRef = useRef<number | null>(null);
  const closeTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (shakeTimerRef.current !== null) window.clearTimeout(shakeTimerRef.current);
      if (closeTimerRef.current !== null) window.clearTimeout(closeTimerRef.current);
    };
  }, []);

  const triggerShake = useCallback(() => {
    soundFx.errorBuzz();
    setShaking(false);
    window.requestAnimationFrame(() => setShaking(true));
    if (shakeTimerRef.current !== null) window.clearTimeout(shakeTimerRef.current);
    shakeTimerRef.current = window.setTimeout(() => {
      shakeTimerRef.current = null;
      setShaking(false);
    }, 380);
  }, []);

  const handleWin = useCallback(
    async (proof: Record<string, unknown>) => {
      if (doneRef.current) return;
      doneRef.current = true;
      setDone(true);
      soundFx.missionDone(completedCount);
      confetti({
        particleCount: 28,
        spread: 55,
        origin: { y: 0.52 },
        colors: ['#34D399', '#FACC15', '#38BDF8', '#FFFFFF'],
        disableForReducedMotion: true,
      });
      const err = await onComplete(missionId, proof);
      if (err) {
        doneRef.current = false;
        setDone(false);
        setError(err);
        triggerShake();
      } else {
        if (closeTimerRef.current !== null) window.clearTimeout(closeTimerRef.current);
        closeTimerRef.current = window.setTimeout(() => {
          closeTimerRef.current = null;
          onClose();
        }, 780);
      }
    },
    [completedCount, missionId, onClose, onComplete, triggerShake]
  );

  const content =
    renderMissionPart1(missionId, { onWin: handleWin, onError: triggerShake }) ||
    renderMissionPart2(missionId, { onWin: handleWin, onError: triggerShake });

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2.5 sm:p-4 bg-[#070A16]/90">
      <motion.div
        initial={{ opacity: 0, scale: 0.94, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
        className={`relative w-full max-w-lg max-h-[94dvh] rounded-3xl bg-gradient-to-b from-[#1E2542] to-[#111528] border-2 border-[#39436D] shadow-[0_24px_64px_rgba(0,0,0,0.65)] overflow-hidden flex flex-col ${
          shaking ? 'animate-modal-shake' : ''
        }`}
      >
        {/* Top metallic accent strip matching room color */}
        <div
          className="h-2 w-full shrink-0"
          style={{ background: `linear-gradient(90deg, ${accent}, #FFFFFF66, ${accent})` }}
        />

        {/* Corner hardware bolts */}
        <span aria-hidden="true" className="absolute top-4 left-3.5 w-2.5 h-2.5 rounded-full bg-[#3A4570] border border-[#0B1024] shadow-inner" />
        <span aria-hidden="true" className="absolute top-4 right-3.5 w-2.5 h-2.5 rounded-full bg-[#3A4570] border border-[#0B1024] shadow-inner" />

        <div className="p-4 sm:p-5 overflow-y-auto space-y-3.5">
          {/* Header */}
          <div className="flex items-start justify-between gap-3 pl-2 pr-1">
            <div>
              <p className="text-[11px] font-semibold tracking-wide text-slate-400">
                <span style={{ color: accent }}>{ROOM_NAME_MAP[def.roomId]}</span>
                <span aria-hidden="true"> · </span>
                Mission {def.number}
                <span aria-hidden="true"> · </span>
                {def.durationHint}
              </p>
              <h2 className="font-display text-lg sm:text-xl font-extrabold text-white mt-0.5">
                {def.title}
              </h2>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Fermer la mission"
              className="min-w-[38px] min-h-[38px] rounded-xl bg-[#0B1024]/80 hover:bg-[#E5484D] border border-[#39436D] text-slate-300 hover:text-white flex items-center justify-center transition shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <p className="text-xs sm:text-sm text-slate-200 leading-relaxed bg-[#0B1024]/55 border border-[#2C3354] rounded-xl px-3.5 py-2">
            {def.instruction}
          </p>

          {isSaboteur && (
            <p className="text-xs text-[#FF8270] bg-[#FF6B57]/12 border border-[#FF6B57]/35 rounded-xl px-3 py-1.5">
              Mode Saboteur : cette mission est simulée et ne fait pas progresser la barre collective.
            </p>
          )}

          {/* Hardware recessed mini-game viewport */}
          {done ? (
            <div className="relative py-10 rounded-2xl bg-[#061816] border-2 border-[#34D399]/70 flex flex-col items-center justify-center gap-2 text-[#34D399] overflow-hidden">
              <div className="animate-stamp-slam inline-flex items-center gap-2 rounded-xl border-4 border-[#34D399] bg-[#0B2D26]/90 px-5 py-2 shadow-lg">
                <CheckCircle2 className="w-8 h-8 text-[#34D399]" />
                <span className="font-display text-2xl sm:text-3xl font-extrabold tracking-widest uppercase text-[#34D399]">
                  VALIDÉ !
                </span>
              </div>
              <span className="text-xs font-semibold text-emerald-200 mt-1">Mission accomplie</span>
            </div>
          ) : (
            <div className="rounded-2xl bg-[#0A0E1F] border-2 border-[#2A3358] shadow-inner p-3.5 sm:p-4">
              {content}
            </div>
          )}

          {error && <p className="text-xs text-[#FB7185] text-center font-semibold">{error}</p>}

          {!done && (
            <button
              type="button"
              onClick={onClose}
              className="w-full min-h-[38px] rounded-xl bg-[#202540] hover:bg-[#2E365C] border border-[#2C3354] text-xs font-semibold text-slate-300 transition"
            >
              Fermer sans valider
            </button>
          )}
        </div>
      </motion.div>
    </div>
  );
});
