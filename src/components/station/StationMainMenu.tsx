import { useState, type FormEvent } from 'react';
import { ArrowLeft, BookOpen, Bot, Palette, Plus, Settings, Users, X } from 'lucide-react';
import type { SoloRolePreference } from '../../game/station/soloEngine';
import type { StationColorId, StationSkinId } from '../../shared/station/types';
import { AstronautAvatar } from './AstronautAvatar';
import { StationCustomizer } from './StationCustomizer';

interface StationMainMenuProps {
  name: string;
  colorId: StationColorId;
  skinId: StationSkinId;
  avatar: string;
  avatarPhotoUrl?: string;
  initialRoomCode: string;
  soundMuted: boolean;
  onToggleSound: () => void;
  onChangeName: (name: string) => void;
  onChangeColor: (colorId: StationColorId) => void;
  onChangeSkin: (skinId: StationSkinId) => void;
  onChangeAvatar: (avatar: string) => void;
  onChangePhoto: (photoDataUrl: string | undefined) => void;
  onCreateRoom: () => Promise<string | null>;
  onJoinRoom: (code: string) => Promise<string | null>;
  onStartSolo: (opts: {
    botCount: number;
    saboteurCount: number;
    rolePreference: SoloRolePreference;
  }) => void;
  onBackToPlatform: () => void;
}

