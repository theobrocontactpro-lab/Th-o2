import { useEffect, useState, type FormEvent } from 'react';
import { motion } from 'framer-motion';
import {
  Send,
  Check,
  Copy,
  Download,
  BookOpen,
  ArrowRight,
  Trophy,
  EyeOff,
  Infinity as InfinityIcon,
} from 'lucide-react';
import type { PlayerPublic, TelephoneArabePublicState } from '../../shared/types';
import { emitAck } from '../../lib/socket';
import { soundFx } from '../../lib/sound';
import { TimerBar } from '../ui/TimerBar';
import { StatusBanner } from '../ui/StatusBanner';
import { PlayerAvatar } from '../ui/PlayerAvatar';
import { PhaseBanner } from '../ui/PhaseBanner';

function renderHighlightedDeviation(text: string, prevText?: string | null) {
  if (!prevText) return text;
  const prevWords = new Set(
    prevText
      .toLowerCase()
      .split(/[\s,.;:!?'"«»()-]+/)
      .filter((w) => w.length > 2)
  );
  let newIdx = 0;
  return text.split(/(\s+)/).map((tok, i) => {
    const clean = tok.toLowerCase().replace(/^[,.;:!?'"«»()-]+|[,.;:!?'"«»()-]+$/g, '');
    const isNew = clean.length > 3 && !prevWords.has(clean);
    if (!isNew) return <span key={i}>{tok}</span>;
    const delay = Math.min(0.6, newIdx * 0.06);
    newIdx += 1;
    return (
      <motion.span
        key={i}
        initial={{ opacity: 0, scale: 0.72, y: 4 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ delay, duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
        className="inline-block rounded px-1 bg-[#F5B841]/25 text-[#FDE68A] font-semibold"
      >
        {tok}
      </motion.span>
    );
  });
}

interface TelephoneArabeGameProps {
  game: TelephoneArabePublicState;
  players: PlayerPublic[];
  myPlayerId: string;
  isHost: boolean;
  serverOffsetMs: number;
  onNextRound: () => void;
}

export function TelephoneArabeGame({
  game,
  players,
  myPlayerId,
  isHost,
  serverOffsetMs,
  onNextRound,
}: TelephoneArabeGameProps) {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedStories, setCopiedStories] = useState(false);
  const [bursts, setBursts] = useState<Array<{ id: number; emoji: string; left: number }>>([]);

  const fireReaction = (emoji: string) => {
    soundFx.pop();
    const id = Date.now() + Math.random();
    const left = 25 + Math.random() * 50;
    setBursts((prev) => [...prev.slice(-10), { id, emoji, left }]);
    window.setTimeout(() => {
      setBursts((prev) => prev.filter((b) => b.id !== id));
    }, 2400);
  };

  useEffect(() => {
    setText('');
    setError(null);
  }, [game.turn, game.phase]);

  const byId = (id: string) => players.find((p) => p.id === id);
  const connectedCount = players.filter((p) => p.connected).length;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (text.trim().length < 3) {
      setError('Écris au moins quelques mots pour continuer l’histoire.');
      return;
    }
    setBusy(true);
    setError(null);
    const res = await emitAck('game:arabe:submit', { text });
    setBusy(false);
    if (!res.ok) {
      setError(res.error || 'Envoi impossible.');
    } else {
      soundFx.lock();
    }
  };

  const handleRevealNext = async () => {
    setBusy(true);
    const res = await emitAck('game:arabe:reveal-next');
    setBusy(false);
    if (res.ok) soundFx.pop();
  };

  const handleVote = async (storyId: string) => {
    setBusy(true);
    setError(null);
    const res = await emitAck('game:arabe:vote', { storyId });
    setBusy(false);
    if (!res.ok) setError(res.error || 'Vote impossible.');
    else soundFx.lock();
  };

  const formatStoriesForExport = (): string => {
    const lines: string[] = ['JEUX1THEODORE — Histoires du Téléphone Cassé', ''];
    for (const story of game.stories) {
      lines.push(`=== ${story.label}${story.isWinner ? ' (GAGNANTE)' : ''} — ${story.voteCount ?? 0} vote(s) ===`);
      if (story.starter) lines.push(`Amorce : ${story.starter}`);
      for (const seg of story.segments) {
        const author = byId(seg.authorId)?.name || 'Anonyme';
        lines.push(`  [Tour ${seg.turn} · ${author}] ${seg.text}`);
      }
      lines.push('');
    }
    return lines.join('\n');
  };

  const handleDownloadStories = () => {
    const content = formatStoriesForExport();
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'jeux1theodore-histoires.txt';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    soundFx.pop();
  };

  const handleCopyStories = async () => {
    const content = formatStoriesForExport();
    try {
      await navigator.clipboard.writeText(content);
    } catch {
      const el = document.createElement('textarea');
      el.value = content;
      document.body.appendChild(el);
      el.select();
      document.execCommand('copy');
      document.body.removeChild(el);
    }
    setCopiedStories(true);
    soundFx.pop();
    window.setTimeout(() => setCopiedStories(false), 2200);
  };

  const currentRevealStory = game.stories[game.revealStoryIndex] || null;

  return (
    <div className="relative w-full max-w-2xl mx-auto px-3 sm:px-4 pt-3 pb-[calc(2.5rem+env(safe-area-inset-bottom))] space-y-4 sm:space-y-5">
      <PhaseBanner
        phaseKey={`arabe-${game.phase}-${game.turn}`}
        label={
          game.phase === 'writing'
            ? `TOUR ${game.turn}/${game.totalTurns}`
            : game.phase === 'reveal'
              ? 'LECTURE !'
              : game.phase === 'voting'
                ? 'À VOTER !'
                : 'PALMARÈS !'
        }
        accent="#A78BFA"
      />
      {bursts.length > 0 && (
        <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-50 overflow-hidden">
          {bursts.map((b) => (
            <span
              key={b.id}
              className="animate-reaction-float fixed bottom-20 text-4xl"
              style={{ left: `${b.left}%` }}
            >
              {b.emoji}
            </span>
          ))}
        </div>
      )}
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-[#A78BFA]">
            Téléphone Cassé · {game.phase === 'writing' ? `Tour ${game.turn}/${game.totalTurns}` : game.phase === 'reveal' ? 'Révélation' : game.phase === 'voting' ? 'Vote final' : 'Résultats'}
          </p>
        </div>
        {game.phase === 'writing' && !game.phaseEndsAt && (
          <span className="inline-flex items-center gap-1 rounded-lg border border-[#34D399]/30 bg-[#34D399]/10 px-2.5 py-1 text-xs font-semibold text-[#34D399]">
            <InfinityIcon className="h-3.5 w-3.5" />
            Sans chrono
          </span>
        )}
      </div>

      {game.phaseEndsAt && (
        <TimerBar
          endsAt={game.phaseEndsAt}
          durationMs={game.phaseDurationMs}
          serverOffsetMs={serverOffsetMs}
          label={game.phase === 'writing' ? 'Écris la suite' : 'Temps pour voter'}
        />
      )}

      {/* PHASE 1: WRITING */}
      {game.phase === 'writing' && (
        <motion.div
          key={`arabe-turn-${game.turn}`}
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="space-y-4"
        >
          <StatusBanner
            tone={game.mySubmitted ? 'waiting' : 'active'}
            message={
              game.mySubmitted
                ? `Envoyé ! En attente des autres écrivains (${game.submittedIds.length}/${connectedCount})...`
                : game.turn === 1
                  ? 'Lance une nouvelle histoire !'
                  : 'Continue l’histoire en ne voyant que la fin…'
            }
          />

          <div className="rounded-3xl border border-[#2C3354] bg-[#171B30] p-5 sm:p-6 space-y-4">
            {game.turn === 1 ? (
              game.myPromptStarter ? (
                <div className="rounded-2xl border border-[#A78BFA]/40 bg-[#A78BFA]/10 p-4 space-y-1">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[#A78BFA]">
                    Amorce proposée
                  </p>
                  <p className="font-display text-lg font-bold text-white leading-snug">
                    {game.myPromptStarter}
                  </p>
                </div>
              ) : (
                <p className="text-sm text-slate-300">
                  Écris librement la première phrase d’une histoire complètement folle !
                </p>
              )
            ) : (
              <div className="rounded-2xl border border-[#A78BFA]/50 bg-[#101325] p-4 space-y-2">
                <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#A78BFA]">
                  <EyeOff className="h-3.5 w-3.5" />
                  Derniers mots du tour précédent (le début est caché !)
                </p>
                <p className="font-display text-xl font-bold text-white leading-snug">
                  « {game.myPreviousSnippet || '…'} »
                </p>
              </div>
            )}

            {game.mySubmitted ? (
              <div className="flex flex-wrap gap-2 pt-2">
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
            ) : (
              <form onSubmit={handleSubmit} className="space-y-3">
                <textarea
                  rows={3}
                  maxLength={240}
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  onFocus={(e) => e.currentTarget.scrollIntoView({ behavior: 'smooth', block: 'center' })}
                  placeholder={
                    game.turn === 1
                      ? 'Écris le début de ton histoire (1 à 2 phrases)...'
                      : 'Enchaîne directement après ces mots...'
                  }
                  className="w-full rounded-2xl border border-[#2C3354] bg-[#0E101E] p-4 text-base text-white placeholder-slate-500 focus:border-[#A78BFA] focus:outline-none resize-none"
                />
                <div className="flex items-center justify-between text-xs text-slate-400">
                  <span>{text.length}/240</span>
                  <span>Tout le monde écrit en même temps</span>
                </div>
                <button
                  type="submit"
                  disabled={busy || text.trim().length < 3}
                  className="min-h-[52px] w-full rounded-xl bg-[#A78BFA] hover:bg-[#B8A1FB] disabled:opacity-45 px-5 text-sm font-extrabold text-[#0E101E] flex items-center justify-center gap-2 transition active:scale-[0.98]"
                >
                  <Send className="h-4 w-4" />
                  Valider ma phrase
                </button>
              </form>
            )}
            {error && <p className="text-sm font-medium text-[#FF6B57]">{error}</p>}
          </div>
        </motion.div>
      )}

      {/* PHASE 2: PROGRESSIVE REVEAL */}
      {game.phase === 'reveal' && currentRevealStory && (
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="space-y-4"
        >
          <StatusBanner
            tone={isHost ? 'active' : 'waiting'}
            message={`Lecture : ${currentRevealStory.label} (${game.revealStoryIndex + 1}/${game.stories.length})`}
          />

          <div className="rounded-3xl border border-[#2C3354] bg-[#171B30] p-5 sm:p-6 space-y-4">
            <div className="flex items-center gap-2">
              <BookOpen className="h-5 w-5 text-[#A78BFA]" />
              <h2 className="font-display text-xl font-extrabold text-white">
                {currentRevealStory.label}
              </h2>
            </div>

            {currentRevealStory.starter && (
              <div className="rounded-xl border border-[#2C3354] bg-[#101325] px-3.5 py-2.5 text-xs text-slate-300 italic">
                Amorce : {currentRevealStory.starter}
              </div>
            )}

            <div className="space-y-3">
              {currentRevealStory.segments.map((seg, idx) => {
                const author = byId(seg.authorId);
                const prevText =
                  idx > 0 ? currentRevealStory.segments[idx - 1].text : currentRevealStory.starter;
                return (
                  <motion.div
                    key={`${currentRevealStory.storyId}-${seg.turn}`}
                    initial={{ opacity: 0, x: idx % 2 === 0 ? -16 : 16, y: 8 }}
                    animate={{ opacity: 1, x: 0, y: 0 }}
                    transition={{ delay: idx * 0.08, duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
                    className="rounded-2xl border-l-4 bg-[#131628] p-4 space-y-1.5"
                    style={{ borderLeftColor: author?.color || '#A78BFA' }}
                  >
                    <div className="flex items-center gap-2">
                      {author && (
                        <PlayerAvatar
                          avatar={author.avatar}
                          photoUrl={author.photoUrl}
                          frame={author.avatarFrame}
                          photoFilter={author.photoFilter}
                          isLeader={author.isLeader}
                          color={author.color}
                          size="xs"
                        />
                      )}
                      <span className="text-xs font-bold text-slate-300">
                        {author?.name || 'Anonyme'} · Tour {seg.turn}
                      </span>
                    </div>
                    <p className="text-base text-white leading-relaxed">
                      {renderHighlightedDeviation(seg.text, prevText)}
                    </p>
                  </motion.div>
                );
              })}
            </div>

            {/* Quick emoji reactions during reading */}
            <div className="flex items-center justify-between gap-2 pt-1">
              <p className="text-[11px] text-slate-400">
                <span className="rounded px-1 bg-[#F5B841]/20 text-[#FDE68A] font-semibold">Mots surlignés</span> = déviations
              </p>
              <div className="flex items-center gap-1.5">
                {['😂', '🔥', '😮'].map((emoji) => (
                  <button
                    key={emoji}
                    type="button"
                    onClick={() => fireReaction(emoji)}
                    aria-label={`Réagir ${emoji}`}
                    className="min-h-[38px] min-w-[46px] rounded-xl bg-[#0E101E] hover:bg-[#202540] border border-[#2C3354] text-lg flex items-center justify-center transition"
                  >
                    {emoji}
                  </button>
                ))}
              </div>
            </div>

            {isHost ? (
              <button
                type="button"
                disabled={busy}
                onClick={handleRevealNext}
                className="min-h-[52px] w-full rounded-xl bg-[#A78BFA] hover:bg-[#B8A1FB] px-5 text-sm font-extrabold text-[#0E101E] flex items-center justify-center gap-2"
              >
                {game.revealSegmentCursor < game.totalTurns
                  ? 'Révéler la suite'
                  : game.revealStoryIndex < game.stories.length - 1
                    ? 'Histoire suivante'
                    : 'Passer au vote final'}
                <ArrowRight className="h-4 w-4" />
              </button>
            ) : (
              <p className="text-center text-xs text-slate-400">
                L’hôte dévoile les phrases au rythme de vos fous rires…
              </p>
            )}
          </div>
        </motion.div>
      )}

      {/* PHASE 3: VOTING */}
      {game.phase === 'voting' && (
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="space-y-4"
        >
          <StatusBanner
            tone={game.myVoteStoryId ? 'waiting' : 'active'}
            message={
              game.myVoteStoryId
                ? `Vote enregistré ! (${game.votedIds.length}/${connectedCount})`
                : 'Vote pour l’histoire la plus drôle !'
            }
          />

          <div className="space-y-3">
            {game.stories.map((story) => {
              const selected = game.myVoteStoryId === story.storyId;
              return (
                <button
                  key={story.storyId}
                  type="button"
                  disabled={Boolean(game.myVoteStoryId) || busy}
                  onClick={() => handleVote(story.storyId)}
                  className={`w-full text-left rounded-2xl border-2 p-4 space-y-2.5 transition active:scale-[0.99] ${
                    selected
                      ? 'border-[#A78BFA] bg-[#A78BFA]/15'
                      : 'border-[#2C3354] bg-[#171B30] hover:border-[#A78BFA]/60'
                  } disabled:opacity-85`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-display text-base font-extrabold text-white">
                      {story.label}
                    </span>
                    {selected && (
                      <span className="inline-flex items-center gap-1 text-xs font-bold text-[#A78BFA]">
                        <Check className="h-4 w-4" /> Choisi
                      </span>
                    )}
                  </div>
                  <p className="text-sm text-slate-200 leading-relaxed">
                    {story.segments.map((s) => s.text).join(' ')}
                  </p>
                </button>
              );
            })}
          </div>
          {error && <p className="text-sm font-medium text-[#FF6B57] text-center">{error}</p>}
        </motion.div>
      )}

      {/* PHASE 4: RESULT */}
      {game.phase === 'round_result' && (
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="space-y-4"
        >
          <div className="rounded-3xl border border-[#2C3354] bg-[#171B30] p-5 sm:p-6 space-y-5">
            <div className="text-center">
              <Trophy className="mx-auto mb-2 h-8 w-8 text-[#F5B841]" />
              <h2 className="font-display text-2xl font-extrabold text-white">
                Palmarès des histoires
              </h2>
              <p className="text-xs text-slate-400 mt-1">
                +3 pts au créateur · +1 pt par suite de l’histoire gagnante
              </p>
            </div>

            <div className="space-y-3">
              {game.stories.map((story) => (
                <div
                  key={story.storyId}
                  className={`rounded-2xl border p-4 space-y-2 ${
                    story.isWinner
                      ? 'border-[#F5B841] bg-[#F5B841]/10'
                      : 'border-[#2C3354] bg-[#131628]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-display text-base font-extrabold text-white">
                      {story.isWinner ? '👑 ' : ''}{story.label}
                    </span>
                    <span className="font-mono tabular-nums text-xs font-bold text-[#F5B841]">
                      {story.voteCount ?? 0} vote{(story.voteCount ?? 0) > 1 ? 's' : ''}
                    </span>
                  </div>
                  <p className="text-sm text-slate-200 leading-relaxed">
                    {story.segments.map((s) => s.text).join(' ')}
                  </p>
                </div>
              ))}
            </div>

            <div className="divide-y divide-[#2C3354]/70 border-t border-[#2C3354] pt-2">
              {players.map((p) => {
                const delta = game.roundDeltas?.[p.id] ?? 0;
                return (
                  <div key={p.id} className="flex items-center justify-between py-2.5 gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <PlayerAvatar avatar={p.avatar} photoUrl={p.photoUrl} frame={p.avatarFrame} photoFilter={p.photoFilter} isLeader={p.isLeader} color={p.color} size="sm" />
                      <span className="text-sm font-semibold text-white truncate">
                        {p.name} {p.id === myPlayerId ? '(toi)' : ''}
                      </span>
                    </div>
                    <span className={`font-mono tabular-nums text-sm font-bold ${delta > 0 ? 'text-[#34D399]' : 'text-slate-500'}`}>
                      {delta > 0 ? `+${delta} pt${delta > 1 ? 's' : ''}` : '0 pt'}
                    </span>
                  </div>
                );
              })}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={handleDownloadStories}
                className="min-h-[46px] rounded-xl bg-[#202540] hover:bg-[#2A3154] border border-[#2C3354] text-slate-200 hover:text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors"
              >
                <Download className="w-4 h-4 text-[#A78BFA]" />
                Sauvegarder (.txt)
              </button>
              <button
                type="button"
                onClick={handleCopyStories}
                className="min-h-[46px] rounded-xl bg-[#202540] hover:bg-[#2A3154] border border-[#2C3354] text-slate-200 hover:text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors"
              >
                {copiedStories ? (
                  <>
                    <Check className="w-4 h-4 text-[#34D399]" />
                    Copié !
                  </>
                ) : (
                  <>
                    <Copy className="w-4 h-4 text-slate-300" />
                    Copier les histoires
                  </>
                )}
              </button>
            </div>

            {isHost ? (
              <button
                type="button"
                onClick={onNextRound}
                className="min-h-[52px] w-full rounded-2xl bg-[#A78BFA] hover:bg-[#B8A1FB] px-6 text-sm font-extrabold text-[#0E101E] flex items-center justify-center gap-2"
              >
                Voir le podium final
                <ArrowRight className="h-4 w-4" />
              </button>
            ) : (
              <p className="text-center text-sm text-slate-400">En attente de l’hôte...</p>
            )}
          </div>
        </motion.div>
      )}
    </div>
  );
}
