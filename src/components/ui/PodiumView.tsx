import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import confetti from 'canvas-confetti';
import { ArrowRight, Trophy, RotateCcw, Home, Coins, Dices } from 'lucide-react';
import type { GameId, PlayerPublic, TournamentPublicState } from '../../shared/types';
import { GAME_CATALOG } from '../../shared/constants';
import { soundFx } from '../../lib/sound';
import { PlayerAvatar } from './PlayerAvatar';

interface PodiumViewProps {
  players: PlayerPublic[];
  lastGameId: GameId | null;
  isHost: boolean;
  rouletteAutoNext?: boolean;
  tournament?: TournamentPublicState | null;
  onReplay: () => void;
  onSpinRoulette?: () => void;
  onNextTournamentStage?: () => void;
  onReturnLobby: () => void;
}

export function PodiumView({
  players,
  lastGameId,
  isHost,
  rouletteAutoNext,
  tournament,
  onReplay,
  onSpinRoulette,
  onNextTournamentStage,
  onReturnLobby,
}: PodiumViewProps) {
  const sorted = [...players].sort((a, b) => b.score - a.score || b.gold - a.gold);
  const first = sorted[0];
  const second = sorted[1];
  const third = sorted[2];
  const rest = sorted.slice(3);
  const gameTitle = GAME_CATALOG.find((g) => g.id === lastGameId)?.title || 'la partie';

  const isTournamentActive = Boolean(tournament?.active);
  const hasNextStage = Boolean(
    tournament?.active && !tournament.completed && tournament.currentStage < tournament.totalStages
  );
  const nextStageGameId = hasNextStage && tournament
    ? tournament.stageGameIds[tournament.currentStage]
    : null;
  const nextStageTitle = nextStageGameId
    ? GAME_CATALOG.find((g) => g.id === nextStageGameId)?.title || 'Jeu suivant'
    : 'Jeu suivant';

  const [revealStep, setRevealStep] = useState(0);

  useEffect(() => {
    setRevealStep(0);
    const t1 = window.setTimeout(() => {
      setRevealStep(1);
      soundFx.countdownBeep(3);
    }, 180);
    const t2 = window.setTimeout(() => {
      setRevealStep(2);
      soundFx.countdownBeep(2);
    }, 680);
    let t4: number | undefined;
    const t3 = window.setTimeout(() => {
      setRevealStep(3);
      soundFx.victory();
      const palette = [
        first?.color || '#FF6B57',
        '#F5B841',
        '#FFFFFF',
        '#34D399',
        '#38BDF8',
      ];
      const fire = (originX: number) => {
        confetti({
          particleCount: tournament?.completed ? 95 : 68,
          spread: tournament?.completed ? 88 : 72,
          origin: { x: originX, y: 0.58 },
          colors: palette,
          disableForReducedMotion: true,
        });
      };
      fire(0.25);
      t4 = window.setTimeout(() => fire(0.75), 240);
    }, 1220);

    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.clearTimeout(t3);
      if (t4 !== undefined) window.clearTimeout(t4);
    };
  }, [tournament?.completed, first?.color]);

  const podiumSlots = [
    second ? { player: second, rank: 2, height: 'h-28 sm:h-36', color: '#94A3B8' } : null,
    first ? { player: first, rank: 1, height: 'h-36 sm:h-48', color: '#F5B841' } : null,
    third ? { player: third, rank: 3, height: 'h-20 sm:h-28', color: '#FB923C' } : null,
  ].filter(Boolean) as Array<{ player: PlayerPublic; rank: number; height: string; color: string }>;

  return (
    <motion.div
      initial={{ opacity: 0, y: 18 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
      className="max-w-3xl mx-auto w-full px-4 py-6 sm:py-10"
    >
      <div className="relative text-center mb-8 sm:mb-10 space-y-2">
        {revealStep >= 3 && (
          <div
            aria-hidden="true"
            className="animate-spotlight pointer-events-none fixed inset-x-0 top-0 h-[420px] -z-10"
            style={{
              background: `radial-gradient(ellipse at top, ${first?.color || '#F5B841'}30 0%, transparent 68%)`,
            }}
          />
        )}
        {isTournamentActive && tournament ? (
          <p className="inline-flex items-center gap-1.5 rounded-full border border-[#A78BFA]/45 bg-[#A78BFA]/15 px-3.5 py-1 text-xs font-bold uppercase tracking-wider text-[#DDD6FE]">
            <Trophy className="h-3.5 w-3.5 text-[#F5B841]" />
            {tournament.completed
              ? 'Grand Podium du Tournoi'
              : `Tournoi · Étape ${tournament.currentStage} / ${tournament.totalStages} terminée`}
          </p>
        ) : (
          <p className="text-sm text-[#F5B841] font-semibold">
            Fin de partie · {gameTitle}
          </p>
        )}
        <h2 className="text-3xl sm:text-5xl font-extrabold text-white tracking-tight">
          {revealStep < 3
            ? revealStep === 0
              ? '3…'
              : revealStep === 1
                ? '2…'
                : '1…'
            : tournament?.completed && first
              ? `${first.name} remporte le tournoi !`
              : first
                ? `${first.name} mène le salon !`
                : 'Classement final'}
        </h2>
      </div>

      {/* Podium */}
      <div className="flex items-end justify-center gap-3 sm:gap-6 mb-10 pt-6">
        {podiumSlots.map((slot, idx) => {
          const isVisible =
            (slot.rank === 3 && revealStep >= 1) ||
            (slot.rank === 2 && revealStep >= 2) ||
            (slot.rank === 1 && revealStep >= 3);
          return (
          <motion.div
            key={slot.player.id}
            initial={{ opacity: 0, y: 48, scale: 0.92 }}
            animate={
              isVisible
                ? { opacity: 1, y: 0, scale: slot.rank === 1 ? 1.04 : 1 }
                : { opacity: 0, y: 48, scale: 0.92 }
            }
            transition={{ type: 'spring', stiffness: 200, damping: 18 }}
            className="flex flex-col items-center w-28 sm:w-40"
          >
            {slot.rank === 1 && isVisible && (
              <div className="relative h-8 w-full mb-2">
                <span className="animate-crown-drop absolute bottom-0 left-1/2 inline-flex">
                  <Trophy className="w-8 h-8 text-[#F5B841] drop-shadow-[0_0_12px_rgba(245,184,65,0.65)]" />
                </span>
              </div>
            )}
            <PlayerAvatar
              avatar={slot.player.avatar}
              photoUrl={slot.player.photoUrl}
              frame={slot.player.avatarFrame}
              photoFilter={slot.player.photoFilter}
              isLeader={slot.rank === 1 || slot.player.isLeader}
              color={slot.player.color}
              name={slot.player.name}
              size="xl"
              className="mb-2"
            />
            <p className="text-sm sm:text-base font-bold text-white truncate max-w-full">
              {slot.player.name}
            </p>
            <p className="font-mono tabular-nums text-xs sm:text-sm text-slate-300 mb-3">
              {slot.player.score} pts
              {slot.player.gold > 0 ? ` · ${slot.player.gold} or` : ''}
            </p>
            <div
              className={`w-full ${slot.height} rounded-t-2xl flex items-start justify-center pt-4 border border-b-0`}
              style={{
                backgroundColor: '#171B30',
                borderColor: `${slot.color}66`,
              }}
              data-slot={idx}
            >
              <span
                className="font-display font-extrabold text-2xl sm:text-4xl tabular-nums"
                style={{ color: slot.color }}
              >
                {slot.rank}
              </span>
            </div>
          </motion.div>
          );
        })}
      </div>

      {/* Tournament Funny Awards */}
      {tournament?.completed && tournament.awards.length > 0 && (
        <section className="mb-8 space-y-3">
          <h3 className="text-center font-display text-lg font-extrabold text-[#F5B841]">
            Titres spéciaux du tournoi
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {tournament.awards.map((award, aIdx) => {
              const player = players.find((p) => p.id === award.playerId);
              if (!player) return null;
              return (
                <motion.div
                  key={`${award.playerId}-${award.title}`}
                  initial={{ opacity: 0, scale: 0.88, y: 12 }}
                  animate={
                    revealStep >= 3
                      ? { opacity: 1, scale: 1, y: 0 }
                      : { opacity: 0, scale: 0.88, y: 12 }
                  }
                  transition={{ delay: 0.12 + aIdx * 0.12, type: 'spring', stiffness: 220, damping: 18 }}
                  className="flex items-center gap-3 rounded-2xl bg-[#171B30] border border-[#F5B841]/45 p-3.5 shadow-lg"
                >
                  <PlayerAvatar
                    avatar={player.avatar}
                    photoUrl={player.photoUrl}
                    frame={player.avatarFrame}
                    photoFilter={player.photoFilter}
                    color={player.color}
                    size="md"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-extrabold text-white flex items-center gap-1.5">
                      <span className="animate-stamp-slam inline-block">{award.emoji}</span>
                      <span className="truncate">{award.title}</span>
                    </p>
                    <p className="text-xs text-slate-400 truncate">
                      {player.name} · {award.description}
                    </p>
                  </div>
                </motion.div>
              );
            })}
          </div>
        </section>
      )}

      {/* Fun 3-card MVP highlights (when not already showing tournament awards) */}
      {!tournament?.completed && revealStep >= 3 && players.length >= 2 && (
        <section className="mb-8 grid grid-cols-1 sm:grid-cols-3 gap-3">
          {[
            first
              ? {
                  emoji: '🏆',
                  title: 'MVP du salon',
                  player: first,
                  detail: `${first.score} pts`,
                  border: 'border-[#F5B841]/55',
                }
              : null,
            (() => {
              const richest = [...players].sort((a, b) => b.gold - a.gold || b.score - a.score)[0];
              if (!richest) return null;
              return richest.gold > 0
                ? {
                    emoji: '💰',
                    title: 'Roi de l’or',
                    player: richest,
                    detail: `${richest.gold} pièce${richest.gold > 1 ? 's' : ''}`,
                    border: 'border-[#34D399]/45',
                  }
                : second
                  ? {
                      emoji: '🔥',
                      title: 'Rival redoutable',
                      player: second,
                      detail: `À ${Math.max(0, (first?.score ?? 0) - second.score)} pt${
                        Math.max(0, (first?.score ?? 0) - second.score) > 1 ? 's' : ''
                      }`,
                      border: 'border-[#38BDF8]/45',
                    }
                  : null;
            })(),
            (() => {
              const last = sorted[sorted.length - 1];
              if (!last || last.id === first?.id) return null;
              return {
                emoji: '🎲',
                title: 'Outsider fun',
                player: last,
                detail: 'Prêt pour la revanche !',
                border: 'border-[#FF6B57]/45',
              };
            })(),
          ]
            .filter((item): item is NonNullable<typeof item> => Boolean(item))
            .map((card, cIdx) => (
              <motion.div
                key={card.title}
                initial={{ opacity: 0, y: 14, scale: 0.92 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{ delay: 0.1 + cIdx * 0.1, type: 'spring', stiffness: 230, damping: 18 }}
                className={`animate-squash-pop flex items-center gap-3 rounded-2xl bg-[#171B30] border ${card.border} p-3 shadow-lg`}
              >
                <span className="text-2xl shrink-0" aria-hidden="true">
                  {card.emoji}
                </span>
                <div className="min-w-0">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    {card.title}
                  </p>
                  <p className="text-sm font-extrabold text-white truncate">{card.player.name}</p>
                  <p className="text-xs text-slate-300 tabular-nums truncate">{card.detail}</p>
                </div>
              </motion.div>
            ))}
        </section>
      )}

      {rest.length > 0 && (
        <div className="bg-[#171B30] border border-[#2C3354] rounded-2xl divide-y divide-[#2C3354]/70 mb-8">
          {rest.map((p, i) => (
            <div key={p.id} className="flex items-center justify-between px-4 py-3">
              <div className="flex items-center gap-3 min-w-0">
                <span className="font-mono tabular-nums text-xs text-slate-400 w-6">
                  {i + 4}.
                </span>
                <PlayerAvatar
                  avatar={p.avatar}
                  photoUrl={p.photoUrl}
                  frame={p.avatarFrame}
                  photoFilter={p.photoFilter}
                  color={p.color}
                  name={p.name}
                  size="sm"
                />
                <span className="font-semibold text-sm text-white truncate">{p.name}</span>
              </div>
              <div className="flex items-center gap-3 font-mono tabular-nums text-sm">
                {p.gold > 0 && (
                  <span className="flex items-center gap-1 text-[#F5B841] text-xs">
                    <Coins className="w-3.5 h-3.5" />
                    {p.gold}
                  </span>
                )}
                <span className="font-bold text-white">{p.score} pts</span>
              </div>
            </div>
          ))}
        </div>
      )}

      {isHost ? (
        <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center justify-center gap-3">
          {hasNextStage && onNextTournamentStage ? (
            <button
              onClick={onNextTournamentStage}
              className="min-h-[52px] px-7 py-3 rounded-xl bg-[#A78BFA] hover:bg-[#B9A3FC] text-[#0E101E] font-extrabold text-sm flex items-center justify-center gap-2 transition-colors whitespace-nowrap shadow-lg"
            >
              Étape suivante : {nextStageTitle}
              <ArrowRight className="w-4 h-4" />
            </button>
          ) : rouletteAutoNext && onSpinRoulette ? (
            <button
              onClick={onSpinRoulette}
              className="min-h-[48px] px-6 py-3 rounded-xl bg-[#F5B841] hover:bg-[#F7C65E] text-[#0E101E] font-extrabold text-sm flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
            >
              <Dices className="w-4 h-4" />
              Jeu suivant au hasard !
            </button>
          ) : (
            <button
              onClick={onReplay}
              className="min-h-[54px] px-7 py-3 rounded-2xl bg-[#FF6B57] hover:bg-[#FF8270] text-[#0E101E] font-extrabold text-base flex items-center justify-center gap-2 transition-all whitespace-nowrap shadow-[0_0_24px_rgba(255,107,87,0.4)]"
            >
              <RotateCcw className="w-5 h-5" />
              Revanche rapide
            </button>
          )}
          {!hasNextStage && !rouletteAutoNext && onSpinRoulette && (
            <button
              onClick={onSpinRoulette}
              className="min-h-[48px] px-5 py-3 rounded-xl bg-[#202540] hover:bg-[#2A3154] border border-[#F5B841]/50 text-[#F5B841] font-bold text-sm flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
            >
              <Dices className="w-4 h-4" />
              Jeu au hasard
            </button>
          )}
          <button
            onClick={onReturnLobby}
            className="min-h-[48px] px-6 py-3 rounded-xl bg-[#171B30] hover:bg-[#202540] border border-[#2C3354] text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
          >
            <Home className="w-4 h-4" />
            Retourner au Lobby
          </button>
        </div>
      ) : (
        <p className="text-center text-sm text-slate-400">
          {hasNextStage
            ? `En attente de l’hôte pour lancer ${nextStageTitle}...`
            : 'En attente de l’hôte pour relancer une partie ou changer de jeu...'}
        </p>
      )}
    </motion.div>
  );
}
