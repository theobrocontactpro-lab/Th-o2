import React, { useRef, useState } from 'react';
import { Camera, ImagePlus, Trash2, Loader2 } from 'lucide-react';
import type { AvatarFrame, PhotoFilter } from '../../shared/types';
import { AVATAR_FRAMES, PHOTO_FILTERS } from '../../shared/constants';
import { compressAvatarFile } from '../../lib/imageUtils';
import { PlayerAvatar } from './PlayerAvatar';

interface PhotoAvatarPickerProps {
  avatar: string;
  photoUrl?: string;
  frame?: AvatarFrame;
  photoFilter?: PhotoFilter;
  color: string;
  name?: string;
  onChange: (nextPhotoUrl: string | undefined) => void;
  onFilterChange?: (nextFilter: PhotoFilter) => void;
  compact?: boolean;
  showPreview?: boolean;
}

export const PhotoAvatarPicker: React.FC<PhotoAvatarPickerProps> = ({
  avatar,
  photoUrl,
  frame = 'none',
  photoFilter = 'none',
  color,
  name,
  onChange,
  onFilterChange,
  compact = false,
  showPreview = true,
}) => {
  const cameraRef = useRef<HTMLInputElement | null>(null);
  const galleryRef = useRef<HTMLInputElement | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError(null);
    setBusy(true);
    try {
      const compressed = await compressAvatarFile(file);
      onChange(compressed);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Impossible d’utiliser cette photo.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-2.5">
      <div className={`flex items-center gap-2.5 ${compact ? '' : 'rounded-xl border border-[#2C3354] bg-[#131628] p-3'}`}>
        {showPreview && (
          <div className="shrink-0">
            <PlayerAvatar
              avatar={avatar}
              photoUrl={photoUrl}
              frame={frame}
              photoFilter={photoFilter}
              color={color}
              name={name}
              size="md"
              className="h-11 w-11"
            />
          </div>
        )}

        <div className="flex flex-1 min-w-0 items-center gap-2">
          <input
            ref={cameraRef}
            type="file"
            accept="image/*"
            capture="user"
            className="hidden"
            onChange={handleFile}
          />
          <input
            ref={galleryRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={handleFile}
          />

          <button
            type="button"
            disabled={busy}
            onClick={() => cameraRef.current?.click()}
            className="inline-flex h-11 min-w-0 flex-1 items-center justify-center gap-1.5 rounded-xl border border-[#2C3354] bg-[#202540] px-2.5 text-xs sm:text-sm font-semibold text-white whitespace-nowrap transition hover:border-[#F5B841]/60 hover:bg-[#272E4E] active:scale-[0.98] disabled:opacity-50"
          >
            {busy ? <Loader2 className="h-4 w-4 shrink-0 animate-spin" /> : <Camera className="h-4 w-4 shrink-0 text-[#F5B841]" />}
            <span>Selfie</span>
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={() => galleryRef.current?.click()}
            className="inline-flex h-11 min-w-0 flex-1 items-center justify-center gap-1.5 rounded-xl border border-[#2C3354] bg-[#202540] px-2.5 text-xs sm:text-sm font-semibold text-white whitespace-nowrap transition hover:border-[#38BDF8]/60 hover:bg-[#272E4E] active:scale-[0.98] disabled:opacity-50"
          >
            <ImagePlus className="h-4 w-4 shrink-0 text-[#38BDF8]" />
            <span>Galerie</span>
          </button>

          {photoUrl && (
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                setError(null);
                onChange(undefined);
                if (onFilterChange) onFilterChange('none');
              }}
              aria-label="Retirer la photo"
              title="Revenir à l’émoji"
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#FF6B57]/40 bg-[#FF6B57]/10 text-[#FF6B57] transition hover:bg-[#FF6B57]/20 active:scale-[0.98]"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {/* Live photo filters when a photo is active */}
      {photoUrl && onFilterChange && (
        <div className="space-y-1.5">
          <p className="text-[11px] font-semibold text-slate-400">Filtre photo</p>
          <div className="grid grid-cols-6 gap-1.5">
            {PHOTO_FILTERS.map((f) => {
              const active = photoFilter === f.id;
              return (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => onFilterChange(f.id)}
                  className={`flex flex-col items-center gap-1 rounded-xl p-1.5 border transition active:scale-95 ${
                    active
                      ? 'border-[#FF6B57] bg-[#202540]'
                      : 'border-[#2C3354]/70 bg-[#0E101E] hover:border-slate-500'
                  }`}
                >
                  <PlayerAvatar
                    avatar={avatar}
                    photoUrl={photoUrl}
                    photoFilter={f.id}
                    color={color}
                    size="sm"
                  />
                  <span className={`text-[10px] font-semibold truncate w-full text-center ${active ? 'text-white' : 'text-slate-400'}`}>
                    {f.label}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {error && (
        <p className="text-xs font-medium text-[#FF6B57]">{error}</p>
      )}
    </div>
  );
};

interface AvatarFramePickerProps {
  value: AvatarFrame;
  avatar: string;
  photoUrl?: string;
  photoFilter?: PhotoFilter;
  color: string;
  onChange: (nextFrame: AvatarFrame) => void;
}

export const AvatarFramePicker: React.FC<AvatarFramePickerProps> = ({
  value,
  avatar,
  photoUrl,
  photoFilter = 'none',
  color,
  onChange,
}) => {
  return (
    <div className="space-y-1.5">
      <p className="text-[11px] font-semibold text-slate-400">Cadre animé</p>
      <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
        {AVATAR_FRAMES.map((f) => {
          const active = value === f.id;
          return (
            <button
              key={f.id}
              type="button"
              onClick={() => onChange(f.id)}
              className={`flex flex-col items-center gap-1.5 rounded-xl px-1.5 py-2 border transition active:scale-95 ${
                active
                  ? 'border-[#F5B841] bg-[#202540]'
                  : 'border-[#2C3354]/70 bg-[#0E101E] hover:border-slate-500'
              }`}
            >
              <PlayerAvatar
                avatar={avatar}
                photoUrl={photoUrl}
                frame={f.id}
                photoFilter={photoFilter}
                color={color}
                size="sm"
              />
              <span className={`text-[10px] font-semibold truncate w-full text-center ${active ? 'text-white' : 'text-slate-400'}`}>
                {f.label}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
};
