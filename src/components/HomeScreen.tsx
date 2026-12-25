import { useState, type FormEvent } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowLeft, ArrowRight, ChevronDown, Dices, Plus, Users } from 'lucide-react';
import type { AvatarFrame, PhotoFilter } from '../shared/types';
import { PLAYER_AVATARS, PLAYER_COLORS } from '../shared/constants';
import { loadProfile, saveProfile } from '../lib/socket';
import { AvatarFramePicker, PhotoAvatarPicker } from './ui/PhotoAvatarPicker';
import { PlayerAvatar } from './ui/PlayerAvatar';

interface HomeProfile {
  name: string;
  avatar: string;
  photoUrl?: string;
  avatarFrame?: AvatarFrame;
  photoFilter?: PhotoFilter;
  color: string;
}

interface HomeScreenProps {
  initialRoomCode: string;
  onCreateRoom: (profile: HomeProfile) => Promise<string | null>;
  onJoinRoom: (roomCode: string, profile: HomeProfile) => Promise<string | null>;
}

export function HomeScreen({ initialRoomCode, onCreateRoom, onJoinRoom }: HomeScreenProps) {
  const saved = loadProfile();
  const [name, setName] = useState(saved?.name || '');
  const [avatar, setAvatar] = useState<string>(saved?.avatar || PLAYER_AVATARS[0]);
  const [photoUrl, setPhotoUrl] = useState<string | undefined>(saved?.photoUrl);
  const [avatarFrame, setAvatarFrame] = useState<AvatarFrame>(saved?.avatarFrame || 'none');
  const [photoFilter, setPhotoFilter] = useState<PhotoFilter>(saved?.photoFilter || 'none');
  const [color, setColor] = useState<string>(saved?.color || PLAYER_COLORS[0].hex);
  const [step, setStep] = useState<'profile' | 'action'>('profile');
  const [skinOpen, setSkinOpen] = useState(false);
  const [roomCode, setRoomCode] = useState(initialRoomCode.toUpperCase());
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<'create' | 'join' | null>(null);

  const hasInviteCode = initialRoomCode.length === 4;

  const getValidatedProfile = (): HomeProfile | null => {
    const trimmed = name.trim();
    if (trimmed.length < 2) {
      setError('Entre un pseudo d’au moins 2 caractères.');
      return null;
    }
    const profile: HomeProfile = { name: trimmed, avatar, photoUrl, avatarFrame, photoFilter, color };
    saveProfile(profile);
    return profile;
  };

  const handleRandomSkin = () => {
    const nextAvatar = PLAYER_AVATARS[Math.floor(Math.random() * PLAYER_AVATARS.length)];
    const nextColor = PLAYER_COLORS[Math.floor(Math.random() * PLAYER_COLORS.length)].hex;
    const frames: AvatarFrame[] = ['none', 'gold', 'neon', 'fire', 'rainbow', 'ice'];
    setAvatar(nextAvatar);
    setColor(nextColor);
    setAvatarFrame(frames[Math.floor(Math.random() * frames.length)]);
    setPhotoUrl(undefined);
    setPhotoFilter('none');
  };

  const handleStart = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    const profile = getValidatedProfile();
    if (!profile) return;

    // If arriving via an invite link (?room=XXXX), join directly without asking create vs join
    if (hasInviteCode) {
      setBusy('join');
      const err = await onJoinRoom(initialRoomCode.toUpperCase(), profile);
      setBusy(null);
      if (err) setError(err);
      return;
    }

    setStep('action');
  };

  const handleCreate = async () => {
    setError(null);
    const profile = getValidatedProfile();
    if (!profile) {
      setStep('profile');
      return;
    }
    setBusy('create');
    const err = await onCreateRoom(profile);
    setBusy(null);
    if (err) setError(err);
  };

  const handleJoin = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    const profile = getValidatedProfile();
    if (!profile) {
      setStep('profile');
      return;
    }
    const cleanCode = roomCode.toUpperCase().replace(/[^A-Z]/g, '');
    if (cleanCode.length !== 4) {
      setError('Entre un code à 4 lettres.');
      return;
    }
    setBusy('join');
    const err = await onJoinRoom(cleanCode, profile);
    setBusy(null);
    if (err) setError(err);
  };

  return (
    <div className="flex-1 flex items-center justify-center px-4 pt-5 pb-[calc(2rem+env(safe-area-inset-bottom))] sm:py-12">
      <div className="w-full max-w-lg space-y-6">
        {/* Clean Brand Heading */}
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
          className="text-center space-y-1.5"
        >
          <h1 className="font-display text-4xl sm:text-5xl font-extrabold tracking-tight text-white">
            JEUX1THEODORE
          </h1>
          <p className="text-sm sm:text-base text-slate-300">
            {hasInviteCode
              ? `Invitation reçue pour le salon ${initialRoomCode}`
              : step === 'profile'
                ? 'Choisis ton pseudo et ton skin pour démarrer.'
                : 'Prêt ! Crée une partie ou rejoins tes amis.'}
          </p>
        </motion.div>

        <AnimatePresence mode="wait">
          {step === 'profile' ? (
            <motion.form
              key="step-profile"
              onSubmit={handleStart}
              initial={{ opacity: 0, y: 14, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -10, scale: 0.98 }}
              transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
              className="rounded-3xl bg-[#171B30] border border-[#2C3354] p-5 sm:p-7 space-y-5 shadow-2xl shadow-black/30"
            >
              {/* Primary Row: Compact Avatar + Pseudo */}
              <div className="flex items-center gap-3">
                <div className="relative shrink-0">
                  <button
                    type="button"
                    onClick={() => setSkinOpen((v) => !v)}
                    aria-label="Personnaliser mon skin"
                    title="Personnaliser mon skin"
                    className="block rounded-full transition-transform active:scale-95"
                  >
                    <PlayerAvatar
                      avatar={avatar}
                      photoUrl={photoUrl}
                      frame={avatarFrame}
                      photoFilter={photoFilter}
                      color={color}
                      name={name || 'Ton skin'}
                      size="lg"
                      className="w-16 h-16 text-3xl shadow-md"
                    />
                  </button>
                  <button
                    type="button"
                    onClick={handleRandomSkin}
                    title="Skin aléatoire"
                    aria-label="Skin aléatoire"
                    className="absolute -bottom-1 -right-1 h-7 w-7 rounded-full bg-[#202540] hover:bg-[#2A3154] border border-[#2C3354] text-[#F5B841] flex items-center justify-center shadow-md transition active:scale-90"
                  >
                    <Dices className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="flex-1 min-w-0">
                  <label htmlFor="player-name" className="block text-xs font-semibold text-slate-300 mb-1">
                    Ton pseudo
                  </label>
                  <input
                    id="player-name"
                    type="text"
                    value={name}
                    onChange={(e) => {
                      setName(e.target.value);
                      if (error) setError(null);
                    }}
                    onFocus={(e) => e.currentTarget.scrollIntoView({ behavior: 'smooth', block: 'center' })}
                    maxLength={20}
                    placeholder="Ex : Camille"
                    autoComplete="nickname"
                    enterKeyHint="done"
                    className="w-full min-h-[52px] px-4 rounded-2xl bg-[#0E101E] border border-[#2C3354] text-white placeholder-slate-500 text-lg font-bold focus:outline-none focus:border-[#FF6B57] transition-colors"
                  />
                </div>
              </div>

              {error && (
                <p role="alert" className="text-sm text-[#FB7185] font-medium text-center">
                  {error}
                </p>
              )}

              {/* Primary CTA immediately accessible above the fold */}
              <button
                type="submit"
                disabled={busy !== null}
                className="w-full min-h-[54px] px-6 rounded-2xl bg-[#FF6B57] hover:bg-[#FF8270] disabled:opacity-60 text-[#0E101E] font-extrabold text-base flex items-center justify-center gap-2.5 transition-colors active:scale-[0.99] shadow-lg shadow-[#FF6B57]/20"
              >
                {busy === 'join'
                  ? 'Connexion au salon...'
                  : hasInviteCode
                    ? `Rejoindre ${initialRoomCode}`
                    : 'Démarrer'}
                {busy === null && <ArrowRight className="w-5 h-5" />}
              </button>

              {hasInviteCode && (
                <button
                  type="button"
                  onClick={handleCreate}
                  disabled={busy !== null}
                  className="w-full text-xs font-semibold text-slate-400 hover:text-white transition-colors py-1"
                >
                  Ou créer un nouveau salon
                </button>
              )}

              {/* Secondary: Collapsible Skin Customization */}
              <div className="pt-2 border-t border-[#2C3354]/70 space-y-3">
                <button
                  type="button"
                  onClick={() => setSkinOpen((v) => !v)}
                  aria-expanded={skinOpen}
                  className="w-full min-h-[44px] px-3 rounded-xl bg-[#0E101E]/70 hover:bg-[#202540] border border-[#2C3354]/80 text-xs sm:text-sm font-semibold text-slate-300 hover:text-white flex items-center justify-between gap-2 transition-colors"
                >
                  <span className="flex items-center gap-2">
                    <span>Personnaliser mon skin (optionnel)</span>
                  </span>
                  <ChevronDown
                    className={`w-4 h-4 text-slate-400 transition-transform duration-200 ${
                      skinOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>

                <AnimatePresence initial={false}>
                  {skinOpen && (
                    <motion.div
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: 'auto' }}
                      exit={{ opacity: 0, height: 0 }}
                      transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                      className="overflow-hidden"
                    >
                      <div className="space-y-3.5 pt-1 pb-1">
                        <PhotoAvatarPicker
                          avatar={avatar}
                          photoUrl={photoUrl}
                          frame={avatarFrame}
                          photoFilter={photoFilter}
                          color={color}
                          name={name}
                          onChange={setPhotoUrl}
                          onFilterChange={setPhotoFilter}
                          compact
                          showPreview={false}
                        />

                        <AvatarFramePicker
                          value={avatarFrame}
                          avatar={avatar}
                          photoUrl={photoUrl}
                          photoFilter={photoFilter}
                          color={color}
                          onChange={setAvatarFrame}
                        />

                        <div className="grid grid-cols-6 sm:grid-cols-8 gap-1.5">
                          {PLAYER_AVATARS.map((em) => (
                            <button
                              key={em}
                              type="button"
                              onClick={() => setAvatar(em)}
                              aria-label={`Skin ${em}`}
                              className={`min-h-[44px] rounded-xl text-xl flex items-center justify-center transition-transform active:scale-90 ${
                                avatar === em && !photoUrl
                                  ? 'bg-[#202540] ring-2 ring-[#FF6B57]'
                                  : avatar === em
                                    ? 'bg-[#202540] ring-1 ring-[#FF6B57]/60'
                                    : 'bg-[#0E101E] hover:bg-[#202540]'
                              }`}
                            >
                              {em}
                            </button>
                          ))}
                        </div>

                        <div className="flex flex-wrap justify-center gap-2.5">
                          {PLAYER_COLORS.map((c) => (
                            <button
                              key={c.id}
                              type="button"
                              onClick={() => setColor(c.hex)}
                              title={c.label}
                              aria-label={`Couleur ${c.label}`}
                              className={`w-8 h-8 rounded-full transition-transform active:scale-90 ${
                                color === c.hex
                                  ? 'ring-2 ring-white ring-offset-2 ring-offset-[#171B30] scale-110'
                                  : 'opacity-80 hover:opacity-100'
                              }`}
                              style={{ backgroundColor: c.hex }}
                            />
                          ))}
                        </div>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </motion.form>
          ) : (
            <motion.div
              key="step-action"
              initial={{ opacity: 0, y: 14, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -10, scale: 0.98 }}
              transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
              className="rounded-3xl bg-[#171B30] border border-[#2C3354] p-5 sm:p-7 space-y-5 shadow-2xl shadow-black/30"
            >
              {/* Selected Player Recap */}
              <div className="flex items-center justify-between gap-3 pb-4 border-b border-[#2C3354]/80">
                <div className="flex items-center gap-3 min-w-0">
                  <PlayerAvatar
                    avatar={avatar}
                    photoUrl={photoUrl}
                    frame={avatarFrame}
                    photoFilter={photoFilter}
                    color={color}
                    name={name}
                    size="lg"
                  />
                  <div className="min-w-0">
                    <p className="text-xs text-slate-400">Ton profil</p>
                    <p className="font-display text-lg font-extrabold text-white truncate">{name}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setError(null);
                    setStep('profile');
                  }}
                  className="min-h-[40px] px-3 rounded-xl bg-[#202540] hover:bg-[#2A3154] border border-[#2C3354] text-xs font-semibold text-slate-200 flex items-center gap-1.5 shrink-0 transition-colors"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  Modifier
                </button>
              </div>

              {/* Action 1: Create Room */}
              <button
                type="button"
                onClick={handleCreate}
                disabled={busy !== null}
                className="w-full min-h-[58px] px-6 rounded-2xl bg-[#FF6B57] hover:bg-[#FF8270] disabled:opacity-60 text-[#0E101E] font-extrabold text-base flex items-center justify-center gap-2.5 transition-colors active:scale-[0.99] shadow-lg shadow-[#FF6B57]/20"
              >
                <Plus className="w-5 h-5" />
                {busy === 'create' ? 'Création...' : 'Créer une partie'}
              </button>

              <div className="flex items-center gap-3 text-xs text-slate-500">
                <span className="h-px flex-1 bg-[#2C3354]" />
                ou
                <span className="h-px flex-1 bg-[#2C3354]" />
              </div>

              {/* Action 2: Join with Code */}
              <form onSubmit={handleJoin} className="space-y-3">
                <label htmlFor="room-code" className="block text-xs font-semibold text-slate-300 text-center">
                  Rejoindre avec un code
                </label>
                <div className="flex gap-2.5">
                  <input
                    id="room-code"
                    type="text"
                    value={roomCode}
                    onChange={(e) => {
                      setRoomCode(e.target.value.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4));
                      if (error) setError(null);
                    }}
                    onFocus={(e) => e.currentTarget.scrollIntoView({ behavior: 'smooth', block: 'center' })}
                    placeholder="KLMN"
                    maxLength={4}
                    autoCapitalize="characters"
                    enterKeyHint="go"
                    className="flex-1 min-w-0 min-h-[52px] px-4 rounded-xl bg-[#0E101E] border border-[#2C3354] text-white placeholder-slate-600 font-mono text-xl font-bold tracking-[0.3em] text-center uppercase focus:outline-none focus:border-[#38BDF8]"
                  />
                  <button
                    type="submit"
                    disabled={busy !== null || roomCode.length !== 4}
                    className="min-h-[52px] px-5 rounded-xl bg-[#38BDF8] hover:bg-[#5EC8F9] disabled:opacity-45 text-[#0E101E] font-extrabold text-sm flex items-center justify-center gap-1.5 shrink-0 transition-colors active:scale-[0.98]"
                  >
                    <Users className="w-4 h-4" />
                    {busy === 'join' ? '...' : 'Entrer'}
                  </button>
                </div>
              </form>

              {error && (
                <p role="alert" className="text-sm text-[#FB7185] font-medium text-center">
                  {error}
                </p>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
