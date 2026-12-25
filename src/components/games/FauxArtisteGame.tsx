import { useCallback, useEffect, useRef, useState, type FormEvent, type PointerEvent as ReactPointerEvent } from 'react';
import { motion } from 'framer-motion';
import { PlayerAvatar } from '../ui/PlayerAvatar';
import {
  ArrowRight,
  Check,
  Download,
  Eye,
  EyeOff,
  Paintbrush,
  Search,
  Send,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';
import type { FauxArtistePublicState, PlayerPublic, StrokePoint } from '../../shared/types';
import { getSocket } from '../../lib/socket';
import { soundFx } from '../../lib/sound';
import { TimerBar } from '../ui/TimerBar';
import { StatusBanner } from '../ui/StatusBanner';
import { PhaseBanner } from '../ui/PhaseBanner';

interface FauxArtisteGameProps {
  game: FauxArtistePublicState;
  players: PlayerPublic[];
  myPlayerId: string;
  isHost: boolean;
  serverOffsetMs: number;
  onStrokeCommit: (points: StrokePoint[]) => Promise<string | null>;
  onSkipReveal: () => void;
  onVote: (targetPlayerId: string) => Promise<string | null>;
  onSubmitGuess: (guess: string) => Promise<string | null>;
  onNextRound: () => void;
}

const CANVAS_W = 800;
const CANVAS_H = 600;

function drawStrokeOnCtx(
  ctx: CanvasRenderingContext2D,
  points: StrokePoint[],
  color: string,
  w: number,
  h: number
) {
  if (points.length === 0) return;
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 6;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (points.length === 1) {
    ctx.beginPath();
    ctx.arc(points[0].x * w, points[0].y * h, 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }

  ctx.beginPath();
  ctx.moveTo(points[0].x * w, points[0].y * h);
  for (let i = 1; i < points.length - 1; i++) {
    const xc = ((points[i].x + points[i + 1].x) / 2) * w;
    const yc = ((points[i].y + points[i + 1].y) / 2) * h;
    ctx.quadraticCurveTo(points[i].x * w, points[i].y * h, xc, yc);
  }
  const last = points[points.length - 1];
  ctx.lineTo(last.x * w, last.y * h);
  ctx.stroke();
  ctx.restore();
}

export function FauxArtisteGame({
  game,
  players,
  myPlayerId,
  isHost,
  serverOffsetMs,
  onStrokeCommit,
  onSkipReveal,
  onVote,
  onSubmitGuess,
  onNextRound,
}: FauxArtisteGameProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const staticLayerRef = useRef<HTMLCanvasElement | null>(null);
  const cachedRectRef = useRef<DOMRect | null>(null);
  const rafDrawRef = useRef<number | null>(null);
  const isDrawingRef = useRef(false);
  const localPointsRef = useRef<StrokePoint[]>([]);
  const remotePreviewRef = useRef<{ color: string; points: StrokePoint[] } | null>(null);
  const lastPreviewEmitRef = useRef(0);
  const strokeLockedThisTurnRef = useRef(false);
  const lastTurnSoundKeyRef = useRef<string | null>(null);
  const myColorRef = useRef<string>('#FF6B57');

  const [peekWord, setPeekWord] = useState(true);
  const [voteBusy, setVoteBusy] = useState(false);
  const [selectedVote, setSelectedVote] = useState<string | null>(null);
  const [guessText, setGuessText] = useState('');
  const [guessError, setGuessError] = useState<string | null>(null);

  const myPlayer = players.find((p) => p.id === myPlayerId);
  const activePlayer = players.find((p) => p.id === game.activePlayerId);
  const isMyTurn = game.phase === 'drawing' && game.activePlayerId === myPlayerId;
  const impostorPlayer = game.revealedImpostorId
    ? players.find((p) => p.id === game.revealedImpostorId)
    : null;

  myColorRef.current = myPlayer?.color || '#FF6B57';

  // Reset per-turn lock flag & notify exactly once per turn change
  const turnKey = `${game.round}:${game.phase}:${game.currentPass}:${game.activePlayerId ?? ''}:${game.strokes.length}`;
  useEffect(() => {
    strokeLockedThisTurnRef.current = false;
    isDrawingRef.current = false;
    localPointsRef.current = [];
    remotePreviewRef.current = null;
    if (isMyTurn && lastTurnSoundKeyRef.current !== turnKey) {
      lastTurnSoundKeyRef.current = turnKey;
      soundFx.turnStart();
    }
  }, [turnKey, isMyTurn]);

  useEffect(() => {
    if (game.phase === 'round_result') {
      soundFx.reveal();
    } else if (game.phase === 'voting') {
      setSelectedVote(null);
      setVoteBusy(false);
    }
  }, [game.phase, game.round]);

  // Fast composite: blit cached static layer + draw only the live active stroke
  const paintComposite = useCallback(() => {
    rafDrawRef.current = null;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    if (staticLayerRef.current) {
      ctx.drawImage(staticLayerRef.current, 0, 0);
    } else {
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
    }

    if (remotePreviewRef.current) {
      const rp = remotePreviewRef.current;
      drawStrokeOnCtx(ctx, rp.points, rp.color, CANVAS_W, CANVAS_H);
      const tip = rp.points[rp.points.length - 1];
      if (tip) {
        ctx.save();
        ctx.beginPath();
        ctx.arc(tip.x * CANVAS_W, tip.y * CANVAS_H, 14, 0, Math.PI * 2);
        ctx.fillStyle = `${rp.color}38`;
        ctx.fill();
        ctx.beginPath();
        ctx.arc(tip.x * CANVAS_W, tip.y * CANVAS_H, 6, 0, Math.PI * 2);
        ctx.fillStyle = rp.color;
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 2.5;
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
    }

    if (localPointsRef.current.length > 0) {
      const lp = localPointsRef.current;
      drawStrokeOnCtx(ctx, lp, myColorRef.current, CANVAS_W, CANVAS_H);
      const tip = lp[lp.length - 1];
      if (tip) {
        ctx.save();
        ctx.beginPath();
        ctx.arc(tip.x * CANVAS_W, tip.y * CANVAS_H, 13, 0, Math.PI * 2);
        ctx.fillStyle = `${myColorRef.current}38`;
        ctx.fill();
        ctx.restore();
      }
    }
  }, []);

  const scheduleComposite = useCallback(() => {
    if (rafDrawRef.current !== null) return;
    rafDrawRef.current = window.requestAnimationFrame(paintComposite);
  }, [paintComposite]);

  // Rebuild static offscreen bitmap only when committed strokes actually change
  useEffect(() => {
    if (!staticLayerRef.current) {
      const off = document.createElement('canvas');
      off.width = CANVAS_W;
      off.height = CANVAS_H;
      staticLayerRef.current = off;
    }
    const offCtx = staticLayerRef.current.getContext('2d');
    if (offCtx) {
      offCtx.fillStyle = '#FFFFFF';
      offCtx.fillRect(0, 0, CANVAS_W, CANVAS_H);
      // Subtle sketchbook dot grid
      offCtx.fillStyle = 'rgba(15, 23, 42, 0.06)';
      for (let x = 40; x < CANVAS_W; x += 40) {
        for (let y = 40; y < CANVAS_H; y += 40) {
          offCtx.fillRect(x, y, 2, 2);
        }
      }
      for (const stroke of game.strokes) {
        drawStrokeOnCtx(offCtx, stroke.points, stroke.color, CANVAS_W, CANVAS_H);
      }
    }
    paintComposite();
  }, [game.strokes, game.phase, paintComposite]);

  // Clear cached bounding rect on resize/scroll and cancel pending rAF on unmount
  useEffect(() => {
    const clearRect = () => {
      cachedRectRef.current = null;
    };
    window.addEventListener('resize', clearRect, { passive: true });
    window.addEventListener('scroll', clearRect, { passive: true });
    return () => {
      window.removeEventListener('resize', clearRect);
      window.removeEventListener('scroll', clearRect);
      if (rafDrawRef.current !== null) {
        window.cancelAnimationFrame(rafDrawRef.current);
        rafDrawRef.current = null;
      }
    };
  }, []);

  const onStrokeCommitRef = useRef(onStrokeCommit);
  onStrokeCommitRef.current = onStrokeCommit;

  // If timer is about to expire while player is still dragging, commit what they drew
  useEffect(() => {
    if (!isMyTurn || !game.phaseEndsAt) return;
    const msLeft = game.phaseEndsAt - (Date.now() + serverOffsetMs) - 350;
    if (msLeft <= 0) return;
    const t = window.setTimeout(() => {
      if (isDrawingRef.current && !strokeLockedThisTurnRef.current && localPointsRef.current.length > 0) {
        strokeLockedThisTurnRef.current = true;
        isDrawingRef.current = false;
        const pts = [...localPointsRef.current];
        localPointsRef.current = [];
        onStrokeCommitRef.current(pts).catch(() => undefined);
      }
    }, msLeft);
    return () => window.clearTimeout(t);
  }, [isMyTurn, game.phaseEndsAt, serverOffsetMs]);

  // Subscribe once to live remote stroke previews (properly cleaned up on unmount)
  useEffect(() => {
    const socket = getSocket();
    const handlePreview = (payload: { playerId: string; color: string; points: StrokePoint[] }) => {
      if (payload.playerId === myPlayerId) return;
      remotePreviewRef.current = { color: payload.color, points: payload.points };
      soundFx.feltDraw();
      scheduleComposite();
    };
    socket.on('game:faux:stroke-preview', handlePreview);
    return () => {
      socket.off('game:faux:stroke-preview', handlePreview);
    };
  }, [myPlayerId, scheduleComposite]);

  const getNormalizedPoint = (e: ReactPointerEvent<HTMLCanvasElement>): StrokePoint | null => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = cachedRectRef.current || canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    cachedRectRef.current = rect;
    const x = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    const y = Math.min(1, Math.max(0, (e.clientY - rect.top) / rect.height));
    return { x, y };
  };

  const handlePointerDown = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (!isMyTurn || strokeLockedThisTurnRef.current) return;
    e.preventDefault();
    const canvas = canvasRef.current;
    if (canvas) {
      cachedRectRef.current = canvas.getBoundingClientRect();
    }
    const pt = getNormalizedPoint(e);
    if (!pt) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    isDrawingRef.current = true;
    localPointsRef.current = [pt];
    scheduleComposite();
  };

  const handlePointerMove = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (!isMyTurn || !isDrawingRef.current || strokeLockedThisTurnRef.current) return;
    e.preventDefault();
    const pt = getNormalizedPoint(e);
    if (!pt) return;
    const pts = localPointsRef.current;
    const prev = pts[pts.length - 1];
    if (prev && Math.hypot(pt.x - prev.x, pt.y - prev.y) < 0.004) return;
    pts.push(pt);
    soundFx.feltDraw();
    scheduleComposite();

    const now = performance.now();
    if (now - lastPreviewEmitRef.current > 45) {
      lastPreviewEmitRef.current = now;
      getSocket().emit('game:faux:stroke-preview', { points: pts.slice(-400) });
    }
  };

  const finishStroke = async (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current || strokeLockedThisTurnRef.current) return;
    e.preventDefault();
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // Ignore if not captured
    }
    isDrawingRef.current = false;
    strokeLockedThisTurnRef.current = true;
    soundFx.lock();

    const pts = [...localPointsRef.current];
    if (pts.length > 0) {
      await onStrokeCommit(pts);
    }
  };

  const handleCastVote = async (targetId: string) => {
    if (game.hasVoted || voteBusy || targetId === myPlayerId) return;
    setSelectedVote(targetId);
    setVoteBusy(true);
    soundFx.voteStamp(game.votedIds.length + 1);
    await onVote(targetId);
    setVoteBusy(false);
  };

  const handleGuessSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setGuessError(null);
    const err = await onSubmitGuess(guessText);
    if (err) setGuessError(err);
  };

  const handleDownloadDrawing = () => {
    const source = staticLayerRef.current || canvasRef.current;
    if (!source) return;
    const exportCanvas = document.createElement('canvas');
    const headerH = 56;
    exportCanvas.width = CANVAS_W;
    exportCanvas.height = CANVAS_H + headerH;
    const ctx = exportCanvas.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = '#171B30';
    ctx.fillRect(0, 0, exportCanvas.width, headerH);
    ctx.fillStyle = '#F5B841';
    ctx.font = 'bold 16px system-ui, sans-serif';
    ctx.fillText('JEUX1THEODORE', 20, 34);

    ctx.fillStyle = '#FFFFFF';
    ctx.textAlign = 'right';
    ctx.font = 'bold 18px system-ui, sans-serif';
    const label = `${game.theme} — ${game.revealedWord || 'Dessin'}`;
    ctx.fillText(label, exportCanvas.width - 20, 34);

    ctx.drawImage(source, 0, headerH);

    const slug = (game.revealedWord || 'dessin')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'dessin';

    const link = document.createElement('a');
    link.download = `jeux1theodore-${slug}.png`;
    link.href = exportCanvas.toDataURL('image/png');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    soundFx.pop();
  };

  // ---------- PHASE: ROLE REVEAL ----------
  if (game.phase === 'role_reveal') {
    return (
      <motion.div
        initial={{ opacity: 0, scale: 0.96 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
        className="w-full max-w-xl mx-auto px-4 py-8 sm:py-12 text-center space-y-6"
      >
        <p className="text-sm text-slate-400">
          Le Faux Artiste · Manche {game.round}/{game.totalRounds}
        </p>

        <div
          className={`rounded-3xl p-7 sm:p-10 border shadow-2xl space-y-4 ${
            game.isImpostor
              ? 'bg-[#2A1520] border-[#FB7185]/60'
              : 'bg-[#171B30] border-[#34D399]/50'
          }`}
        >
          <div className="mx-auto w-14 h-14 rounded-2xl flex items-center justify-center bg-black/25">
            {game.isImpostor ? (
              <ShieldAlert className="w-8 h-8 text-[#FB7185]" />
            ) : (
              <Paintbrush className="w-8 h-8 text-[#34D399]" />
            )}
          </div>

          <h2 className="text-2xl sm:text-3xl font-extrabold text-white">
            {game.isImpostor ? 'Tu es le Faux Artiste !' : 'Tu es un Artiste'}
          </h2>

          <div className="pt-2 space-y-2">
            <p className="text-xs text-slate-400">Thème</p>
            <p className="text-xl font-bold text-[#F5B841]">{game.theme}</p>
          </div>

          {game.isImpostor ? (
            <p className="text-sm text-rose-200 max-w-sm mx-auto leading-relaxed pt-2">
              Tu ne connais pas le mot secret. Observe les traits des autres joueurs, fonds-toi dans la masse et essaie de deviner le mot !
            </p>
          ) : (
            <div className="pt-3 border-t border-white/10">
              <p className="text-xs text-slate-400 mb-1">Mot secret à dessiner ensemble</p>
              <p className="text-3xl sm:text-4xl font-extrabold text-white tracking-tight">
                {game.secretWord}
              </p>
            </div>
          )}
        </div>

        <TimerBar
          endsAt={game.phaseEndsAt}
          durationMs={game.phaseDurationMs}
          serverOffsetMs={serverOffsetMs}
          label="Le dessin commence dans"
        />

        {isHost && (
          <button
            onClick={onSkipReveal}
            className="min-h-[44px] px-5 py-2 rounded-xl bg-[#202540] hover:bg-[#2A3154] text-sm font-semibold text-white transition-colors"
          >
            Commencer tout de suite
          </button>
        )}
      </motion.div>
    );
  }

  return (
    <div className="w-full max-w-6xl mx-auto px-3 sm:px-6 pt-3 pb-[calc(1.5rem+env(safe-area-inset-bottom))] space-y-4">
      <PhaseBanner
        phaseKey={`faux-${game.round}-${game.phase}`}
        label={
          game.phase === 'drawing'
            ? `MANCHE ${game.round} · DESSIN`
            : game.phase === 'voting'
              ? 'À VOTER !'
              : game.phase === 'guess'
                ? 'DERNIÈRE CHANCE !'
                : 'RÉVÉLATION !'
        }
        accent={game.phase === 'voting' ? '#F5B841' : game.phase === 'guess' ? '#FB7185' : '#34D399'}
      />
      {/* Status & Round Header */}
      <div className="flex flex-col sm:flex-row sm:items-center gap-3 justify-between">
        <div className="flex-1">
          {game.phase === 'drawing' && (
            <StatusBanner
              tone={isMyTurn ? 'active' : 'waiting'}
              message={
                isMyTurn
                  ? 'C’est à ton tour ! Trace un seul trait continu.'
                  : `${activePlayer?.name || 'Un joueur'} est en train de dessiner...`
              }
              rightText={`Tour ${game.currentPass}/${game.totalPasses}`}
            />
          )}
          {game.phase === 'voting' && (
            <StatusBanner
              tone={game.hasVoted ? 'success' : 'active'}
              message={
                game.hasVoted
                  ? 'Vote enregistré ! En attente des autres joueurs...'
                  : 'Qui est le Faux Artiste ? Vote secrètement.'
              }
              rightText={`${game.votedIds.length}/${players.filter((p) => p.connected).length} votes`}
            />
          )}
          {game.phase === 'guess' && (
            <StatusBanner
              tone={game.isImpostor ? 'danger' : 'waiting'}
              message={
                game.isImpostor
                  ? 'Démasqué ! Dernière chance : devine le mot secret.'
                  : `${impostorPlayer?.name || 'Le Faux Artiste'} tente de deviner le mot secret...`
              }
            />
          )}
          {game.phase === 'round_result' && (
            <StatusBanner
              tone={game.winnerSide === 'artists' ? 'success' : 'danger'}
              message={
                game.winnerSide === 'artists'
                  ? 'Les Artistes remportent cette manche !'
                  : 'Le Faux Artiste a piégé tout le monde !'
              }
              rightText={`Manche ${game.round}/${game.totalRounds}`}
            />
          )}
        </div>

        {/* Word / Theme discrete card */}
        <div className="flex items-center justify-between sm:justify-end gap-3 px-4 py-2 rounded-xl bg-[#171B30] border border-[#2C3354] shrink-0">
          <div className="text-left sm:text-right">
            <p className="text-[11px] text-slate-400">
              Thème : <span className="text-[#F5B841] font-semibold">{game.theme}</span>
            </p>
            <motion.p
              key={`${peekWord}-${game.phase}`}
              initial={{ opacity: 0, rotateX: -75 }}
              animate={{ opacity: 1, rotateX: 0 }}
              transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
              className="text-sm font-bold text-white"
            >
              {peekWord
                ? game.phase === 'round_result'
                  ? game.revealedWord
                  : game.isImpostor
                    ? 'Tu es l’imposteur'
                    : game.secretWord
                : '••••••••'}
            </motion.p>
          </div>
          <button
            type="button"
            onClick={() => setPeekWord((v) => !v)}
            aria-label={peekWord ? 'Masquer le mot' : 'Afficher le mot'}
            className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg bg-[#202540] text-slate-300 hover:text-white transition-colors"
          >
            {peekWord ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
          </button>
        </div>
      </div>

      <TimerBar
        endsAt={game.phaseEndsAt}
        durationMs={game.phaseDurationMs}
        serverOffsetMs={serverOffsetMs}
        label={
          game.phase === 'drawing'
            ? isMyTurn
              ? 'Ton temps de trait'
              : `Tour de ${activePlayer?.name || ''}`
            : game.phase === 'voting'
              ? 'Temps restant pour voter'
              : 'Dernière chance'
        }
      />

      {/* Main Split: Canvas + Side Panel */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Shared White Canvas */}
        <div className="lg:col-span-8 space-y-3">
          <div
            className={`relative rounded-2xl overflow-hidden bg-white shadow-xl border-4 transition-all duration-500 ${
              isMyTurn
                ? 'border-[#FF6B57]'
                : game.phase === 'voting'
                  ? 'border-[#F5B841] shadow-[0_0_32px_rgba(245,184,65,0.28)]'
                  : 'border-[#2C3354]'
            }`}
          >
            <canvas
              ref={canvasRef}
              width={CANVAS_W}
              height={CANVAS_H}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={finishStroke}
              onPointerCancel={finishStroke}
              className={`w-full aspect-[4/3] block touch-draw transition-transform duration-500 ${
                isMyTurn ? 'cursor-crosshair' : 'cursor-default'
              } ${game.phase === 'voting' ? 'animate-ink-wobble' : 'scale-100'}`}
              aria-label="Tableau blanc collaboratif"
            />
            {game.phase === 'voting' && (
              <div className="pointer-events-none absolute top-3 left-3 px-2.5 py-1 rounded-lg bg-[#0E101E]/85 border border-[#F5B841]/60 text-[11px] font-bold text-[#F5B841] flex items-center gap-1.5">
                <Search className="w-3.5 h-3.5" />
                Inspectez les traits suspects
              </div>
            )}
            {isMyTurn && (
              <div className="absolute bottom-3 left-3 px-3 py-1.5 rounded-lg bg-[#0E101E]/85 text-white text-xs font-semibold flex items-center gap-2 pointer-events-none">
                <span
                  className="w-3 h-3 rounded-full"
                  style={{ backgroundColor: myPlayer?.color }}
                />
                1 seul trait continu — relâche pour verrouiller
              </div>
            )}
          </div>

          {/* Turn order strip */}
          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            {game.turnOrder.map((pid) => {
              const p = players.find((pl) => pl.id === pid);
              if (!p) return null;
              const isActive = game.phase === 'drawing' && game.activePlayerId === pid;
              return (
                <div
                  key={pid}
                  className={`flex items-center gap-2 px-3 py-1.5 rounded-xl border shrink-0 transition-all ${
                    isActive
                      ? 'bg-[#202540] border-white text-white scale-[1.05] shadow-[0_0_16px_rgba(255,255,255,0.28)]'
                      : 'bg-[#171B30] border-[#2C3354] text-slate-300'
                  } ${p.connected ? '' : 'opacity-40'}`}
                >
                  <span
                    className="w-3 h-3 rounded-full shrink-0"
                    style={{ backgroundColor: p.color }}
                  />
                  <span className="text-xs font-semibold whitespace-nowrap">{p.avatar} {p.name}</span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Right Side Context Panel */}
        <div className="lg:col-span-4 space-y-4">
          {game.phase === 'drawing' && (
            <div className="rounded-2xl bg-[#171B30] border border-[#2C3354] p-5 space-y-3">
              <h3 className="text-base font-bold text-white flex items-center gap-2">
                <Paintbrush className="w-4 h-4 text-[#FF6B57]" />
                Règle du trait unique
              </h3>
              <p className="text-sm text-slate-300 leading-relaxed">
                Chaque joueur ne peut poser qu’un seul trait continu par tour. Dès que le doigt ou la souris se lève, le trait est verrouillé pour tout le salon.
              </p>
              <p className="text-xs text-slate-400 pt-2 border-t border-[#2C3354]">
                Traits posés : <span className="font-mono tabular-nums text-white font-bold">{game.strokes.length}</span> / {game.turnOrder.length * game.totalPasses}
              </p>
            </div>
          )}

          {game.phase === 'voting' && (
            <div className="rounded-2xl bg-[#171B30] border border-[#2C3354] p-5 space-y-3">
              <h3 className="text-base font-bold text-white flex items-center gap-2">
                <Search className="w-4 h-4 text-[#F5B841]" />
                Désignez le Faux Artiste
              </h3>
              <div className="space-y-2">
                {players.map((p) => {
                  const isSelf = p.id === myPlayerId;
                  const chosen = selectedVote === p.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      disabled={isSelf || game.hasVoted || voteBusy}
                      onClick={() => handleCastVote(p.id)}
                      className={`w-full min-h-[50px] px-3.5 py-2.5 rounded-xl border flex items-center justify-between gap-2 transition-colors ${
                        chosen
                          ? 'bg-[#FF6B57]/20 border-[#FF6B57] text-white'
                          : isSelf
                            ? 'bg-[#0E101E] border-[#2C3354] text-slate-500 opacity-60'
                            : 'bg-[#0E101E] hover:bg-[#202540] border-[#2C3354] text-white'
                      }`}
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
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
                        <span className="font-semibold text-sm truncate">{p.name}</span>
                      </span>
                      <span className="text-xs font-medium shrink-0">
                        {isSelf ? 'Toi' : chosen ? <Check className="w-4 h-4 text-[#FF6B57]" /> : 'Voter'}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {game.phase === 'guess' && (
            <div className="rounded-2xl bg-[#2A1520] border border-[#FB7185]/60 p-5 space-y-4">
              <div className="flex items-center gap-2 text-[#FB7185]">
                <ShieldAlert className="w-5 h-5" />
                <h3 className="text-base font-bold text-white">Le Faux Artiste démasqué !</h3>
              </div>
              <p className="text-sm text-rose-100 leading-relaxed">
                <strong>{impostorPlayer?.name}</strong> a été démasqué par le vote. S’il devine le mot secret maintenant, il vole la victoire !
              </p>

              {game.isImpostor ? (
                <form onSubmit={handleGuessSubmit} className="space-y-3">
                  <input
                    type="text"
                    value={guessText}
                    onChange={(e) => setGuessText(e.target.value)}
                    onFocus={(e) => e.currentTarget.scrollIntoView({ behavior: 'smooth', block: 'center' })}
                    placeholder="Quel était le mot secret ?"
                    maxLength={60}
                    enterKeyHint="send"
                    className="w-full min-h-[46px] px-3.5 rounded-xl bg-[#0E101E] border border-[#FB7185]/60 text-white placeholder-slate-500 text-sm focus:outline-none focus:border-white"
                  />
                  {guessError && <p className="text-xs text-[#FB7185]">{guessError}</p>}
                  <button
                    type="submit"
                    className="w-full min-h-[46px] rounded-xl bg-[#FB7185] hover:bg-[#FDA4AF] text-[#0E101E] font-extrabold text-sm flex items-center justify-center gap-2 transition-colors"
                  >
                    <Send className="w-4 h-4" />
                    Valider ma réponse
                  </button>
                </form>
              ) : (
                <p className="text-xs text-rose-200/80">
                  En attente de sa réponse...
                </p>
              )}
            </div>
          )}

          {game.phase === 'round_result' && (
            <div className="rounded-2xl bg-[#171B30] border border-[#2C3354] p-5 space-y-4">
              <div className="space-y-1">
                <p className="text-xs font-medium text-slate-400">Révélation de la manche</p>
                <h3 className="text-xl font-extrabold text-white flex items-center gap-2">
                  <Sparkles className="w-5 h-5 text-[#F5B841]" />
                  {game.revealedWord}
                </h3>
                <p className="text-sm text-slate-300">
                  Le Faux Artiste était{' '}
                  <strong style={{ color: impostorPlayer?.color }}>
                    {impostorPlayer?.avatar} {impostorPlayer?.name}
                  </strong>
                  .
                </p>
                {game.impostorCaught && game.impostorGuess && (
                  <p className="text-xs text-slate-300 pt-1">
                    Proposition finale : « <strong>{game.impostorGuess}</strong> » —{' '}
                    <span className={game.impostorGuessCorrect ? 'text-[#34D399] font-semibold' : 'text-[#FB7185] font-semibold'}>
                      {game.impostorGuessCorrect ? 'Exact ! Victoire volée !' : 'Raté !'}
                    </span>
                  </p>
                )}
                {!game.impostorCaught && (
                  <p className="text-xs text-[#FB7185] font-medium pt-1">
                    Les artistes ne l’ont pas démasqué à la majorité.
                  </p>
                )}
              </div>

              <div className="divide-y divide-[#2C3354]/70 border-t border-[#2C3354]">
                {players.map((p) => {
                  const votesReceived = game.voteCounts?.[p.id] ?? 0;
                  const delta = game.roundDeltas?.[p.id] ?? 0;
                  const isImp = p.id === game.revealedImpostorId;
                  return (
                    <div key={p.id} className="flex items-center justify-between py-2.5 text-sm">
                      <div className="flex items-center gap-2 min-w-0">
                        <PlayerAvatar
                          avatar={p.avatar}
                          photoUrl={p.photoUrl}
                          frame={p.avatarFrame}
                          photoFilter={p.photoFilter}
                          isLeader={p.isLeader}
                          color={p.color}
                          name={p.name}
                          size="xs"
                        />
                        <span className={`font-semibold truncate ${isImp ? 'text-[#FB7185]' : 'text-white'}`}>
                          {p.name}
                        </span>
                        {votesReceived > 0 && (
                          <span className="text-[11px] text-slate-400 font-mono tabular-nums">
                            ({votesReceived} vote{votesReceived > 1 ? 's' : ''})
                          </span>
                        )}
                      </div>
                      <span className={`font-mono tabular-nums font-bold ${delta > 0 ? 'text-[#34D399]' : 'text-slate-500'}`}>
                        +{delta}
                      </span>
                    </div>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={handleDownloadDrawing}
                className="w-full min-h-[44px] rounded-xl bg-[#202540] hover:bg-[#2A3154] border border-[#2C3354] text-slate-200 hover:text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors"
              >
                <Download className="w-4 h-4 text-[#F5B841]" />
                Télécharger le dessin (PNG)
              </button>

              {isHost ? (
                <button
                  onClick={onNextRound}
                  className="w-full min-h-[46px] rounded-xl bg-[#FF6B57] hover:bg-[#FF8270] text-[#0E101E] font-extrabold text-sm flex items-center justify-center gap-2 transition-colors"
                >
                  {game.round >= game.totalRounds ? 'Voir le podium final' : 'Manche suivante'}
                  <ArrowRight className="w-4 h-4" />
                </button>
              ) : (
                <p className="text-xs text-center text-slate-400">
                  En attente de l’hôte pour la suite...
                </p>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
