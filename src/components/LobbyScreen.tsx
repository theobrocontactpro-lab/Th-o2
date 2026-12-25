import { memo, useState, type FormEvent } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ArrowRight,
  Bot,
  Check,
  Copy,
  Crown,
  Dices,
  Play,
  Plus,
  QrCode,
  RotateCcw,
  Send,
  Settings2,
  Trash2,
  Trophy,
  Tv,
  Users,
  Camera,
  X,
} from 'lucide-react';
import {
  CONTENT_PACKS,
  GAME_CATALOG,
  PLAYER_AVATARS,
  PLAYER_COLORS,
  QUICK_CHAT_CHIPS,
  ROULETTE_COVER_IMAGE,
} from '../shared/constants';
import type {
  AvatarFrame,
  ChatBubbleEvent,
  GameId,
  PhotoFilter,
  RoomPublicState,
  RoomSettings,
} from '../shared/types';
import { StatusBanner } from './ui/StatusBanner';
import { PlayerAvatar } from './ui/PlayerAvatar';
import { AvatarFramePicker, PhotoAvatarPicker } from './ui/PhotoAvatarPicker';
import { FreeNumberControl } from './ui/FreeNumberControl';
import { QrCodeModal } from './ui/QrCodeModal';

interface LobbyScreenProps {
  room: RoomPublicState;
  chatBubbles: Record<string, ChatBubbleEvent>;
  onSendChat: (text: string) => Promise<string | null>;
  onEnterTv: () => void;
  onStartTournament: (totalStages: number, mode: 'random' | 'ordered') => Promise<string | null>;
  onUpdateSettings: (patch: Partial<RoomSettings>) => void;
  onUpdateProfile: (patch: {
    avatar?: string;
    photoUrl?: string | null;
    avatarFrame?: AvatarFrame;
    photoFilter?: PhotoFilter;
    color?: string;
  }) => Promise<string | null>;
  onAddCustom: (
    type: 'faux-word' | 'spectre-scale' | 'bourse-theme' | 'qui-prompt' | 'choc-word',
    a: string,
    b?: string
  ) => Promise<string | null>;
  onRemoveCustom: (
    type: 'faux-word' | 'spectre-scale' | 'bourse-theme' | 'qui-prompt' | 'choc-word',
    idOrIndex: string | number
  ) => void;
  onStartGame: (gameId: GameId) => Promise<string | null>;
  onStartRoulette: () => Promise<string | null>;
  onResetScores: () => void;
  onAddBot: () => void;
  onRemoveBot: (botId: string) => void;
  onOpenStationZero?: () => void;
}

