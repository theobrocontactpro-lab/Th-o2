import { memo, useEffect, useId, useState } from 'react';
import { getColorDef } from '../../shared/station/customization';
import type { StationColorId, StationSkinId } from '../../shared/station/types';
import { isSafeImageUrl } from '../../lib/imageUtils';

export interface AstronautAvatarProps {
  colorId: StationColorId;
  skinId: StationSkinId;
  avatar?: string;
  avatarPhotoUrl?: string;
  size?: number;
  className?: string;
  facing?: -1 | 1;
  ghost?: boolean;
  fallen?: boolean;
  accessoryFocus?: boolean;
}

const OUTLINE = '#101426';

export function SkinAccessorySvg({ skinId }: { skinId: StationSkinId }) {
  switch (skinId) {
    case 'none':
      return null;
    case 'etoile':
      return (
        <g transform="translate(38 18) rotate(-14)">
          <polygon
            points="0,-13 3.6,-4.2 13,-3.6 5.6,2.6 8,12 0,6.8 -8,12 -5.6,2.6 -13,-3.6 -3.6,-4.2"
            fill="#FACC15"
            stroke={OUTLINE}
            strokeWidth="3.2"
            strokeLinejoin="round"
          />
          <circle cx="-2.2" cy="-2.8" r="2.2" fill="#FEF9C3" />
        </g>
      );
    case 'couronne':
      return (
        <g transform="translate(50 18) rotate(-6)">
          <path
            d="M-19,9 L-22,-9 L-8,-1 L0,-14 L9,-1 L22,-9 L18,9 Z"
            fill="#FACC15"
            stroke={OUTLINE}
            strokeWidth="3.2"
            strokeLinejoin="round"
          />
          <path d="M-16,5 L16,5 L15,9 L-15,9 Z" fill="#D97706" opacity="0.5" />
          <circle cx="0" cy="-1" r="2.6" fill="#EF4444" stroke={OUTLINE} strokeWidth="1.5" />
        </g>
      );
    case 'antenne':
      return (
        <g transform="translate(50 18) rotate(8)">
          <line x1="0" y1="4" x2="0" y2="-15" stroke={OUTLINE} strokeWidth="6" strokeLinecap="round" />
          <line x1="0" y1="4" x2="0" y2="-15" stroke="#94A3B8" strokeWidth="2.6" strokeLinecap="round" />
          <circle cx="0" cy="-17" r="6" fill="#38BDF8" stroke={OUTLINE} strokeWidth="3" />
          <circle cx="-1.8" cy="-19" r="1.8" fill="#E0F2FE" />
        </g>
      );
    case 'bonnet':
      return (
        <g transform="translate(50 22) rotate(-3)">
          <path
            d="M-24,6 C-24,-13 -12,-21 0,-21 C12,-21 24,-13 24,6 Z"
            fill="#475569"
            stroke={OUTLINE}
            strokeWidth="3.2"
            strokeLinejoin="round"
          />
          <rect x="-26" y="1" width="52" height="10" rx="5" fill="#334155" stroke={OUTLINE} strokeWidth="3.2" />
          <line x1="-10" y1="-11" x2="8" y2="-11" stroke="#64748B" strokeWidth="2.4" strokeLinecap="round" />
        </g>
      );
    case 'casque_audio':
      return (
        <g transform="translate(50 50)">
          <path
            d="M-36,2 C-36,-32 36,-32 36,2"
            fill="none"
            stroke={OUTLINE}
            strokeWidth="9"
            strokeLinecap="round"
          />
          <path
            d="M-36,2 C-36,-32 36,-32 36,2"
            fill="none"
            stroke="#475569"
            strokeWidth="4.4"
            strokeLinecap="round"
          />
          <rect x="-43" y="-8" width="12" height="22" rx="6" fill="#64748B" stroke={OUTLINE} strokeWidth="3.2" />
          <rect x="-40" y="-3" width="6" height="12" rx="3" fill="#93C5FD" />
          <rect x="31" y="-8" width="12" height="22" rx="6" fill="#64748B" stroke={OUTLINE} strokeWidth="3.2" />
          <rect x="34" y="-3" width="6" height="12" rx="3" fill="#93C5FD" />
        </g>
      );
    case 'pousse':
      return (
        <g transform="translate(50 18)">
          <path d="M0,7 C0,0 1,-6 2,-10" fill="none" stroke={OUTLINE} strokeWidth="5.5" strokeLinecap="round" />
          <path d="M0,7 C0,0 1,-6 2,-10" fill="none" stroke="#16A34A" strokeWidth="2.6" strokeLinecap="round" />
          <path
            d="M0,-7 C-11,-19 -21,-10 -13,-1 C-9,3 -2,1 0,-7 Z"
            fill="#4ADE80"
            stroke={OUTLINE}
            strokeWidth="3"
            strokeLinejoin="round"
          />
          <path
            d="M2,-9 C13,-21 23,-12 15,-3 C11,1 4,-1 2,-9 Z"
            fill="#22C55E"
            stroke={OUTLINE}
            strokeWidth="3"
            strokeLinejoin="round"
          />
        </g>
      );
    case 'sorcier':
      return (
        <g transform="translate(50 20) rotate(-6)">
          <ellipse cx="0" cy="7" rx="31" ry="7.5" fill="#5B21B6" stroke={OUTLINE} strokeWidth="3.2" />
          <path d="M-19,6 L-4,-26 L12,-13 L19,6 Z" fill="#7C3AED" stroke={OUTLINE} strokeWidth="3.2" strokeLinejoin="round" />
          <path d="M-16,1 L16,1 L15,6 L-15,6 Z" fill="#FACC15" opacity="0.9" stroke={OUTLINE} strokeWidth="2" />
        </g>
      );
    case 'oreilles_chat':
      return (
        <g transform="translate(50 24)">
          <path d="M-24,8 L-26,-16 L-5,-2 Z" fill="#475569" stroke={OUTLINE} strokeWidth="3.2" strokeLinejoin="round" />
          <path d="M-20,3 L-21,-10 L-10,-1 Z" fill="#F472B6" />
          <path d="M24,8 L26,-16 L5,-2 Z" fill="#475569" stroke={OUTLINE} strokeWidth="3.2" strokeLinejoin="round" />
          <path d="M20,3 L21,-10 L10,-1 Z" fill="#F472B6" />
        </g>
      );
    case 'fraise':
      return (
        <g transform="translate(52 17) rotate(10)">
          <path
            d="M0,-9 C12,-9 15,2 9,10 C4,15 -4,15 -9,10 C-15,2 -12,-9 0,-9 Z"
            fill="#F43F5E"
            stroke={OUTLINE}
            strokeWidth="3.2"
            strokeLinejoin="round"
          />
          <path d="M-8,-6 L-2,-13 L0,-5 L4,-13 L8,-6 L0,-2 Z" fill="#22C55E" stroke={OUTLINE} strokeWidth="2.2" strokeLinejoin="round" />
          <circle cx="-4" cy="2" r="1.4" fill="#FEF08A" />
          <circle cx="4" cy="1" r="1.4" fill="#FEF08A" />
          <circle cx="0" cy="6" r="1.4" fill="#FEF08A" />
        </g>
      );
    case 'casquette':
      return (
        <g transform="translate(50 22)">
          <path
            d="M-25,4 C-25,-14 23,-14 23,4 Z"
            fill="#3B82F6"
            stroke={OUTLINE}
            strokeWidth="3.2"
            strokeLinejoin="round"
          />
          <path d="M-12,-9 C-5,-12 7,-12 14,-8 L14,4 L-12,4 Z" fill="#F8FAFC" opacity="0.9" />
          <path d="M-4,1 L32,1 C34,7 27,10 16,10 L-4,7 Z" fill="#EF4444" stroke={OUTLINE} strokeWidth="3" strokeLinejoin="round" />
        </g>
      );
    case 'halo':
      return (
        <g transform="translate(50 11) rotate(-5)">
          <ellipse cx="0" cy="0" rx="23" ry="6.2" fill="none" stroke={OUTLINE} strokeWidth="7.5" />
          <ellipse cx="0" cy="0" rx="23" ry="6.2" fill="none" stroke="#FDE047" strokeWidth="3.8" />
        </g>
      );
    case 'cornes':
      return (
        <g transform="translate(50 24)">
          <path
            d="M-20,6 C-30,0 -32,-12 -22,-19 C-18,-10 -14,-5 -9,0 Z"
            fill="#DC2626"
            stroke={OUTLINE}
            strokeWidth="3.2"
            strokeLinejoin="round"
          />
          <path
            d="M20,6 C30,0 32,-12 22,-19 C18,-10 14,-5 9,0 Z"
            fill="#DC2626"
            stroke={OUTLINE}
            strokeWidth="3.2"
            strokeLinejoin="round"
          />
        </g>
      );
    case 'fleur':
      return (
        <g transform="translate(30 24)">
          <circle cx="0" cy="-7" r="5" fill="#EC4899" stroke={OUTLINE} strokeWidth="2.6" />
          <circle cx="6.5" cy="-2" r="5" fill="#EC4899" stroke={OUTLINE} strokeWidth="2.6" />
          <circle cx="4.2" cy="5.5" r="5" fill="#EC4899" stroke={OUTLINE} strokeWidth="2.6" />
          <circle cx="-4.2" cy="5.5" r="5" fill="#EC4899" stroke={OUTLINE} strokeWidth="2.6" />
          <circle cx="-6.5" cy="-2" r="5" fill="#EC4899" stroke={OUTLINE} strokeWidth="2.6" />
          <circle cx="0" cy="0" r="4.4" fill="#FACC15" stroke={OUTLINE} strokeWidth="2.2" />
        </g>
      );
    case 'cowboy':
      return (
        <g transform="translate(50 20) rotate(-4)">
          <path
            d="M-32,5 Q-16,11 0,8 Q16,11 32,5 Q30,-2 20,0 L-20,0 Q-30,-2 -32,5 Z"
            fill="#92400E"
            stroke={OUTLINE}
            strokeWidth="3.2"
            strokeLinejoin="round"
          />
          <path
            d="M-17,2 L-13,-13 Q0,-8 13,-13 L17,2 Z"
            fill="#B45309"
            stroke={OUTLINE}
            strokeWidth="3.2"
            strokeLinejoin="round"
          />
          <rect x="-16" y="-3" width="32" height="5" fill="#78350F" stroke={OUTLINE} strokeWidth="1.8" />
        </g>
      );
    case 'oreilles_lapin':
      return (
        <g transform="translate(50 22)">
          <path
            d="M-13,6 C-20,-12 -18,-25 -10,-25 C-3,-25 -2,-9 -5,6 Z"
            fill="#F8FAFC"
            stroke={OUTLINE}
            strokeWidth="3.2"
            strokeLinejoin="round"
          />
          <ellipse cx="-10.5" cy="-9" rx="3" ry="9" fill="#F9A8D4" />
          <path
            d="M13,6 C20,-12 18,-25 10,-25 C3,-25 2,-9 5,6 Z"
            fill="#F8FAFC"
            stroke={OUTLINE}
            strokeWidth="3.2"
            strokeLinejoin="round"
          />
          <ellipse cx="10.5" cy="-9" rx="3" ry="9" fill="#F9A8D4" />
        </g>
      );
  }
}

