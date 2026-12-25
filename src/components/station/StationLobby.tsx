import { useState } from 'react';
import {
  Bot,
  Check,
  Copy,
  Dices,
  LogOut,
  Palette,
  Play,
  Settings,
  Trash2,
} from 'lucide-react';
import { generateRandomStationSettings } from '../../shared/station/customization';
import type {
  KillDistancePreset,
  StationColorId,
  StationPublicState,
  StationSettings,
  StationSkinId,
} from '../../shared/station/types';
import { AstronautAvatar } from './AstronautAvatar';
import { StationCustomizer } from './StationCustomizer';

interface StationLobbyProps {
  state: StationPublicState;
  onUpdateProfile: (patch: {
    colorId?: StationColorId;
    skinId?: StationSkinId;
    avatar?: string;
    photoDataUrl?: string | null;
  }) => Promise<string | null>;
  onToggleReady: () => void;
  onUpdateSettings: (patch: Partial<StationSettings>) => void;
  onAddBot: () => void;
  onRemoveBot: (botId: string) => void;
  onStartGame: () => Promise<string | null>;
  onLeave: () => void;
}

const KILL_DIST_LABELS: Record<KillDistancePreset, string> = {
  short: 'Courte',
  medium: 'Moyenne',
  long: 'Longue',
};

