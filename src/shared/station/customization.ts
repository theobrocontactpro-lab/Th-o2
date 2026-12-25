import type { StationColorDef, StationColorId, StationSettings, StationSkinDef, StationSkinId } from './types';

// Exact 4x4 grid = 16 distinct colors
export const STATION_COLORS: ReadonlyArray<StationColorDef> = [
  { id: 'rouge', label: 'Rouge', body: '#E5484D', shade: '#A5272C', highlight: '#FF7D81', visor: '#9EE8FF' },
  { id: 'bleu', label: 'Bleu', body: '#3B82F6', shade: '#1D4ED8', highlight: '#82B1FF', visor: '#B9F2FF' },
  { id: 'vert', label: 'Vert', body: '#22C55E', shade: '#15803D', highlight: '#74E89E', visor: '#C9F7FF' },
  { id: 'jaune', label: 'Jaune', body: '#FACC15', shade: '#B48806', highlight: '#FEE87A', visor: '#A5ECFF' },

  { id: 'orange', label: 'Orange', body: '#F97316', shade: '#B54708', highlight: '#FDA667', visor: '#A8F0FF' },
  { id: 'rose', label: 'Rose', body: '#EC4899', shade: '#A61E64', highlight: '#F890C4', visor: '#B4F2FF' },
  { id: 'violet', label: 'Violet', body: '#8B5CF6', shade: '#5B21B6', highlight: '#BAA0FA', visor: '#B6F0FF' },
  { id: 'cyan', label: 'Cyan', body: '#06B6D4', shade: '#0E7490', highlight: '#67E8F9', visor: '#E0FBFF' },

  { id: 'blanc', label: 'Blanc', body: '#F1F5F9', shade: '#B8C4D4', highlight: '#FFFFFF', visor: '#89E0FF' },
  { id: 'noir', label: 'Noir', body: '#2B3242', shade: '#141824', highlight: '#4C566E', visor: '#7BE3FF' },
  { id: 'menthe', label: 'Menthe', body: '#4DE1B7', shade: '#1E9E7A', highlight: '#9BF4DA', visor: '#D7FAFF' },
  { id: 'corail', label: 'Corail', body: '#FF6B57', shade: '#C43E2D', highlight: '#FFA193', visor: '#A7EEFF' },

  { id: 'bordeaux', label: 'Bordeaux', body: '#8E243B', shade: '#581122', highlight: '#BE4D66', visor: '#A5EAFF' },
  { id: 'indigo', label: 'Indigo', body: '#4338CA', shade: '#281F85', highlight: '#7B72EA', visor: '#A9EDFF' },
  { id: 'beige', label: 'Beige', body: '#D9BC92', shade: '#A3855D', highlight: '#F0DEC2', visor: '#9EE8FF' },
  { id: 'citron_vert', label: 'Citron vert', body: '#A3E635', shade: '#65A30D', highlight: '#CFF486', visor: '#D3FAFF' },
] as const;

// Exact 4x4 grid = 16 independent modular accessories
export const STATION_SKINS: ReadonlyArray<StationSkinDef> = [
  { id: 'none', label: 'Sans accessoire' },
  { id: 'etoile', label: 'Étoile' },
  { id: 'couronne', label: 'Couronne' },
  { id: 'antenne', label: 'Antenne' },

  { id: 'bonnet', label: 'Bonnet' },
  { id: 'casque_audio', label: 'Casque audio' },
  { id: 'pousse', label: 'Pousse' },
  { id: 'sorcier', label: 'Chapeau de sorcier' },

  { id: 'oreilles_chat', label: 'Oreilles de chat' },
  { id: 'fraise', label: 'Fraise' },
  { id: 'casquette', label: 'Casquette' },
  { id: 'halo', label: 'Halo' },

  { id: 'cornes', label: 'Cornes' },
  { id: 'fleur', label: 'Fleur' },
  { id: 'cowboy', label: 'Chapeau de cowboy' },
  { id: 'oreilles_lapin', label: 'Oreilles de lapin' },
] as const;

export const COLOR_MAP: Record<StationColorId, StationColorDef> = Object.fromEntries(
  STATION_COLORS.map((c) => [c.id, c])
) as Record<StationColorId, StationColorDef>;

export const SKIN_MAP: Record<StationSkinId, StationSkinDef> = Object.fromEntries(
  STATION_SKINS.map((s) => [s.id, s])
) as Record<StationSkinId, StationSkinDef>;

export function getColorDef(id: StationColorId): StationColorDef {
  return COLOR_MAP[id] || STATION_COLORS[0];
}

export function getSkinDef(id: StationSkinId): StationSkinDef {
  return SKIN_MAP[id] || STATION_SKINS[0];
}

export const KILL_DISTANCE_PX: Record<'short' | 'medium' | 'long', number> = {
  short: 92,
  medium: 122,
  long: 158,
};

export const DEFAULT_STATION_SETTINGS: StationSettings = {
  saboteurCount: 1,
  missionsPerPlayer: 5,
  killCooldownSec: 22,
  killDistance: 'medium',
  discussionSec: 30,
  voteSec: 30,
  sabotageCooldownSec: 25,
  reactorTimerSec: 55,
  emergencyButtonsPerPlayer: 1,
  playerSpeed: 245,
  confirmEjects: true,
};

export function generateRandomStationSettings(playerCount: number): Partial<StationSettings> {
  const maxSab = Math.max(1, Math.min(3, Math.floor((Math.max(4, playerCount) - 1) / 2)));
  const dists: Array<'short' | 'medium' | 'long'> = ['short', 'medium', 'long'];
  const pickInt = (min: number, max: number) => Math.floor(min + Math.random() * (max - min + 1));
  return {
    saboteurCount: pickInt(1, maxSab),
    missionsPerPlayer: pickInt(3, 8),
    killCooldownSec: pickInt(10, 45),
    killDistance: dists[Math.floor(Math.random() * dists.length)],
    discussionSec: pickInt(15, 60),
    voteSec: pickInt(15, 45),
    sabotageCooldownSec: pickInt(12, 45),
    reactorTimerSec: pickInt(30, 80),
    emergencyButtonsPerPlayer: pickInt(0, 4),
    playerSpeed: pickInt(185, 340),
    confirmEjects: Math.random() > 0.3,
  };
}
