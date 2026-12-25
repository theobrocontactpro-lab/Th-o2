import { useState, type FormEvent } from 'react';
import { motion } from 'framer-motion';
import {
  Check,
  X,
  Dices,
  Send,
  Mic,
  Flame,
  MessageCircleQuestion,
  ArrowRight,
  Infinity as InfinityIcon,
} from 'lucide-react';
import type { LaQuestionPublicState, PlayerPublic } from '../../shared/types';
import { emitAck } from '../../lib/socket';
import { soundFx } from '../../lib/sound';
import { TimerBar } from '../ui/TimerBar';
import { StatusBanner } from '../ui/StatusBanner';
import { PlayerAvatar } from '../ui/PlayerAvatar';
import { PhaseBanner } from '../ui/PhaseBanner';

interface LaQuestionGameProps {
  game: LaQuestionPublicState;
  players: PlayerPublic[];
  myPlayerId: string;
  isHost: boolean;
  serverOffsetMs: number;
  onNextRound: () => void;
}

export function LaQuestionGame({
  game,
  players,
  myPlayerId,
  isHost,
  serverOffsetMs,
  onNextRound,
}: LaQuestionGameProps) {
  const [questionDraft, setQuestionDraft] = useState('');
  const [answerDraft, setAnswerDraft] = useState('');
  const [showTextAnswer, setShowTextAnswer] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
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

  const byId = (id: string | null) => players.find((p) => p.id === id) || null;
  const myTarget = byId(game.myTargetId);
  const activeAsker = byId(game.activeAskerId);
  const activeTarget = byId(game.activeTargetId);
  const isMyTurn = game.activeTargetId === myPlayerId;
  const connectedCount = players.filter((p) => p.connected).length;

  const handleIdea = async () => {
    setError(null);
    const res = await emitAck<{ idea: string }>('game:question:idea');
    if (res.ok && res.data?.idea) {
      soundFx.pop();
      setQuestionDraft(res.data.idea);
    }
  };

  const handleSubmitQuestion = async (e: FormEvent) => {
    e.preventDefault();
    if (!questionDraft.trim()) {
      setError('Écris une question ou clique sur « Idée aléatoire ».');
      return;
    }
    setBusy(true);
    setError(null);
    const res = await emitAck('game:question:submit', { question: questionDraft });
    setBusy(false);
    if (!res.ok) {
      setError(res.error || 'Impossible d’envoyer la question.');
    } else {
      soundFx.lock();
    }
  };

  const handleChoose = async (choice: 'answer_text' | 'answer_oral' | 'dare') => {
    setError(null);
    setBusy(true);
    const res = await emitAck('game:question:choose', {
      choice,
      answerText: choice === 'answer_text' ? answerDraft : undefined,
    });
    setBusy(false);
    if (!res.ok) {
      setError(res.error || 'Action refusée.');
    } else {
      soundFx.pop();
      setAnswerDraft('');
      setShowTextAnswer(false);
    }
  };

  const handleValidate = async (accepted: boolean) => {
    setError(null);
    setBusy(true);
    const res = await emitAck('game:question:validate', { accepted });
    setBusy(false);
    if (!res.ok) {
      setError(res.error || 'Validation impossible.');
    } else {
      soundFx.lock();
    }
  };

  return (
    <div className="relative w-full max-w-2xl mx-auto px-3 sm:px-4 pt-3 pb-[calc(2.5rem+env(safe-area-inset-bottom))] space-y-4 sm:space-y-5">
      <PhaseBanner
        phaseKey={`lq-${game.round}-${game.phase}-${game.turnIndex}`}
        label={
          game.phase === 'writing'
            ? `MANCHE ${game.round} · QUESTIONS`
            : game.phase === 'answering'
              ? 'VÉRITÉ OU GAGE !'
              : game.phase === 'validating'
                ? 'RÉVÉLATION !'
                : 'SCORES !'
        }
        accent="#FB7185"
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
      {/* Header strip */}
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-[#FB7185]">
            La Question · Manche {game.round}/{game.totalRounds}
          </p>
          {(game.phase === 'answering' || game.phase === 'validating') && (
            <p className="text-xs text-slate-400">
              Tour {game.turnIndex + 1} sur {game.totalTurns}
            </p>
          )}
        </div>
        {game.phase !== 'round_result' && !game.phaseEndsAt && (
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
          label={
            game.phase === 'writing'
              ? 'Rédaction des questions'
              : game.phase === 'answering'
                ? 'Temps pour répondre ou prendre un gage'
                : 'Validation du groupe'
          }
        />
      )}

      {/* PHASE 1: WRITING */}
      {game.phase === 'writing' && (
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="space-y-4"
        >
          <StatusBanner
            tone={game.mySubmittedQuestion ? 'waiting' : 'active'}
            message={
              game.mySubmittedQuestion
                ? `Question envoyée ! (${game.writtenIds.length}/${connectedCount} prêts)`
                : 'Pose une question secrète à ta cible !'
            }
          />

          <div className="rounded-3xl border border-[#2C3354] bg-[#171B30] p-5 sm:p-6 space-y-5">
            {myTarget && (
              <div className="flex items-center gap-3.5 rounded-2xl border border-[#FB7185]/35 bg-[#FB7185]/10 p-3.5">
                <PlayerAvatar
                  avatar={myTarget.avatar}
                  photoUrl={myTarget.photoUrl}
                  frame={myTarget.avatarFrame}
                  photoFilter={myTarget.photoFilter}
                  isLeader={myTarget.isLeader}
                  color={myTarget.color}
                  name={myTarget.name}
                  size="lg"
                />
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-[#FB7185]">Tu poses une question à</p>
                  <p className="font-display text-xl font-extrabold text-white truncate">
                    {myTarget.name}
                  </p>
                </div>
              </div>
            )}

            {game.mySubmittedQuestion ? (
              <div className="rounded-2xl border border-[#2C3354] bg-[#131628] p-4 space-y-2">
                <p className="text-xs font-semibold text-slate-400">Ta question envoyée :</p>
                <p className="text-base font-medium text-white leading-relaxed">
                  « {game.mySubmittedQuestion} »
                </p>
                <div className="flex flex-wrap gap-2 pt-3">
                  {players.filter((p) => p.connected).map((p) => {
                    const done = game.writtenIds.includes(p.id);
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
              <form onSubmit={handleSubmitQuestion} className="space-y-3.5">
                <textarea
                  rows={3}
                  maxLength={160}
                  value={questionDraft}
                  onChange={(e) => setQuestionDraft(e.target.value)}
                  onFocus={(e) => e.currentTarget.scrollIntoView({ behavior: 'smooth', block: 'center' })}
                  placeholder="Ex : Quelle est ta plus grosse gaffe cette année ?"
                  className="w-full rounded-2xl border border-[#2C3354] bg-[#0E101E] p-4 text-base text-white placeholder-slate-500 focus:border-[#FB7185] focus:outline-none resize-none"
                />
                <div className="flex flex-col sm:flex-row gap-2.5">
                  <button
                    type="button"
                    onClick={handleIdea}
                    className="min-h-[48px] flex-1 rounded-xl border border-[#2C3354] bg-[#202540] hover:bg-[#2A3154] px-4 text-sm font-semibold text-white flex items-center justify-center gap-2 transition active:scale-[0.98]"
                  >
                    <Dices className="h-4 w-4 text-[#F5B841]" />
                    Idée aléatoire
                  </button>
                  <button
                    type="submit"
                    disabled={busy || questionDraft.trim().length < 3}
                    className="min-h-[48px] flex-1 rounded-xl bg-[#FB7185] hover:bg-[#FC8899] disabled:opacity-45 px-5 text-sm font-extrabold text-[#0E101E] flex items-center justify-center gap-2 transition active:scale-[0.98]"
                  >
                    <Send className="h-4 w-4" />
                    Envoyer la question
                  </button>
                </div>
              </form>
            )}
            {error && <p className="text-sm font-medium text-[#FF6B57]">{error}</p>}
          </div>
        </motion.div>
      )}

      {/* PHASE 2: ANSWERING */}
      {game.phase === 'answering' && (
        <motion.div
          key={`ans-${game.turnIndex}`}
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="space-y-4"
        >
          <StatusBanner
            tone={isMyTurn ? 'active' : 'waiting'}
            message={
              isMyTurn
                ? 'C’est à toi ! Réponds à la question ou relève un gage.'
                : `${activeTarget?.name || 'Le joueur'} choisit entre vérité et gage...`
            }
          />

          <div className="rounded-3xl border border-[#2C3354] bg-[#171B30] p-5 sm:p-6 space-y-5">
            <div className="flex items-center justify-between gap-3 flex-wrap">
              <div className="flex items-center gap-2.5">
                {activeAsker && (
                  <PlayerAvatar avatar={activeAsker.avatar} photoUrl={activeAsker.photoUrl} frame={activeAsker.avatarFrame} photoFilter={activeAsker.photoFilter} isLeader={activeAsker.isLeader} color={activeAsker.color} size="md" />
                )}
                <div>
                  <p className="text-[11px] uppercase tracking-wider text-slate-400">Question de</p>
                  <p className="text-sm font-bold text-white">{activeAsker?.name || 'Un joueur'}</p>
                </div>
              </div>
              <ArrowRight className="h-4 w-4 text-slate-500" />
              <div className="flex items-center gap-2.5">
                {activeTarget && (
                  <PlayerAvatar avatar={activeTarget.avatar} photoUrl={activeTarget.photoUrl} frame={activeTarget.avatarFrame} photoFilter={activeTarget.photoFilter} isLeader={activeTarget.isLeader} color={activeTarget.color} size="md" />
                )}
                <div>
                  <p className="text-[11px] uppercase tracking-wider text-[#FB7185]">Pour</p>
                  <p className="text-sm font-bold text-white">{activeTarget?.name || 'Cible'}</p>
                </div>
              </div>
            </div>

            <div className="rounded-2xl border border-[#2C3354] bg-[#101325] p-5 text-center">
              <MessageCircleQuestion className="mx-auto mb-2 h-6 w-6 text-[#FB7185]" />
              <p className="font-display text-xl sm:text-2xl font-bold text-white leading-snug">
                « {game.activeQuestion} »
              </p>
            </div>

            {isMyTurn ? (
              <div className="space-y-3">
                {showTextAnswer ? (
                  <div className="space-y-2.5">
                    <textarea
                      rows={3}
                      maxLength={240}
                      autoFocus
                      value={answerDraft}
                      onChange={(e) => setAnswerDraft(e.target.value)}
                      onFocus={(e) => e.currentTarget.scrollIntoView({ behavior: 'smooth', block: 'center' })}
                      placeholder="Écris ta réponse ici..."
                      className="w-full rounded-2xl border border-[#34D399]/50 bg-[#0E101E] p-4 text-base text-white placeholder-slate-500 focus:border-[#34D399] focus:outline-none resize-none"
                    />
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => setShowTextAnswer(false)}
                        className="min-h-[48px] rounded-xl border border-[#2C3354] bg-[#202540] px-4 text-sm font-semibold text-slate-300"
                      >
                        Retour
                      </button>
                      <button
                        type="button"
                        disabled={busy || !answerDraft.trim()}
                        onClick={() => handleChoose('answer_text')}
                        className="min-h-[48px] flex-1 rounded-xl bg-[#34D399] hover:bg-[#49DBA5] disabled:opacity-45 px-5 text-sm font-extrabold text-[#0E101E] flex items-center justify-center gap-2"
                      >
                        <Send className="h-4 w-4" />
                        Envoyer ma réponse
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 gap-2.5">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => setShowTextAnswer(true)}
                      className="min-h-[52px] w-full rounded-xl bg-[#34D399] hover:bg-[#49DBA5] px-5 text-sm font-extrabold text-[#0E101E] flex items-center justify-center gap-2 transition active:scale-[0.98]"
                    >
                      <Send className="h-4 w-4" />
                      Répondre par écrit
                    </button>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleChoose('answer_oral')}
                        className="min-h-[52px] rounded-xl border border-[#38BDF8]/50 bg-[#38BDF8]/15 hover:bg-[#38BDF8]/25 px-4 text-sm font-bold text-[#38BDF8] flex items-center justify-center gap-2 transition active:scale-[0.98]"
                      >
                        <Mic className="h-4 w-4" />
                        Répondu à l’oral
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleChoose('dare')}
                        className="min-h-[52px] rounded-xl bg-[#FF6B57] hover:bg-[#FF8270] px-4 text-sm font-extrabold text-[#0E101E] flex items-center justify-center gap-2 transition active:scale-[0.98]"
                      >
                        <Flame className="h-4 w-4" />
                        Prendre un gage !
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <p className="text-center text-sm text-slate-400">
                Écoute bien {activeTarget?.name}… il/elle va répondre ou piocher un gage !
              </p>
            )}
            {error && <p className="text-sm font-medium text-[#FF6B57]">{error}</p>}
          </div>
        </motion.div>
      )}

      {/* PHASE 3: GROUP VALIDATING */}
      {game.phase === 'validating' && (
        <motion.div
          key={`val-${game.turnIndex}`}
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="space-y-4"
        >
          <StatusBanner
            tone={isMyTurn ? 'waiting' : game.myValidation !== null ? 'waiting' : 'active'}
            message={
              isMyTurn
                ? 'Le groupe valide ta réponse ou ton gage...'
                : game.myValidation !== null
                  ? 'Ton avis est enregistré ! En attente des autres...'
                  : `Est-ce que ${activeTarget?.name || 'le joueur'} a assuré ?`
            }
          />

          <div className="rounded-3xl border border-[#2C3354] bg-[#171B30] p-5 sm:p-6 space-y-5">
            {game.activeChoice === 'dare' ? (
              <div className="rounded-2xl border border-[#FF6B57]/50 bg-[#FF6B57]/10 p-5 text-center space-y-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#FF6B57]">
                  <Flame className="h-4 w-4" />
                  Gage pour {activeTarget?.name}
                </span>
                <p className="font-display text-xl sm:text-2xl font-extrabold text-white leading-snug">
                  {game.activeDareText}
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                <motion.p
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.25 }}
                  className="text-xs font-semibold text-slate-400 text-center"
                >
                  Question : « {game.activeQuestion} »
                </motion.p>
                <motion.div
                  initial={{ opacity: 0, y: 14, scale: 0.96 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  transition={{ delay: 0.22, duration: 0.34, ease: [0.16, 1, 0.3, 1] }}
                  className="rounded-2xl border border-[#34D399]/40 bg-[#34D399]/10 p-5 text-center space-y-1.5"
                >
                  <span className="text-xs font-bold uppercase tracking-wider text-[#34D399]">
                    Réponse de {activeTarget?.name}
                  </span>
                  <p className="font-display text-xl font-bold text-white leading-snug">
                    {game.activeAnswerText}
                  </p>
                </motion.div>
              </div>
            )}

            {/* Quick emoji reactions during reading */}
            <div className="flex items-center justify-center gap-2 pt-1">
              {['😂', '🔥', '😮'].map((emoji) => (
                <button
                  key={emoji}
                  type="button"
                  onClick={() => fireReaction(emoji)}
                  aria-label={`Réagir ${emoji}`}
                  className="min-h-[40px] min-w-[52px] rounded-xl bg-[#0E101E] hover:bg-[#202540] border border-[#2C3354] text-xl flex items-center justify-center transition"
                >
                  {emoji}
                </button>
              ))}
            </div>

            {!isMyTurn && (
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleValidate(true)}
                  className={`min-h-[56px] rounded-2xl border-2 px-4 text-base font-extrabold flex items-center justify-center gap-2 transition active:scale-95 ${
                    game.myValidation === true
                      ? 'border-[#34D399] bg-[#34D399] text-[#0E101E]'
                      : 'border-[#34D399]/60 bg-[#34D399]/15 text-[#34D399] hover:bg-[#34D399]/25'
                  }`}
                >
                  <Check className="h-5 w-5" />
                  Validé !
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleValidate(false)}
                  className={`min-h-[56px] rounded-2xl border-2 px-4 text-base font-extrabold flex items-center justify-center gap-2 transition active:scale-95 ${
                    game.myValidation === false
                      ? 'border-[#FF6B57] bg-[#FF6B57] text-[#0E101E]'
                      : 'border-[#FF6B57]/60 bg-[#FF6B57]/15 text-[#FF6B57] hover:bg-[#FF6B57]/25'
                  }`}
                >
                  <X className="h-5 w-5" />
                  Refusé
                </button>
              </div>
            )}

            <p className="text-center text-xs text-slate-400">
              {Object.keys(game.validations).length} vote(s) enregistré(s) · +2 pts si validé à la majorité
            </p>
            {error && <p className="text-sm font-medium text-[#FF6B57] text-center">{error}</p>}
          </div>
        </motion.div>
      )}

      {/* PHASE 4: ROUND RESULT */}
      {game.phase === 'round_result' && (
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="rounded-3xl border border-[#2C3354] bg-[#171B30] p-5 sm:p-6 space-y-5"
        >
          <div className="text-center">
            <h2 className="font-display text-2xl font-extrabold text-white">
              Fin de la manche {game.round}
            </h2>
            <p className="text-sm text-slate-400 mt-1">Points gagnés sur ce tour</p>
          </div>

          <div className="divide-y divide-[#2C3354]/70">
            {players.map((p) => {
              const delta = game.roundDeltas?.[p.id] ?? 0;
              return (
                <div key={p.id} className="flex items-center justify-between py-3 gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <PlayerAvatar avatar={p.avatar} photoUrl={p.photoUrl} frame={p.avatarFrame} photoFilter={p.photoFilter} isLeader={p.isLeader} color={p.color} size="md" />
                    <span className="font-semibold text-white truncate">{p.name}</span>
                  </div>
                  <div className="flex items-center gap-3 font-mono tabular-nums">
                    <span className={`text-sm font-bold ${delta > 0 ? 'text-[#34D399]' : 'text-slate-500'}`}>
                      {delta > 0 ? `+${delta}` : '0'} pt
                    </span>
                    <span className="text-xs text-slate-400">{p.score} tot.</span>
                  </div>
                </div>
              );
            })}
          </div>

          {isHost ? (
            <button
              type="button"
              onClick={onNextRound}
              className="min-h-[52px] w-full rounded-2xl bg-[#FB7185] hover:bg-[#FC8899] px-6 text-sm font-extrabold text-[#0E101E] flex items-center justify-center gap-2"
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
