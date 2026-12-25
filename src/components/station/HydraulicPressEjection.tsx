import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { soundFx } from '../../lib/sound';
import type { StationColorId, StationSkinId } from '../../shared/station/types';
import { AstronautAvatar } from './AstronautAvatar';

interface HydraulicPressEjectionProps {
  ejectedName: string | null;
  colorId: StationColorId | null;
  skinId: StationSkinId | null;
  avatar: string | null;
  avatarPhotoUrl?: string | null;
  wasSaboteur: boolean | null; // null if confirmEjects is off
  tie: boolean;
  skipped: boolean;
}

const SHARDS = [
  { x: -120, y: -95, r: -140, size: 16, delay: 0 },
  { x: 115, y: -88, r: 160, size: 14, delay: 0.02 },
  { x: -85, y: -135, r: 95, size: 12, delay: 0.04 },
  { x: 88, y: -128, r: -120, size: 15, delay: 0.01 },
  { x: -155, y: -32, r: -210, size: 18, delay: 0.03 },
  { x: 152, y: -26, r: 195, size: 17, delay: 0.02 },
  { x: -64, y: 20, r: -75, size: 11, delay: 0.05 },
  { x: 68, y: 24, r: 110, size: 13, delay: 0.04 },
  { x: -130, y: 12, r: 130, size: 10, delay: 0.03 },
  { x: 126, y: 8, r: -95, size: 12, delay: 0.01 },
];