export function StationLobby({
  state,
  onUpdateProfile,
  onToggleReady,
  onUpdateSettings,
  onAddBot,
  onRemoveBot,
  onStartGame,
  onLeave,
}: StationLobbyProps) {
  const me = state.players.find((p) => p.id === state.myPlayerId);
  const isHost = state.hostId === state.myPlayerId;
  const [tab, setTab] = useState<'players' | 'custom' | 'settings'>('players');
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const takenColors = state.players
    .filter((p) => p.id !== state.myPlayerId)
    .map((p) => p.colorId);

  const maxAllowedSab = Math.max(1, Math.min(3, Math.floor((Math.max(4, state.players.length) - 1) / 2)));
  const speedMult = (state.settings.playerSpeed / 245).toFixed(2);
  const shareLink = `${window.location.origin}${window.location.pathname}?mode=station&room=${state.code}`;

  const copyInvite = async () => {
    try {
      await navigator.clipboard.writeText(shareLink);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore
    }
  };

  const handleStart = async () => {
    setError(null);
    const err = await onStartGame();
    if (err) setError(err);
  };

  const handleRandomizeSettings = () => {
    onUpdateSettings(generateRandomStationSettings(state.players.length));
  };

  const canStart = isHost && state.players.length >= 4;

  return (
    <div className="min-h-dvh w-full bg-[#0B1024] text-[#F1F3FA] px-3 py-3 sm:px-6 sm:py-5">
      <div className="max-w-5xl mx-auto space-y-3.5 sm:space-y-5">
        {/* Top Lobby Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl sm:rounded-3xl bg-[#171B30] border-2 border-[#2C3354] p-3 sm:p-4">
          <div className="flex flex-wrap items-center gap-3">
            <div>
              <p className="text-[11px] text-slate-400">
                Salon Station Zéro · {state.players.length} / 15 joueurs
              </p>
              <div className="flex items-center gap-2.5 mt-0.5">
                <span className="font-mono text-2xl sm:text-3xl font-extrabold tracking-[0.2em] text-[#FACC15]">
                  {state.code}
                </span>
                <button
                  type="button"
                  onClick={copyInvite}
                  className="min-h-[38px] px-3 rounded-xl bg-[#202540] hover:bg-[#2F3861] text-xs font-semibold text-white flex items-center gap-1.5 transition whitespace-nowrap shrink-0"
                >
                  {copied ? <Check className="w-3.5 h-3.5 text-[#34D399]" /> : <Copy className="w-3.5 h-3.5" />}
                  {copied ? 'Copié' : 'Lien'}
                </button>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 text-[11px] text-slate-300 hidden md:flex tabular-nums">
            <span>{state.settings.saboteurCount} imposteur{state.settings.saboteurCount > 1 ? 's' : ''}</span>
            <span aria-hidden="true">·</span>
            <span>Vitesse {speedMult}×</span>
            <span aria-hidden="true">·</span>
            <span>Kill {state.settings.killCooldownSec}s</span>
            <span aria-hidden="true">·</span>
            <span>{state.settings.emergencyButtonsPerPlayer} réunion{state.settings.emergencyButtonsPerPlayer > 1 ? 's' : ''}</span>
          </div>

          <button
            type="button"
            onClick={onLeave}
            className="min-h-[40px] px-3.5 rounded-xl bg-[#202540] hover:bg-[#3A2232] text-xs sm:text-sm font-semibold text-slate-200 flex items-center gap-2 transition shrink-0"
          >
            <LogOut className="w-4 h-4" />
            Quitter
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5 p-1 rounded-2xl bg-[#171B30] border border-[#2C3354]">
            <button
              type="button"
              onClick={() => setTab('players')}
              className={`min-h-[38px] px-3.5 rounded-xl text-xs sm:text-sm font-bold transition whitespace-nowrap ${
                tab === 'players' ? 'bg-[#38BDF8] text-[#0B1024]' : 'text-slate-300 hover:text-white'
              }`}
            >
              Joueurs ({state.players.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('custom')}
              className={`min-h-[38px] px-3.5 rounded-xl text-xs sm:text-sm font-bold flex items-center gap-1.5 transition whitespace-nowrap ${
                tab === 'custom' ? 'bg-[#FACC15] text-[#0B1024]' : 'text-slate-300 hover:text-white'
              }`}
            >
              <Palette className="w-4 h-4" />
              Boule & PDP
            </button>
            <button
              type="button"
              onClick={() => setTab('settings')}
              className={`min-h-[38px] px-3.5 rounded-xl text-xs sm:text-sm font-bold flex items-center gap-1.5 transition whitespace-nowrap ${
                tab === 'settings' ? 'bg-[#FF6B57] text-[#0B1024]' : 'text-slate-300 hover:text-white'
              }`}
            >
              <Settings className="w-4 h-4" />
              Règles
            </button>
          </div>

          <div className="flex items-center gap-2">
            {!isHost && (
              <button
                type="button"
                onClick={onToggleReady}
                className={`min-h-[42px] px-5 rounded-xl font-extrabold text-xs sm:text-sm transition whitespace-nowrap ${
                  me?.ready ? 'bg-[#34D399] text-[#0B1024]' : 'bg-[#202540] text-white border border-[#2C3354]'
                }`}
              >
                {me?.ready ? '✓ Prêt' : 'Je suis prêt'}
              </button>
            )}
            {isHost && (
              <button
                type="button"
                disabled={!canStart}
                onClick={handleStart}
                className="min-h-[44px] px-6 rounded-xl bg-[#FF6B57] hover:bg-[#FF8270] disabled:opacity-45 text-[#0B1024] font-extrabold text-xs sm:text-sm flex items-center gap-2 transition whitespace-nowrap"
              >
                <Play className="w-4 h-4" />
                {state.players.length < 4
                  ? `Min 4 (${state.players.length}/4)`
                  : 'Démarrer'}
              </button>
            )}
          </div>
        </div>

        {/* Tab Body */}
        <div className="rounded-2xl sm:rounded-3xl bg-[#171B30] border-2 border-[#2C3354] p-4 sm:p-5">
          {tab === 'players' && (
            <div className="space-y-4">
              <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 gap-2.5">
                {state.players.map((p) => (
                  <div
                    key={p.id}
                    className={`relative rounded-2xl bg-[#0B1024] border-2 p-2.5 flex flex-col items-center gap-1 ${
                      p.ready ? 'border-[#34D399]/70' : 'border-[#2C3354]'
                    }`}
                  >
                    <AstronautAvatar
                      colorId={p.colorId}
                      skinId={p.skinId}
                      avatar={p.avatar}
                      avatarPhotoUrl={p.avatarPhotoUrl}
                      size={56}
                    />
                    <p className="font-semibold text-xs sm:text-sm text-white truncate max-w-full">
                      {p.name}
                    </p>
                    <p className="text-[10px] text-slate-400">
                      {p.isHost ? 'Hôte' : p.isBot ? 'Bot' : p.ready ? 'Prêt' : 'En attente'}
                    </p>
                    {isHost && p.isBot && (
                      <button
                        type="button"
                        onClick={() => onRemoveBot(p.id)}
                        aria-label={`Retirer ${p.name}`}
                        className="absolute top-1.5 right-1.5 w-6 h-6 rounded-lg bg-[#202540] hover:bg-[#E5484D] text-slate-300 hover:text-white flex items-center justify-center transition"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                ))}
              </div>

              {isHost && state.players.length < 15 && (
                <button
                  type="button"
                  onClick={onAddBot}
                  className="min-h-[42px] px-4 rounded-xl bg-[#202540] hover:bg-[#2E365C] border border-[#2C3354] text-xs sm:text-sm font-semibold text-slate-200 inline-flex items-center gap-2 transition"
                >
                  <Bot className="w-4 h-4 text-[#38BDF8]" />
                  Ajouter un bot (pour compléter / tester)
                </button>
              )}
            </div>
          )}

          {tab === 'custom' && me && (
            <StationCustomizer
              colorId={me.colorId}
              skinId={me.skinId}
              avatar={me.avatar}
              avatarPhotoUrl={me.avatarPhotoUrl}
              takenColorIds={takenColors}
              onSelectColor={(colorId) => {
                onUpdateProfile({ colorId }).then((err) => err && setError(err));
              }}
              onSelectSkin={(skinId) => {
                onUpdateProfile({ skinId }).then((err) => err && setError(err));
              }}
              onSelectAvatar={(avatar) => {
                onUpdateProfile({ avatar }).then((err) => err && setError(err));
              }}
              onChangePhoto={(photo) => {
                onUpdateProfile({ photoDataUrl: photo || null }).then((err) => err && setError(err));
              }}
              compact
            />
          )}

          {tab === 'settings' && (
            <div className="space-y-4">
              {isHost ? (
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#2C3354]">
                  <div>
                    <h3 className="font-display font-bold text-white text-base">
                      Réglages de la partie
                    </h3>
                    <p className="text-xs text-slate-400">
                      Configure le nombre d’imposteurs, la vitesse, les kills et les réunions.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleRandomizeSettings}
                    className="min-h-[42px] px-4 rounded-xl bg-[#8B5CF6] hover:bg-[#9D75F7] text-white font-bold text-xs sm:text-sm inline-flex items-center gap-2 transition whitespace-nowrap"
                  >
                    <Dices className="w-4 h-4" />
                    Réglages aléatoires
                  </button>
                </div>
              ) : (
                <p className="text-xs text-slate-400 pb-2 border-b border-[#2C3354]">
                  Seul le maître de la partie ({state.players.find((p) => p.isHost)?.name}) peut modifier ces réglages.
                </p>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 tabular-nums">
                {/* Impostors count */}
                <label className="p-3.5 rounded-2xl bg-[#0B1024] border border-[#2C3354] space-y-2">
                  <div className="flex justify-between items-center text-xs font-semibold">
                    <span className="text-slate-300">Imposteurs</span>
                    <span className="text-[#FF6B57] font-bold">
                      {state.settings.saboteurCount} (max auto : {maxAllowedSab})
                    </span>
                  </div>
                  <input
                    type="range"
                    min={1}
                    max={3}
                    disabled={!isHost}
                    value={state.settings.saboteurCount}
                    onChange={(e) => onUpdateSettings({ saboteurCount: Number(e.target.value) })}
                    className="w-full accent-[#FF6B57]"
                  />
                </label>

                {/* Player speed */}
                <label className="p-3.5 rounded-2xl bg-[#0B1024] border border-[#2C3354] space-y-2">
                  <div className="flex justify-between items-center text-xs font-semibold">
                    <span className="text-slate-300">Vitesse de déplacement</span>
                    <span className="text-[#34D399] font-bold">{speedMult}×</span>
                  </div>
                  <input
                    type="range"
                    min={175}
                    max={360}
                    step={5}
                    disabled={!isHost}
                    value={state.settings.playerSpeed}
                    onChange={(e) => onUpdateSettings({ playerSpeed: Number(e.target.value) })}
                    className="w-full accent-[#34D399]"
                  />
                </label>

                {/* Kill cooldown */}
                <label className="p-3.5 rounded-2xl bg-[#0B1024] border border-[#2C3354] space-y-2">
                  <div className="flex justify-between items-center text-xs font-semibold">
                    <span className="text-slate-300">Délai entre éliminations</span>
                    <span className="text-[#F5B841] font-bold">{state.settings.killCooldownSec} s</span>
                  </div>
                  <input
                    type="range"
                    min={8}
                    max={60}
                    disabled={!isHost}
                    value={state.settings.killCooldownSec}
                    onChange={(e) => onUpdateSettings({ killCooldownSec: Number(e.target.value) })}
                    className="w-full accent-[#F5B841]"
                  />
                </label>

                {/* Emergency buttons per player */}
                <label className="p-3.5 rounded-2xl bg-[#0B1024] border border-[#2C3354] space-y-2">
                  <div className="flex justify-between items-center text-xs font-semibold">
                    <span className="text-slate-300">Signaux au centre / joueur</span>
                    <span className="text-[#FACC15] font-bold">{state.settings.emergencyButtonsPerPlayer}</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={5}
                    disabled={!isHost}
                    value={state.settings.emergencyButtonsPerPlayer}
                    onChange={(e) =>
                      onUpdateSettings({ emergencyButtonsPerPlayer: Number(e.target.value) })
                    }
                    className="w-full accent-[#FACC15]"
                  />
                </label>

                {/* Missions per player */}
                <label className="p-3.5 rounded-2xl bg-[#0B1024] border border-[#2C3354] space-y-2">
                  <div className="flex justify-between items-center text-xs font-semibold">
                    <span className="text-slate-300">Missions / joueur</span>
                    <span className="text-[#34D399] font-bold">{state.settings.missionsPerPlayer}</span>
                  </div>
                  <input
                    type="range"
                    min={3}
                    max={8}
                    disabled={!isHost}
                    value={state.settings.missionsPerPlayer}
                    onChange={(e) => onUpdateSettings({ missionsPerPlayer: Number(e.target.value) })}
                    className="w-full accent-[#34D399]"
                  />
                </label>

                {/* Kill distance */}
                <div className="p-3.5 rounded-2xl bg-[#0B1024] border border-[#2C3354] space-y-2">
                  <div className="flex justify-between items-center text-xs font-semibold">
                    <span className="text-slate-300">Portée d’élimination</span>
                    <span className="text-[#FF6B57] font-bold">{KILL_DIST_LABELS[state.settings.killDistance]}</span>
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(['short', 'medium', 'long'] as KillDistancePreset[]).map((d) => (
                      <button
                        key={d}
                        type="button"
                        disabled={!isHost}
                        onClick={() => onUpdateSettings({ killDistance: d })}
                        className={`min-h-[34px] rounded-lg text-[11px] font-bold transition ${
                          state.settings.killDistance === d
                            ? 'bg-[#FF6B57] text-[#0B1024]'
                            : 'bg-[#171B30] text-slate-300 hover:bg-[#202540]'
                        }`}
                      >
                        {KILL_DIST_LABELS[d]}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Discussion time */}
                <label className="p-3.5 rounded-2xl bg-[#0B1024] border border-[#2C3354] space-y-2">
                  <div className="flex justify-between items-center text-xs font-semibold">
                    <span className="text-slate-300">Discussion</span>
                    <span className="text-[#38BDF8] font-bold">{state.settings.discussionSec} s</span>
                  </div>
                  <input
                    type="range"
                    min={10}
                    max={90}
                    disabled={!isHost}
                    value={state.settings.discussionSec}
                    onChange={(e) => onUpdateSettings({ discussionSec: Number(e.target.value) })}
                    className="w-full accent-[#38BDF8]"
                  />
                </label>

                {/* Vote time */}
                <label className="p-3.5 rounded-2xl bg-[#0B1024] border border-[#2C3354] space-y-2">
                  <div className="flex justify-between items-center text-xs font-semibold">
                    <span className="text-slate-300">Temps de vote</span>
                    <span className="text-[#8B5CF6] font-bold">{state.settings.voteSec} s</span>
                  </div>
                  <input
                    type="range"
                    min={15}
                    max={60}
                    disabled={!isHost}
                    value={state.settings.voteSec}
                    onChange={(e) => onUpdateSettings({ voteSec: Number(e.target.value) })}
                    className="w-full accent-[#8B5CF6]"
                  />
                </label>

                {/* Sabotage cooldown */}
                <label className="p-3.5 rounded-2xl bg-[#0B1024] border border-[#2C3354] space-y-2">
                  <div className="flex justify-between items-center text-xs font-semibold">
                    <span className="text-slate-300">Recharge sabotage</span>
                    <span className="text-[#FB923C] font-bold">{state.settings.sabotageCooldownSec} s</span>
                  </div>
                  <input
                    type="range"
                    min={10}
                    max={60}
                    disabled={!isHost}
                    value={state.settings.sabotageCooldownSec}
                    onChange={(e) => onUpdateSettings({ sabotageCooldownSec: Number(e.target.value) })}
                    className="w-full accent-[#FB923C]"
                  />
                </label>

                {/* Confirm ejects toggle */}
                <div className="p-3.5 rounded-2xl bg-[#0B1024] border border-[#2C3354] flex items-center justify-between gap-2 sm:col-span-2 lg:col-span-3">
                  <div>
                    <p className="text-xs font-semibold text-white">Révéler le rôle après la presse hydraulique</p>
                    <p className="text-[11px] text-slate-400">
                      Si activé, indique si le joueur écrasé était Saboteur ou Villageois.
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={!isHost}
                    onClick={() => onUpdateSettings({ confirmEjects: !state.settings.confirmEjects })}
                    className={`min-h-[38px] px-4 rounded-xl text-xs font-bold transition whitespace-nowrap shrink-0 ${
                      state.settings.confirmEjects
                        ? 'bg-[#34D399] text-[#0B1024]'
                        : 'bg-[#202540] text-slate-300'
                    }`}
                  >
                    {state.settings.confirmEjects ? 'Activé' : 'Masqué'}
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>

        {error && <p className="text-sm text-[#FB7185] text-center font-medium">{error}</p>}
      </div>
    </div>
  );
}
