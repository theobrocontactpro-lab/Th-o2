import React, { useEffect, useState } from 'react';
import { Crown } from 'lucide-react';
import type { AvatarFrame, PhotoFilter } from '../../shared/types';
import { AVATAR_FRAMES, PHOTO_FILTERS } from '../../shared/constants';
import { isSafeImageUrl } from '../../lib/imageUtils';

interface PlayerAvatarProps {
  avatar: string;
  photoUrl?: string;
  frame?: AvatarFrame;
  photoFilter?: PhotoFilter;
  isLeader?: boolean;
  color: string;
  name?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<PlayerAvatarProps['size']>, string> = {
  xs: 'h-6 w-6 text-xs',
  sm: 'h-8 w-8 text-base',
  md: 'h-10 w-10 text-xl',
  lg: 'h-12 w-12 text-2xl',
  xl: 'h-16 w-16 text-3xl',
};

const CROWN_SIZES: Record<NonNullable<PlayerAvatarProps['size']>, string> = {
  xs: 'h-3 w-3 -top-2',
  sm: 'h-3.5 w-3.5 -top-2.5',
  md: 'h-4 w-4 -top-2.5',
  lg: 'h-5 w-5 -top-3',
  xl: 'h-6 w-6 -top-3.5',
};

// Bounded cache for cross-browser pixelated data URLs
const pixelCache = new Map<string, string>();

function usePixelatedUrl(src: string | undefined, active: boolean): string | undefined {
  const [pixelUrl, setPixelUrl] = useState<string | undefined>(() =>
    active && src ? pixelCache.get(src) : undefined
  );

  useEffect(() => {
    if (!active || !src) {
      setPixelUrl(undefined);
      return;
    }
    const cached = pixelCache.get(src);
    if (cached) {
      setPixelUrl(cached);
      return;
    }
    let cancelled = false;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      if (cancelled) return;
      try {
        const tiny = document.createElement('canvas');
        tiny.width = 16;
        tiny.height = 16;
        const tctx = tiny.getContext('2d');
        if (!tctx) return;
        tctx.drawImage(img, 0, 0, 16, 16);

        const out = document.createElement('canvas');
        out.width = 128;
        out.height = 128;
        const octx = out.getContext('2d');
        if (!octx) return;
        octx.imageSmoothingEnabled = false;
        octx.drawImage(tiny, 0, 0, 128, 128);
        const dataUrl = out.toDataURL('image/png');
        if (pixelCache.size >= 30) {
          const oldestKey = pixelCache.keys().next().value;
          if (oldestKey) pixelCache.delete(oldestKey);
        }
        pixelCache.set(src, dataUrl);
        setPixelUrl(dataUrl);
      } catch {
        setPixelUrl(undefined);
      }
    };
    img.src = src;
    return () => {
      cancelled = true;
    };
  }, [src, active]);

  return pixelUrl;
}

export const PlayerAvatar: React.FC<PlayerAvatarProps> = React.memo(({
  avatar,
  photoUrl,
  frame = 'none',
  photoFilter = 'none',
  isLeader = false,
  color,
  name,
  size = 'md',
  className = '',
}) => {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [photoUrl]);

  const safePhoto = Boolean(photoUrl && !imgFailed && isSafeImageUrl(photoUrl));
  const pixelSrc = usePixelatedUrl(safePhoto ? photoUrl : undefined, photoFilter === 'pixel');
  const effectiveSrc = photoFilter === 'pixel' && pixelSrc ? pixelSrc : photoUrl;

  const filterCss = PHOTO_FILTERS.find((f) => f.id === photoFilter)?.css || '';
  const frameMeta = AVATAR_FRAMES.find((f) => f.id === frame);
  const hasFrame = Boolean(frameMeta && frame !== 'none');
  const spinFrame = frame === 'rainbow' || frame === 'fire';

  return (
    <span
      className={`relative inline-flex shrink-0 items-center justify-center rounded-full select-none ${SIZE_CLASSES[size]} ${className}`}
      title={name}
    >
      {/* Subtle pulsing golden halo for the #1 leader */}
      {isLeader && (
        <span
          aria-hidden="true"
          className="avatar-leader-aura pointer-events-none absolute -inset-1.5 rounded-full"
        />
      )}

      {/* Animated frame ring behind avatar */}
      {hasFrame && frameMeta && (
        <span
          aria-hidden="true"
          className={`pointer-events-none absolute -inset-[2.5px] rounded-full ${frameMeta.ringClass} ${spinFrame ? 'avatar-frame-spin' : ''}`}
        />
      )}

      {/* Inner clipped circle */}
      <span
        className="relative inline-flex h-full w-full items-center justify-center overflow-hidden rounded-full bg-[#131628]"
        style={{
          backgroundColor: `${color}22`,
          border: hasFrame ? '2px solid #0E101E' : `2px solid ${isLeader ? '#F5B841' : color}`,
        }}
      >
        {safePhoto ? (
          <img
            src={effectiveSrc}
            alt={name || 'Photo de profil'}
            decoding="async"
            referrerPolicy="no-referrer"
            className="h-full w-full object-cover"
            style={filterCss ? { filter: filterCss } : undefined}
            onError={() => setImgFailed(true)}
          />
        ) : (
          <span className="leading-none">{avatar}</span>
        )}
      </span>

      {/* Floating golden crown for the #1 leader */}
      {isLeader && (
        <Crown
          aria-label="Leader du classement"
          className={`avatar-crown-bob pointer-events-none absolute left-1/2 z-10 fill-[#F5B841] text-[#FFFBEB] drop-shadow-[0_2px_4px_rgba(0,0,0,0.65)] ${CROWN_SIZES[size]}`}
        />
      )}
    </span>
  );
});

PlayerAvatar.displayName = 'PlayerAvatar';
