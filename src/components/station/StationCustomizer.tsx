import { PLAYER_AVATARS } from '../../shared/constants';
import { STATION_COLORS, STATION_SKINS, getColorDef, getSkinDef } from '../../shared/station/customization';
import type { StationColorId, StationSkinId } from '../../shared/station/types';
import { PhotoAvatarPicker } from '../ui/PhotoAvatarPicker';
import { AstronautAvatar } from './AstronautAvatar';

interface StationCustomizerProps {
  colorId: StationColorId;
  skinId: StationSkinId;
  avatar: string;
  avatarPhotoUrl?: string;
  takenColorIds?: ReadonlyArray<StationColorId>;
  onSelectColor: (id: StationColorId) => void;
  onSelectSkin: (id: StationSkinId) => void;
  onSelectAvatar: (emoji: string) => void;
  onChangePhoto: (photoDataUrl: string | undefined) => void;
  compact?: boolean;
}

export function StationCustomizer({
  colorId,
  skinId,
  avatar,
  avatarPhotoUrl,
  takenColorIds = [],
  onSelectColor,
  onSelectSkin,
  onSelectAvatar,
  onChangePhoto,
  compact = false,
}: StationCustomizerProps) {
  const taken = new Set(takenColorIds);
  const currentColor = getColorDef(colorId);
  const currentSkin = getSkinDef(skinId);

  return (
    <div className={`grid gap-4 ${compact ? 'grid-cols-1 lg:grid-cols-[210px_1fr]' : 'grid-cols-1 lg:grid-cols-[240px_1fr]'}`}>
      {/* Large Live Preview (Live orb + Dead shattered black orb preview!) */}
      <div className="rounded-3xl bg-[#0B1024] border-2 border-[#2C3354] p-4 flex flex-col items-center justify-between gap-3">
        <div className="flex flex-col items-center gap-2">
          <div className="w-32 h-32 rounded-full bg-radial from-[#222E58] to-transparent flex items-center justify-center">
            <AstronautAvatar
              colorId={colorId}
              skinId={skinId}
              avatar={avatar}
              avatarPhotoUrl={avatarPhotoUrl}
              size={compact ? 104 : 118}
            />
          </div>
          <div className="text-center space-y-0.5">
            <p className="font-display font-bold text-white text-sm">{currentColor.label}</p>
            <p className="text-[11px] text-slate-400">{currentSkin.label}</p>
          </div>
        </div>

        {/* Mini preview of shattered black death state */}
        <div className="w-full pt-2.5 border-t border-[#2C3354]/70 flex items-center justify-center gap-2.5">
          <AstronautAvatar
            colorId={colorId}
            skinId={skinId}
            avatar={avatar}
            avatarPhotoUrl={avatarPhotoUrl}
            size={44}
            fallen
          />
          <span className="text-[10px] leading-tight text-slate-400">
            État éliminé<br />(verre brisé)
          </span>
        </div>
      </div>

      {/* Right Column: PDP Picker + Colors + Accessories */}
      <div className="space-y-4">
        {/* Photo / Game Emoji Avatar Picker */}
        <div className="rounded-2xl bg-[#0B1024] border border-[#2C3354] p-3.5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs font-semibold text-slate-200">
              Photo de profil dans la boule
            </h3>
            <span className="text-[10px] text-slate-400">Selfie, galerie ou avatar</span>
          </div>
          <PhotoAvatarPicker
            avatar={avatar}
            photoUrl={avatarPhotoUrl}
            color={currentColor.body}
            onChange={onChangePhoto}
            compact
            showPreview={false}
          />
          <div className="grid grid-cols-8 sm:grid-cols-12 gap-1.5">
            {PLAYER_AVATARS.map((emo) => {
              const active = !avatarPhotoUrl && avatar === emo;
              return (
                <button
                  key={emo}
                  type="button"
                  onClick={() => {
                    if (avatarPhotoUrl) onChangePhoto(undefined);
                    onSelectAvatar(emo);
                  }}
                  className={`h-9 rounded-lg border text-lg flex items-center justify-center transition ${
                    active
                      ? 'bg-[#202540] border-[#FACC15] scale-105'
                      : 'bg-[#171B30] border-[#2C3354]/80 hover:border-slate-500'
                  }`}
                  aria-label={`Choisir avatar ${emo}`}
                >
                  {emo}
                </button>
              );
            })}
          </div>
        </div>

        {/* Two 4x4 Modular Grids (16 colors × 16 accessories) */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-2">
            <h3 className="text-xs font-semibold text-slate-300">
              Couleur de la boule · 16 choix
            </h3>
            <div className="grid grid-cols-4 gap-1.5">
              {STATION_COLORS.map((c) => {
                const isSelected = c.id === colorId;
                const isTaken = !isSelected && taken.has(c.id);
                return (
                  <button
                    key={c.id}
                    type="button"
                    disabled={isTaken}
                    onClick={() => onSelectColor(c.id)}
                    title={isTaken ? `${c.label} (déjà prise)` : c.label}
                    className={`relative rounded-xl p-1.5 flex flex-col items-center justify-center gap-0.5 border-2 transition ${
                      isSelected
                        ? 'bg-[#202540] border-white scale-[1.03]'
                        : isTaken
                          ? 'bg-[#0B1024] border-[#1E243C] opacity-35 cursor-not-allowed'
                          : 'bg-[#0B1024] border-[#2C3354] hover:border-[#64748B]'
                    }`}
                  >
                    <AstronautAvatar
                      colorId={c.id}
                      skinId={skinId}
                      avatar={avatar}
                      avatarPhotoUrl={avatarPhotoUrl}
                      size={36}
                    />
                    <span className="text-[10px] font-medium text-slate-300 leading-none truncate max-w-full">
                      {c.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-2">
            <h3 className="text-xs font-semibold text-slate-300">
              Accessoire · 16 skins
            </h3>
            <div className="grid grid-cols-4 gap-1.5">
              {STATION_SKINS.map((s) => {
                const isSelected = s.id === skinId;
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => onSelectSkin(s.id)}
                    title={s.label}
                    className={`rounded-xl p-1.5 flex flex-col items-center justify-center gap-0.5 border-2 transition ${
                      isSelected
                        ? 'bg-[#202540] border-[#FACC15] scale-[1.03]'
                        : 'bg-[#0B1024] border-[#2C3354] hover:border-[#64748B]'
                    }`}
                  >
                    <AstronautAvatar
                      colorId={colorId}
                      skinId={s.id}
                      avatar={avatar}
                      avatarPhotoUrl={avatarPhotoUrl}
                      size={36}
                    />
                    <span className="text-[10px] font-medium text-slate-300 leading-none truncate max-w-full">
                      {s.label === 'Sans accessoire'
                        ? 'Aucun'
                        : s.label.replace('Chapeau de ', '').replace('Oreilles de ', '')}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