export function HydraulicPressEjection({
  ejectedName,
  colorId,
  skinId,
  avatar,
  avatarPhotoUrl,
  wasSaboteur,
  tie,
  skipped,
}: HydraulicPressEjectionProps) {
  const [stage, setStage] = useState<'ready' | 'crush' | 'lift'>('ready');
  const [typedLen, setTypedLen] = useState(0);

  const verdictLine =
    wasSaboteur === true
      ? 'C’était un Saboteur !'
      : wasSaboteur === false
        ? 'C’était un Villageois.'
        : 'Rôle secret (confirmation désactivée)';

  useEffect(() => {
    if (!ejectedName) return;
    setStage('ready');
    setTypedLen(0);
    soundFx.hydraulicPress();
    const t1 = window.setTimeout(() => {
      setStage('crush');
      soundFx.glassShatter();
      soundFx.steamHiss();
    }, 1150);
    const t2 = window.setTimeout(() => {
      setStage('lift');
    }, 2450);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, [ejectedName]);

  useEffect(() => {
    if (stage !== 'lift' || !ejectedName) return;
    setTypedLen(0);
    let i = 0;
    const t = window.setInterval(() => {
      i += 1;
      setTypedLen(i);
      if (i % 2 === 1) soundFx.typewriterTick();
      if (i >= verdictLine.length) {
        window.clearInterval(t);
      }
    }, 34);
    return () => window.clearInterval(t);
  }, [stage, ejectedName, verdictLine]);

  if (!ejectedName) {
    return (
      <div className="relative w-full rounded-2xl bg-[#0B1024] border-2 border-[#2C3354] p-4 sm:p-5 text-center space-y-1.5 overflow-hidden">
        <div
          className="h-2.5 w-full rounded-full opacity-45 mb-2"
          style={{
            backgroundImage:
              'repeating-linear-gradient(-45deg, #FACC15, #FACC15 12px, #111827 12px, #111827 24px)',
          }}
        />
        <p className="font-display text-xl sm:text-2xl font-extrabold text-white">
          {tie ? 'Égalité — presse en pause' : 'Vote passé — presse en pause'}
        </p>
        <p className="text-xs sm:text-sm text-slate-400">
          {skipped
            ? 'Personne n’est placé sous la presse hydraulique.'
            : 'Les votes sont ex æquo : aucun joueur n’est écrasé.'}
        </p>
      </div>
    );
  }

  return (
    <motion.div
      animate={
        stage === 'crush'
          ? { x: [0, -10, 10, -7, 7, -3, 3, 0], y: [0, 6, -4, 4, -2, 0] }
          : { x: 0, y: 0 }
      }
      transition={{ duration: 0.45 }}
      className="relative w-full h-56 sm:h-64 rounded-2xl bg-gradient-to-b from-[#0E1324] via-[#171C30] to-[#0B0F1E] border-2 border-[#EF4444]/65 overflow-hidden flex flex-col items-center justify-end shadow-inner"
    >
      {/* Subtle industrial warning beacon glow */}
      <motion.div
        animate={{ opacity: [0.15, 0.42, 0.15] }}
        transition={{ duration: 0.9, repeat: Infinity }}
        className="pointer-events-none absolute inset-x-0 top-0 h-20 bg-gradient-to-b from-[#EF4444]/35 to-transparent"
      />

      {/* Side vertical guide rails */}
      <div className="pointer-events-none absolute inset-y-0 left-6 sm:left-12 w-3 bg-gradient-to-r from-[#1E293B] via-[#64748B] to-[#0F172A] opacity-80" />
      <div className="pointer-events-none absolute inset-y-0 right-6 sm:right-12 w-3 bg-gradient-to-r from-[#0F172A] via-[#64748B] to-[#1E293B] opacity-80" />

      {/* Heavy Hydraulic Piston descending from top */}
      <motion.div
        initial={{ y: -155 }}
        animate={
          stage === 'ready'
            ? { y: -102 }
            : stage === 'crush'
              ? { y: 40 }
              : { y: -118 }
        }
        transition={
          stage === 'ready'
            ? { duration: 0.95, ease: 'easeInOut' }
            : stage === 'crush'
              ? { duration: 0.18, ease: [0.6, 0.04, 0.98, 0.34] }
              : { duration: 0.85, ease: [0.16, 1, 0.3, 1] }
        }
        className="absolute top-0 left-1/2 -translate-x-1/2 z-20 flex flex-col items-center pointer-events-none"
      >
        {/* Chrome hydraulic shaft */}
        <div className="w-12 sm:w-16 h-24 bg-gradient-to-r from-[#475569] via-[#E2E8F0] to-[#334155] border-x-2 border-[#0F172A] shadow-xl" />
        {/* Piston heavy head block */}
        <div className="w-44 sm:w-56 h-12 rounded-b-xl bg-gradient-to-b from-[#334155] to-[#1E293B] border-2 border-[#0F172A] shadow-2xl overflow-hidden flex flex-col justify-end">
          <div
            className="h-3.5 w-full"
            style={{
              backgroundImage:
                'repeating-linear-gradient(-45deg, #FACC15, #FACC15 10px, #111827 10px, #111827 20px)',
            }}
          />
          <div className="h-2.5 w-full bg-[#94A3B8]" />
        </div>
      </motion.div>

      {/* Steam puffs bursting on crush */}
      {stage === 'crush' && (
        <>
          <motion.div
            initial={{ opacity: 0.9, x: 0, scale: 0.5 }}
            animate={{ opacity: 0, x: -135, scale: 1.9 }}
            transition={{ duration: 0.65, ease: 'easeOut' }}
            className="pointer-events-none absolute bottom-12 left-1/2 w-16 h-10 rounded-full bg-slate-200/70 blur-md z-30"
          />
          <motion.div
            initial={{ opacity: 0.9, x: 0, scale: 0.5 }}
            animate={{ opacity: 0, x: 135, scale: 1.9 }}
            transition={{ duration: 0.65, ease: 'easeOut' }}
            className="pointer-events-none absolute bottom-12 left-1/2 w-16 h-10 rounded-full bg-slate-200/70 blur-md z-30"
          />
        </>
      )}

      {/* Flying glass shard explosion on impact */}
      {(stage === 'crush' || stage === 'lift') &&
        SHARDS.map((s, i) => (
          <motion.div
            key={i}
            initial={{ x: 0, y: 0, opacity: 1, rotate: 0, scale: 1 }}
            animate={{ x: s.x, y: s.y, opacity: 0, rotate: s.r, scale: 0.35 }}
            transition={{ duration: 0.72, delay: s.delay, ease: 'easeOut' }}
            className="pointer-events-none absolute bottom-16 left-1/2 z-30"
            style={{
              width: 0,
              height: 0,
              borderLeft: `${s.size * 0.6}px solid transparent`,
              borderRight: `${s.size * 0.6}px solid transparent`,
              borderBottom: `${s.size}px solid ${i % 2 === 0 ? '#E2E8F0' : '#0F172A'}`,
            }}
          />
        ))}

      {/* Suspect Glass Orb on Anvil */}
      <motion.div
        animate={
          stage === 'ready'
            ? { x: [0, -2, 2, -3, 3, 0], scaleY: 1 }
            : stage === 'crush'
              ? { scaleY: 0.42, scaleX: 1.48, y: 12 }
              : { scaleY: 1, scaleX: 1, y: 6 }
        }
        transition={
          stage === 'ready'
            ? { duration: 0.32, repeat: Infinity }
            : { duration: 0.16, ease: 'easeOut' }
        }
        className="relative z-10 mb-8"
      >
        <AstronautAvatar
          colorId={colorId || 'rouge'}
          skinId={skinId || 'none'}
          avatar={avatar || '🦊'}
          avatarPhotoUrl={avatarPhotoUrl || undefined}
          size={86}
          fallen={stage !== 'ready'}
        />
      </motion.div>

      {/* Bottom Steel Anvil Base */}
      <div className="relative z-10 w-full h-11 bg-gradient-to-b from-[#334155] to-[#0F172A] border-t-4 border-[#64748B] flex items-center justify-center">
        <div
          className="h-2.5 w-64 rounded-full opacity-90"
          style={{
            backgroundImage:
              'repeating-linear-gradient(45deg, #FACC15, #FACC15 10px, #111827 10px, #111827 20px)',
          }}
        />
      </div>

      {/* Verdict Overlay after piston lifts */}
      {stage === 'lift' && (
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35 }}
          className="absolute inset-x-0 top-3 z-30 flex flex-col items-center text-center px-3"
        >
          <p className="font-display text-xl sm:text-2xl font-extrabold text-white drop-shadow-[0_2px_8px_rgba(0,0,0,0.9)]">
            {ejectedName} a été écrasé !
          </p>
          <p
            className={`text-xs sm:text-sm font-bold px-3 py-0.5 rounded-full mt-1 ${
              wasSaboteur === true
                ? 'bg-[#FF6B57]/90 text-[#0B1024]'
                : wasSaboteur === false
                  ? 'bg-[#34D399]/90 text-[#0B1024]'
                  : 'bg-[#1E293B]/90 text-slate-200'
            }`}
          >
            {verdictLine.slice(0, typedLen)}
            {typedLen < verdictLine.length && (
              <span aria-hidden="true" className="inline-block w-1.5 h-3.5 bg-current ml-0.5 align-middle animate-pulse" />
            )}
          </p>
        </motion.div>
      )}
    </motion.div>
  );
}