export const LobbyScreen = memo(function LobbyScreen({
  room,
  chatBubbles,
  onSendChat,
  onEnterTv,
  onStartTournament,
  onUpdateSettings,
  onUpdateProfile,
  onAddCustom,
  onRemoveCustom,
  onStartGame,
  onStartRoulette,
  onResetScores,
  onAddBot,
  onRemoveBot,
  onOpenStationZero,
}: LobbyScreenProps) {
  const isHost = room.hostId === room.myPlayerId;
  const me = room.players.find((p) => p.id === room.myPlayerId);
  const selectedGameId = room.settings.selectedGame;
  const selectedMeta = GAME_CATALOG.find((g) => g.id === selectedGameId) || GAME_CATALOG[0];
  const connectedCount = room.players.filter((p) => p.connected).length;
  const canStart = connectedCount >= selectedMeta.minPlayers;

  const excludedSet = new Set(room.settings.rouletteExcludedGames);
  const eligibleRouletteGames = GAME_CATALOG.filter(
    (g) => connectedCount >= g.minPlayers && !excludedSet.has(g.id)
  );
  const canSpinRoulette = eligibleRouletteGames.length > 0;

  const [copied, setCopied] = useState(false);
  const [startError, setStartError] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);
  const [spinning, setSpinning] = useState(false);
  const [customA, setCustomA] = useState('');
  const [customB, setCustomB] = useState('');
  const [customError, setCustomError] = useState<string | null>(null);
  const [imgErrors, setImgErrors] = useState<Record<string, boolean>>({});
  const [showProfileEditor, setShowProfileEditor] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [showRouletteConfig, setShowRouletteConfig] = useState(false);
  const [showQrModal, setShowQrModal] = useState(false);
  const [chatText, setChatText] = useState('');
  const [tournamentStages, setTournamentStages] = useState(3);
  const [tournamentMode, setTournamentMode] = useState<'random' | 'ordered'>('random');
  const [startingTournament, setStartingTournament] = useState(false);

  const inviteUrl = `${window.location.origin}/?room=${room.code}`;

  const handleCopyInvite = async () => {
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      const el = document.createElement('textarea');
      el.value = inviteUrl;
      document.body.appendChild(el);
      el.select();
      document.execCommand('copy');
      document.body.removeChild(el);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    }
  };

  const handleStart = async () => {
    setStartError(null);
    setStarting(true);
    const err = await onStartGame(selectedGameId);
    setStarting(false);
    if (err) setStartError(err);
  };

  const handleRoulette = async () => {
    setStartError(null);
    setSpinning(true);
    const err = await onStartRoulette();
    setSpinning(false);
    if (err) setStartError(err);
  };

  const handleLaunchTournament = async () => {
    setStartError(null);
    setStartingTournament(true);
    const err = await onStartTournament(tournamentStages, tournamentMode);
    setStartingTournament(false);
    if (err) setStartError(err);
  };

  const handleSendChatSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const clean = chatText.trim();
    if (!clean) return;
    setChatText('');
    await onSendChat(clean);
  };

  const toggleExcluded = (id: GameId) => {
    if (!isHost) return;
    const next = excludedSet.has(id)
      ? room.settings.rouletteExcludedGames.filter((g) => g !== id)
      : [...room.settings.rouletteExcludedGames, id];
    onUpdateSettings({ rouletteExcludedGames: next });
  };

  const supportsCustom =
    selectedGameId === 'faux-artiste' ||
    selectedGameId === 'spectre' ||
    selectedGameId === 'mega-bourse' ||
    selectedGameId === 'qui-de-nous' ||
    selectedGameId === 'choc-des-mots';

  const handleAddCustom = async (e: FormEvent) => {
    e.preventDefault();
    setCustomError(null);
    const type =
      selectedGameId === 'faux-artiste'
        ? 'faux-word'
        : selectedGameId === 'spectre'
          ? 'spectre-scale'
          : selectedGameId === 'mega-bourse'
            ? 'bourse-theme'
            : selectedGameId === 'qui-de-nous'
              ? 'qui-prompt'
              : 'choc-word';
    const err = await onAddCustom(type, customA, customB);
    if (err) {
      setCustomError(err);
    } else {
      setCustomA('');
      setCustomB('');
    }
  };

  const hasAnyScore = room.players.some((p) => p.score > 0 || p.gold > 0);

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
      className="w-full max-w-6xl mx-auto px-3 sm:px-6 pt-4 pb-[calc(6rem+env(safe-area-inset-bottom))] lg:pb-10 space-y-5 sm:space-y-6"
    >
      {/* Top Invite Strip */}
      <div className="rounded-2xl bg-[#171B30] border border-[#2C3354] p-4 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-slate-400 mb-1">Code du salon</p>
          <div className="flex items-baseline gap-3 flex-wrap">
            <span className="font-mono text-3xl sm:text-4xl font-bold tracking-[0.22em] text-white select-all">
              {room.code}
            </span>
            <span className="text-xs text-slate-400">
              {connectedCount} joueur{connectedCount > 1 ? 's' : ''} en ligne
            </span>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setShowProfileEditor((v) => !v)}
            className="min-h-[48px] px-3.5 py-2.5 rounded-xl bg-[#202540] hover:bg-[#2A3154] border border-[#2C3354] text-sm font-semibold text-white flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
          >
            <Camera className="w-4 h-4 text-[#F5B841]" />
            Ma PDP
          </button>

          <button
            type="button"
            onClick={() => setShowQrModal(true)}
            className="min-h-[48px] px-3.5 py-2.5 rounded-xl bg-[#202540] hover:bg-[#2A3154] border border-[#F5B841]/45 text-sm font-semibold text-[#F5B841] flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
          >
            <QrCode className="w-4 h-4" />
            QR Code
          </button>

          <button
            type="button"
            onClick={onEnterTv}
            className="min-h-[48px] px-3.5 py-2.5 rounded-xl bg-[#202540] hover:bg-[#2A3154] border border-[#38BDF8]/45 text-sm font-semibold text-[#38BDF8] flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
            title="Afficher le salon en mode Grand Écran TV"
          >
            <Tv className="w-4 h-4" />
            Écran TV
          </button>

          <button
            type="button"
            onClick={handleCopyInvite}
            className="min-h-[48px] px-4 py-2.5 rounded-xl bg-[#202540] hover:bg-[#2A3154] border border-[#2C3354] text-sm font-semibold text-white flex items-center justify-center gap-2 transition-colors whitespace-nowrap flex-1 sm:flex-none"
          >
            {copied ? (
              <>
                <Check className="w-4 h-4 text-[#34D399]" />
                Lien copié !
              </>
            ) : (
              <>
                <Copy className="w-4 h-4 text-slate-300" />
                Copier le lien
              </>
            )}
          </button>
        </div>
      </div>

      {/* Inline Profile / Photo Editor */}
      <AnimatePresence>
        {showProfileEditor && me && (
          <motion.section
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="overflow-hidden"
          >
            <div className="rounded-2xl bg-[#171B30] border border-[#F5B841]/40 p-4 sm:p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-white">Modifier ma photo, mon avatar et ma couleur</h2>
                <button
                  type="button"
                  onClick={() => setShowProfileEditor(false)}
                  aria-label="Fermer"
                  className="inline-flex h-10 w-10 items-center justify-center rounded-xl text-slate-400 hover:bg-[#202540] hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <PhotoAvatarPicker
                avatar={me.avatar}
                photoUrl={me.photoUrl}
                frame={me.avatarFrame}
                photoFilter={me.photoFilter}
                color={me.color}
                name={me.name}
                onChange={async (nextPhoto) => {
                  setProfileError(null);
                  const err = await onUpdateProfile({ photoUrl: nextPhoto ?? null });
                  if (err) setProfileError(err);
                }}
                onFilterChange={async (nextFilter) => {
                  setProfileError(null);
                  const err = await onUpdateProfile({ photoFilter: nextFilter });
                  if (err) setProfileError(err);
                }}
              />

              <AvatarFramePicker
                value={me.avatarFrame || 'none'}
                avatar={me.avatar}
                photoUrl={me.photoUrl}
                photoFilter={me.photoFilter}
                color={me.color}
                onChange={async (nextFrame) => {
                  setProfileError(null);
                  const err = await onUpdateProfile({ avatarFrame: nextFrame });
                  if (err) setProfileError(err);
                }}
              />

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <p className="text-xs font-semibold text-slate-300 mb-2">Émoji de secours</p>
                  <div className="grid grid-cols-6 sm:grid-cols-8 gap-1.5">
                    {PLAYER_AVATARS.map((em) => (
                      <button
                        key={em}
                        type="button"
                        onClick={async () => {
                          setProfileError(null);
                          const err = await onUpdateProfile({ avatar: em });
                          if (err) setProfileError(err);
                        }}
                        className={`min-h-[42px] rounded-xl text-lg flex items-center justify-center transition ${
                          me.avatar === em ? 'bg-[#202540] ring-2 ring-[#FF6B57]' : 'bg-[#0E101E] hover:bg-[#202540]'
                        }`}
                      >
                        {em}
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <p className="text-xs font-semibold text-slate-300 mb-2">Couleur</p>
                  <div className="flex flex-wrap gap-2">
                    {PLAYER_COLORS.map((c) => {
                      const taken = room.players.some((p) => p.id !== me.id && p.color === c.hex);
                      return (
                        <button
                          key={c.id}
                          type="button"
                          disabled={taken}
                          onClick={async () => {
                            setProfileError(null);
                            const err = await onUpdateProfile({ color: c.hex });
                            if (err) setProfileError(err);
                          }}
                          title={taken ? 'Déjà prise' : c.label}
                          className={`w-9 h-9 rounded-full transition ${
                            me.color === c.hex
                              ? 'ring-2 ring-white ring-offset-2 ring-offset-[#171B30] scale-105'
                              : taken
                                ? 'opacity-20 cursor-not-allowed'
                                : 'opacity-85 hover:opacity-100'
                          }`}
                          style={{ backgroundColor: c.hex }}
                        />
                      );
                    })}
                  </div>
                </div>
              </div>
              {profileError && <p className="text-xs text-[#FB7185] font-medium">{profileError}</p>}
            </div>
          </motion.section>
        )}
      </AnimatePresence>

      <StatusBanner
        tone={isHost && canStart ? 'active' : 'waiting'}
        message={
          isHost
            ? canStart
              ? `Tout est prêt pour lancer ${selectedMeta.title} !`
              : `Il faut au moins ${selectedMeta.minPlayers} joueurs pour ${selectedMeta.title} (${connectedCount}/${selectedMeta.minPlayers}).`
            : `En attente de l’hôte pour lancer ${selectedMeta.title}...`
        }
      />

      {/* Gartic Phone-style Top Players Strip */}
      <section className="rounded-2xl bg-[#171B30] border border-[#2C3354] p-4 sm:p-5 space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5">
            <h2 className="text-sm sm:text-base font-bold text-white flex items-center gap-2">
              <Users className="w-4 h-4 text-[#F5B841]" />
              Joueurs ({room.players.length}/12)
            </h2>
          </div>

          <div className="flex items-center gap-2">
            {isHost && hasAnyScore && (
              <button
                type="button"
                onClick={onResetScores}
                className="min-h-[42px] px-3 rounded-xl bg-[#202540] hover:bg-[#2A3154] border border-[#2C3354] text-xs font-semibold text-slate-300 hover:text-[#FF6B57] flex items-center gap-1.5 transition-colors"
                title="Remettre les scores cumulés à zéro"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Zéro
              </button>
            )}
            {isHost && room.players.length < 12 && (
              <button
                type="button"
                onClick={onAddBot}
                className="min-h-[42px] px-3.5 rounded-xl bg-[#202540] hover:bg-[#2A3154] border border-[#38BDF8]/40 text-xs font-bold text-[#38BDF8] flex items-center gap-1.5 transition-colors active:scale-[0.97]"
              >
                <Bot className="w-4 h-4" />
                + Bot
              </button>
            )}
          </div>
        </div>

        <ul className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-2.5">
          {room.players.map((p) => {
            const bubble = chatBubbles[p.id];
            return (
              <li
                key={p.id}
                className={`relative flex items-center gap-2.5 rounded-xl border p-2.5 transition-colors ${
                  p.id === room.myPlayerId
                    ? 'bg-[#202540] border-[#FF6B57]/60'
                    : 'bg-[#0E101E]/75 border-[#2C3354]'
                } ${p.connected ? '' : 'opacity-45'}`}
              >
                <AnimatePresence>
                  {bubble && (
                    <motion.div
                      key={bubble.id}
                      initial={{ opacity: 0, y: 6, scale: 0.9 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: -4, scale: 0.92 }}
                      className="pointer-events-none absolute -top-8 left-1/2 -translate-x-1/2 z-20 max-w-[165px] rounded-xl bg-white px-2.5 py-1 text-[11px] font-bold text-[#0E101E] shadow-lg truncate"
                    >
                      {bubble.text}
                      <span className="absolute left-1/2 -bottom-1 -translate-x-1/2 h-2 w-2 rotate-45 bg-white" />
                    </motion.div>
                  )}
                </AnimatePresence>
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
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1">
                    <span className="font-semibold text-xs sm:text-sm text-white truncate">
                      {p.name}
                    </span>
                    {p.isHost && (
                      <Crown className="w-3.5 h-3.5 text-[#F5B841] shrink-0" aria-label="Hôte" />
                    )}
                  </div>
                  <p className="text-[11px] text-slate-400 truncate flex items-center gap-1">
                    {p.isBot && <Bot className="w-3 h-3 text-[#38BDF8] shrink-0" aria-hidden="true" />}
                    {p.id === room.myPlayerId
                      ? 'Toi'
                      : p.isHost
                        ? 'Hôte'
                        : p.isBot
                          ? 'Bot'
                          : p.connected
                            ? 'Prêt'
                            : 'Hors ligne'}
                    {hasAnyScore ? ` · ${p.score}` : ''}
                  </p>
                </div>
                {isHost && p.isBot && (
                  <button
                    type="button"
                    onClick={() => onRemoveBot(p.id)}
                    aria-label={`Retirer ${p.name}`}
                    title={`Retirer ${p.name}`}
                    className="h-6 w-6 shrink-0 flex items-center justify-center rounded-md text-slate-400 hover:text-[#FB7185] hover:bg-[#202540] transition-colors"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </li>
            );
          })}
        </ul>

        {/* Quick lobby chat bubbles bar */}
        <div className="pt-2 border-t border-[#2C3354]/60 flex flex-col sm:flex-row gap-2 sm:items-center">
          <form onSubmit={handleSendChatSubmit} className="flex items-center gap-2 flex-1 min-w-0">
            <input
              type="text"
              value={chatText}
              onChange={(e) => setChatText(e.target.value)}
              maxLength={48}
              placeholder="Envoyer une petite bulle…"
              className="flex-1 min-w-0 min-h-[42px] px-3 rounded-xl bg-[#0E101E] border border-[#2C3354] text-sm text-white placeholder-slate-500 focus:outline-none focus:border-[#38BDF8]"
            />
            <button
              type="submit"
              disabled={!chatText.trim()}
              aria-label="Envoyer le message"
              className="h-[42px] w-[42px] shrink-0 rounded-xl bg-[#38BDF8] hover:bg-[#5EC8F9] disabled:opacity-40 text-[#0E101E] flex items-center justify-center transition"
            >
              <Send className="h-4 w-4" />
            </button>
          </form>
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
            {QUICK_CHAT_CHIPS.map((chip) => (
              <button
                key={chip}
                type="button"
                onClick={() => onSendChat(chip)}
                className="min-h-[36px] shrink-0 rounded-lg border border-[#2C3354] bg-[#202540] hover:border-[#F5B841]/60 px-2.5 text-xs font-semibold text-slate-200 whitespace-nowrap transition active:scale-95"
              >
                {chip}
              </button>
            ))}
          </div>
        </div>

        {!canStart && (
          <p className="text-xs text-slate-400">
            Partage le lien, le QR code ou clique sur <strong>+ Bot</strong> pour lancer la partie tout de suite.
          </p>
        )}
      </section>

      <div className="space-y-6">
        <div className="space-y-6">
          {/* Unified Games Selector (7 Party Games + Station Zéro) */}
          <section className="space-y-3">
            <h2 className="text-base font-bold text-white">Choisir un jeu</h2>
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2.5 sm:gap-3.5">
              {GAME_CATALOG.map((game) => {
                const active = selectedGameId === game.id;
                const enough = connectedCount >= game.minPlayers;
                return (
                  <button
                    key={game.id}
                    type="button"
                    disabled={!isHost}
                    onClick={() => {
                      setStartError(null);
                      onUpdateSettings({ selectedGame: game.id });
                    }}
                    className={`text-left rounded-xl sm:rounded-2xl overflow-hidden border transition-all flex flex-col ${
                      active
                        ? 'bg-[#202540] border-[#FF6B57] ring-1 ring-[#FF6B57]'
                        : 'bg-[#171B30] border-[#2C3354] hover:border-slate-500'
                    } ${!isHost ? 'cursor-default' : ''} ${!enough ? 'opacity-75' : ''}`}
                  >
                    <div className="aspect-[4/3] w-full bg-[#0E101E] relative overflow-hidden">
                      {!imgErrors[game.id] ? (
                        <img
                          src={game.coverImage}
                          alt={game.title}
                          loading="lazy"
                          decoding="async"
                          referrerPolicy="no-referrer"
                          onError={() => setImgErrors((prev) => ({ ...prev, [game.id]: true }))}
                          className={`w-full h-full object-cover ${game.coverClass || ''}`}
                        />
                      ) : (
                        <div
                          className="w-full h-full flex items-center justify-center p-2 text-center"
                          style={{ background: `linear-gradient(135deg, #171B30, ${game.accent}33)` }}
                        >
                          <span className="font-display font-bold text-white text-xs sm:text-sm">{game.title}</span>
                        </div>
                      )}
                    </div>
                    <div className="p-2.5 sm:p-3 space-y-1 flex-1 flex flex-col justify-between">
                      <div>
                        <div className="flex items-start justify-between gap-1.5">
                          <h3 className="text-xs sm:text-sm font-bold text-white leading-tight">
                            {game.title}
                          </h3>
                          {active && <Check className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#FF6B57] shrink-0 mt-0.5" />}
                        </div>
                        <p className="text-[11px] sm:text-xs text-slate-400 mt-0.5 line-clamp-2 leading-snug">
                          {game.subtitle}
                        </p>
                      </div>
                      <p className="text-[10px] sm:text-[11px] text-slate-400 pt-1">
                        {game.players} · {game.duration}
                      </p>
                    </div>
                  </button>
                );
              })}

              {onOpenStationZero && (
                <button
                  type="button"
                  onClick={onOpenStationZero}
                  className="text-left rounded-xl sm:rounded-2xl overflow-hidden border border-[#38BDF8]/50 bg-[#171B30] hover:bg-[#202540] hover:border-[#38BDF8] transition-all flex flex-col"
                >
                  <div className="aspect-[4/3] w-full bg-[#0E101E] relative overflow-hidden">
                    <img
                      src="/assets/aistudio/Plan_du_vaisseau_spatial_colore__6676c40e.png"
                      alt="Station Zéro"
                      loading="lazy"
                      decoding="async"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="p-2.5 sm:p-3 space-y-1 flex-1 flex flex-col justify-between">
                    <div>
                      <div className="flex items-start justify-between gap-1.5">
                        <h3 className="text-xs sm:text-sm font-bold text-white leading-tight">
                          Station Zéro
                        </h3>
                        <ArrowRight className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#38BDF8] shrink-0 mt-0.5" />
                      </div>
                      <p className="text-[11px] sm:text-xs text-slate-400 mt-0.5 line-clamp-2 leading-snug">
                        Déduction spatiale · 30 missions · Solo bots &amp; en ligne
                      </p>
                    </div>
                    <p className="text-[10px] sm:text-[11px] text-[#38BDF8] font-semibold pt-1">
                      1-15 joueurs · 256 skins
                    </p>
                  </div>
                </button>
              )}
            </div>
          </section>

          {/* Free Game Parameters */}
          <section className="rounded-2xl bg-[#171B30] border border-[#2C3354] p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Settings2 className="w-4 h-4 text-slate-400" />
                <h2 className="text-base font-bold text-white">
                  Paramètres · {selectedMeta.title}
                </h2>
              </div>
            </div>

            {/* Content Pack Selector */}
            <div className="space-y-2 pb-3 border-b border-[#2C3354]/70">
              <p className="text-xs font-semibold text-slate-300">Ambiance / Pack de thèmes</p>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {CONTENT_PACKS.map((pack) => {
                  const active = room.settings.contentPack === pack.id;
                  return (
                    <button
                      key={pack.id}
                      type="button"
                      disabled={!isHost}
                      onClick={() => onUpdateSettings({ contentPack: pack.id })}
                      className={`min-h-[44px] px-3 py-2 rounded-xl border text-left transition active:scale-[0.98] ${
                        active
                          ? 'border-[#38BDF8] bg-[#38BDF8]/15 text-white'
                          : 'border-[#2C3354] bg-[#131628] text-slate-300 hover:border-slate-500'
                      } ${!isHost ? 'cursor-default opacity-80' : ''}`}
                    >
                      <div className="text-xs sm:text-sm font-bold flex items-center gap-1.5">
                        <span>{pack.emoji}</span>
                        <span>{pack.label}</span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {selectedGameId === 'faux-artiste' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <FreeNumberControl
                  label="Manches"
                  value={room.settings.fauxRounds}
                  min={1}
                  max={20}
                  disabled={!isHost}
                  presets={[{ label: 'Express (1)', value: 1 }, { label: 'Classique (2)', value: 2 }, { label: 'Long (5)', value: 5 }]}
                  onChange={(v) => onUpdateSettings({ fauxRounds: v })}
                />
                <FreeNumberControl
                  label="Temps par trait"
                  value={room.settings.fauxTurnSeconds}
                  min={5}
                  max={120}
                  unit="s"
                  disabled={!isHost}
                  presets={[{ label: 'Speed (10s)', value: 10 }, { label: 'Classique (15s)', value: 15 }, { label: 'Détendu (30s)', value: 30 }]}
                  onChange={(v) => onUpdateSettings({ fauxTurnSeconds: v })}
                />
              </div>
            )}

            {selectedGameId === 'spectre' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <FreeNumberControl
                  label="Manches"
                  value={room.settings.spectreRounds}
                  min={1}
                  max={20}
                  disabled={!isHost}
                  presets={[{ label: 'Express (3)', value: 3 }, { label: 'Classique (5)', value: 5 }, { label: 'Long (10)', value: 10 }]}
                  onChange={(v) => onUpdateSettings({ spectreRounds: v })}
                />
                <FreeNumberControl
                  label="Temps de placement"
                  value={room.settings.spectreGuessSeconds}
                  min={5}
                  max={300}
                  step={5}
                  unit="s"
                  allowUnlimited
                  disabled={!isHost}
                  presets={[{ label: 'Express (20s)', value: 20 }, { label: 'Classique (45s)', value: 45 }, { label: 'Long (90s)', value: 90 }]}
                  onChange={(v) => onUpdateSettings({ spectreGuessSeconds: v })}
                />
              </div>
            )}

            {selectedGameId === 'mega-bourse' && (
              <div className="space-y-3.5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <FreeNumberControl
                    label="Manches"
                    value={room.settings.bourseRounds}
                    min={1}
                    max={20}
                    disabled={!isHost}
                    presets={[{ label: 'Express (1)', value: 1 }, { label: 'Classique (2)', value: 2 }, { label: 'Long (4)', value: 4 }]}
                    onChange={(v) => onUpdateSettings({ bourseRounds: v })}
                  />
                  <FreeNumberControl
                    label="Temps de création"
                    value={room.settings.bourseBuildSeconds}
                    min={10}
                    max={300}
                    step={5}
                    unit="s"
                    disabled={!isHost}
                    presets={[{ label: 'Express (45s)', value: 45 }, { label: 'Classique (90s)', value: 90 }, { label: 'Long (150s)', value: 150 }]}
                    onChange={(v) => onUpdateSettings({ bourseBuildSeconds: v })}
                  />
                </div>
                <div className="flex items-center justify-between rounded-xl border border-[#2C3354] bg-[#131628] px-3.5 py-3">
                  <span className="text-sm font-semibold text-white">Thème imposé par le jeu</span>
                  <input
                    type="checkbox"
                    disabled={!isHost}
                    checked={room.settings.bourseUseTheme}
                    onChange={(e) => onUpdateSettings({ bourseUseTheme: e.target.checked })}
                    className="h-5 w-5 accent-[#34D399]"
                  />
                </div>
              </div>
            )}

            {selectedGameId === 'qui-de-nous' && (
              <div className="space-y-3.5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <FreeNumberControl
                    label="Questions (manches)"
                    value={room.settings.quiRounds}
                    min={1}
                    max={20}
                    disabled={!isHost}
                    presets={[{ label: 'Express (3)', value: 3 }, { label: 'Classique (6)', value: 6 }, { label: 'Long (12)', value: 12 }]}
                    onChange={(v) => onUpdateSettings({ quiRounds: v })}
                  />
                  <FreeNumberControl
                    label="Temps pour voter"
                    value={room.settings.quiVoteSeconds}
                    min={5}
                    max={300}
                    step={5}
                    unit="s"
                    disabled={!isHost}
                    presets={[{ label: 'Express (15s)', value: 15 }, { label: 'Classique (25s)', value: 25 }, { label: 'Long (45s)', value: 45 }]}
                    onChange={(v) => onUpdateSettings({ quiVoteSeconds: v })}
                  />
                </div>
                <div className="flex items-center justify-between rounded-xl border border-[#2C3354] bg-[#131628] px-3.5 py-3">
                  <span className="text-sm font-semibold text-white">Autoriser l’auto-vote</span>
                  <input
                    type="checkbox"
                    disabled={!isHost}
                    checked={room.settings.quiAllowSelfVote}
                    onChange={(e) => onUpdateSettings({ quiAllowSelfVote: e.target.checked })}
                    className="h-5 w-5 accent-[#38BDF8]"
                  />
                </div>
              </div>
            )}

            {selectedGameId === 'la-question' && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                <FreeNumberControl
                  label="Manches"
                  value={room.settings.questionRounds}
                  min={1}
                  max={10}
                  disabled={!isHost}
                  presets={[{ label: '1', value: 1 }, { label: '2', value: 2 }, { label: '3', value: 3 }]}
                  onChange={(v) => onUpdateSettings({ questionRounds: v })}
                />
                <FreeNumberControl
                  label="Rédaction question"
                  value={room.settings.questionWriteSeconds}
                  min={10}
                  max={300}
                  step={5}
                  unit="s"
                  allowUnlimited
                  disabled={!isHost}
                  presets={[{ label: '30s', value: 30 }, { label: '45s', value: 45 }, { label: '90s', value: 90 }]}
                  onChange={(v) => onUpdateSettings({ questionWriteSeconds: v })}
                />
                <FreeNumberControl
                  label="Temps de réponse"
                  value={room.settings.questionTurnSeconds}
                  min={10}
                  max={300}
                  step={5}
                  unit="s"
                  allowUnlimited
                  disabled={!isHost}
                  presets={[{ label: '45s', value: 45 }, { label: '60s', value: 60 }, { label: '120s', value: 120 }]}
                  onChange={(v) => onUpdateSettings({ questionTurnSeconds: v })}
                />
              </div>
            )}

            {selectedGameId === 'telephone-arabe' && (
              <div className="space-y-3.5">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                  <FreeNumberControl
                    label="Nombre de tours"
                    value={room.settings.arabeTurns}
                    min={2}
                    max={10}
                    disabled={!isHost}
                    presets={[{ label: 'Court (3)', value: 3 }, { label: 'Classique (4)', value: 4 }, { label: 'Long (6)', value: 6 }]}
                    onChange={(v) => onUpdateSettings({ arabeTurns: v })}
                  />
                  <FreeNumberControl
                    label="Temps par tour"
                    value={room.settings.arabeWriteSeconds}
                    min={10}
                    max={300}
                    step={5}
                    unit="s"
                    allowUnlimited
                    disabled={!isHost}
                    presets={[{ label: '30s', value: 30 }, { label: '45s', value: 45 }, { label: '90s', value: 90 }]}
                    onChange={(v) => onUpdateSettings({ arabeWriteSeconds: v })}
                  />
                  <FreeNumberControl
                    label="Mots visibles"
                    value={room.settings.arabeSnippetWords}
                    min={3}
                    max={14}
                    disabled={!isHost}
                    presets={[{ label: 'Hard (4)', value: 4 }, { label: 'Normal (7)', value: 7 }, { label: 'Facile (10)', value: 10 }]}
                    onChange={(v) => onUpdateSettings({ arabeSnippetWords: v })}
                  />
                </div>
                <div className="flex items-center justify-between rounded-xl border border-[#2C3354] bg-[#131628] px-3.5 py-3">
                  <span className="text-sm font-semibold text-white">Proposer une amorce au tour 1</span>
                  <input
                    type="checkbox"
                    disabled={!isHost}
                    checked={room.settings.arabeUseStarter}
                    onChange={(e) => onUpdateSettings({ arabeUseStarter: e.target.checked })}
                    className="h-5 w-5 accent-[#A78BFA]"
                  />
                </div>
              </div>
            )}

            {selectedGameId === 'choc-des-mots' && (
              <div className="space-y-3.5">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                  <FreeNumberControl
                    label="Manches"
                    value={room.settings.chocRounds}
                    min={1}
                    max={20}
                    disabled={!isHost}
                    presets={[{ label: 'Express (2)', value: 2 }, { label: 'Classique (4)', value: 4 }, { label: 'Long (8)', value: 8 }]}
                    onChange={(v) => onUpdateSettings({ chocRounds: v })}
                  />
                  <FreeNumberControl
                    label="Temps d’écriture"
                    value={room.settings.chocWriteSeconds}
                    min={5}
                    max={180}
                    step={5}
                    unit="s"
                    disabled={!isHost}
                    presets={[{ label: '15s', value: 15 }, { label: '25s', value: 25 }, { label: '45s', value: 45 }]}
                    onChange={(v) => onUpdateSettings({ chocWriteSeconds: v })}
                  />
                  <FreeNumberControl
                    label="Vote par mot"
                    value={room.settings.chocRateSeconds}
                    min={5}
                    max={30}
                    unit="s"
                    disabled={!isHost}
                    presets={[{ label: 'Rapide (6s)', value: 6 }, { label: 'Classique (10s)', value: 10 }, { label: 'Cool (15s)', value: 15 }]}
                    onChange={(v) => onUpdateSettings({ chocRateSeconds: v })}
                  />
                </div>
                <div className="flex items-center justify-between rounded-xl border border-[#2C3354] bg-[#131628] px-3.5 py-3">
                  <span className="text-sm font-semibold text-white">Pénaliser les doublons (-1 pt si mot identique)</span>
                  <input
                    type="checkbox"
                    disabled={!isHost}
                    checked={room.settings.chocPenalizeDuplicates}
                    onChange={(e) => onUpdateSettings({ chocPenalizeDuplicates: e.target.checked })}
                    className="h-5 w-5 accent-[#FB923C]"
                  />
                </div>
              </div>
            )}

            {/* Custom Content Form */}
            {supportsCustom && (
              <div className="pt-4 border-t border-[#2C3354]/80 space-y-3">
                <p className="text-xs font-semibold text-slate-300">
                  {selectedGameId === 'faux-artiste'
                    ? 'Ajouter un mot secret personnalisé (optionnel)'
                    : selectedGameId === 'spectre'
                      ? 'Ajouter une échelle personnalisée (optionnel)'
                      : selectedGameId === 'mega-bourse'
                        ? 'Ajouter un thème personnalisé (optionnel)'
                        : selectedGameId === 'qui-de-nous'
                          ? 'Ajouter une question « Qui de nous… » (optionnel)'
                          : 'Ajouter un mot de départ personnalisé (optionnel)'}
                </p>
                <form onSubmit={handleAddCustom} className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={customA}
                    onChange={(e) => setCustomA(e.target.value)}
                    maxLength={
                      selectedGameId === 'qui-de-nous'
                        ? 110
                        : selectedGameId === 'mega-bourse'
                          ? 75
                          : selectedGameId === 'choc-des-mots'
                            ? 32
                            : 42
                    }
                    placeholder={
                      selectedGameId === 'faux-artiste'
                        ? 'Thème (ex : Cinéma)'
                        : selectedGameId === 'spectre'
                          ? 'Extrême 1 (ex : Fade)'
                          : selectedGameId === 'mega-bourse'
                            ? 'Ex : Le sac d’un prof de maths'
                            : selectedGameId === 'qui-de-nous'
                              ? 'Ex : Qui de nous oublierait son passeport ?'
                              : 'Ex : Raclette'
                    }
                    className="flex-1 min-h-[48px] px-3.5 rounded-xl bg-[#0E101E] border border-[#2C3354] text-base sm:text-sm text-white placeholder-slate-500 focus:outline-none focus:border-[#FF6B57]"
                  />
                  {(selectedGameId === 'faux-artiste' || selectedGameId === 'spectre') && (
                    <input
                      type="text"
                      value={customB}
                      onChange={(e) => setCustomB(e.target.value)}
                      maxLength={42}
                      placeholder={
                        selectedGameId === 'faux-artiste'
                          ? 'Mot (ex : Godzilla)'
                          : 'Extrême 10 (ex : Explosif)'
                      }
                      className="flex-1 min-h-[48px] px-3.5 rounded-xl bg-[#0E101E] border border-[#2C3354] text-base sm:text-sm text-white placeholder-slate-500 focus:outline-none focus:border-[#FF6B57]"
                    />
                  )}
                  <button
                    type="submit"
                    className="min-h-[48px] px-4 rounded-xl bg-[#202540] hover:bg-[#2A3154] border border-[#2C3354] text-sm font-semibold text-white flex items-center justify-center gap-1.5 shrink-0 transition-colors"
                  >
                    <Plus className="w-4 h-4" />
                    Ajouter
                  </button>
                </form>
                {customError && <p className="text-xs text-[#FB7185]">{customError}</p>}

                {selectedGameId === 'faux-artiste' && room.settings.fauxCustomWords.length > 0 && (
                  <div className="divide-y divide-[#2C3354]/60 text-xs text-slate-300">
                    {room.settings.fauxCustomWords.map((item) => (
                      <div key={item.id} className="flex items-center justify-between py-2 gap-2">
                        <span>
                          <strong className="text-white">{item.theme}</strong> · mot masqué ({item.addedBy})
                        </span>
                        {isHost && (
                          <button
                            onClick={() => onRemoveCustom('faux-word', item.id)}
                            aria-label="Supprimer"
                            className="text-slate-400 hover:text-[#FB7185] p-1"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                {selectedGameId === 'spectre' && room.settings.spectreCustomScales.length > 0 && (
                  <div className="divide-y divide-[#2C3354]/60 text-xs text-slate-300">
                    {room.settings.spectreCustomScales.map((item) => (
                      <div key={item.id} className="flex items-center justify-between py-2 gap-2">
                        <span>
                          {item.left} <span className="text-slate-500">↔</span> {item.right}
                        </span>
                        {isHost && (
                          <button
                            onClick={() => onRemoveCustom('spectre-scale', item.id)}
                            aria-label="Supprimer"
                            className="text-slate-400 hover:text-[#FB7185] p-1"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                {selectedGameId === 'mega-bourse' && room.settings.bourseCustomThemes.length > 0 && (
                  <div className="divide-y divide-[#2C3354]/60 text-xs text-slate-300">
                    {room.settings.bourseCustomThemes.map((item, idx) => (
                      <div key={`${item}-${idx}`} className="flex items-center justify-between py-2 gap-2">
                        <span>{item}</span>
                        {isHost && (
                          <button
                            onClick={() => onRemoveCustom('bourse-theme', idx)}
                            aria-label="Supprimer"
                            className="text-slate-400 hover:text-[#FB7185] p-1"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                {selectedGameId === 'qui-de-nous' && room.settings.quiCustomPrompts.length > 0 && (
                  <div className="divide-y divide-[#2C3354]/60 text-xs text-slate-300">
                    {room.settings.quiCustomPrompts.map((item, idx) => (
                      <div key={`${item}-${idx}`} className="flex items-center justify-between py-2 gap-2">
                        <span>{item}</span>
                        {isHost && (
                          <button
                            onClick={() => onRemoveCustom('qui-prompt', idx)}
                            aria-label="Supprimer"
                            className="text-slate-400 hover:text-[#FB7185] p-1"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                {selectedGameId === 'choc-des-mots' && room.settings.chocCustomWords.length > 0 && (
                  <div className="divide-y divide-[#2C3354]/60 text-xs text-slate-300">
                    {room.settings.chocCustomWords.map((item, idx) => (
                      <div key={`${item}-${idx}`} className="flex items-center justify-between py-2 gap-2">
                        <span>{item}</span>
                        {isHost && (
                          <button
                            onClick={() => onRemoveCustom('choc-word', idx)}
                            aria-label="Supprimer"
                            className="text-slate-400 hover:text-[#FB7185] p-1"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </section>

          {startError && (
            <p role="alert" className="text-sm text-[#FB7185] font-medium">
              {startError}
            </p>
          )}

          {/* Desktop Launch CTA */}
          {isHost && (
            <div className="hidden lg:block">
              <button
                type="button"
                onClick={handleStart}
                disabled={!canStart || starting}
                className="w-full min-h-[54px] px-6 py-3.5 rounded-2xl bg-[#FF6B57] hover:bg-[#FF8270] disabled:opacity-45 text-[#0E101E] font-extrabold text-base flex items-center justify-center gap-2.5 transition-colors shadow-lg shadow-[#FF6B57]/15"
              >
                <Play className="w-5 h-5 fill-current" />
                {starting ? 'Lancement...' : `Lancer ${selectedMeta.title}`}
              </button>
            </div>
          )}

          {/* Secondary Modes at the End: Mode Aléatoire + Mode Tournoi */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 pt-2">
            {/* Mode Aléatoire Card */}
            <section className="rounded-2xl overflow-hidden border border-[#F5B841]/40 bg-[#171B30]">
              <div className="flex flex-col sm:flex-row">
                <div className="relative h-32 sm:h-auto sm:w-44 shrink-0 overflow-hidden bg-[#101325]">
                  <img
                    src={ROULETTE_COVER_IMAGE}
                    alt="Mode Aléatoire"
                    loading="lazy"
                    decoding="async"
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t sm:bg-gradient-to-r from-[#171B30]/20 to-[#171B30]/80" />
                </div>

                <div className="flex-1 p-4 sm:p-5 flex flex-col justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <h2 className="font-display text-lg font-extrabold text-white flex items-center gap-2">
                        <Dices className="h-5 w-5 text-[#F5B841]" />
                        Mode Aléatoire
                      </h2>
                      {isHost && (
                        <button
                          type="button"
                          onClick={() => setShowRouletteConfig((v) => !v)}
                          className="min-h-[34px] rounded-lg border border-[#2C3354] bg-[#202540] px-2.5 text-xs font-semibold text-[#D5DCF4] hover:text-white"
                        >
                          {showRouletteConfig ? 'Masquer' : 'Options'}
                        </button>
                      )}
                    </div>
                    <p className="text-xs text-slate-300 leading-relaxed">
                      La roulette tire au sort un jeu compatible avec le salon ({eligibleRouletteGames.length} jeu{eligibleRouletteGames.length > 1 ? 'x' : ''} éligible{eligibleRouletteGames.length > 1 ? 's' : ''}).
                    </p>
                  </div>

                  {showRouletteConfig && isHost && (
                    <div className="space-y-3 rounded-xl border border-[#2C3354] bg-[#131628] p-3">
                      <label className="flex items-center justify-between gap-3 text-xs font-semibold text-white cursor-pointer">
                        <span>Proposer un jeu au hasard automatiquement après chaque partie</span>
                        <input
                          type="checkbox"
                          checked={room.settings.rouletteAutoNext}
                          onChange={(e) => onUpdateSettings({ rouletteAutoNext: e.target.checked })}
                          className="h-5 w-5 accent-[#F5B841]"
                        />
                      </label>
                      <div>
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-2">
                          Jeux inclus dans la roulette
                        </p>
                        <div className="flex flex-wrap gap-1.5">
                          {GAME_CATALOG.map((g) => {
                            const included = !excludedSet.has(g.id);
                            return (
                              <button
                                key={g.id}
                                type="button"
                                onClick={() => toggleExcluded(g.id)}
                                className={`min-h-[34px] rounded-lg border px-2.5 text-xs font-semibold transition ${
                                  included
                                    ? 'border-[#34D399]/60 bg-[#34D399]/15 text-[#34D399]'
                                    : 'border-[#2C3354] bg-[#0E101E] text-slate-500 line-through'
                                }`}
                              >
                                {g.title}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  )}

                  {isHost && (
                    <button
                      type="button"
                      disabled={!canSpinRoulette || spinning}
                      onClick={handleRoulette}
                      className="min-h-[48px] w-full sm:w-auto self-start rounded-xl bg-[#F5B841] hover:bg-[#F7C65E] disabled:opacity-45 px-5 py-2.5 text-sm font-extrabold text-[#0E101E] flex items-center justify-center gap-2 transition active:scale-[0.98]"
                    >
                      <Dices className={`h-4 w-4 ${spinning ? 'animate-spin' : ''}`} />
                      {spinning ? 'Lancement...' : 'Lancer la roulette !'}
                    </button>
                  )}
                </div>
              </div>
            </section>

            {/* Mode Tournoi Card */}
            <section className="rounded-2xl border border-[#A78BFA]/45 bg-[#171B30] p-4 sm:p-5 flex flex-col justify-between gap-4">
              <div className="space-y-1.5">
                <h2 className="font-display text-lg font-extrabold text-white flex items-center gap-2">
                  <Trophy className="h-5 w-5 text-[#A78BFA]" />
                  Mode Tournoi
                </h2>
                <p className="text-xs text-slate-300 leading-relaxed">
                  Enchaîne plusieurs jeux avec scores cumulés, grand podium final et titres rigolos (Champion, Ambianceur, Magnat de l’Or).
                </p>
              </div>

              {isHost && (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center gap-2">
                    {[3, 5].map((n) => (
                      <button
                        key={n}
                        type="button"
                        onClick={() => setTournamentStages(n)}
                        className={`min-h-[40px] flex-1 rounded-xl border text-xs font-bold transition ${
                          tournamentStages === n
                            ? 'border-[#A78BFA] bg-[#A78BFA]/20 text-white'
                            : 'border-[#2C3354] bg-[#0E101E] text-slate-400'
                        }`}
                      >
                        {n} jeux
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() => setTournamentMode((m) => (m === 'random' ? 'ordered' : 'random'))}
                      className="min-h-[40px] rounded-xl border border-[#2C3354] bg-[#202540] px-3 text-xs font-semibold text-slate-200 hover:text-white transition"
                    >
                      {tournamentMode === 'random' ? '🎲 Aléatoire' : '📋 Dans l’ordre'}
                    </button>
                  </div>

                  <button
                    type="button"
                    disabled={eligibleRouletteGames.length < 2 || startingTournament}
                    onClick={handleLaunchTournament}
                    className="min-h-[48px] w-full rounded-xl bg-[#A78BFA] hover:bg-[#B9A3FC] disabled:opacity-45 px-5 py-2.5 text-sm font-extrabold text-[#0E101E] flex items-center justify-center gap-2 transition active:scale-[0.98]"
                  >
                    <Trophy className="h-4 w-4" />
                    {startingTournament ? 'Lancement...' : `Lancer le Tournoi (${tournamentStages} jeux)`}
                  </button>
                </div>
              )}
            </section>
          </div>
        </div>
      </div>

      {/* Mobile thumb-zone bottom bar */}
      {isHost && (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-[#2C3354] bg-[#0E101E]/95 px-3 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] backdrop-blur-md lg:hidden">
          <div className="mx-auto flex max-w-lg items-center gap-2">
            <button
              type="button"
              disabled={!canSpinRoulette || spinning}
              onClick={handleRoulette}
              aria-label="Lancer la roulette aléatoire"
              className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#F5B841] text-[#0E101E] disabled:opacity-40"
            >
              <Dices className="h-5 w-5" />
            </button>
            <button
              type="button"
              onClick={handleStart}
              disabled={!canStart || starting}
              className="min-h-[48px] flex-1 rounded-xl bg-[#FF6B57] hover:bg-[#FF8270] disabled:opacity-45 px-4 text-sm font-extrabold text-[#0E101E] flex items-center justify-center gap-2"
            >
              <Play className="w-4 h-4 fill-current" />
              {starting ? 'Lancement...' : `Lancer ${selectedMeta.title}`}
            </button>
          </div>
        </div>
      )}

      <QrCodeModal
        open={showQrModal}
        onClose={() => setShowQrModal(false)}
        roomCode={room.code}
        inviteUrl={inviteUrl}
        playerCount={room.players.length}
        onCopyInvite={handleCopyInvite}
        copied={copied}
      />
    </motion.div>
  );
});
