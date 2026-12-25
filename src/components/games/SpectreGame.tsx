import { useCallback, useEffect, useRef, useState, type FormEvent, type PointerEvent as ReactPointerEvent } from 'react';
import { motion, useMotionValue, useSpring } from 'framer-motion';
import { ArrowRight, Check, Eye, Mic, Send } from 'lucide-react';
import type { PlayerPublic, SpectrePublicState } from '../../shared/types';
import { soundFx } from '../../lib/sound';
import { TimerBar } from '../ui/TimerBar';
import { PlayerAvatar } from '../ui/PlayerAvatar';
import { StatusBanner } from '../ui/StatusBanner';
import { PhaseBanner } from '../ui/PhaseBanner';

interface SpectreGameProps {
  game: SpectrePublicState;
  players: PlayerPublic[];
  myPlayerId: string;
  isHost: boolean;
  serverOffsetMs: number;
  onSubmitClue: (mode: 'text' | 'oral', clue?: string) => Promise<string | null>;
  onSubmitGuess: (value: number) => Promise<string | null>;
  onNextRound: () => void;
}

function valueToAngle(val: number): number {
  // Maps 1..10 to -82deg .. +82deg
  return -82 + ((val - 1) / 9) * 164;
}

function polarToCartesian(cx: number, cy: number, r: number, angleDeg: number) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return {
    x: cx + r * Math.cos(rad),
    y: cy + r * Math.sin(rad),
  };
}

interface DialProps {
  needleValue: number | null;
  targetValue: number | null;
  revealCurtain?: boolean;
  interactive?: boolean;
  onPickValue?: (val: number) => void;
  markers?: Array<{ player: PlayerPublic; value: number }>;
  scale: { left: string; right: string };
}

function SpectreNeedle({ value, cx, cy, r }: { value: number; cx: number; cy: number; r: number }) {
  const gRef = useRef<SVGGElement | null>(null);
  const angleMv = useMotionValue(valueToAngle(value));
  const smoothAngle = useSpring(angleMv, { stiffness: 190, damping: 20 });

  useEffect(() => {
    angleMv.set(valueToAngle(value));
  }, [value, angleMv]);

  useEffect(() => {
    const apply = (a: number) => {
      gRef.current?.setAttribute('transform', `rotate(${a.toFixed(2)} ${cx} ${cy})`);
    };
    apply(smoothAngle.get());
    return smoothAngle.on('change', apply);
  }, [smoothAngle, cx, cy]);

  return (
    <g ref={gRef} transform={`rotate(${valueToAngle(value).toFixed(2)} ${cx} ${cy})`}>
      <polygon
        points={`${cx - 6},${cy} ${cx + 6},${cy} ${cx},${cy - r + 22}`}
        fill="#F8FAFC"
        stroke="#0E101E"
        strokeWidth="2.5"
        strokeLinejoin="round"
      />
      <circle cx={cx} cy={cy - r + 27} r="3.5" fill="#F5B841" />
    </g>
  );
}

