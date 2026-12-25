import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { motion } from 'framer-motion';
import { PlayerAvatar } from '../ui/PlayerAvatar';
import confetti from 'canvas-confetti';
import {
  ArrowRight,
  Check,
  Coins,
  Image as ImageIcon,
  Link2,
  Lock,
  ShoppingBag,
  Smile,
  Sparkles,
  Type,
  Unlock,
  Upload,
} from 'lucide-react';
import { BOURSE_STICKERS, BOURSE_TAGS } from '../../shared/constants';
import type {
  AnonymousPouch,
  BourseItem,
  BourseItemKind,
  MegaBoursePublicState,
  PlayerPublic,
} from '../../shared/types';
import { compressImageFile, isSafeImageUrl } from '../../lib/imageUtils';
import { soundFx } from '../../lib/sound';
import { TimerBar } from '../ui/TimerBar';
import { StatusBanner } from '../ui/StatusBanner';
import { PhaseBanner } from '../ui/PhaseBanner';

interface MegaBourseGameProps {
  game: MegaBoursePublicState;
  players: PlayerPublic[];
  myPlayerId: string;
  isHost: boolean;
  serverOffsetMs: number;
  onUpdateDraft: (payload: { title?: string; items?: BourseItem[]; lock?: boolean }) => Promise<string | null>;
  onSpotlight: (index: number) => void;
  onStartVoting: () => void;
  onVote: (aliasId: string) => Promise<string | null>;
  onRevealNext: () => void;
  onNextRound: () => void;
}

function ItemVisual({ item }: { item: BourseItem }) {
  const [imgFailed, setImgFailed] = useState(false);

  if (item.kind === 'image' && item.imageUrl && isSafeImageUrl(item.imageUrl) && !imgFailed) {
    return (
      <div className="space-y-2">
        <div className="aspect-[4/3] w-full rounded-xl overflow-hidden bg-[#0E101E]">
          <img
            src={item.imageUrl}
            alt={item.text || 'Objet de la bourse'}
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="w-full h-full object-cover"
          />
        </div>
        {item.text && <p className="text-sm font-semibold text-white leading-snug">{item.text}</p>}
      </div>
    );
  }

  if (item.kind === 'sticker' && item.stickerEmoji) {
    return (
      <div className="space-y-2">
        <div
          className="aspect-[4/3] w-full rounded-xl flex items-center justify-center text-6xl"
          style={{ backgroundColor: item.stickerBg || '#202540' }}
        >
          <span>{item.stickerEmoji}</span>
        </div>
        {item.text && <p className="text-sm font-semibold text-white leading-snug">{item.text}</p>}
      </div>
    );
  }

  return (
    <div className="aspect-[4/3] w-full rounded-xl bg-[#0E101E] border border-[#2C3354]/80 p-4 flex items-center justify-center text-center">
      <p className="text-base sm:text-lg font-bold text-white leading-snug">
        {item.text || 'Mystère complet'}
      </p>
    </div>
  );
}

