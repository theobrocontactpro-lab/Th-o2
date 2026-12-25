import { useEffect, useState, type FormEvent } from 'react';
import { motion } from 'framer-motion';
import {
  Send,
  Check,
  ThumbsDown,
  ThumbsUp,
  Sparkles,
  Trophy,
  ArrowRight,
  Lock,
} from 'lucide-react';
import type { ChocDesMotsPublicState, ChocRating, PlayerPublic } from '../../shared/types';
import { emitAck } from '../../lib/socket';
import { soundFx } from '../../lib/sound';
import { TimerBar } from '../ui/TimerBar';
import { StatusBanner } from '../ui/StatusBanner';
import { PlayerAvatar } from '../ui/PlayerAvatar';
import { PhaseBanner } from '../ui/PhaseBanner';

interface ChocDesMotsGameProps {
  game: ChocDesMotsPublicState;
  players: PlayerPublic[];
  myPlayerId: string;
  isHost: boolean;
  serverOffsetMs: number;
  onNextRound: () => void;
}

export function ChocDesMotsGame({
  game,
  players,
  myPlayerId,
  isHost,
  serverOffsetMs,
  onNextRound,
}: ChocDesMotsGameProps) {
  const [word, setWord] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setWord('');
    setError(null);
  }, [game.round]);

  useEffect(() => {
    if (game.phase === 'rating' && game.penalizeDuplicates && game.currentEntry?.isDuplicate) {
      soundFx.stampSlam();
    }
  }, [game.phase, game.penalizeDuplicates, game.currentEntry?.entryId, game.currentEntry?.isDuplicate]);

  const byId = (id: string | null) => players.find((p) => p.id === id) || null;
  const connectedCount = players.filter((p) => p.connected).length;
  const wordCount = word.trim() ? word.trim().split(/\s+/).length : 0;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!word.trim()) {
      setError('Écris un mot en lien avec le mot affiché !');
      return;
    }
    if (wordCount > 2) {
      setError('Maximum 2 mots autorisés !');
      return;
    }
    setBusy(true);
    setError(null);
    const res = await emitAck('game:choc:submit', { word });
    setBusy(false);
    if (!res.ok) setError(res.error || 'Envoi impossible.');
    else soundFx.lock();
  };

  const handleRate = async (rating: ChocRating) => {
    if (!game.currentEntry || game.currentEntry.isMine || game.myCurrentRating) return;
    setBusy(true);
    setError(null);
    const res = await emitAck('game:choc:rate', {
      entryId: game.currentEntry.entryId,
      rating,
    });
    setBusy(false);
    if (!res.ok) {
      setError(res.error || 'Vote refusé.');
    } else {
      soundFx.pop();
    }
  };

  const sortedEntries = [...game.entries].sort((a, b) => (b.points ?? 0) - (a.points ?? 0));
  const topRanking = [...players].sort((a, b) => b.score - a.score).slice(0, 3);
  const topScore = topRanking[0]?.score ?? 0;

  return (
    <div className="w-full max-w-2xl mx-auto px-3 sm:px-4 pt-3 pb-[calc(2.5rem+env(safe-area-inset-bottom))] space-y-4 sm:space-y-5">
      <PhaseBanner
        phaseKey={`choc-${game.round}-${game.phase}`}
        label={
          game.phase === 'submitting'
            ? `MANCHE ${game.round} · À VOS MOTS`
            : game.phase === 'rating'
              ? 'VOTEZ !'
              : 'RÉSULTATS !'
        }
        accent="#FB923C"
      />
      <div className="flex items-center justify-between gap-3">
        <p className="text-xs font-semibold uppercase tracking-wider text-[#FB923C]">
          Choc des Mots · Manche {game.round}/{game.totalRounds}
        </p>
        {game.phase === 'rating' && (
          <span className="font-mono tabular-nums text-xs font-bold text-slate-300">
            Mot {game.currentIndex + 1}/{game.totalEntries}
          </span>
        )}
      </div>

      {game.phaseEndsAt && (
        <TimerBar
          endsAt={game.phaseEndsAt}
          durationMs={game.phaseDurationMs}
          serverOffsetMs={serverOffsetMs}
          label={game.phase === 'submitting' ? 'Temps pour proposer' : 'Note ce mot !'}
        />
      )}

      {/* PHASE 1: SUBMITTING */}
      {game.phase === 'submitting' && (
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="space-y-4"
        >
          <StatusBanner
            tone={game.mySubmittedWord ? 'waiting' : 'active'}
            message={
              game.mySubmittedWord
                ? `Mot envoyé ! (${game.submittedIds.length}/${connectedCount} prêts)`
                : 'Trouve le mot le plus drôle ou malin (2 mots max)'
            }
          />

          <div className="rounded-3xl border border-[#2C3354] bg-[#171B30] p-6 space-y-5 text-center">
            <div className="space-y-1">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Mot de départ
              </p>
              <h2 className="font-display text-4xl sm:text-5xl font-extrabold text-[#FB923C] tracking-tight">
                {game.promptWord}
              </h2>
            </div>

            {game.penalizeDuplicates && (
              <p className="text-xs font-medium text-[#F5B841]">
                Doublons pénalisés : -1 pt si quelqu’un écrit la même chose !
              </p>
            )}

            {game.mySubmittedWord ? (
              <div className="space-y-4">
                <div className="rounded-2xl border border-[#34D399]/40 bg-[#34D399]/10 p-4">
                  <p className="text-xs font-semibold text-[#34D399]">Ta proposition</p>
                  <p className="font-display text-2xl font-extrabold text-white mt-1">
                    {game.mySubmittedWord}
                  </p>
                </div>
                <div className="flex flex-wrap justify-center gap-2">
                  {players.filter((p) => p.connected).map((p) => {
                    const done = game.submittedIds.includes(p.id);
                    return (
                      <span
                        key={p.id}
                        className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-semibold ${
                          done
                            ? 'border-[#34D399]/50 bg-[#34D399]/10 text-[#34D399]'
                            : 'border-[#2C3354] bg-[#0E101E] text-slate-400'
                        }`}
                      >
                        <PlayerAvatar avatar={p.avatar} photoUrl={p.photoUrl} frame={p.avatarFrame} photoFilter={p.photoFilter} color={p.color} size="xs" />
                        {p.name}
                        {done && <Check className="h-3.5 w-3.5" />}
                      </span>
                    );
                  })}
                </div>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-3">
                <input
                  type="text"
                  maxLength={36}
                  enterKeyHint="send"
                  value={word}
                  onChange={(e) => setWord(e.target.value)}
                  onFocus={(e) => e.currentTarget.scrollIntoView({ behavior: 'smooth', block: 'center' })}
                  placeholder="Ton mot (ex : Catastrophe)"
                  className="w-full min-h-[54px] rounded-2xl border border-[#2C3354] bg-[#0E101E] px-4 text-center font-display text-xl font-bold text-white placeholder-slate-500 focus:border-[#FB923C] focus:outline-none"
                />
                <div className="flex items-center justify-between text-xs px-1">
                  <span className={wordCount > 2 ? 'text-[#FF6B57] font-bold' : 'text-slate-400'}>
                    {wordCount}/2 mot(s)
                  </span>
                  <span className="text-slate-500">Vote anonyme juste après</span>
                </div>
                <button
                  type="submit"
                  disabled={busy || !word.trim() || wordCount > 2}
                  className="min-h-[52px] w-full rounded-xl bg-[#FB923C] hover:bg-[#FCA55C] disabled:opacity-45 px-5 text-sm font-extrabold text-[#0E101E] flex items-center justify-center gap-2 transition active:scale-[0.98]"
                >
                  <Send className="h-4 w-4" />
                  Envoyer mon mot
                </button>
              </form>
            )}
            {error && <p className="text-sm font-medium text-[#FF6B57]">{error}</p>}
          </div>
        </motion.div>
      )}

      {/* PHASE 2: ANONYMOUS 1-BY-1 RATING */}
      {game.phase === 'rating' && game.currentEntry && (
        <motion.div
          key={game.currentEntry.entryId}
          initial={{ opacity: 0, scale: 0.96 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.22 }}
          className="space-y-4"
        >
          <StatusBanner
            tone={game.currentEntry.isMine || game.myCurrentRating ? 'waiting' : 'active'}
            message={
              game.currentEntry.isMine
                ? 'C’est TON mot ! Les autres sont en train de le noter…'
                : game.myCurrentRating
                  ? 'Note enregistrée ! Mot suivant imminent…'
                  : `En rapport avec « ${game.promptWord} » : tu en penses quoi ?`
            }
          />

          <div
            className={`relative overflow-hidden rounded-3xl border-2 bg-[#171B30] px-6 py-10 text-center space-y-3 shadow-xl ${
              game.penalizeDuplicates && game.currentEntry.isDuplicate
                ? 'animate-modal-shake border-[#EF4444]'
                : 'border-[#FB923C]/50'
            }`}
          >
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              {game.promptWord} →
            </p>
            <h2 className="animate-squash-pop font-display text-4xl sm:text-5xl font-extrabold text-white break-words">
              {game.currentEntry.word}
            </h2>
            {game.penalizeDuplicates && game.currentEntry.isDuplicate && (
              <div
                aria-label="Doublon pénalisé"
                className="animate-stamp-slam inline-block rounded-xl border-4 border-[#EF4444] bg-[#2D0E14]/95 px-4 py-1 text-base sm:text-lg font-display font-extrabold uppercase tracking-widest text-[#FF6B57] shadow-xl"
              >
                DOUBLON ! -1 PT
              </div>
            )}
          </div>

          {/* Dynamic mini-ranking between words */}
          {topRanking.length > 0 && (
            <div className="flex items-center justify-center gap-2 overflow-x-auto pb-0.5">
              {topRanking.map((pl, idx) => (
                <div
                  key={pl.id}
                  className="flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-[#131628] border border-[#2C3354] text-xs shrink-0"
                >
                  <span className="font-mono font-bold text-slate-400">{idx + 1}.</span>
                  <span className="font-semibold text-white truncate max-w-[84px]">{pl.name}</span>
                  <span className="font-mono font-bold text-[#F5B841] tabular-nums">{pl.score}</span>
                  {pl.score > 0 && pl.score === topScore && (
                    <span aria-hidden="true" title="En feu !">🔥</span>
                  )}
                </div>
              ))}
            </div>
          )}

          {game.currentEntry.isMine ? (
            <div className="rounded-2xl border border-[#2C3354] bg-[#131628] p-4 flex items-center justify-center gap-2 text-sm font-semibold text-slate-300">
              <Lock className="h-4 w-4 text-[#F5B841]" />
              Interdit de noter son propre mot ({game.currentRatedCount}/{Math.max(1, connectedCount - 1)} notes)
            </div>
          ) : (
            <div className="grid grid-cols-3 gap-2.5 sm:gap-3">
              <button
                type="button"
                disabled={busy || Boolean(game.myCurrentRating)}
                onClick={() => handleRate('nul')}
                className={`min-h-[76px] rounded-2xl border-2 flex flex-col items-center justify-center gap-1 transition active:scale-95 ${
                  game.myCurrentRating === 'nul'
                    ? 'border-[#FF6B57] bg-[#FF6B57] text-[#0E101E]'
                    : 'border-[#FF6B57]/50 bg-[#FF6B57]/15 text-[#FF6B57] hover:bg-[#FF6B57]/25 disabled:opacity-45'
                }`}
              >
                <ThumbsDown className="h-5 w-5" />
                <span className="text-sm font-extrabold">Nul</span>
                <span className="font-mono text-[11px] font-bold opacity-85">0 pt</span>
              </button>

              <button
                type="button"
                disabled={busy || Boolean(game.myCurrentRating)}
                onClick={() => handleRate('ok')}
                className={`min-h-[76px] rounded-2xl border-2 flex flex-col items-center justify-center gap-1 transition active:scale-95 ${
                  game.myCurrentRating === 'ok'
                    ? 'border-[#F5B841] bg-[#F5B841] text-[#0E101E]'
                    : 'border-[#F5B841]/50 bg-[#F5B841]/15 text-[#F5B841] hover:bg-[#F5B841]/25 disabled:opacity-45'
                }`}
              >
                <ThumbsUp className="h-5 w-5" />
                <span className="text-sm font-extrabold">OK</span>
                <span className="font-mono text-[11px] font-bold opacity-85">+1 pt</span>
              </button>

              <button
                type="button"
                disabled={busy || Boolean(game.myCurrentRating)}
                onClick={() => handleRate('cool')}
                className={`min-h-[76px] rounded-2xl border-2 flex flex-col items-center justify-center gap-1 transition active:scale-95 ${
                  game.myCurrentRating === 'cool'
                    ? 'border-[#34D399] bg-[#34D399] text-[#0E101E]'
                    : 'border-[#34D399]/50 bg-[#34D399]/15 text-[#34D399] hover:bg-[#34D399]/25 disabled:opacity-45'
                }`}
              >
                <Sparkles className="h-5 w-5" />
                <span className="text-sm font-extrabold">Cool</span>
                <span className="font-mono text-[11px] font-bold opacity-85">+2 pts</span>
              </button>
            </div>
          )}
          {error && <p className="text-sm font-medium text-[#FF6B57] text-center">{error}</p>}
        </motion.div>
      )}

      {/* PHASE 3: ROUND RESULT */}
      {game.phase === 'round_result' && (
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="rounded-3xl border border-[#2C3354] bg-[#171B30] p-5 sm:p-6 space-y-5"
        >
          <div className="text-center">
            <Trophy className="mx-auto mb-2 h-8 w-8 text-[#F5B841]" />
            <h2 className="font-display text-2xl font-extrabold text-white">
              Résultats · « {game.promptWord} »
            </h2>
            <p className="text-xs text-slate-400 mt-1">
              Bonus de +2 pts pour le mot le mieux noté !
            </p>
          </div>

          {sortedEntries.length === 0 ? (
            <p className="text-center text-sm text-slate-400 py-4">
              Personne n’a envoyé de mot sur cette manche.
            </p>
          ) : (
            <div className="space-y-2.5">
              {sortedEntries.map((entry) => {
                const author = byId(entry.authorId);
                return (
                  <div
                    key={entry.entryId}
                    className={`rounded-2xl border p-3.5 flex items-center justify-between gap-3 ${
                      entry.isWinner
                        ? 'border-[#F5B841] bg-[#F5B841]/10'
                        : 'border-[#2C3354] bg-[#131628]'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      {author && (
                        <PlayerAvatar
                          avatar={author.avatar}
                          photoUrl={author.photoUrl}
                          frame={author.avatarFrame}
                          photoFilter={author.photoFilter}
                          isLeader={author.isLeader}
                          color={author.color}
                          size="md"
                        />
                      )}
                      <div className="min-w-0">
                        <p className="font-display text-base font-extrabold text-white truncate">
                          {entry.isWinner ? '👑🔥 ' : (entry.coolCount ?? 0) >= 2 ? '🔥 ' : ''}{entry.word}
                        </p>
                        <p className="text-xs text-slate-400 truncate">
                          {author?.name || 'Joueur'}{author?.id === myPlayerId ? ' (toi)' : ''} ·{' '}
                          <span className="text-[#FF6B57]">{entry.nulCount ?? 0} nul</span> ·{' '}
                          <span className="text-[#F5B841]">{entry.okCount ?? 0} ok</span> ·{' '}
                          <span className="text-[#34D399]">{entry.coolCount ?? 0} cool</span>
                          {game.penalizeDuplicates && entry.isDuplicate ? ' · doublon -1' : ''}
                        </p>
                      </div>
                    </div>
                    <div className="text-right shrink-0 font-mono tabular-nums">
                      <p className="text-base font-extrabold text-white">
                        {entry.points ?? 0} pt{(entry.points ?? 0) > 1 ? 's' : ''}
                      </p>
                      {entry.isWinner && (
                        <p className="text-[11px] font-bold text-[#F5B841]">+2 bonus</p>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {isHost ? (
            <button
              type="button"
              onClick={onNextRound}
              className="min-h-[52px] w-full rounded-2xl bg-[#FB923C] hover:bg-[#FCA55C] px-6 text-sm font-extrabold text-[#0E101E] flex items-center justify-center gap-2"
            >
              {game.round >= game.totalRounds ? 'Voir le podium final' : `Manche ${game.round + 1}`}
              <ArrowRight className="h-4 w-4" />
            </button>
          ) : (
            <p className="text-center text-sm text-slate-400">En attente de l’hôte...</p>
          )}
        </motion.div>
      )}
    </div>
  );
}
