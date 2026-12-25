import { useEffect, useRef, useState, type FormEvent } from 'react';
import { MessageSquare, Send, X } from 'lucide-react';
import { soundFx } from '../../lib/sound';
import type { StationPublicState } from '../../shared/station/types';
import { AstronautAvatar } from './AstronautAvatar';
import { HydraulicPressEjection } from './HydraulicPressEjection';

interface StationMeetingModalProps {
  state: StationPublicState;
  serverOffsetMs: number;
  onSendChat: (text: string) => Promise<string | null>;
  onVote: (targetId: string | 'skip') => Promise<string | null>;
  onSkipDiscussion: () => void;
}

const QUICK_CHIPS = ['C’est qui ?', 'Où ?', 'Suspect !', 'Je passe', 'J’étais seul'];
const GHOST_CHIPS = ['Bien joué !', 'Dommage…', 'C’est chaud !', 'Chut 👀'];

export function StationMeetingModal({
  state,
  serverOffsetMs,
  onSendChat,
  onVote,
  onSkipDiscussion,
}: StationMeetingModalProps) {
  const m = state.meeting;
  const me = state.players.find((p) => p.id === state.myPlayerId);
  const isHost = state.hostId === state.myPlayerId;
  const [text, setText] = useState('');
  const [chatErr, setChatErr] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const [lastSeenCount, setLastSeenCount] = useState(m?.chat.length ?? 0);
  const [nowMs, setNowMs] = useState(() => Date.now() + serverOffsetMs);
  const [revealedVoteCount, setRevealedVoteCount] = useState(0);
  const prevVotedLenRef = useRef(m?.votedIds.length ?? 0);
  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const chatCount = m?.chat.length ?? 0;
  const votedLen = m?.votedIds.length ?? 0;
  const isResultPhase = state.phase === 'meeting_result';
  const totalBallots = isResultPhase && m?.votesByVoter ? Object.keys(m.votesByVoter).length : 0;

  useEffect(() => {
    if (votedLen > prevVotedLenRef.current) {
      soundFx.voteStamp(votedLen);
    }
    prevVotedLenRef.current = votedLen;
  }, [votedLen]);

  useEffect(() => {
    if (!isResultPhase) {
      setRevealedVoteCount(0);
      return;
    }
    setRevealedVoteCount(0);
    if (totalBallots === 0) return;
    let shown = 0;
    const interval = window.setInterval(() => {
      shown += 1;
      setRevealedVoteCount(shown);
      soundFx.pop();
      if (shown >= totalBallots) {
        window.clearInterval(interval);
      }
    }, 240);
    return () => window.clearInterval(interval);
  }, [isResultPhase, totalBallots]);

  useEffect(() => {
    const t = window.setInterval(() => setNowMs(Date.now() + serverOffsetMs), 500);
    return () => window.clearInterval(t);
  }, [serverOffsetMs]);

  useEffect(() => {
    if (chatOpen) {
      setLastSeenCount(chatCount);
      chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
      window.setTimeout(() => inputRef.current?.focus(), 60);
    }
  }, [chatOpen, chatCount]);

  useEffect(() => {
    if (!chatOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setChatOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [chatOpen]);

  if (!m) return null;

  const remainingSec = Math.max(0, Math.ceil((m.phaseEndsAt - nowMs) / 1000));
  const isDiscuss = state.phase === 'meeting_discuss';
  const isVote = state.phase === 'meeting_vote';
  const isResult = state.phase === 'meeting_result';
  const aliveCount = state.players.filter((p) => p.alive).length;
  const unreadCount = chatOpen ? 0 : Math.max(0, m.chat.length - lastSeenCount);

  const sendMessage = async (raw: string) => {
    const clean = raw.trim();
    if (!clean || sending) return;
    setSending(true);
    setChatErr(null);
    const err = await onSendChat(clean);
    setSending(false);
    if (err) setChatErr(err);
    else {
      setText('');
      inputRef.current?.focus();
    }
  };

  const submitChat = async (e: FormEvent) => {
    e.preventDefault();
    await sendMessage(text);
  };

  const ballotEntries = isResult && m.votesByVoter ? Object.entries(m.votesByVoter) : [];
  const visibleBallots = ballotEntries.slice(0, revealedVoteCount);

  const getVoterOrbs = (targetId: string) => {
    if (!isResult || !m.votesByVoter) return [];
    return visibleBallots
      .filter(([, picked]) => picked === targetId)
      .map(([voterId]) => state.players.find((p) => p.id === voterId))
      .filter((p): p is NonNullable<typeof p> => Boolean(p));
  };

  const skipVotes = getVoterOrbs('skip');

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-[#070A16]/94">
      <div className="w-full max-w-5xl max-h-[96dvh] rounded-2xl sm:rounded-3xl bg-[#171B30] border-2 border-[#2C3354] p-3 sm:p-5 shadow-2xl flex flex-col gap-2.5 sm:gap-3.5 overflow-hidden">
        {/* Compact Meeting Header (great on landscape mobile!) */}
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#2C3354] shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            {m.reason === 'body' && m.victimColorId && (
              <AstronautAvatar
                colorId={m.victimColorId}
                skinId="none"
                avatar={m.victimAvatar || '🦊'}
                avatarPhotoUrl={m.victimAvatarPhotoUrl}
                size={42}
                fallen
              />
            )}
            <div className="min-w-0">
              <p className="text-[11px] font-semibold text-[#FACC15] truncate">
                {m.reason === 'body'
                  ? `${m.callerName} a signalé la boule brisée de ${m.victimName || 'un joueur'}`
                  : `${m.callerName} a sonné l’urgence au centre`}
              </p>
              <h2 className="font-display text-lg sm:text-2xl font-extrabold text-white leading-tight">
                {isDiscuss
                  ? 'Discussion'
                  : isVote
                    ? `Vote (${m.votedIds.length}/${aliveCount})`
                    : 'Verdict de la presse'}
              </h2>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {isHost && isDiscuss && (
              <button
                type="button"
                onClick={onSkipDiscussion}
                className="min-h-[38px] px-3 rounded-xl bg-[#202540] hover:bg-[#38BDF8] hover:text-[#0B1024] text-xs font-bold text-slate-200 transition whitespace-nowrap"
              >
                Passer au vote
              </button>
            )}
            <button
              type="button"
              onClick={() => setChatOpen(true)}
              aria-label="Ouvrir la discussion"
              title="Ouvrir la discussion"
              className="relative min-w-[40px] min-h-[38px] px-2.5 rounded-xl bg-[#202540] hover:bg-[#38BDF8] hover:text-[#0B1024] border border-[#2C3354] text-white flex items-center justify-center transition"
            >
              <MessageSquare className="w-4 h-4" />
              {unreadCount > 0 && (
                <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#EF4444] text-[10px] font-extrabold text-white flex items-center justify-center tabular-nums">
                  {unreadCount > 9 ? '9+' : unreadCount}
                </span>
              )}
            </button>
            <span className="font-mono text-lg sm:text-2xl font-extrabold tabular-nums text-[#FACC15] px-2.5 py-0.5 rounded-xl bg-[#0B1024] border border-[#2C3354]">
              {remainingSec}s
            </span>
          </div>
        </div>

        {/* Hydraulic Press Animation during meeting_result */}
        {isResult && (
          <div className="shrink-0">
            <HydraulicPressEjection
              ejectedName={m.ejectedName}
              colorId={m.ejectedColorId}
              skinId={m.ejectedSkinId}
              avatar={m.ejectedAvatar}
              avatarPhotoUrl={m.ejectedAvatarPhotoUrl}
              wasSaboteur={m.ejectedWasSaboteur}
              tie={m.tie}
              skipped={m.skipped}
            />
          </div>
        )}

        {/* Full-width Players Vote Grid */}
        <div className="flex-1 min-h-0 flex flex-col gap-2.5 overflow-y-auto pr-1">
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2">
            {state.players.map((p) => {
              const hasVoted = m.votedIds.includes(p.id);
              const myPick = m.myVote === p.id;
              const votes = m.voteCounts?.[p.id] || 0;
              const voters = getVoterOrbs(p.id);
              const canClick = isVote && me?.alive && !m.myVote && p.alive;
              const isSabAlly = state.myRole === 'saboteur' && p.role === 'saboteur' && p.id !== state.myPlayerId;
              return (
                <button
                  key={p.id}
                  type="button"
                  disabled={!canClick}
                  onClick={() => canClick && onVote(p.id)}
                  className={`relative rounded-xl sm:rounded-2xl p-2 sm:p-2.5 border-2 flex flex-col gap-1 text-left transition ${
                    !p.alive
                      ? 'bg-[#0B1024]/60 border-[#1E243C] opacity-55'
                      : myPick
                        ? 'bg-[#202540] border-[#FACC15]'
                        : isSabAlly
                          ? 'bg-[#2B1722] border-[#FF6B57]/70 hover:border-[#FF6B57]'
                          : canClick
                            ? 'bg-[#0B1024] border-[#2C3354] hover:border-[#FF6B57]'
                            : 'bg-[#0B1024] border-[#2C3354]'
                  }`}
                >
                  {p.alive && hasVoted && !isResult && (
                    <span className="animate-stamp-slam absolute -top-2 -right-1.5 px-1.5 py-0.5 rounded-md border-2 border-[#34D399] bg-[#061816] text-[9px] font-extrabold tracking-wider uppercase text-[#34D399] shadow-md pointer-events-none">
                      VOTÉ
                    </span>
                  )}
                  <div className="flex items-center gap-2 w-full">
                    <AstronautAvatar
                      colorId={p.colorId}
                      skinId={p.skinId}
                      avatar={p.avatar}
                      avatarPhotoUrl={p.avatarPhotoUrl}
                      size={42}
                      fallen={!p.alive}
                    />
                    <div className="min-w-0 flex-1">
                      <p className={`font-bold text-xs sm:text-sm truncate ${isSabAlly ? 'text-[#FF8270]' : 'text-white'}`}>
                        {p.name}
                      </p>
                      <p className="text-[10px] sm:text-[11px] text-slate-400">
                        {!p.alive
                          ? 'Brisé'
                          : isResult
                            ? `${voters.length}${revealedVoteCount < totalBallots ? '…' : ''} / ${votes} vote${votes > 1 ? 's' : ''}`
                            : hasVoted
                              ? 'A voté'
                              : isSabAlly
                                ? 'Allié saboteur'
                                : isVote
                                  ? 'Voter'
                                  : 'Présent'}
                      </p>
                    </div>
                  </div>
                    {isResult && voters.length > 0 && (
                      <div className="flex flex-wrap gap-1 pt-0.5">
                        {voters.map((v) => (
                          <span key={v.id} className="animate-stamp-slam inline-flex">
                            <AstronautAvatar
                              colorId={v.colorId}
                              skinId="none"
                              avatar={v.avatar}
                              avatarPhotoUrl={v.avatarPhotoUrl}
                              size={20}
                            />
                          </span>
                        ))}
                      </div>
                    )}
                  </button>
                );
              })}
            </div>

            {isResult && skipVotes.length > 0 && (
              <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#0B1024] border border-[#2C3354]">
                <span className="text-[11px] text-slate-400 font-semibold">Ont passé :</span>
                <div className="flex flex-wrap gap-1">
                  {skipVotes.map((v) => (
                    <AstronautAvatar
                      key={v.id}
                      colorId={v.colorId}
                      skinId="none"
                      avatar={v.avatar}
                      avatarPhotoUrl={v.avatarPhotoUrl}
                      size={20}
                    />
                  ))}
                </div>
              </div>
            )}

            {isVote && me?.alive && (
              <button
                type="button"
                disabled={Boolean(m.myVote)}
                onClick={() => onVote('skip')}
                className={`w-full min-h-[42px] rounded-xl border-2 font-bold text-xs sm:text-sm transition shrink-0 ${
                  m.myVote === 'skip'
                    ? 'bg-[#38BDF8] border-white text-[#0B1024]'
                    : 'bg-[#202540] border-[#2C3354] text-slate-200 hover:border-white disabled:opacity-50'
                }`}
              >
                {m.myVote === 'skip' ? 'Vote passé ✓' : 'Passer mon vote'}
              </button>
            )}
        </div>
      </div>

      {/* Large Closable Chat Overlay */}
      {chatOpen && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center p-2.5 sm:p-5 bg-[#070A16]/88"
          onClick={() => setChatOpen(false)}
        >
          <div
            className="w-full max-w-3xl h-[88dvh] max-h-[680px] rounded-2xl sm:rounded-3xl bg-[#13172B] border-2 border-[#38BDF8]/60 shadow-2xl flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 border-b border-[#2C3354] flex items-center justify-between gap-3 shrink-0 bg-[#171B30]">
              <div className="flex items-center gap-2 min-w-0">
                <MessageSquare className="w-5 h-5 text-[#38BDF8] shrink-0" />
                <span className="font-display font-bold text-base sm:text-lg text-white truncate">
                  {me?.alive ? 'Discussion en direct' : 'Canal fantômes (privé)'}
                </span>
                <span className="text-xs text-slate-400 tabular-nums shrink-0">({m.chat.length})</span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span className="font-mono text-sm font-extrabold tabular-nums text-[#FACC15] px-2 py-0.5 rounded-lg bg-[#0B1024] border border-[#2C3354]">
                  {remainingSec}s
                </span>
                <button
                  type="button"
                  onClick={() => setChatOpen(false)}
                  aria-label="Fermer le chat"
                  className="min-w-[38px] min-h-[38px] rounded-xl bg-[#202540] hover:bg-[#EF4444] text-white flex items-center justify-center transition"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto p-3 sm:p-4 space-y-2.5">
              {m.chat.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex items-start gap-2.5 rounded-2xl p-2.5 sm:p-3 text-xs sm:text-sm ${
                    msg.isGhost
                      ? 'bg-[#1E293B]/65 text-slate-300 italic'
                      : msg.senderId === state.myPlayerId
                        ? 'bg-[#202B52] text-white'
                        : 'bg-[#171B30] text-white'
                  }`}
                >
                  <div className="shrink-0">
                    <AstronautAvatar
                      colorId={msg.colorId}
                      skinId="none"
                      avatar={msg.avatar}
                      avatarPhotoUrl={msg.avatarPhotoUrl}
                      size={32}
                      ghost={msg.isGhost}
                    />
                  </div>
                  <div className="min-w-0 flex-1 leading-snug">
                    <p className="font-bold text-xs text-[#38BDF8] truncate">
                      {msg.senderName}
                      {msg.isGhost ? ' (fantôme)' : ''}
                    </p>
                    <p className="break-words text-slate-100 mt-0.5">{msg.text}</p>
                  </div>
                </div>
              ))}
              <div ref={chatEndRef} />
            </div>

            {!isResult && (
              <div className="p-3 border-t border-[#2C3354] space-y-2 shrink-0 bg-[#171B30]">
                <div className="flex gap-1.5 overflow-x-auto pb-0.5 no-scrollbar">
                  {(me?.alive ? QUICK_CHIPS : GHOST_CHIPS).map((chip) => (
                    <button
                      key={chip}
                      type="button"
                      onClick={() => sendMessage(chip)}
                      className="px-2.5 py-1.5 rounded-xl bg-[#0B1024] hover:bg-[#273054] text-xs font-semibold text-slate-200 whitespace-nowrap shrink-0 transition"
                    >
                      {chip}
                    </button>
                  ))}
                </div>
                <form onSubmit={submitChat} className="flex gap-2">
                  <input
                    ref={inputRef}
                    type="text"
                    value={text}
                    onChange={(e) => {
                      setText(e.target.value);
                      if (chatErr) setChatErr(null);
                    }}
                    maxLength={160}
                    placeholder="Écris un message..."
                    className="flex-1 min-w-0 min-h-[44px] px-3.5 rounded-xl bg-[#0B1024] border border-[#2C3354] text-sm text-white focus:outline-none focus:border-[#38BDF8]"
                  />
                  <button
                    type="submit"
                    disabled={sending || !text.trim()}
                    className="min-w-[44px] min-h-[44px] rounded-xl bg-[#38BDF8] disabled:opacity-45 text-[#0B1024] flex items-center justify-center shrink-0"
                    aria-label="Envoyer"
                  >
                    <Send className="w-4 h-4" />
                  </button>
                </form>
                {chatErr && <p className="text-xs text-[#FB7185] px-1">{chatErr}</p>}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