export function MegaBourseGame({
  game,
  players,
  myPlayerId,
  isHost,
  serverOffsetMs,
  onUpdateDraft,
  onSpotlight,
  onStartVoting,
  onVote,
  onRevealNext,
  onNextRound,
}: MegaBourseGameProps) {
  const [title, setTitle] = useState(game.myDraft.title);
  const [items, setItems] = useState<BourseItem[]>(game.myDraft.items);
  const [draftError, setDraftError] = useState<string | null>(null);
  const [uploadingIndex, setUploadingIndex] = useState<number | null>(null);
  const [urlDrafts, setUrlDrafts] = useState<Record<number, string>>({});
  const [voteBusy, setVoteBusy] = useState(false);

  const fileInputRefs = useRef<Array<HTMLInputElement | null>>([]);
  const syncTimerRef = useRef<number | null>(null);
  const prevRoundRef = useRef(game.round);

  // Sync draft cleanly when a new round begins
  useEffect(() => {
    if (prevRoundRef.current !== game.round) {
      prevRoundRef.current = game.round;
      setTitle(game.myDraft.title);
      setItems(game.myDraft.items);
      setDraftError(null);
      setUrlDrafts({});
    }
  }, [game.round, game.myDraft]);

  useEffect(() => {
    const timers: number[] = [];
    if (game.phase === 'voting') {
      soundFx.marketBell();
    } else if (game.phase === 'reveal') {
      soundFx.drumroll();
      timers.push(window.setTimeout(() => soundFx.reveal(), 280));
    } else if (game.phase === 'round_result') {
      soundFx.victory();
      [0, 1, 2, 3, 4].forEach((i) => {
        timers.push(window.setTimeout(() => soundFx.coinChime(i), i * 110));
      });
      confetti({
        particleCount: 55,
        spread: 65,
        origin: { y: 0.65 },
        colors: ['#F5B841', '#34D399', '#FF6B57'],
      });
    }
    return () => {
      timers.forEach((t) => window.clearTimeout(t));
    };
  }, [game.phase, game.revealCursor]);

  useEffect(() => {
    return () => {
      if (syncTimerRef.current !== null) {
        window.clearTimeout(syncTimerRef.current);
        syncTimerRef.current = null;
      }
    };
  }, []);

  const scheduleSync = (nextTitle: string, nextItems: BourseItem[]) => {
    if (syncTimerRef.current !== null) window.clearTimeout(syncTimerRef.current);
    syncTimerRef.current = window.setTimeout(() => {
      syncTimerRef.current = null;
      onUpdateDraft({ title: nextTitle, items: nextItems }).catch(() => undefined);
    }, 350);
  };

  const updateItem = (idx: number, patch: Partial<BourseItem>) => {
    setItems((prev) => {
      const copy = prev.map((it, i) => (i === idx ? { ...it, ...patch } : it));
      scheduleSync(title, copy);
      return copy;
    });
  };

  const handleFileUpload = async (idx: number, e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setDraftError(null);
    setUploadingIndex(idx);
    try {
      const compressed = await compressImageFile(file);
      updateItem(idx, { kind: 'image', imageUrl: compressed });
    } catch (err) {
      setDraftError(err instanceof Error ? err.message : 'Erreur lors du chargement de l’image.');
    } finally {
      setUploadingIndex(null);
    }
  };

  const handleApplyUrl = (idx: number) => {
    const raw = (urlDrafts[idx] || '').trim();
    if (!raw) return;
    if (!isSafeImageUrl(raw)) {
      setDraftError('Utilise une URL d’image commençant par https:// ou http://');
      return;
    }
    setDraftError(null);
    updateItem(idx, { kind: 'image', imageUrl: raw });
  };

  const handleLock = async (lock: boolean) => {
    setDraftError(null);
    if (syncTimerRef.current) window.clearTimeout(syncTimerRef.current);
    const err = await onUpdateDraft({ title, items, lock });
    if (err) {
      setDraftError(err);
    } else {
      soundFx.lock();
    }
  };

  const handleBuy = async (aliasId: string) => {
    if (game.myVoteAliasId || voteBusy) return;
    setVoteBusy(true);
    soundFx.stampSlam();
    const err = await onVote(aliasId);
    if (err) setDraftError(err);
    setVoteBusy(false);
  };

  // ---------- PHASE 1: BUILDING ----------
  if (game.phase === 'building') {
    const connectedCount = players.filter((p) => p.connected).length;
    return (
      <div className="w-full max-w-5xl mx-auto px-4 py-4 sm:py-6 space-y-5">
        <PhaseBanner phaseKey={`bourse-build-${game.round}`} label={`MANCHE ${game.round} · PRÉPARATION`} accent="#34D399" />
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <p className="text-xs text-slate-400">
              Méga Bourse · Manche {game.round}/{game.totalRounds}
            </p>
            <h2 className="text-xl sm:text-2xl font-extrabold text-white">
              {game.theme ? game.theme : 'Thème libre — surprends le marché !'}
            </h2>
          </div>
          <span className="text-xs font-mono tabular-nums text-[#34D399] font-bold shrink-0">
            {game.lockedIds.length}/{connectedCount} bourses fermées
          </span>
        </div>

        <StatusBanner
          tone={game.myDraft.locked ? 'success' : 'active'}
          message={
            game.myDraft.locked
              ? 'Ta bourse est prête ! En attente des autres marchands...'
              : 'Remplis tes 3 emplacements (texte, image ou sticker) puis ferme ta bourse.'
          }
        />

        <TimerBar
          endsAt={game.phaseEndsAt}
          durationMs={game.phaseDurationMs}
          serverOffsetMs={serverOffsetMs}
          label="Temps restant pour remplir ta bourse"
        />

        {/* Pouch Title */}
        <div className="rounded-2xl bg-[#171B30] border border-[#2C3354] p-4">
          <label htmlFor="pouch-title" className="block text-xs font-semibold text-slate-300 mb-1.5">
            Nom vendeur de ta bourse (optionnel)
          </label>
          <input
            id="pouch-title"
            type="text"
            disabled={game.myDraft.locked}
            value={title}
            maxLength={48}
            onChange={(e) => {
              setTitle(e.target.value);
              scheduleSync(e.target.value, items);
            }}
            onFocus={(e) => e.currentTarget.scrollIntoView({ behavior: 'smooth', block: 'center' })}
            placeholder="Ex : Pack VIP de la déprime"
            className="w-full min-h-[48px] px-3.5 rounded-xl bg-[#0E101E] border border-[#2C3354] text-white placeholder-slate-500 text-sm font-semibold focus:outline-none focus:border-[#34D399] disabled:opacity-60"
          />
        </div>

        {/* 3 Item Slots */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {items.map((item, idx) => (
            <div
              key={item.id}
              className="rounded-2xl bg-[#171B30] border border-[#2C3354] p-4 flex flex-col gap-3.5"
            >
              <div className="flex items-center justify-between">
                <span className="font-display font-bold text-sm text-white">
                  Objet {idx + 1}
                </span>
                <div className="flex items-center gap-1 p-0.5 rounded-lg bg-[#0E101E]">
                  {(
                    [
                      { k: 'text', icon: Type, label: 'Texte' },
                      { k: 'image', icon: ImageIcon, label: 'Image' },
                      { k: 'sticker', icon: Smile, label: 'Sticker' },
                    ] as Array<{ k: BourseItemKind; icon: typeof Type; label: string }>
                  ).map((tab) => {
                    const Icon = tab.icon;
                    return (
                      <button
                        key={tab.k}
                        type="button"
                        disabled={game.myDraft.locked}
                        onClick={() => updateItem(idx, { kind: tab.k })}
                        title={tab.label}
                        aria-label={tab.label}
                        className={`min-h-[34px] min-w-[34px] flex items-center justify-center rounded-md transition-colors ${
                          item.kind === tab.k
                            ? 'bg-[#202540] text-[#34D399]'
                            : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        <Icon className="w-4 h-4" />
                      </button>
                    );
                  })}
                </div>
              </div>

              {item.kind === 'text' && (
                <textarea
                  disabled={game.myDraft.locked}
                  value={item.text}
                  maxLength={90}
                  rows={3}
                  onChange={(e) => updateItem(idx, { text: e.target.value })}
                  placeholder="Écris un objet absurde, drôle ou trop réaliste..."
                  className="w-full p-3 rounded-xl bg-[#0E101E] border border-[#2C3354] text-sm text-white placeholder-slate-500 resize-none focus:outline-none focus:border-[#34D399] disabled:opacity-60"
                />
              )}

              {item.kind === 'image' && (
                <div className="space-y-2.5">
                  {item.imageUrl && isSafeImageUrl(item.imageUrl) && (
                    <div className="aspect-[4/3] w-full rounded-xl overflow-hidden bg-[#0E101E]">
                      <img
                        src={item.imageUrl}
                        alt="Aperçu"
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    </div>
                  )}

                  <input
                    ref={(el) => {
                      fileInputRefs.current[idx] = el;
                    }}
                    type="file"
                    accept="image/*"
                    onChange={(e) => handleFileUpload(idx, e)}
                    className="hidden"
                  />
                  <button
                    type="button"
                    disabled={game.myDraft.locked || uploadingIndex === idx}
                    onClick={() => fileInputRefs.current[idx]?.click()}
                    className="w-full min-h-[42px] px-3 rounded-xl bg-[#202540] hover:bg-[#2A3154] border border-[#2C3354] text-xs font-semibold text-white flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
                  >
                    <Upload className="w-4 h-4 text-[#34D399]" />
                    {uploadingIndex === idx ? 'Compression...' : 'Importer une image'}
                  </button>

                  <div className="flex gap-1.5">
                    <input
                      type="url"
                      disabled={game.myDraft.locked}
                      value={urlDrafts[idx] || ''}
                      onChange={(e) => setUrlDrafts((prev) => ({ ...prev, [idx]: e.target.value }))}
                      placeholder="Ou colle une URL https://..."
                      className="flex-1 min-w-0 min-h-[38px] px-2.5 rounded-lg bg-[#0E101E] border border-[#2C3354] text-xs text-white placeholder-slate-500 focus:outline-none focus:border-[#34D399]"
                    />
                    <button
                      type="button"
                      disabled={game.myDraft.locked}
                      onClick={() => handleApplyUrl(idx)}
                      aria-label="Charger le lien"
                      className="min-h-[38px] px-2.5 rounded-lg bg-[#202540] hover:bg-[#2A3154] text-slate-200"
                    >
                      <Link2 className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <input
                    type="text"
                    disabled={game.myDraft.locked}
                    value={item.text}
                    maxLength={90}
                    onChange={(e) => updateItem(idx, { text: e.target.value })}
                    placeholder="Légende (optionnel)"
                    className="w-full min-h-[38px] px-3 rounded-lg bg-[#0E101E] border border-[#2C3354] text-xs text-white placeholder-slate-500 focus:outline-none focus:border-[#34D399]"
                  />
                </div>
              )}

              {item.kind === 'sticker' && (
                <div className="space-y-2.5">
                  <div className="grid grid-cols-4 gap-1.5">
                    {BOURSE_STICKERS.map((st) => {
                      const active = item.stickerEmoji === st.emoji;
                      return (
                        <button
                          key={st.id}
                          type="button"
                          disabled={game.myDraft.locked}
                          onClick={() =>
                            updateItem(idx, {
                              kind: 'sticker',
                              stickerEmoji: st.emoji,
                              stickerBg: st.bg,
                              text: item.text || st.label,
                            })
                          }
                          title={st.label}
                          className={`min-h-[42px] rounded-xl text-2xl flex items-center justify-center transition-transform active:scale-90 ${
                            active ? 'ring-2 ring-[#34D399]' : 'opacity-85 hover:opacity-100'
                          }`}
                          style={{ backgroundColor: st.bg }}
                        >
                          {st.emoji}
                        </button>
                      );
                    })}
                  </div>
                  <input
                    type="text"
                    disabled={game.myDraft.locked}
                    value={item.text}
                    maxLength={90}
                    onChange={(e) => updateItem(idx, { text: e.target.value })}
                    placeholder="Description du sticker"
                    className="w-full min-h-[38px] px-3 rounded-lg bg-[#0E101E] border border-[#2C3354] text-xs text-white placeholder-slate-500 focus:outline-none focus:border-[#34D399]"
                  />
                </div>
              )}

              {/* Quick Tag */}
              <div className="mt-auto pt-2 border-t border-[#2C3354]/60">
                <select
                  disabled={game.myDraft.locked}
                  value={item.tag}
                  onChange={(e) => updateItem(idx, { tag: e.target.value })}
                  aria-label="Étiquette de l’objet"
                  className="w-full min-h-[38px] px-2.5 rounded-lg bg-[#0E101E] border border-[#2C3354] text-xs text-slate-200 focus:outline-none focus:border-[#34D399]"
                >
                  <option value="">Sans étiquette</option>
                  {BOURSE_TAGS.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          ))}
        </div>

        {draftError && (
          <p role="alert" className="text-sm text-[#FB7185] font-medium">
            {draftError}
          </p>
        )}

        <button
          type="button"
          onClick={() => handleLock(!game.myDraft.locked)}
          className={`w-full min-h-[52px] rounded-2xl font-extrabold text-base flex items-center justify-center gap-2 transition-colors ${
            game.myDraft.locked
              ? 'bg-[#202540] hover:bg-[#2A3154] border border-[#2C3354] text-white'
              : 'bg-[#34D399] hover:bg-[#4EE3AC] text-[#0E101E]'
          }`}
        >
          {game.myDraft.locked ? (
            <>
              <Unlock className="w-4 h-4" />
              Rouvrir ma bourse pour modifier
            </>
          ) : (
            <>
              <Lock className="w-4 h-4" />
              Fermer ma bourse
            </>
          )}
        </button>
      </div>
    );
  }

  // ---------- PHASE 2 & 3: SHOWCASE & VOTING ----------
  if (game.phase === 'showcase' || game.phase === 'voting') {
    const spotlight: AnonymousPouch | undefined = game.pouches[game.spotlightIndex] || game.pouches[0];
    const connectedCount = players.filter((p) => p.connected).length;
    const isVoting = game.phase === 'voting';

    return (
      <div className="w-full max-w-6xl mx-auto px-4 py-4 sm:py-6 space-y-5">
        <PhaseBanner
          phaseKey={`bourse-${game.round}-${game.phase}`}
          label={isVoting ? 'ACHATS OUVERTS !' : 'EN VITRINE !'}
          accent="#F5B841"
        />
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <p className="text-xs text-slate-400">
              {isVoting ? 'Phase d’achat · 1 pièce d’or par joueur' : 'La Vitrine du Marché (anonyme)'}
            </p>
            <h2 className="text-xl sm:text-2xl font-extrabold text-white">
              {game.theme || 'Thème libre'}
            </h2>
          </div>
          {isVoting && (
            <div className="flex flex-col items-end gap-1 min-w-[140px]">
              <span className="flex items-center gap-1.5 font-mono tabular-nums text-sm font-bold text-[#F5B841]">
                <Coins className="w-4 h-4" />
                {game.votedAliasIds.length}/{connectedCount} achats
              </span>
              <div className="w-full h-1.5 rounded-full bg-[#202540] overflow-hidden">
                <motion.div
                  className="h-full bg-gradient-to-r from-[#F5B841] to-[#34D399] origin-left"
                  initial={{ scaleX: 0 }}
                  animate={{
                    scaleX: Math.min(1, game.votedAliasIds.length / Math.max(1, connectedCount)),
                  }}
                  transition={{ type: 'spring', stiffness: 200, damping: 20 }}
                />
              </div>
            </div>
          )}
        </div>

        <StatusBanner
          tone={isVoting && !game.myVoteAliasId ? 'active' : 'waiting'}
          message={
            isVoting
              ? game.myVoteAliasId
                ? 'Pièce d’or dépensée ! En attente des autres acheteurs...'
                : 'Choisis la bourse que tu veux acheter (pas la tienne).'
              : isHost
                ? 'Parcourez les bourses ensemble puis ouvre les achats !'
                : 'Comparez les bourses anonymes dans la vitrine...'
          }
        />

        {isVoting && (
          <TimerBar
            endsAt={game.phaseEndsAt}
            durationMs={game.phaseDurationMs}
            serverOffsetMs={serverOffsetMs}
            label="Temps restant pour acheter"
          />
        )}

        {/* Selector tabs for pouches */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          {game.pouches.map((p, idx) => {
            const active = idx === game.spotlightIndex;
            const votedThis = game.myVoteAliasId === p.aliasId;
            return (
              <button
                key={p.aliasId}
                type="button"
                onClick={() => onSpotlight(idx)}
                className={`min-h-[42px] px-4 py-2 rounded-xl border text-sm font-semibold whitespace-nowrap shrink-0 flex items-center gap-2 transition-colors ${
                  active
                    ? 'bg-[#202540] border-[#F5B841] text-white'
                    : 'bg-[#171B30] border-[#2C3354] text-slate-300 hover:text-white'
                }`}
              >
                {p.label}
                {p.isMine && <span className="text-[11px] text-slate-400">(la tienne)</span>}
                {votedThis && <Check className="w-4 h-4 text-[#34D399]" />}
              </button>
            );
          })}
        </div>

        {/* Big Spotlight Pouch */}
        {spotlight && (
          <motion.div
            key={spotlight.aliasId}
            initial={{ opacity: 0, y: 8, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
            className="relative overflow-hidden rounded-3xl bg-[#171B30] border border-[#2C3354] p-5 sm:p-7 space-y-5"
          >
            {/* TV studio spotlight beam */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -top-24 left-1/2 -translate-x-1/2 w-[130%] h-72"
            >
              <div className="animate-spotlight origin-top w-full h-full bg-[radial-gradient(ellipse_at_top,rgba(245,184,65,0.22),transparent_68%)]" />
            </div>
            {game.myVoteAliasId === spotlight.aliasId && (
              <div
                aria-hidden="true"
                className="animate-stamp-slam pointer-events-none absolute top-4 right-4 z-20 rounded-xl border-4 border-[#34D399] bg-[#061816]/90 px-4 py-1 text-lg sm:text-xl font-display font-extrabold tracking-widest uppercase text-[#34D399] shadow-xl"
              >
                VENDU !
              </div>
            )}
            <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#2C3354]">
              <div>
                <p className="text-xs font-semibold text-[#F5B841]">
                  {spotlight.label} {spotlight.isMine ? '· Ta bourse' : ''}
                </p>
                <h3 className="text-2xl font-extrabold text-white mt-0.5">
                  {spotlight.title}
                </h3>
              </div>

              {isVoting && (
                <button
                  type="button"
                  disabled={spotlight.isMine || Boolean(game.myVoteAliasId) || voteBusy}
                  onClick={() => handleBuy(spotlight.aliasId)}
                  className={`min-h-[48px] px-5 py-2.5 rounded-xl font-extrabold text-sm flex items-center justify-center gap-2 whitespace-nowrap shrink-0 transition-colors ${
                    game.myVoteAliasId === spotlight.aliasId
                      ? 'bg-[#34D399] text-[#0E101E]'
                      : spotlight.isMine
                        ? 'bg-[#0E101E] text-slate-500 border border-[#2C3354]'
                        : 'bg-[#F5B841] hover:bg-[#F7C663] disabled:opacity-45 text-[#0E101E]'
                  }`}
                >
                  <ShoppingBag className="w-4 h-4" />
                  {game.myVoteAliasId === spotlight.aliasId
                    ? 'Bourse achetée !'
                    : spotlight.isMine
                      ? 'Ta propre bourse'
                      : 'Acheter (1 pièce d’or)'}
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {spotlight.items.map((item) => (
                <div key={item.id} className="space-y-2">
                  <ItemVisual item={item} />
                  {item.tag && (
                    <p className="text-xs font-medium text-[#F5B841]">{item.tag}</p>
                  )}
                </div>
              ))}
            </div>
          </motion.div>
        )}

        {/* Host transition from showcase -> voting */}
        {game.phase === 'showcase' && isHost && (
          <button
            type="button"
            onClick={onStartVoting}
            className="w-full min-h-[52px] rounded-2xl bg-[#F5B841] hover:bg-[#F7C663] text-[#0E101E] font-extrabold text-base flex items-center justify-center gap-2 transition-colors"
          >
            <Coins className="w-5 h-5" />
            Ouvrir la phase d’achat
          </button>
        )}
      </div>
    );
  }

  // ---------- PHASE 4 & 5: REVEAL & ROUND RESULT ----------
  const revealedPouches = game.pouches
    .filter((p) => p.ownerId !== null)
    .sort((a, b) => (a.voteCount ?? 0) - (b.voteCount ?? 0));

  const latestRevealed =
    game.phase === 'reveal'
      ? revealedPouches[revealedPouches.length - 1]
      : revealedPouches.find((p) => p.isWinner) || revealedPouches[revealedPouches.length - 1];

  return (
    <div className="w-full max-w-5xl mx-auto px-4 py-5 sm:py-8 space-y-6">
      <PhaseBanner
        phaseKey={`bourse-res-${game.round}-${game.phase}`}
        label={game.phase === 'round_result' ? 'ADJUDICATION !' : 'RÉVÉLATION !'}
        accent="#F5B841"
      />
      <div className="text-center space-y-1">
        <p className="text-xs text-[#F5B841] font-semibold">
          {game.phase === 'reveal'
            ? `Révélation ${game.revealCursor}/${game.pouches.length}`
            : `Résultats de la manche ${game.round}/${game.totalRounds}`}
        </p>
        <h2 className="text-2xl sm:text-4xl font-extrabold text-white">
          {game.phase === 'round_result' ? 'La Méga Bourse gagnante !' : 'À qui appartenait cette bourse ?'}
        </h2>
      </div>

      {/* Revealed Spotlight */}
      {latestRevealed && (() => {
        const owner = players.find((pl) => pl.id === latestRevealed.ownerId);
        return (
          <motion.div
            key={latestRevealed.aliasId}
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
            className={`relative overflow-hidden rounded-3xl p-5 sm:p-7 border space-y-5 ${
              latestRevealed.isWinner && game.phase === 'round_result'
                ? 'bg-[#1D2430] border-[#F5B841]'
                : 'bg-[#171B30] border-[#2C3354]'
            }`}
          >
            {latestRevealed.isWinner && game.phase === 'round_result' && (
              <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
                {[
                  { tx: '-110px', ty: '-120px', delay: '0s', emoji: '🪙' },
                  { tx: '-45px', ty: '-150px', delay: '0.1s', emoji: '💵' },
                  { tx: '30px', ty: '-160px', delay: '0.18s', emoji: '🪙' },
                  { tx: '95px', ty: '-125px', delay: '0.26s', emoji: '💵' },
                  { tx: '0px', ty: '-180px', delay: '0.32s', emoji: '✨' },
                ].map((c, idx) => (
                  <span
                    key={idx}
                    className="animate-coin-fly absolute left-1/2 bottom-10 text-2xl sm:text-3xl"
                    style={{
                      animationDelay: c.delay,
                      ['--tx' as string]: c.tx,
                      ['--ty' as string]: c.ty,
                    }}
                  >
                    {c.emoji}
                  </span>
                ))}
              </div>
            )}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#2C3354]">
              <div className="flex items-center gap-3">
                {owner && (
                  <PlayerAvatar
                    avatar={owner.avatar}
                    photoUrl={owner.photoUrl}
                    frame={owner.avatarFrame}
                    photoFilter={owner.photoFilter}
                    isLeader={owner.isLeader}
                    color={owner.color}
                    name={owner.name}
                    size="lg"
                  />
                )}
                <div>
                  <p className="text-xs text-slate-400">
                    {latestRevealed.label} · par <strong style={{ color: owner?.color }}>{owner?.name}</strong>
                  </p>
                  <h3 className="text-xl font-extrabold text-white flex items-center gap-2">
                    {latestRevealed.isWinner && game.phase === 'round_result' && (
                      <Sparkles className="w-5 h-5 text-[#F5B841]" />
                    )}
                    {latestRevealed.title}
                  </h3>
                </div>
              </div>

              <div className="text-left sm:text-right font-mono tabular-nums">
                <p className="text-lg font-bold text-[#F5B841]">
                  {latestRevealed.voteCount ?? 0} achat{(latestRevealed.voteCount ?? 0) > 1 ? 's' : ''}
                </p>
                <p className="text-xs text-[#34D399] font-semibold">
                  +{latestRevealed.pointsEarned ?? 0} pts · +{latestRevealed.goldEarned ?? 0} or
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {latestRevealed.items.map((item) => (
                <div key={item.id} className="space-y-1.5">
                  <ItemVisual item={item} />
                  {item.tag && <p className="text-xs font-medium text-[#F5B841]">{item.tag}</p>}
                </div>
              ))}
            </div>

            {latestRevealed.buyerIds && latestRevealed.buyerIds.length > 0 && (
              <p className="text-xs text-slate-300 pt-2 border-t border-[#2C3354]">
                Acheteurs :{' '}
                {latestRevealed.buyerIds
                  .map((bid) => players.find((pl) => pl.id === bid)?.name)
                  .filter(Boolean)
                  .join(', ')}
              </p>
            )}
          </motion.div>
        );
      })()}

      {/* Summary table of revealed pouches */}
      <div className="rounded-2xl bg-[#171B30] border border-[#2C3354] divide-y divide-[#2C3354]/70">
        {revealedPouches.map((p) => {
          const owner = players.find((pl) => pl.id === p.ownerId);
          return (
            <div key={p.aliasId} className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
              <div className="flex items-center gap-2.5 min-w-0">
                {owner && (
                  <PlayerAvatar
                    avatar={owner.avatar}
                    photoUrl={owner.photoUrl}
                    frame={owner.avatarFrame}
                    photoFilter={owner.photoFilter}
                    isLeader={owner.isLeader}
                    color={owner.color}
                    name={owner.name}
                    size="sm"
                  />
                )}
                <div className="min-w-0">
                  <p className="font-semibold text-white truncate">
                    {owner?.name} · {p.title}
                  </p>
                  <p className="text-xs text-slate-400">
                    {p.voteCount ?? 0} vote{(p.voteCount ?? 0) > 1 ? 's' : ''}
                    {p.isWinner ? ' · Gagnant de la manche' : ''}
                  </p>
                </div>
              </div>
              <div className="text-right font-mono tabular-nums shrink-0">
                <span className="font-bold text-[#34D399]">+{p.pointsEarned ?? 0} pts</span>
                <span className="block text-[11px] text-[#F5B841]">+{p.goldEarned ?? 0} or</span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Host action */}
      {isHost ? (
        game.phase === 'reveal' ? (
          <button
            onClick={onRevealNext}
            className="w-full min-h-[50px] rounded-2xl bg-[#F5B841] hover:bg-[#F7C663] text-[#0E101E] font-extrabold text-base flex items-center justify-center gap-2 transition-colors"
          >
            {game.revealCursor + 1 >= game.pouches.length
              ? 'Dévoiler la Méga Bourse gagnante'
              : 'Révéler la bourse suivante'}
            <ArrowRight className="w-4 h-4" />
          </button>
        ) : (
          <button
            onClick={onNextRound}
            className="w-full min-h-[50px] rounded-2xl bg-[#FF6B57] hover:bg-[#FF8270] text-[#0E101E] font-extrabold text-base flex items-center justify-center gap-2 transition-colors"
          >
            {game.round >= game.totalRounds ? 'Voir le podium final' : 'Manche suivante'}
            <ArrowRight className="w-4 h-4" />
          </button>
        )
      ) : (
        <p className="text-sm text-center text-slate-400">
          En attente de l’hôte pour la suite...
        </p>
      )}
    </div>
  );
}