function SpectreDial({
  needleValue,
  targetValue,
  revealCurtain = false,
  interactive = false,
  onPickValue,
  markers = [],
  scale,
}: DialProps) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const draggingRef = useRef(false);
  const cx = 220;
  const cy = 205;
  const r = 152;

  const arcStart = polarToCartesian(cx, cy, r, -86);
  const arcEnd = polarToCartesian(cx, cy, r, 86);
  const arcPath = `M ${arcStart.x} ${arcStart.y} A ${r} ${r} 0 0 1 ${arcEnd.x} ${arcEnd.y}`;

  const pickFromClientPoint = useCallback(
    (clientX: number, clientY: number) => {
      if (!interactive || !onPickValue || !svgRef.current) return;
      const rect = svgRef.current.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const sx = -8 + ((clientX - rect.left) / rect.width) * 456;
      const sy = -14 + ((clientY - rect.top) / rect.height) * 260;
      const dx = sx - cx;
      const dy = sy - cy;
      if (Math.hypot(dx, dy) < 18) return;
      let angleDeg = (Math.atan2(dy, dx) * 180) / Math.PI + 90;
      if (angleDeg > 180) angleDeg -= 360;
      const clamped = Math.max(-82, Math.min(82, angleDeg));
      const val = Math.round(1 + ((clamped + 82) / 164) * 9);
      onPickValue(Math.max(1, Math.min(10, val)));
    },
    [interactive, onPickValue]
  );

  const handlePointerDown = (e: ReactPointerEvent<SVGSVGElement>) => {
    if (!interactive) return;
    draggingRef.current = true;
    e.currentTarget.setPointerCapture(e.pointerId);
    pickFromClientPoint(e.clientX, e.clientY);
  };

  const handlePointerMove = (e: ReactPointerEvent<SVGSVGElement>) => {
    if (!interactive || !draggingRef.current) return;
    pickFromClientPoint(e.clientX, e.clientY);
  };

  const handlePointerUp = () => {
    draggingRef.current = false;
  };

  return (
    <div className="w-full max-w-xl mx-auto">
      <div className="relative overflow-hidden rounded-2xl">
        <svg
          ref={svgRef}
          viewBox="-8 -14 456 260"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          className={`w-full h-auto block select-none ${
            interactive ? 'cursor-pointer touch-none' : ''
          }`}
          aria-label="Jauge Le Spectre de 1 à 10"
        >
          <defs>
            <linearGradient id="spectreArcGrad" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#FF6B57" />
              <stop offset="50%" stopColor="#F5B841" />
              <stop offset="100%" stopColor="#34D399" />
            </linearGradient>
          </defs>

          {/* Outer wooden/brass inspired ring */}
          <path
            d={arcPath}
            fill="none"
            stroke="#202540"
            strokeWidth="36"
            strokeLinecap="round"
          />
          <path
            d={arcPath}
            fill="none"
            stroke="url(#spectreArcGrad)"
            strokeWidth="20"
            strokeLinecap="round"
          />

          {/* Target wedge highlight when known (Voyant or reveal) */}
          {targetValue !== null && (
            <>
              {[-1, 0, 1].map((offset) => {
                const v = targetValue + offset;
                if (v < 1 || v > 10) return null;
                const angle = valueToAngle(v);
                const pos = polarToCartesian(cx, cy, r, angle);
                return (
                  <circle
                    key={v}
                    cx={pos.x}
                    cy={pos.y}
                    r={offset === 0 ? 15 : 9}
                    fill={offset === 0 ? '#FFFFFF' : 'rgba(255,255,255,0.45)'}
                    stroke="#0E101E"
                    strokeWidth={offset === 0 ? 3 : 2}
                  />
                );
              })}
            </>
          )}

          {/* Tick labels 1..10 */}
          {Array.from({ length: 10 }, (_, idx) => {
            const val = idx + 1;
            const angle = valueToAngle(val);
            const pos = polarToCartesian(cx, cy, r - 36, angle);
            const isTarget = targetValue === val;
            return (
              <text
                key={val}
                x={pos.x}
                y={pos.y + 4}
                textAnchor="middle"
                className="font-mono tabular-nums pointer-events-none"
                fill={isTarget ? '#F5B841' : '#94A3B8'}
                fontSize={isTarget ? '16' : '12'}
                fontWeight={isTarget ? '700' : '600'}
              >
                {val}
              </text>
            );
          })}

          {/* Bulletproof SVG-native rotating Needle */}
          {needleValue !== null && (
            <SpectreNeedle value={needleValue} cx={cx} cy={cy} r={r} />
          )}

          {/* Pivot hub */}
          <circle cx={cx} cy={cy} r="22" fill="#171B30" stroke="#F5B841" strokeWidth="4" />
          <text
            x={cx}
            y={cy + 6}
            textAnchor="middle"
            fill="#FFFFFF"
            fontSize="16"
            fontWeight="800"
            className="font-mono tabular-nums pointer-events-none"
          >
            {targetValue ?? needleValue ?? '?'}
          </text>

          {/* Reveal markers for other players */}
          {markers.map((m, idx) => {
            const angle = valueToAngle(m.value);
            const sameBefore = markers.slice(0, idx).filter((x) => x.value === m.value).length;
            const rad = Math.min(r + 28 + sameBefore * 20, 198);
            const pos = polarToCartesian(cx, cy, rad, angle);
            return (
              <motion.g
                key={m.player.id}
                initial={{ opacity: 0, scale: 0.4 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ delay: 0.18 + idx * 0.06, type: 'spring', stiffness: 220, damping: 18 }}
              >
                <circle cx={pos.x} cy={pos.y} r="13" fill="#171B30" stroke={m.player.color} strokeWidth="2.5" />
                <text x={pos.x} y={pos.y + 5} textAnchor="middle" fontSize="13">
                  {m.player.avatar}
                </text>
              </motion.g>
            );
          })}
        </svg>

        {/* Properly clipped sliding curtain revealing the target zone */}
        {revealCurtain && (
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 flex overflow-hidden rounded-2xl">
            <motion.div
              className="w-1/2 h-full bg-[#0E101E] border-r border-[#2C3354]"
              initial={{ x: '0%' }}
              animate={{ x: '-102%' }}
              transition={{ duration: 0.95, ease: [0.22, 1, 0.36, 1] }}
            />
            <motion.div
              className="w-1/2 h-full bg-[#0E101E] border-l border-[#2C3354]"
              initial={{ x: '0%' }}
              animate={{ x: '102%' }}
              transition={{ duration: 0.95, ease: [0.22, 1, 0.36, 1] }}
            />
          </div>
        )}
      </div>

      {/* Extremes labels */}
      <div className="grid grid-cols-2 gap-4 mt-2 px-2">
        <div className="text-left">
          <p className="text-xs font-mono tabular-nums font-bold text-[#FF6B57]">1</p>
          <p className="text-sm sm:text-base font-bold text-white leading-snug">{scale.left}</p>
        </div>
        <div className="text-right">
          <p className="text-xs font-mono tabular-nums font-bold text-[#34D399]">10</p>
          <p className="text-sm sm:text-base font-bold text-white leading-snug">{scale.right}</p>
        </div>
      </div>
    </div>
  );
}