export function StationMainMenu({
  name,
  colorId,
  skinId,
  avatar,
  avatarPhotoUrl,
  initialRoomCode,
  soundMuted,
  onToggleSound,
  onChangeName,
  onChangeColor,
  onChangeSkin,
  onChangeAvatar,
  onChangePhoto,
  onCreateRoom,
  onJoinRoom,
  onStartSolo,
  onBackToPlatform,
}: StationMainMenuProps) {
  const [modal, setModal] = useState<'none' | 'join' | 'solo' | 'custom' | 'settings' | 'rules'>('none');
  const [soloBots, setSoloBots] = useState(14); // 15 joueurs total par défaut
  const [soloSab, setSoloSab] = useState(2);
  const [soloRole, setSoloRole] = useState<SoloRolePreference>('random');
  const [code, setCode] = useState(initialRoomCode);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleCreate = async () => {
    setError(null);
    if (name.trim().length < 2) {
      setError('Entre un pseudo d’au moins 2 caractères.');
      return;
    }
    setBusy(true);
    const err = await onCreateRoom();
    setBusy(false);
    if (err) setError(err);
  };

  const handleJoin = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (name.trim().length < 2) {
      setError('Entre un pseudo d’au moins 2 caractères.');
      return;
    }
    const clean = code.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4);
    if (clean.length !== 4) {
      setError('Entre un code à 4 lettres.');
      return;
    }
    setBusy(true);
    const err = await onJoinRoom(clean);
    setBusy(false);
    if (err) setError(err);
  };

  return (
    <div className="relative min-h-dvh w-full overflow-x-hidden flex flex-col bg-[#0B1024] text-[#F1F3FA]">
      {/* Generated low-poly space backdrop */}
      <img
        src="/src/assets/images/station_zero_space_bg_1798130518894.jpg"
        alt=""
        referrerPolicy="no-referrer"
        className="fixed inset-0 w-full h-full object-cover opacity-55 pointer-events-none"
      />
      <div className="fixed inset-0 bg-gradient-to-b from-[#0B1024]/55 via-[#0B1024]/45 to-[#0B1024]/88 pointer-events-none" />

      {/* Top return control */}
      <header className="relative z-10 flex items-center justify-between px-4 sm:px-8 py-4">
        <button
          type="button"
          onClick={onBackToPlatform}
          className="min-h-[42px] px-3.5 rounded-xl bg-[#171B30]/90 hover:bg-[#202540] border border-[#2C3354] text-xs sm:text-sm font-semibold text-slate-200 flex items-center gap-2 transition"
        >
          <ArrowLeft className="w-4 h-4" />
          Jeux
        </button>
        <button
          type="button"
          onClick={() => setModal('settings')}
          className="min-h-[42px] px-3.5 rounded-xl bg-[#171B30]/90 hover:bg-[#202540] border border-[#2C3354] text-xs sm:text-sm font-semibold text-slate-200 flex items-center gap-2 transition"
        >
          <Settings className="w-4 h-4" />
          Paramètres
        </button>
      </header>

      {/* Main focal layout */}
      <main className="relative z-10 flex-1 flex items-center justify-center px-4 py-6">
        <div className="w-full max-w-5xl grid grid-cols-1 lg:grid-cols-[1.1fr_0.9fr] gap-8 items-center">
          {/* Left: Original Logo + Key Visual */}
          <div className="space-y-5 text-center lg:text-left">
            <div className="inline-flex items-center gap-3.5">
              <svg width="56" height="56" viewBox="0 0 64 64" aria-hidden="true">
                <circle cx="32" cy="32" r="24" fill="#171B30" stroke="#F97316" strokeWidth="5" />
                <ellipse cx="32" cy="32" rx="30" ry="11" fill="none" stroke="#38BDF8" strokeWidth="4" transform="rotate(-18 32 32)" />
                <circle cx="32" cy="32" r="10" fill="#FACC15" stroke="#11162B" strokeWidth="3.5" />
              </svg>
              <h1 className="font-display text-4xl sm:text-6xl font-extrabold tracking-tight text-white">
                Station Zéro
              </h1>
            </div>
            <p className="text-base sm:text-lg text-slate-200 max-w-lg mx-auto lg:mx-0">
              Un jeu de déduction sociale en ligne dans une station spatiale low poly.
              4 à 15 joueurs · 30 missions interactives · 256 styles modulaires.
            </p>
            <div className="hidden sm:block rounded-3xl overflow-hidden border-2 border-[#2C3354] shadow-2xl max-w-lg mx-auto lg:mx-0">
              <img
                src="/assets/aistudio/Plan_du_vaisseau_spatial_colore__6676c40e.png"
                alt="Plan du vaisseau spatial Station Zéro"
                referrerPolicy="no-referrer"
                className="w-full aspect-video object-cover"
              />
            </div>
          </div>

          {/* Right: Menu Panel */}
          <div className="rounded-3xl bg-[#171B30]/95 border-2 border-[#2C3354] p-6 sm:p-7 space-y-5 shadow-2xl">
            <div className="flex items-center gap-4">
              <button
                type="button"
                onClick={() => setModal('custom')}
                className="shrink-0 w-20 h-20 rounded-2xl bg-[#0B1024] border-2 border-[#2C3354] hover:border-[#FACC15] flex items-center justify-center transition"
                aria-label="Personnaliser le personnage"
              >
                <AstronautAvatar
                  colorId={colorId}
                  skinId={skinId}
                  avatar={avatar}
                  avatarPhotoUrl={avatarPhotoUrl}
                  size={64}
                />
              </button>
              <div className="flex-1 min-w-0">
                <label htmlFor="sz-name" className="block text-xs font-semibold text-slate-300 mb-1.5">
                  Ton pseudo
                </label>
                <input
                  id="sz-name"
                  type="text"
                  value={name}
                  onChange={(e) => {
                    onChangeName(e.target.value);
                    if (error) setError(null);
                  }}
                  maxLength={18}
                  placeholder="Ex : Camille"
                  className="w-full min-h-[48px] px-4 rounded-xl bg-[#0B1024] border border-[#2C3354] text-white font-bold text-base focus:outline-none focus:border-[#FF6B57]"
                />
              </div>
            </div>

            {error && <p className="text-xs font-medium text-[#FB7185] text-center">{error}</p>}

            <div className="space-y-2.5">
              <button
                type="button"
                onClick={() => {
                  setError(null);
                  setModal('solo');
                }}
                className="w-full min-h-[54px] rounded-2xl bg-gradient-to-r from-[#8B5CF6] to-[#6366F1] hover:brightness-110 text-white font-extrabold text-base flex items-center justify-center gap-2 transition shadow-lg"
              >
                <Bot className="w-5 h-5" />
                Mode Solo vs Bots (0 lag)
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={handleCreate}
                className="w-full min-h-[50px] rounded-2xl bg-[#FF6B57] hover:bg-[#FF8270] disabled:opacity-50 text-[#0B1024] font-extrabold text-sm sm:text-base flex items-center justify-center gap-2 transition"
              >
                <Plus className="w-5 h-5" />
                {busy ? 'Création...' : 'Créer une partie en ligne'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setError(null);
                  setModal('join');
                }}
                className="w-full min-h-[48px] rounded-2xl bg-[#38BDF8] hover:bg-[#60CCF9] text-[#0B1024] font-extrabold text-sm sm:text-base flex items-center justify-center gap-2 transition"
              >
                <Users className="w-5 h-5" />
                Rejoindre avec un code
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2.5 pt-2 border-t border-[#2C3354]/80">
              <button
                type="button"
                onClick={() => setModal('custom')}
                className="min-h-[46px] px-3 rounded-xl bg-[#202540] hover:bg-[#2E365C] text-xs sm:text-sm font-semibold text-white flex items-center justify-center gap-2 transition"
              >
                <Palette className="w-4 h-4 text-[#FACC15]" />
                Personnaliser
              </button>
              <button
                type="button"
                onClick={() => setModal('rules')}
                className="min-h-[46px] px-3 rounded-xl bg-[#202540] hover:bg-[#2E365C] text-xs sm:text-sm font-semibold text-white flex items-center justify-center gap-2 transition"
              >
                <BookOpen className="w-4 h-4 text-[#34D399]" />
                Comment jouer
              </button>
            </div>
          </div>
        </div>
      </main>

      {/* Modals */}
      {modal !== 'none' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#060914]/80 backdrop-blur-sm overflow-y-auto">
          <div
            className={`w-full rounded-3xl bg-[#171B30] border-2 border-[#2C3354] p-6 space-y-5 shadow-2xl my-auto ${
              modal === 'custom' ? 'max-w-4xl' : 'max-w-md'
            }`}
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-2xl font-extrabold text-white">
                {modal === 'join'
                  ? 'Rejoindre une partie'
                  : modal === 'solo'
                    ? 'Mode Solo hors-ligne'
                    : modal === 'custom'
                      ? 'Personnaliser ton personnage'
                      : modal === 'settings'
                        ? 'Paramètres'
                        : 'Comment jouer'}
              </h2>
              <button
                type="button"
                onClick={() => setModal('none')}
                className="min-w-[40px] min-h-[40px] rounded-xl bg-[#202540] text-slate-300 flex items-center justify-center"
                aria-label="Fermer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {modal === 'join' && (
              <form onSubmit={handleJoin} className="space-y-4">
                <input
                  type="text"
                  value={code}
                  onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4))}
                  placeholder="ABCD"
                  maxLength={4}
                  className="w-full min-h-[56px] rounded-2xl bg-[#0B1024] border-2 border-[#2C3354] text-center font-mono text-3xl font-bold tracking-[0.35em] text-white uppercase focus:outline-none focus:border-[#38BDF8]"
                />
                {error && <p className="text-xs text-[#FB7185] text-center">{error}</p>}
                <button
                  type="submit"
                  disabled={busy || code.length !== 4}
                  className="w-full min-h-[50px] rounded-2xl bg-[#38BDF8] hover:bg-[#5EC8F9] disabled:opacity-45 text-[#0B1024] font-extrabold"
                >
                  {busy ? 'Connexion...' : 'Entrer dans le salon'}
                </button>
              </form>
            )}

            {modal === 'solo' && (
              <div className="space-y-4">
                <p className="text-xs text-slate-300 leading-relaxed">
                  Joue instantanément sur ton appareil contre des bots intelligents — 100 % local, aucun lag réseau.
                </p>

                <label className="block p-3.5 rounded-2xl bg-[#0B1024] border border-[#2C3354] space-y-2 tabular-nums">
                  <div className="flex justify-between text-xs font-semibold">
                    <span className="text-slate-300">Nombre de bots</span>
                    <span className="text-[#38BDF8] font-bold">
                      {soloBots} bots ({soloBots + 1} joueurs)
                    </span>
                  </div>
                  <input
                    type="range"
                    min={3}
                    max={14}
                    value={soloBots}
                    onChange={(e) => {
                      const next = Number(e.target.value);
                      setSoloBots(next);
                      const maxS = Math.max(1, Math.min(3, Math.floor(next / 2)));
                      if (soloSab > maxS) setSoloSab(maxS);
                    }}
                    className="w-full accent-[#38BDF8]"
                  />
                </label>

                <label className="block p-3.5 rounded-2xl bg-[#0B1024] border border-[#2C3354] space-y-2 tabular-nums">
                  <div className="flex justify-between text-xs font-semibold">
                    <span className="text-slate-300">Imposteurs</span>
                    <span className="text-[#FF6B57] font-bold">{soloSab}</span>
                  </div>
                  <input
                    type="range"
                    min={1}
                    max={Math.max(1, Math.min(3, Math.floor(soloBots / 2)))}
                    value={soloSab}
                    onChange={(e) => setSoloSab(Number(e.target.value))}
                    className="w-full accent-[#FF6B57]"
                  />
                </label>

                <div className="p-3.5 rounded-2xl bg-[#0B1024] border border-[#2C3354] space-y-2">
                  <p className="text-xs font-semibold text-slate-300">Ton rôle</p>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(
                      [
                        { id: 'random', label: 'Aléatoire' },
                        { id: 'villager', label: 'Villageois' },
                        { id: 'saboteur', label: 'Saboteur' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setSoloRole(opt.id)}
                        className={`min-h-[38px] rounded-xl text-xs font-bold transition ${
                          soloRole === opt.id
                            ? opt.id === 'saboteur'
                              ? 'bg-[#FF6B57] text-[#0B1024]'
                              : opt.id === 'villager'
                                ? 'bg-[#34D399] text-[#0B1024]'
                                : 'bg-[#8B5CF6] text-white'
                            : 'bg-[#171B30] text-slate-300 hover:bg-[#202540]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    onStartSolo({
                      botCount: soloBots,
                      saboteurCount: soloSab,
                      rolePreference: soloRole,
                    });
                    setModal('none');
                  }}
                  className="w-full min-h-[52px] rounded-2xl bg-gradient-to-r from-[#8B5CF6] to-[#6366F1] hover:brightness-110 text-white font-extrabold text-base shadow-lg"
                >
                  Lancer la partie ({soloBots + 1} joueurs)
                </button>
              </div>
            )}

            {modal === 'custom' && (
              <div className="space-y-4">
                <StationCustomizer
                  colorId={colorId}
                  skinId={skinId}
                  avatar={avatar}
                  avatarPhotoUrl={avatarPhotoUrl}
                  onSelectColor={onChangeColor}
                  onSelectSkin={onChangeSkin}
                  onSelectAvatar={onChangeAvatar}
                  onChangePhoto={onChangePhoto}
                />
                <button
                  type="button"
                  onClick={() => setModal('none')}
                  className="w-full min-h-[48px] rounded-2xl bg-[#FF6B57] text-[#0B1024] font-extrabold"
                >
                  Valider ce style
                </button>
              </div>
            )}

            {modal === 'settings' && (
              <div className="space-y-4">
                <div className="flex items-center justify-between p-4 rounded-2xl bg-[#0B1024] border border-[#2C3354]">
                  <div>
                    <p className="font-semibold text-white text-sm">Effets sonores</p>
                    <p className="text-xs text-slate-400">Sons d’alerte, de réunion et de victoire.</p>
                  </div>
                  <button
                    type="button"
                    onClick={onToggleSound}
                    className={`px-4 py-2 rounded-xl font-bold text-xs ${
                      soundMuted ? 'bg-[#202540] text-slate-300' : 'bg-[#34D399] text-[#0B1024]'
                    }`}
                  >
                    {soundMuted ? 'Coupés' : 'Activés'}
                  </button>
                </div>
                <p className="text-xs text-slate-400">
                  Contrôles clavier : ZQSD, WASD ou Flèches pour se déplacer, E pour interagir, R pour signaler, K pour éliminer (saboteur), M ou Tab pour la mini-carte.
                </p>
              </div>
            )}

            {modal === 'rules' && (
              <div className="space-y-3 text-sm text-slate-200 leading-relaxed">
                <p>
                  <strong className="text-[#34D399]">Villageois :</strong> accomplis tes missions réparties dans les 7 salles de la station pour remplir la barre collective à 100 %, ou expulse tous les saboteurs lors des réunions.
                </p>
                <p>
                  <strong className="text-[#FF6B57]">Saboteurs :</strong> simule des missions, sabote les lumières, le réacteur, les communications ou les portes, et élimine discrètement les villageois jusqu’à égalité numérique.
                </p>
                <p>
                  <strong className="text-[#FACC15]">Réunions :</strong> signale un joueur éliminé (R) ou appuie sur le bouton central de la Cafétéria pour discuter dans le chat et voter. En cas d’égalité, personne n’est expulsé.
                </p>
                <p className="text-xs text-slate-400">
                  Les villageois éliminés deviennent fantômes : ils peuvent continuer leurs missions mais ne peuvent plus voter ni écrire aux joueurs actifs.
                </p>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
