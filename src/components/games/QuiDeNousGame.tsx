import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import confetti from 'canvas-confetti';
import { ArrowRight, Check, Crown, Users, Vote } from 'lucide-react';
import type { PlayerPublic, QuiDeNousPublicState } from '../../shared/types';
import { soundFx } from '../../lib/sound';
import { PlayerAvatar } from '../ui/PlayerAvatar';
import { TimerBar } from '../ui/TimerBar';
import { StatusBanner } from '../ui/StatusBanner';
import { PhaseBanner } from '../ui/PhaseBanner';

interface QuiDeNousGameProps {
  game: QuiDeNousPublicState;
  players: PlayerPublic[];
  myPlayerId: string;
  isHost: boolean;
  serverOffsetMs: number;
  onVote: (targetPlayerId: string) => Promise<string | null>;
  onNextRound: () => void;
}

export function QuiDeNousGame({
  game,
  players,
  myPlayerId,
  isHost,
  serverOffsetMs,
  onVote,
  onNextRound,
}: QuiDeNousGameProps) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const connectedCount = players.filter((p) => p.connected).length;
  const hasVoted = Boolean(game.myVoteTargetId);

  useEffect(() => {
    let t: number | undefined;
    setError(null);
    if (game.phase === 'voting') {
      soundFx.turnStart();
    } else if (game.phase === 'round_result') {
      soundFx.drumroll();
      t = window.setTimeout(() => {
        soundFx.reveal();
        if (game.winnerIds.length > 0) {
          soundFx.pointGain(2);
          confetti({
            particleCount: 55,
            spread: 65,
            origin: { y: 0.62 },
            colors: ['#38BDF8', '#F5B841', '#FF6B57', '#34D399'],
          });
        }
      }, 280);
    }
    return () => {
      if (t !== undefined) window.clearTimeout(t);
    };
  }, [game.phase, game.round, game.winnerIds.length]);

  const handleVote = async (targetId: string) => {
    if (hasVoted || busy) return;
    if (!game.allowSelfVote && targetId === myPlayerId) return;
    setError(null);
    setBusy(true);
    soundFx.voteStamp(game.votedIds.length + 1);
    const err = await onVote(targetId);
    setBusy(false);
    if (err) setError(err);
  };

  // Sort results by vote count descending
  const rankedPlayers =
    game.phase === 'round_result'
      ? [...players].sort(
          (a, b) => (game.voteCounts?.[b.id] ?? 0) - (game.voteCounts?.[a.id] ?? 0)
        )
      : players;

  const maxVotes =
    game.phase === 'round_result'
      ? Math.max(1, ...Object.values(game.voteCounts || {}))
      : 1;

  const winners = players.filter((p) => game.winnerIds.includes(p.id));

  return (
    <div className="w-full max-w-4xl mx-auto px-3 sm:px-4 pt-3 pb-[calc(1.5rem+env(safe-area-inset-bottom))] sm:py-6 space-y-4 sm:space-y-5">
      <PhaseBanner
        phaseKey={`qdn-${game.round}-${game.phase}`}
        label={game.phase === 'voting' ? `MANCHE ${game.round} · À VOTER !` : 'VERDICT !'}
        accent={game.phase === 'voting' ? '#38BDF8' : '#F5B841'}
      />
      {/* Header metadata */}
      <div className="flex items-center justify-between gap-3">
        <p className="text-xs sm:text-sm text-slate-400">
          Qui de nous ? · Manche{' '}
          <span className="font-mono tabular-nums text-white font-semibold">
            {game.round}/{game.totalRounds}
          </span>
        </p>
        <p className="text-xs text-slate-400 flex items-center gap-1.5">
          <Users className="w-3.5 h-3.5" />
          {game.allowSelfVote ? 'Auto-vote autorisé' : 'Auto-vote interdit'}
        </p>
      </div>

      {/* Status banner */}
      {game.phase === 'voting' ? (
        <StatusBanner
          tone={hasVoted ? 'success' : 'active'}
          message={
            hasVoted
              ? 'Vote secret enregistré ! En attente des autres joueurs...'
              : 'Désigne la personne qui correspond le mieux à cette question !'
          }
          rightText={`${game.votedIds.length}/${connectedCount} votes`}
        />
      ) : (
        <StatusBanner
          tone="success"
          message={
            winners.length === 1
              ? `${winners[0].name} remporte la manche !`
              : winners.length > 1
                ? `Égalité entre ${winners.map((w) => w.name).join(', ')} !`
                : 'Aucun vote n’a été enregistré cette manche.'
          }
        />
      )}

      {game.phase === 'voting' && (
        <TimerBar
          endsAt={game.phaseEndsAt}
          durationMs={game.phaseDurationMs}
          serverOffsetMs={serverOffsetMs}
          label="Temps restant pour voter"
        />
      )}

      {/* Main Prompt Card */}
      <motion.div
        key={`${game.round}-${game.prompt}`}
        initial={{ opacity: 0, y: 12, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
        className="rounded-3xl bg-[#171B30] border border-[#38BDF8]/40 p-6 sm:p-10 text-center shadow-xl shadow-black/25"
      >
        <p className="text-xs font-semibold text-[#38BDF8] mb-2">
          Thème de la manche
        </p>
        <h2 className="text-2xl sm:text-4xl font-extrabold text-white leading-tight tracking-tight">
          {game.prompt}
        </h2>
      </motion.div>

      {/* Voting Grid OR Result Bars */}
      {game.phase === 'voting' ? (
        <div className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {players.map((p) => {
              const isSelf = p.id === myPlayerId;
              const disabled = hasVoted || busy || (!game.allowSelfVote && isSelf);
              const selected = game.myVoteTargetId === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  disabled={disabled}
                  onClick={() => handleVote(p.id)}
                  className={`min-h-[76px] p-4 rounded-2xl border flex items-center justify-between gap-3 text-left transition-all active:scale-[0.98] ${
                    selected
                      ? 'bg-[#38BDF8]/20 border-[#38BDF8] text-white'
                      : disabled && !isSelf
                        ? 'bg-[#171B30]/70 border-[#2C3354] text-slate-400 opacity-65'
                        : !game.allowSelfVote && isSelf
                          ? 'bg-[#0E101E] border-[#2C3354] text-slate-500 opacity-55'
                          : 'bg-[#171B30] hover:bg-[#202540] border-[#2C3354] hover:border-[#38BDF8]/70 text-white'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <PlayerAvatar
                      avatar={p.avatar}
                      photoUrl={p.photoUrl}
                      frame={p.avatarFrame}
                      photoFilter={p.photoFilter}
                      isLeader={p.isLeader}
                      color={p.color}
                      name={p.name}
                      size="lg"
                    />
                    <div className="min-w-0">
                      <p className="font-bold text-base truncate">{p.name}</p>
                      <p className="text-xs text-slate-400">
                        {isSelf
                          ? game.allowSelfVote
                            ? 'Toi (j’assume !)'
                            : 'Auto-vote bloqué'
                          : p.connected
                            ? 'Appuie pour voter'
                            : 'Déconnecté'}
                      </p>
                    </div>
                  </div>
                  <div className="shrink-0">
                    {selected ? (
                      <Check className="w-5 h-5 text-[#38BDF8]" />
                    ) : !disabled ? (
                      <Vote className="w-4 h-4 text-slate-500" />
                    ) : null}
                  </div>
                </button>
              );
            })}
          </div>

          {error && (
            <p role="alert" className="text-sm text-[#FB7185] font-medium text-center">
              {error}
            </p>
          )}
        </div>
      ) : (
        <div className="rounded-3xl bg-[#171B30] border border-[#2C3354] p-5 sm:p-7 space-y-5">
          <div className="space-y-4">
            {rankedPlayers.map((p, idx) => {
              const count = game.voteCounts?.[p.id] ?? 0;
              const isWinner = game.winnerIds.includes(p.id);
              const delta = game.roundDeltas?.[p.id] ?? 0;
              const voters = Object.entries(game.votesByVoter || {})
                .filter(([, targetId]) => targetId === p.id)
                .map(([voterId]) => players.find((pl) => pl.id === voterId))
                .filter(Boolean) as PlayerPublic[];

              const ratio = maxVotes > 0 ? count / maxVotes : 0;

              return (
                <motion.div
                  key={p.id}
                  initial={{ opacity: 0, x: -12 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: idx * 0.06, duration: 0.25 }}
                  className={`rounded-2xl p-4 border space-y-2.5 ${
                    isWinner
                      ? 'bg-[#1D283A] border-[#F5B841]/70'
                      : 'bg-[#0E101E] border-[#2C3354]/80'
                  }`}
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="relative shrink-0">
                        {isWinner && (
                          <span
                            aria-hidden="true"
                            className="animate-crown-drop pointer-events-none absolute -top-5 left-1/2 z-10 text-xl"
                          >
                            <Crown className="w-5 h-5 text-[#F5B841] fill-[#F5B841]/40 drop-shadow" />
                          </span>
                        )}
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
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="font-bold text-base text-white truncate">
                            {p.name}
                          </span>
                        </div>
                        <p className="text-xs text-slate-400">
                          {count} vote{count > 1 ? 's' : ''}
                          {isWinner ? ' · Élu de la manche' : ''}
                        </p>
                      </div>
                    </div>
                    <div className="relative shrink-0">
                      {delta > 0 && (
                        <span
                          aria-hidden="true"
                          className="animate-score-float pointer-events-none absolute -top-5 right-0 font-mono text-sm font-extrabold text-[#34D399]"
                        >
                          +{delta}
                        </span>
                      )}
                      <span
                        className={`font-mono tabular-nums text-base font-bold ${
                          delta > 0 ? 'text-[#34D399]' : 'text-slate-500'
                        }`}
                      >
                        +{delta} pt{delta > 1 ? 's' : ''}
                      </span>
                    </div>
                  </div>

                  {/* Animated bouncy vote bar (compositor-only scaleX) */}
                  <div className="h-3 w-full rounded-full bg-[#202540] overflow-hidden">
                    <motion.div
                      initial={{ scaleX: 0 }}
                      animate={{ scaleX: ratio }}
                      transition={{ type: 'spring', stiffness: 170, damping: 14, delay: 0.12 + idx * 0.08 }}
                      className="h-full origin-left rounded-full"
                      style={{
                        backgroundColor: isWinner ? '#F5B841' : p.color,
                      }}
                    />
                  </div>

                  {/* Who voted for this player */}
                  {voters.length > 0 && (
                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5 pt-1 text-xs text-slate-300">
                      <span className="text-slate-500">Voté par :</span>
                      {voters.map((v, vIdx) => (
                        <motion.span
                          key={v.id}
                          initial={{ opacity: 0, x: -8 }}
                          animate={{ opacity: 1, x: 0 }}
                          transition={{ delay: 0.25 + idx * 0.06 + vIdx * 0.05 }}
                          className="inline-flex items-center gap-1 font-medium px-2 py-0.5 rounded-lg bg-[#171B30] border border-[#2C3354]"
                        >
                          <span className="w-2 h-2 rounded-full" style={{ backgroundColor: v.color }} />
                          <span>{v.avatar} {v.name}</span>
                          <span aria-hidden="true" className="text-slate-500">→</span>
                        </motion.span>
                      ))}
                    </div>
                  )}
                </motion.div>
              );
            })}
          </div>

          <p className="text-xs text-slate-400 text-center pt-1 border-t border-[#2C3354]/70">
            +2 pts pour le plus voté · +1 pt bonus pour ceux qui ont voté pour lui
          </p>

          {isHost ? (
            <button
              type="button"
              onClick={onNextRound}
              className="w-full min-h-[50px] rounded-2xl bg-[#FF6B57] hover:bg-[#FF8270] text-[#0E101E] font-extrabold text-base flex items-center justify-center gap-2 transition-colors"
            >
              {game.round >= game.totalRounds ? 'Voir le podium final' : 'Manche suivante'}
              <ArrowRight className="w-4 h-4" />
            </button>
          ) : (
            <p className="text-xs text-center text-slate-400">
              En attente de l’hôte pour la question suivante...
            </p>
          )}
        </div>
      )}
    </div>
  );
}