export function SpectreGame({
  game,
  players,
  myPlayerId,
  isHost,
  serverOffsetMs,
  onSubmitClue,
  onSubmitGuess,
  onNextRound,
}: SpectreGameProps) {
  const isVoyant = game.voyantId === myPlayerId;
  const voyant = players.find((p) => p.id === game.voyantId);
  const guessersCount = players.filter((p) => p.connected && p.id !== game.voyantId).length;

  const [clueInput, setClueInput] = useState('');
  const [clueError, setClueError] = useState<string | null>(null);
  const [draftGuess, setDraftGuess] = useState<number>(5);
  const [busy, setBusy] = useState(false);
  const gaugeCardRef = useRef<HTMLDivElement | null>(null);
  const lastWheelStepAtRef = useRef(0);

  const selectGuess = useCallback((val: number) => {
    const clamped = Math.max(1, Math.min(10, val));
    setDraftGuess((prev) => {
      if (prev === clamped) return prev;
      soundFx.dialClick(clamped);
      const prox = 1 - Math.abs(clamped - 5.5) / 4.5;
      soundFx.spectreProximity(Math.max(0, Math.min(1, prox)));
      return clamped;
    });
  }, []);

  useEffect(() => {
    setClueInput('');
    setClueError(null);
    setDraftGuess(5);
    if (isVoyant && game.phase === 'clue') {
      soundFx.turnStart();
    }
  }, [game.round, game.voyantId, isVoyant, game.phase]);

  useEffect(() => {
    if (game.phase !== 'round_result') return;
    soundFx.drumroll();
    const t = window.setTimeout(() => soundFx.reveal(), 320);
    return () => window.clearTimeout(t);
  }, [game.phase]);

  // Allow adjusting the needle with the mouse wheel anywhere on the gauge card
  useEffect(() => {
    const el = gaugeCardRef.current;
    if (!el || game.phase !== 'guessing' || isVoyant) return;
    const onWheel = (e: WheelEvent) => {
      const delta = Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
      if (Math.abs(delta) < 4) return;
      e.preventDefault();
      const now = performance.now();
      if (now - lastWheelStepAtRef.current < 45) return;
      lastWheelStepAtRef.current = now;
      const step = delta < 0 ? 1 : -1;
      setDraftGuess((prev) => {
        const next = Math.max(1, Math.min(10, prev + step));
        if (next !== prev) {
          soundFx.dialClick(next);
          const prox = 1 - Math.abs(next - 5.5) / 4.5;
          soundFx.spectreProximity(Math.max(0, Math.min(1, prox)));
        }
        return next;
      });
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [game.phase, isVoyant]);

  const handleTextClue = async (e: FormEvent) => {
    e.preventDefault();
    setClueError(null);
    setBusy(true);
    const err = await onSubmitClue('text', clueInput);
    setBusy(false);
    if (err) setClueError(err);
    else soundFx.lock();
  };

  const handleOralClue = async () => {
    setClueError(null);
    setBusy(true);
    const err = await onSubmitClue('oral');
    setBusy(false);
    if (err) setClueError(err);
    else soundFx.lock();
  };

  const handleConfirmGuess = async () => {
    setBusy(true);
    await onSubmitGuess(draftGuess);
    soundFx.pop();
    setBusy(false);
  };

  const revealMarkers =
    game.phase === 'round_result' && game.guesses
      ? players
          .filter((p) => p.id !== game.voyantId && game.guesses?.[p.id] !== undefined)
          .map((p) => ({ player: p, value: game.guesses![p.id] }))
      : [];

  return (
    <div className="w-full max-w-4xl mx-auto px-3 sm:px-4 pt-3 pb-[calc(1.5rem+env(safe-area-inset-bottom))] sm:py-6 space-y-4 sm:space-y-5">
      <PhaseBanner
        phaseKey={`spec-${game.round}-${game.phase}`}
        label={
          game.phase === 'clue'
            ? `MANCHE ${game.round} · INDICE`
            : game.phase === 'guessing'
              ? 'PLACEZ LE CURSEUR !'
              : 'RÉVÉLATION !'
        }
        accent={game.phase === 'round_result' ? '#34D399' : '#F5B841'}
      />
      <div className="flex items-center justify-between gap-3">
        <p className="text-xs sm:text-sm text-slate-400">
          Le Spectre · Manche <span className="font-mono tabular-nums text-white font-semibold">{game.round}/{game.totalRounds}</span>
        </p>
        <p className="text-xs sm:text-sm text-slate-300 flex items-center gap-1.5">
          <Eye className="w-4 h-4 text-[#F5B841]" />
          Voyant : <strong style={{ color: voyant?.color }}>{voyant?.avatar} {voyant?.name}</strong>
        </p>
      </div>

      {game.phase === 'clue' && (
        <StatusBanner
          tone={isVoyant ? 'active' : 'waiting'}
          message={
            isVoyant
              ? `Cible secrète : ${game.target}/10. Donne un indice aux autres joueurs !`
              : `${voyant?.name || 'Le Voyant'} réfléchit à son indice...`
          }
        />
      )}
      {game.phase === 'guessing' && (
        <StatusBanner
          tone={!isVoyant && game.myGuess === null ? 'active' : 'waiting'}
          message={
            isVoyant
              ? 'Les autres joueurs placent leur curseur...'
              : game.myGuess !== null
                ? `Estimation verrouillée à ${game.myGuess}/10. En attente des autres...`
                : 'Déplace le curseur et valide ton estimation !'
          }
          rightText={`${game.submittedIds.length}/${guessersCount} validés`}
        />
      )}
      {game.phase === 'round_result' && (
        <StatusBanner
          tone="success"
          message={`La cible réelle était ${game.target}/10 !`}
        />
      )}

      {game.phase === 'guessing' && (
        <TimerBar
          endsAt={game.phaseEndsAt}
          durationMs={game.phaseDurationMs}
          serverOffsetMs={serverOffsetMs}
          label="Temps pour valider"
        />
      )}

      {/* Clue Display once submitted */}
      {game.phase !== 'clue' && game.clue && (
        <div className="rounded-2xl bg-[#202540] border border-[#F5B841]/40 px-5 py-3.5 text-center">
          <p className="text-xs text-[#F5B841] font-medium mb-0.5">
            Indice de {voyant?.name}
          </p>
          <p className="text-xl sm:text-2xl font-extrabold text-white">
            « {game.clue} »
          </p>
        </div>
      )}

      {/* Main Gauge Card */}
      <div
        ref={gaugeCardRef}
        className="rounded-3xl bg-[#171B30] border border-[#2C3354] p-5 sm:p-8 space-y-6"
      >
        <SpectreDial
          needleValue={
            game.phase === 'round_result'
              ? game.target
              : isVoyant
                ? game.target
                : game.phase === 'guessing'
                  ? draftGuess
                  : null
          }
          targetValue={isVoyant || game.phase === 'round_result' ? game.target : null}
          revealCurtain={game.phase === 'round_result'}
          interactive={game.phase === 'guessing' && !isVoyant}
          onPickValue={selectGuess}
          markers={revealMarkers}
          scale={game.scale}
        />

        {/* PHASE 1: Voyant Clue Controls */}
        {game.phase === 'clue' && isVoyant && (
          <div className="pt-4 border-t border-[#2C3354] space-y-4">
            <form onSubmit={handleTextClue} className="flex flex-col sm:flex-row gap-2.5">
              <input
                type="text"
                value={clueInput}
                onChange={(e) => setClueInput(e.target.value)}
                onFocus={(e) => e.currentTarget.scrollIntoView({ behavior: 'smooth', block: 'center' })}
                maxLength={80}
                enterKeyHint="send"
                placeholder="Ex : Un canard en plastique, le café tiède..."
                className="flex-1 min-h-[48px] px-4 rounded-xl bg-[#0E101E] border border-[#2C3354] text-white placeholder-slate-500 text-sm sm:text-base focus:outline-none focus:border-[#F5B841]"
              />
              <button
                type="submit"
                disabled={busy || clueInput.trim().length === 0}
                className="min-h-[48px] px-5 rounded-xl bg-[#F5B841] hover:bg-[#F7C663] disabled:opacity-45 text-[#0E101E] font-extrabold text-sm flex items-center justify-center gap-2 whitespace-nowrap transition-colors"
              >
                <Send className="w-4 h-4" />
                Envoyer l’indice
              </button>
            </form>
            {clueError && <p className="text-xs text-[#FB7185]">{clueError}</p>}

            <div className="flex items-center justify-center">
              <button
                type="button"
                disabled={busy}
                onClick={handleOralClue}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-[#202540] hover:bg-[#2A3154] border border-[#2C3354] text-sm font-semibold text-slate-200 flex items-center gap-2 transition-colors"
              >
                <Mic className="w-4 h-4 text-[#F5B841]" />
                J’ai donné mon indice à l’oral
              </button>
            </div>
          </div>
        )}

        {/* PHASE 2: Guessers Slider + Quick Tap Buttons */}
        {game.phase === 'guessing' && !isVoyant && (
          <div className="pt-4 border-t border-[#2C3354] space-y-5">
            <div className="space-y-3">
              <input
                type="range"
                min={1}
                max={10}
                step={1}
                value={draftGuess}
                onChange={(e) => selectGuess(Number(e.target.value))}
                className="spectre-slider"
                aria-label="Choisir une valeur entre 1 et 10"
              />
              <p className="hidden sm:block text-center text-[11px] text-slate-400">
                Molette de la souris, clic/glisser sur la jauge ou curseur
              </p>
              <div className="grid grid-cols-5 sm:grid-cols-10 gap-2 sm:gap-1.5">
                {Array.from({ length: 10 }, (_, idx) => {
                  const val = idx + 1;
                  const active = draftGuess === val;
                  return (
                    <button
                      key={val}
                      type="button"
                      onClick={() => selectGuess(val)}
                      className={`min-h-[48px] sm:min-h-[44px] rounded-xl font-mono tabular-nums text-base sm:text-sm font-bold transition-all active:scale-95 ${
                        active
                          ? 'bg-white text-[#0E101E] shadow-md scale-105'
                          : 'bg-[#0E101E] text-slate-300 hover:bg-[#202540]'
                      }`}
                    >
                      {val}
                    </button>
                  );
                })}
              </div>
            </div>

            <button
              type="button"
              disabled={busy}
              onClick={handleConfirmGuess}
              className="w-full min-h-[50px] rounded-xl bg-[#FF6B57] hover:bg-[#FF8270] text-[#0E101E] font-extrabold text-base flex items-center justify-center gap-2 transition-colors"
            >
              <Check className="w-5 h-5" />
              {game.myGuess === draftGuess
                ? `Validé (${draftGuess}/10)`
                : game.myGuess !== null
                  ? `Mettre à jour (${draftGuess}/10)`
                  : `Valider ${draftGuess}/10`}
            </button>
          </div>
        )}

        {/* PHASE 3: Round Results Breakdown */}
        {game.phase === 'round_result' && (
          <div className="pt-5 border-t border-[#2C3354] space-y-4">
            <div className="divide-y divide-[#2C3354]/70">
              {players.map((p) => {
                const isV = p.id === game.voyantId;
                const g = game.guesses?.[p.id];
                const dist = g !== undefined && game.target !== null ? Math.abs(g - game.target) : null;
                const delta = game.roundDeltas?.[p.id] ?? 0;
                return (
                  <div key={p.id} className="flex items-center justify-between py-2.5 gap-3 text-sm">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <PlayerAvatar
                        avatar={p.avatar}
                        photoUrl={p.photoUrl}
                        frame={p.avatarFrame}
                        photoFilter={p.photoFilter}
                        isLeader={p.isLeader}
                        color={p.color}
                        name={p.name}
                        size="sm"
                      />
                      <div className="min-w-0">
                        <p className="font-semibold text-white truncate">
                          {p.name} {isV && <span className="text-[#F5B841] text-xs">(Voyant)</span>}
                        </p>
                        <p className="text-xs text-slate-400">
                          {isV
                            ? `+1 pt par joueur à ±1 de la cible`
                            : g === undefined
                              ? 'Pas de réponse'
                              : dist === 0
                                ? `Choix ${g} · Pile dans le mille !`
                                : `Choix ${g} · Écart de ${dist}`}
                        </p>
                      </div>
                    </div>
                    <span className="relative inline-flex items-center gap-1 shrink-0">
                      {dist === 0 && (
                        <span aria-hidden="true" className="animate-gold-sparkle text-base">✨</span>
                      )}
                      <span
                        className={`font-mono tabular-nums font-bold text-base ${
                          delta > 0 ? 'text-[#34D399]' : 'text-slate-500'
                        }`}
                      >
                        +{delta}
                      </span>
                    </span>
                  </div>
                );
              })}
            </div>

            {isHost ? (
              <button
                onClick={onNextRound}
                className="w-full min-h-[48px] rounded-xl bg-[#FF6B57] hover:bg-[#FF8270] text-[#0E101E] font-extrabold text-sm flex items-center justify-center gap-2 transition-colors"
              >
                {game.round >= game.totalRounds ? 'Voir le podium final' : 'Manche suivante'}
                <ArrowRight className="w-4 h-4" />
              </button>
            ) : (
              <p className="text-xs text-center text-slate-400">
                En attente de l’hôte pour la manche suivante...
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