export const GlassOrbAvatar = memo(function GlassOrbAvatar({
  colorId,
  skinId,
  avatar = '🦊',
  avatarPhotoUrl,
  size = 64,
  className = '',
  facing = 1,
  ghost = false,
  fallen = false,
  accessoryFocus = false,
}: AstronautAvatarProps) {
  const uid = useId().replace(/:/g, '');
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [avatarPhotoUrl]);

  const c = accessoryFocus
    ? { body: '#64748B', shade: '#334155', highlight: '#CBD5E1', visor: '#BAE6FD' }
    : getColorDef(colorId);

  const hasPhoto = Boolean(avatarPhotoUrl && !imgFailed && isSafeImageUrl(avatarPhotoUrl));
  const rimId = `rim_${uid}`;
  const glassId = `glass_${uid}`;
  const darkId = `dark_${uid}`;
  const clipId = `clip_${uid}`;

  // Fallen / Dead: shattered black cracked glass orb lying on the ground
  if (fallen) {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 100 100"
        className={className}
        style={{ overflow: 'visible' }}
        aria-hidden="true"
      >
        <defs>
          <radialGradient id={darkId} cx="36%" cy="32%" r="68%">
            <stop offset="0%" stopColor="#2A2F42" />
            <stop offset="48%" stopColor="#0C0E16" />
            <stop offset="100%" stopColor="#040509" />
          </radialGradient>
          <clipPath id={clipId}>
            <ellipse cx="50" cy="58" rx="34" ry="26" />
          </clipPath>
        </defs>

        {/* Ground shatter shadow */}
        <ellipse cx="50" cy="68" rx="44" ry="20" fill="rgba(4,5,10,0.6)" />

        {/* Scattered sharp glass shards around the broken orb */}
        <polygon points="8,72 18,64 21,76" fill="#181C2B" stroke="#E2E8F0" strokeWidth="1.4" />
        <polygon points="15,82 28,76 24,88" fill="#0E111C" stroke="#94A3B8" strokeWidth="1.2" />
        <polygon points="82,66 93,72 80,79" fill="#1A1F30" stroke="#E2E8F0" strokeWidth="1.4" />
        <polygon points="73,83 86,82 78,90" fill="#111422" stroke="#CBD5E1" strokeWidth="1.1" />
        <polygon points="48,88 57,84 54,94" fill={c.body} opacity="0.55" stroke="#E2E8F0" strokeWidth="1" />
        <polygon points="27,42 33,35 37,43" fill="#CBD5E1" opacity="0.7" stroke={OUTLINE} strokeWidth="1.2" />

        {/* Broken black smoked glass orb */}
        <ellipse
          cx="50"
          cy="58"
          rx="34"
          ry="26"
          fill={`url(#${darkId})`}
          stroke={c.shade}
          strokeWidth="3.5"
        />
        <ellipse cx="50" cy="58" rx="34" ry="26" fill="none" stroke={OUTLINE} strokeWidth="4.5" />

        {/* Faint darkened PDP trapped under the black glass */}
        <g clipPath={`url(#${clipId})`} opacity="0.28" style={{ filter: 'grayscale(1) contrast(1.3)' }}>
          {hasPhoto ? (
            <image
              href={avatarPhotoUrl}
              x="16"
              y="32"
              width="68"
              height="52"
              preserveAspectRatio="xMidYMid slice"
            />
          ) : (
            <text
              x="50"
              y="66"
              textAnchor="middle"
              fontSize="32"
              dominantBaseline="middle"
            >
              {avatar}
            </text>
          )}
        </g>

        {/* Cracked obsidian overlay */}
        <ellipse cx="50" cy="58" rx="33" ry="25" fill="rgba(5,7,14,0.52)" />

        {/* Subtle notched rim accent showing victim color */}
        <path
          d="M24,42 A34,26 0 0,1 66,35"
          fill="none"
          stroke={c.body}
          strokeWidth="3.2"
          opacity="0.7"
          strokeDasharray="16 6 8 5"
        />

        {/* Dramatic spiderweb glass fractures radiating from impact point */}
        <g stroke="#000000" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" opacity="0.85">
          <path d="M52,54 L28,39 M52,54 L76,41 M52,54 L24,69 M52,54 L78,72 M52,54 L50,33 M52,54 L47,83 M37,45 L46,64 L64,62 L62,46 Z" />
        </g>
        <g stroke="#F1F5F9" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
          <path d="M52,54 L28,39 M52,54 L76,41 M52,54 L24,69 M52,54 L78,72 M52,54 L50,33 M52,54 L47,83 M37,45 L46,64 L64,62 L62,46 Z" />
          <path d="M36,62 L30,74 M66,52 L79,56 M43,40 L39,34" strokeWidth="1.3" opacity="0.85" />
        </g>

        {/* Tiny sharp glass glint at impact crater */}
        <circle cx="52" cy="54" r="3.4" fill="#FFFFFF" opacity="0.92" />
      </svg>
    );
  }

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 100 104"
      className={className}
      style={{
        transform: facing === -1 ? 'scaleX(-1)' : undefined,
        opacity: ghost ? 0.62 : 1,
        overflow: 'visible',
      }}
      aria-hidden="true"
    >
      <defs>
        <radialGradient id={rimId} cx="35%" cy="28%" r="72%">
          <stop offset="0%" stopColor={ghost ? '#94A3B8' : c.highlight} />
          <stop offset="46%" stopColor={ghost ? '#1E293B' : c.body} />
          <stop offset="100%" stopColor={ghost ? '#070A12' : c.shade} />
        </radialGradient>
        <radialGradient id={glassId} cx="34%" cy="26%" r="68%">
          <stop offset="0%" stopColor="rgba(255,255,255,0.48)" />
          <stop offset="32%" stopColor="rgba(255,255,255,0.08)" />
          <stop offset="76%" stopColor="rgba(10,14,28,0.18)" />
          <stop offset="100%" stopColor={ghost ? 'rgba(0,0,0,0.8)' : 'rgba(10,14,28,0.58)'} />
        </radialGradient>
        <clipPath id={clipId}>
          <circle cx="50" cy="53" r="29" />
        </clipPath>
      </defs>

      {/* Contact shadow under glass marble */}
      {!ghost && <ellipse cx="50" cy="92" rx="26" ry="7" fill="rgba(6,9,20,0.48)" />}

      {/* Colored glass outer housing */}
      <circle
        cx="50"
        cy="53"
        r="34.5"
        fill={`url(#${rimId})`}
        stroke={OUTLINE}
        strokeWidth="4.2"
      />

      {/* Inner glass cavity */}
      <circle
        cx="50"
        cy="53"
        r="29"
        fill={ghost ? '#0A0D18' : '#0F172A'}
        stroke={OUTLINE}
        strokeWidth="2.4"
      />

      {/* Player PDP: real uploaded photo OR emoji avatar */}
      <g clipPath={`url(#${clipId})`} opacity={ghost ? 0.45 : 1}>
        <circle cx="50" cy="53" r="29" fill={ghost ? '#0A0D18' : c.body} opacity={ghost ? 0.9 : 0.28} />
        {hasPhoto ? (
          <image
            href={avatarPhotoUrl}
            x="21"
            y="24"
            width="58"
            height="58"
            preserveAspectRatio="xMidYMid slice"
            style={ghost ? { filter: 'grayscale(1) contrast(1.2)' } : undefined}
            onError={() => setImgFailed(true)}
          />
        ) : (
          <text
            x="50"
            y="56"
            textAnchor="middle"
            dominantBaseline="middle"
            fontSize="36"
            style={{
              transform: facing === -1 ? 'scaleX(-1)' : undefined,
              transformOrigin: '50px 53px',
              transformBox: 'view-box',
              filter: ghost ? 'grayscale(1)' : undefined,
            }}
          >
            {avatar}
          </text>
        )}
      </g>

      {/* Ghost hairline glass cracks */}
      {ghost && (
        <g stroke="#E2E8F0" strokeWidth="1.5" strokeLinecap="round" opacity="0.72">
          <path d="M50,50 L32,36 M50,50 L72,44 M50,50 L40,73 M50,50 L68,69" />
        </g>
      )}

      {/* Glossy glass dome shading overlay */}
      <circle cx="50" cy="53" r="29" fill={`url(#${glassId})`} pointerEvents="none" />

      {/* Crisp curved specular reflection on glass upper-left */}
      <path
        d="M28,44 C31,31 44,24 58,27 C45,29 35,35 32,46 Z"
        fill="#FFFFFF"
        opacity={ghost ? 0.35 : 0.88}
        pointerEvents="none"
      />
      <ellipse
        cx="38"
        cy="34"
        rx="7.5"
        ry="3.6"
        transform="rotate(-28 38 34)"
        fill="#FFFFFF"
        opacity={ghost ? 0.25 : 0.9}
        pointerEvents="none"
      />
      {/* Lower bounce caustic rim highlight */}
      <path
        d="M36,76 C45,82 58,82 67,74"
        fill="none"
        stroke={ghost ? '#94A3B8' : c.highlight}
        strokeWidth="2.8"
        strokeLinecap="round"
        opacity={ghost ? 0.35 : 0.72}
        pointerEvents="none"
      />

      {/* Modular accessory perched on top of the orb */}
      <SkinAccessorySvg skinId={skinId} />
    </svg>
  );
});

export const AstronautAvatar = GlassOrbAvatar;
