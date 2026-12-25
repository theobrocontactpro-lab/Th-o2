import { useCallback, useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import { motion } from 'framer-motion';
import { Crown, LogOut, QrCode, Trophy, Tv, Users } from 'lucide-react';
import type { ChatBubbleEvent, RoomPublicState, StrokePoint } from '../shared/types';
import { GAME_CATALOG } from '../shared/constants';
import { getSocket } from '../lib/socket';
import { PlayerAvatar } from './ui/PlayerAvatar';
import { TimerBar } from './ui/TimerBar';
import { PodiumView } from './ui/PodiumView';
import { QrCodeModal } from './ui/QrCodeModal';

interface TvScreenProps {
  room: RoomPublicState;
  serverOffsetMs: number;
  chatBubbles: Record<string, ChatBubbleEvent>;
  onExitTv: () => void;
}

export function TvScreen({ room, serverOffsetMs, chatBubbles, onExitTv }: TvScreenProps) {
  const [qrUrl, setQrUrl] = useState<string | null>(null);
  const [qrModalOpen, setQrModalOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const staticCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const previewRef = useRef<{ color: string; points: StrokePoint[] } | null>(null);
  const rafRef = useRef<number | null>(null);
  const staticKeyRef = useRef<string>('');

  const inviteUrl = `${window.location.origin}/?room=${room.code}`;
  const activeMeta = GAME_CATALOG.find((g) => g.id === (room.activeGame?.gameId || room.settings.selectedGame));
  const sortedPlayers = [...room.players].sort((a, b) => b.score - a.score || b.gold - a.gold);

  useEffect(() => {
    let cancelled = false;
    QRCode.toDataURL(inviteUrl, {
      width: 320,
      margin: 2,
      errorCorrectionLevel: 'M',
      color: { dark: '#0E101E', light: '#FFFFFF' },
    })
      .then((url) => {
        if (!cancelled) setQrUrl(url);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [inviteUrl]);

  const compositeCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    const staticCanvas = staticCanvasRef.current;
    if (!canvas || !staticCanvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    ctx.drawImage(staticCanvas, 0, 0);

    const preview = previewRef.current;
    if (preview && preview.points.length > 0) {
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.lineWidth = 7;
      ctx.strokeStyle = preview.color;
      ctx.beginPath();
      ctx.moveTo(preview.points[0].x * w, preview.points[0].y * h);
      for (let i = 1; i < preview.points.length; i++) {
        ctx.lineTo(preview.points[i].x * w, preview.points[i].y * h);
      }
      if (preview.points.length === 1) {
        ctx.lineTo(preview.points[0].x * w + 0.5, preview.points[0].y * h + 0.5);
      }
      ctx.stroke();
    }
  }, []);

  const scheduleComposite = useCallback(() => {
    if (rafRef.current !== null) return;
    rafRef.current = window.requestAnimationFrame(() => {
      rafRef.current = null;
      compositeCanvas();
    });
  }, [compositeCanvas]);

  // Cache committed Faux Artiste strokes onto an offscreen canvas
  const fauxGame = room.activeGame?.gameId === 'faux-artiste' ? room.activeGame : null;
  useEffect(() => {
    if (!fauxGame || !canvasRef.current) {
      staticKeyRef.current = '';
      previewRef.current = null;
      return;
    }
    const w = canvasRef.current.width;
    const h = canvasRef.current.height;
    const lastId = fauxGame.strokes.length > 0 ? fauxGame.strokes[fauxGame.strokes.length - 1].id : '';
    const nextKey = `${fauxGame.round}:${fauxGame.strokes.length}:${lastId}`;

    if (!staticCanvasRef.current) {
      staticCanvasRef.current = document.createElement('canvas');
    }
    const staticCanvas = staticCanvasRef.current;
    if (staticCanvas.width !== w || staticCanvas.height !== h) {
      staticCanvas.width = w;
      staticCanvas.height = h;
      staticKeyRef.current = '';
    }

    if (staticKeyRef.current !== nextKey) {
      staticKeyRef.current = nextKey;
      // Clear preview once the stroke is committed
      previewRef.current = null;
      const sctx = staticCanvas.getContext('2d');
      if (sctx) {
        sctx.fillStyle = '#FFFFFF';
        sctx.fillRect(0, 0, w, h);

        sctx.fillStyle = '#E2E8F0';
        for (let x = 24; x < w; x += 36) {
          for (let y = 24; y < h; y += 36) {
            sctx.fillRect(x, y, 2, 2);
          }
        }

        sctx.lineCap = 'round';
        sctx.lineJoin = 'round';
        sctx.lineWidth = 7;

        for (const stroke of fauxGame.strokes) {
          if (stroke.points.length === 0) continue;
          sctx.strokeStyle = stroke.color;
          sctx.beginPath();
          sctx.moveTo(stroke.points[0].x * w, stroke.points[0].y * h);
          for (let i = 1; i < stroke.points.length; i++) {
            sctx.lineTo(stroke.points[i].x * w, stroke.points[i].y * h);
          }
          if (stroke.points.length === 1) {
            sctx.lineTo(stroke.points[0].x * w + 0.5, stroke.points[0].y * h + 0.5);
          }
          sctx.stroke();
        }
      }
    }

    scheduleComposite();
  }, [fauxGame, scheduleComposite]);

  // Live 60fps stroke preview subscription for TV spectators
  const isFauxActive = Boolean(fauxGame);
  useEffect(() => {
    if (!isFauxActive) return;
    const socket = getSocket();
    const handlePreview = (payload: { playerId: string; color: string; points: StrokePoint[] }) => {
      if (!payload?.points?.length) return;
      previewRef.current = { color: payload.color, points: payload.points };
      scheduleComposite();
    };
    socket.on('game:faux:stroke-preview', handlePreview);
    return () => {
      socket.off('game:faux:stroke-preview', handlePreview);
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [isFauxActive, scheduleComposite]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(inviteUrl);
    } catch {
      // ignore
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  };

  const getPlayer = (id: string | null) => room.players.find((p) => p.id === id);

  return (
    <div className="min-h-dvh bg-tabletop text-white flex flex-col px-6 py-5 gap-6">
      {/* TV Top Bar */}
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-[#2C3354]/80 pb-4">
        <div className="flex items-center gap-4">
          <div className="inline-flex items-center gap-2 rounded-xl bg-[#F5B841]/15 border border-[#F5B841]/40 px-3.5 py-2 text-[#F5B841] font-extrabold text-sm">
            <Tv className="h-4 w-4" />
            ÉCRAN TV
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight">
            JEUX1THEODORE
          </h1>
          {room.tournament?.active && (
            <span className="rounded-xl bg-[#A78BFA]/20 border border-[#A78BFA]/45 px-3 py-1.5 text-xs font-bold text-[#DDD6FE]">
              <Trophy className="inline h-3.5 w-3.5 mr-1" />
              Tournoi {room.tournament.currentStage}/{room.tournament.totalStages}
            </span>
          )}
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setQrModalOpen(true)}
            className="flex items-center gap-3 rounded-2xl bg-[#171B30] hover:bg-[#202540] border border-[#2C3354] px-3.5 py-2 transition"
          >
            {qrUrl ? (
              <img src={qrUrl} alt="QR" className="h-10 w-10 rounded-lg bg-white p-0.5" />
            ) : (
              <QrCode className="h-6 w-6 text-[#F5B841]" />
            )}
            <div className="text-left">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">Code</p>
              <p className="font-mono text-xl font-extrabold tracking-[0.2em] text-[#FF6B57] leading-none">
                {room.code}
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={onExitTv}
            className="min-h-[48px] px-4 rounded-xl bg-[#202540] hover:bg-[#2A3154] border border-[#2C3354] text-sm font-semibold text-slate-200 flex items-center gap-2 transition"
          >
            <LogOut className="h-4 w-4" />
            Quitter TV
          </button>
        </div>
      </header>

      {/* LOBBY TV VIEW */}
      {room.status === 'lobby' && (
        <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center max-w-7xl mx-auto w-full">
          <div className="lg:col-span-5 flex flex-col items-center text-center gap-5 rounded-3xl bg-[#171B30] border border-[#2C3354] p-8 shadow-2xl">
            <p className="text-sm font-bold uppercase tracking-widest text-[#F5B841]">
              Scannez pour rejoindre la partie
            </p>
            <div className="rounded-3xl bg-white p-4 shadow-xl w-64 h-64 sm:w-72 sm:h-72 flex items-center justify-center">
              {qrUrl ? (
                <img src={qrUrl} alt={`QR code ${room.code}`} className="w-full h-full object-contain" />
              ) : (
                <QrCode className="h-16 w-16 text-slate-400" />
              )}
            </div>
            <div>
              <p className="text-xs text-slate-400 uppercase tracking-wider mb-1">Ou entrez le code</p>
              <p className="font-mono text-5xl sm:text-6xl font-extrabold tracking-[0.25em] text-white">
                {room.code}
              </p>
            </div>
          </div>

          <div className="lg:col-span-7 space-y-5">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-3xl font-extrabold flex items-center gap-3">
                <Users className="h-7 w-7 text-[#34D399]" />
                {room.players.length} / 12 joueurs prêts
              </h2>
              {activeMeta && (
                <span className="text-sm font-bold text-slate-300">
                  Jeu choisi : <strong className="text-white">{activeMeta.title}</strong>
                </span>
              )}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
              {room.players.map((p) => {
                const bubble = chatBubbles[p.id];
                return (
                  <motion.div
                    key={p.id}
                    layout
                    initial={{ opacity: 0, scale: 0.9 }}
                    animate={{ opacity: 1, scale: 1 }}
                    className="relative flex flex-col items-center gap-3 rounded-2xl bg-[#171B30] border border-[#2C3354] p-5 text-center"
                  >
                    {bubble && (
                      <div className="absolute -top-4 left-1/2 -translate-x-1/2 z-20 max-w-[160px] rounded-xl bg-white px-2.5 py-1 text-xs font-bold text-[#0E101E] shadow-lg whitespace-nowrap truncate">
                        {bubble.text}
                      </div>
                    )}
                    <PlayerAvatar
                      avatar={p.avatar}
                      photoUrl={p.photoUrl}
                      frame={p.avatarFrame}
                      photoFilter={p.photoFilter}
                      isLeader={p.isLeader}
                      color={p.color}
                      name={p.name}
                      size="xl"
                    />
                    <div className="min-w-0 w-full">
                      <p className="font-display text-lg font-extrabold truncate flex items-center justify-center gap-1">
                        {p.name}
                        {p.isHost && <Crown className="h-4 w-4 text-[#F5B841] shrink-0" />}
                      </p>
                      <p className="text-xs text-slate-400 font-mono tabular-nums">
                        {p.score} pts
                      </p>
                    </div>
                  </motion.div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* GAME OVER / PODIUM TV VIEW */}
      {room.status === 'game_over' && (
        <div className="flex-1 flex items-center justify-center">
          <PodiumView
            players={room.players}
            lastGameId={room.lastGameId}
            isHost={false}
            tournament={room.tournament}
            onReplay={() => undefined}
            onReturnLobby={() => undefined}
          />
        </div>
      )}

      {/* ACTIVE GAME TV VIEW */}
      {room.status === 'playing' && room.activeGame && (
        <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 gap-6 max-w-7xl mx-auto w-full items-start">
          {/* Main Big Stage */}
          <div className="lg:col-span-9 rounded-3xl bg-[#171B30] border border-[#2C3354] p-6 sm:p-8 space-y-6 shadow-2xl min-h-[420px] flex flex-col justify-center">
            {room.activeGame.phaseEndsAt && room.activeGame.phaseDurationMs > 0 && (
              <TimerBar
                endsAt={room.activeGame.phaseEndsAt}
                durationMs={room.activeGame.phaseDurationMs}
                serverOffsetMs={serverOffsetMs}
                label={activeMeta?.title || 'En cours'}
              />
            )}

            {room.activeGame.gameId === 'faux-artiste' && (
              <div className="space-y-4">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <div>
                    <p className="text-xs uppercase tracking-widest text-[#FF6B57] font-bold">
                      Le Faux Artiste · Thème
                    </p>
                    <h2 className="font-display text-4xl font-extrabold">{room.activeGame.theme}</h2>
                  </div>
                  {room.activeGame.phase === 'round_result' && room.activeGame.revealedWord && (
                    <div className="rounded-2xl bg-[#34D399]/15 border border-[#34D399]/40 px-4 py-2 text-right">
                      <p className="text-[11px] uppercase text-[#34D399] font-bold">Mot secret</p>
                      <p className="font-display text-2xl font-extrabold text-white">
                        {room.activeGame.revealedWord}
                      </p>
                    </div>
                  )}
                </div>
                <canvas
                  ref={canvasRef}
                  width={900}
                  height={560}
                  className="w-full aspect-[16/10] rounded-2xl border-4 border-[#2C3354] bg-white shadow-inner"
                />
              </div>
            )}

            {room.activeGame.gameId === 'spectre' && (
              <div className="text-center space-y-6 py-6">
                <p className="text-sm uppercase tracking-widest text-[#F5B841] font-bold">
                  Le Spectre · Manche {room.activeGame.round}/{room.activeGame.totalRounds}
                </p>
                <div className="flex items-center justify-between gap-4 max-w-3xl mx-auto">
                  <div className="flex-1 rounded-2xl bg-[#FF6B57]/15 border border-[#FF6B57]/40 p-5 text-2xl font-extrabold">
                    {room.activeGame.scale.left}
                  </div>
                  <span className="text-slate-400 font-bold text-xl">↔</span>
                  <div className="flex-1 rounded-2xl bg-[#34D399]/15 border border-[#34D399]/40 p-5 text-2xl font-extrabold">
                    {room.activeGame.scale.right}
                  </div>
                </div>
                {room.activeGame.clue && (
                  <div className="rounded-2xl bg-[#0E101E] border border-[#2C3354] px-6 py-4 inline-block">
                    <p className="text-xs uppercase text-slate-400 mb-1">Indice du Voyant</p>
                    <p className="font-display text-3xl sm:text-4xl font-extrabold text-[#F5B841]">
                      « {room.activeGame.clue} »
                    </p>
                  </div>
                )}
                {room.activeGame.target !== null && (
                  <p className="font-display text-4xl font-extrabold text-[#34D399]">
                    Cible exacte : {room.activeGame.target} / 10
                  </p>
                )}
              </div>
            )}

            {room.activeGame.gameId === 'qui-de-nous' && (
              <div className="text-center space-y-6 py-8">
                <p className="text-sm uppercase tracking-widest text-[#38BDF8] font-bold">
                  Qui de nous ? · Manche {room.activeGame.round}/{room.activeGame.totalRounds}
                </p>
                <h2 className="font-display text-4xl sm:text-5xl font-extrabold leading-tight max-w-3xl mx-auto">
                  {room.activeGame.prompt}
                </h2>
                {room.activeGame.phase === 'voting' ? (
                  <p className="text-xl text-slate-300">
                    {room.activeGame.votedIds.length} / {room.players.filter((p) => p.connected).length} ont voté…
                  </p>
                ) : (
                  <div className="flex flex-wrap justify-center gap-4">
                    {room.activeGame.winnerIds.map((id) => {
                      const wp = getPlayer(id);
                      if (!wp) return null;
                      return (
                        <div key={id} className="flex items-center gap-3 rounded-2xl bg-[#38BDF8]/15 border border-[#38BDF8]/50 px-5 py-3">
                          <PlayerAvatar avatar={wp.avatar} photoUrl={wp.photoUrl} frame={wp.avatarFrame} photoFilter={wp.photoFilter} isLeader={wp.isLeader} color={wp.color} size="lg" />
                          <span className="font-display text-3xl font-extrabold">{wp.name}</span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {room.activeGame.gameId === 'la-question' && (
              <div className="text-center space-y-6 py-6">
                <p className="text-sm uppercase tracking-widest text-[#FB7185] font-bold">
                  La Question · Vérité ou Gage
                </p>
                {room.activeGame.phase === 'writing' ? (
                  <h2 className="font-display text-4xl font-extrabold">
                    Chacun écrit sa question… ({room.activeGame.writtenIds.length}/{room.players.filter((p) => p.connected).length})
                  </h2>
                ) : (
                  <div className="space-y-5">
                    {room.activeGame.activeQuestion && (
                      <h2 className="font-display text-3xl sm:text-5xl font-extrabold leading-tight max-w-3xl mx-auto">
                        « {room.activeGame.activeQuestion} »
                      </h2>
                    )}
                    {room.activeGame.activeAnswerText && (
                      <p className="text-2xl text-[#34D399] font-bold">
                        Réponse : {room.activeGame.activeAnswerText}
                      </p>
                    )}
                    {room.activeGame.activeDareText && (
                      <p className="text-2xl text-[#F5B841] font-bold">
                        Gage : {room.activeGame.activeDareText}
                      </p>
                    )}
                  </div>
                )}
              </div>
            )}

            {room.activeGame.gameId === 'telephone-arabe' && (
              <div className="space-y-5 py-4">
                <p className="text-sm uppercase tracking-widest text-[#A78BFA] font-bold text-center">
                  Téléphone Cassé · Tour {room.activeGame.turn}/{room.activeGame.totalTurns}
                </p>
                {room.activeGame.phase === 'writing' ? (
                  <h2 className="font-display text-4xl font-extrabold text-center">
                    Les histoires se forment dans l’ombre… ({room.activeGame.submittedIds.length}/{room.players.filter((p) => p.connected).length})
                  </h2>
                ) : (
                  (() => {
                    const story = room.activeGame.stories[room.activeGame.revealStoryIndex];
                    if (!story) return null;
                    return (
                      <div className="space-y-4 max-w-3xl mx-auto">
                        <h2 className="font-display text-3xl font-extrabold text-center">{story.label}</h2>
                        {story.starter && (
                          <p className="text-lg text-slate-400 italic text-center">« {story.starter} »</p>
                        )}
                        <div className="space-y-3">
                          {story.segments.map((seg, i) => {
                            const author = getPlayer(seg.authorId);
                            return (
                              <div key={i} className="rounded-2xl bg-[#0E101E] border border-[#2C3354] p-4 flex items-start gap-3">
                                {author && (
                                  <PlayerAvatar avatar={author.avatar} photoUrl={author.photoUrl} frame={author.avatarFrame} photoFilter={author.photoFilter} color={author.color} size="md" />
                                )}
                                <p className="text-xl sm:text-2xl font-medium text-white leading-snug">{seg.text}</p>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })()
                )}
              </div>
            )}

            {room.activeGame.gameId === 'choc-des-mots' && (
              <div className="text-center space-y-6 py-8">
                <p className="text-sm uppercase tracking-widest text-[#FB923C] font-bold">
                  Choc des Mots · Manche {room.activeGame.round}/{room.activeGame.totalRounds}
                </p>
                <div className="space-y-1">
                  <p className="text-xs uppercase text-slate-400">Mot de départ</p>
                  <h2 className="font-display text-5xl sm:text-6xl font-extrabold text-white">
                    {room.activeGame.promptWord}
                  </h2>
                </div>
                {room.activeGame.phase === 'rating' && room.activeGame.currentEntry && (
                  <div className="rounded-3xl bg-[#0E101E] border-2 border-[#FB923C]/60 px-10 py-8 inline-block shadow-2xl">
                    <p className="text-xs uppercase text-[#FB923C] mb-2">
                      Mot {room.activeGame.currentIndex + 1}/{room.activeGame.totalEntries}
                    </p>
                    <p className="font-display text-5xl font-extrabold">
                      {room.activeGame.currentEntry.word}
                    </p>
                  </div>
                )}
                {room.activeGame.phase === 'submitting' && (
                  <p className="text-2xl text-slate-300">
                    {room.activeGame.submittedIds.length} / {room.players.filter((p) => p.connected).length} mots proposés…
                  </p>
                )}
              </div>
            )}

            {room.activeGame.gameId === 'mega-bourse' && (
              <div className="text-center space-y-5 py-6">
                <p className="text-sm uppercase tracking-widest text-[#34D399] font-bold">
                  Méga Bourse · Manche {room.activeGame.round}/{room.activeGame.totalRounds}
                </p>
                {room.activeGame.theme && (
                  <h2 className="font-display text-3xl sm:text-4xl font-extrabold">
                    {room.activeGame.theme}
                  </h2>
                )}
                {room.activeGame.phase === 'building' ? (
                  <p className="text-2xl text-slate-300">
                    {room.activeGame.lockedIds.length} / {room.players.filter((p) => p.connected).length} bourses prêtes…
                  </p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4 text-left">
                    {room.activeGame.pouches.map((pouch) => (
                      <div key={pouch.aliasId} className="rounded-2xl bg-[#0E101E] border border-[#2C3354] p-4 space-y-2">
                        <p className="text-xs font-bold uppercase text-[#34D399]">{pouch.label}</p>
                        <p className="font-display text-lg font-extrabold text-white">{pouch.title}</p>
                        <ul className="space-y-1 text-sm text-slate-300">
                          {pouch.items.map((it) => (
                            <li key={it.id} className="truncate">• {it.stickerEmoji ? `${it.stickerEmoji} ` : ''}{it.text}</li>
                          ))}
                        </ul>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Live TV Scoreboard Sidebar */}
          <aside className="lg:col-span-3 rounded-3xl bg-[#171B30] border border-[#2C3354] p-5 space-y-4">
            <h3 className="font-display text-lg font-extrabold flex items-center gap-2 text-[#F5B841]">
              <Trophy className="h-5 w-5" />
              Classement
            </h3>
            <ul className="space-y-2.5">
              {sortedPlayers.map((p, idx) => (
                <li
                  key={p.id}
                  className="flex items-center justify-between gap-2.5 rounded-xl bg-[#0E101E] border border-[#2C3354]/70 px-3 py-2.5"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="font-mono text-xs font-bold text-slate-400 w-4">{idx + 1}</span>
                    <PlayerAvatar
                      avatar={p.avatar}
                      photoUrl={p.photoUrl}
                      frame={p.avatarFrame}
                      photoFilter={p.photoFilter}
                      isLeader={p.isLeader}
                      color={p.color}
                      size="sm"
                    />
                    <span className="font-bold text-sm truncate">{p.name}</span>
                  </div>
                  <span className="font-mono font-extrabold text-sm text-[#F5B841] tabular-nums shrink-0">
                    {p.score}
                  </span>
                </li>
              ))}
            </ul>
          </aside>
        </div>
      )}

      <QrCodeModal
        open={qrModalOpen}
        onClose={() => setQrModalOpen(false)}
        roomCode={room.code}
        inviteUrl={inviteUrl}
        playerCount={room.players.length}
        onCopyInvite={handleCopy}
        copied={copied}
      />
    </div>
  );
}
