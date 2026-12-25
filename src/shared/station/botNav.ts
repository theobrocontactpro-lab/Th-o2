import { MAP_ROOMS } from './mapData.ts';
import type { StationRoomId } from './types';

export interface NavNode {
  id: string;
  x: number;
  y: number;
  roomId?: StationRoomId | 'hub';
  neighbors: string[];
}

/**
 * Verified waypoint graph aligned to the exact walkable rooms, doors and shafts
 * of Plan_du_vaisseau_spatial_colore__6676c40e.png (2508 x 1412).
 * Every edge stays strictly inside WALKABLE_FLOORS so bots never snag on walls.
 */
export const NAV_NODES: ReadonlyArray<NavNode> = [
  // Central hub loop around the blue round console table (1256, 662)
  { id: 'hub_n', x: 1256, y: 530, roomId: 'hub', neighbors: ['serre_s', 'hub_nw', 'hub_ne'] },
  { id: 'hub_nw', x: 1090, y: 545, roomId: 'hub', neighbors: ['hub_n', 'hub_w'] },
  { id: 'hub_ne', x: 1422, y: 545, roomId: 'hub', neighbors: ['hub_n', 'hub_e'] },
  { id: 'hub_s', x: 1256, y: 800, roomId: 'hub', neighbors: ['south_mid', 'hub_w', 'hub_e'] },
  { id: 'hub_w', x: 1090, y: 668, roomId: 'hub', neighbors: ['hub_nw', 'hub_s', 'shaft_l_mid'] },
  { id: 'hub_e', x: 1422, y: 668, roomId: 'hub', neighbors: ['hub_ne', 'hub_s', 'shaft_r_mid'] },

  // Left vertical shaft (exact x: 656..760 -> center 708)
  { id: 'shaft_l_n', x: 708, y: 314, neighbors: ['react_c', 'react_e', 'shaft_l_mid'] },
  { id: 'shaft_l_mid', x: 708, y: 668, neighbors: ['shaft_l_n', 'shaft_l_s', 'inf_e', 'hub_w'] },
  { id: 'shaft_l_s', x: 708, y: 942, neighbors: ['shaft_l_mid', 'cafe_n'] },

  // Right vertical shaft (exact x: 1812..1914 -> center 1863)
  { id: 'shaft_r_n', x: 1863, y: 356, neighbors: ['nav_w', 'nav_e', 'shaft_r_mid'] },
  { id: 'shaft_r_mid', x: 1863, y: 668, neighbors: ['shaft_r_n', 'shaft_r_s', 'hub_e', 'stock_w'] },
  { id: 'shaft_r_s', x: 1863, y: 950, neighbors: ['shaft_r_mid', 'maint_c'] },

  // Top horizontal corridors
  { id: 'react_c', x: 680, y: 314, roomId: 'reacteur', neighbors: ['shaft_l_n', 'react_e'] },
  { id: 'react_e', x: 920, y: 314, neighbors: ['react_c', 'shaft_l_n', 'serre_w'] },
  { id: 'serre_w', x: 1080, y: 352, roomId: 'serre', neighbors: ['react_e', 'serre_s'] },
  { id: 'serre_s', x: 1256, y: 356, roomId: 'serre', neighbors: ['serre_w', 'serre_e', 'hub_n'] },
  { id: 'serre_e', x: 1430, y: 352, roomId: 'serre', neighbors: ['serre_s', 'nav_w'] },
  { id: 'nav_w', x: 1620, y: 352, neighbors: ['serre_e', 'shaft_r_n'] },
  { id: 'nav_e', x: 2010, y: 356, roomId: 'communication', neighbors: ['shaft_r_n'] },

  // Infirmerie & Stockage
  { id: 'inf_e', x: 520, y: 668, roomId: 'infirmerie', neighbors: ['shaft_l_mid', 'inf_s'] },
  { id: 'inf_s', x: 520, y: 778, roomId: 'infirmerie', neighbors: ['inf_e', 'inf_c'] },
  { id: 'inf_c', x: 350, y: 778, roomId: 'infirmerie', neighbors: ['inf_s'] },
  { id: 'stock_w', x: 2030, y: 668, roomId: 'stockage', neighbors: ['shaft_r_mid', 'stock_c'] },
  { id: 'stock_c', x: 2180, y: 690, roomId: 'stockage', neighbors: ['stock_w'] },

  // South corridor & Cafétéria & Maintenance
  { id: 'south_mid', x: 1256, y: 1082, neighbors: ['hub_s', 'cafe_e', 'maint_w'] },
  { id: 'cafe_n', x: 708, y: 950, roomId: 'cafeteria', neighbors: ['shaft_l_s', 'cafe_mid'] },
  { id: 'cafe_mid', x: 745, y: 1030, roomId: 'cafeteria', neighbors: ['cafe_n', 'cafe_e'] },
  { id: 'cafe_e', x: 920, y: 1086, roomId: 'cafeteria', neighbors: ['cafe_mid', 'south_mid'] },
  { id: 'maint_w', x: 1640, y: 1082, roomId: 'maintenance', neighbors: ['south_mid', 'maint_c'] },
  { id: 'maint_c', x: 1863, y: 1030, roomId: 'maintenance', neighbors: ['maint_w', 'shaft_r_s', 'maint_e'] },
  { id: 'maint_e', x: 2060, y: 1040, roomId: 'maintenance', neighbors: ['maint_c'] },
];

const NODE_MAP = new Map<string, NavNode>(NAV_NODES.map((n) => [n.id, n]));

export function findNearestNavNode(x: number, y: number): NavNode {
  let best = NAV_NODES[0];
  let bestD = Infinity;
  for (let i = 0; i < NAV_NODES.length; i++) {
    const n = NAV_NODES[i];
    const d = (n.x - x) ** 2 + (n.y - y) ** 2;
    if (d < bestD) {
      bestD = d;
      best = n;
    }
  }
  return best;
}

const PATH_CACHE = new Map<string, ReadonlyArray<{ x: number; y: number }>>();

/** BFS shortest path returning list of waypoints [{x,y}, ...] to target */
export function computeNavPath(
  fromX: number,
  fromY: number,
  toX: number,
  toY: number
): Array<{ x: number; y: number }> {
  const start = findNearestNavNode(fromX, fromY);
  const goal = findNearestNavNode(toX, toY);
  if (start.id === goal.id) {
    return [{ x: toX, y: toY }];
  }

  const cacheKey = `${start.id}>${goal.id}`;
  let cached = PATH_CACHE.get(cacheKey);
  if (!cached) {
    const queue: string[] = [start.id];
    const prev = new Map<string, string | null>([[start.id, null]]);
    let head = 0;

    while (head < queue.length) {
      const curId = queue[head++];
      if (curId === goal.id) break;
      const node = NODE_MAP.get(curId);
      if (!node) continue;
      for (let i = 0; i < node.neighbors.length; i++) {
        const nextId = node.neighbors[i];
        if (!prev.has(nextId)) {
          prev.set(nextId, curId);
          queue.push(nextId);
        }
      }
    }

    const nodePath: Array<{ x: number; y: number }> = [];
    let step: string | null = goal.id;
    while (step && prev.has(step)) {
      const n = NODE_MAP.get(step);
      if (n) nodePath.push({ x: n.x, y: n.y });
      step = prev.get(step) ?? null;
    }
    nodePath.reverse();
    cached = nodePath;
    PATH_CACHE.set(cacheKey, cached);
  }

  const out: Array<{ x: number; y: number }> = new Array(cached.length + 1);
  for (let i = 0; i < cached.length; i++) {
    out[i] = cached[i];
  }
  out[cached.length] = { x: toX, y: toY };
  return out;
}

/** Human-friendly French room label for live HUD callout badge */
export function getRoomLabelAt(x: number, y: number): string {
  // Check central hub octagon first
  if (x >= 1005 && x <= 1511 && y >= 492 && y <= 836) {
    return 'Poste central';
  }
  // Check main rooms
  for (let i = 0; i < MAP_ROOMS.length; i++) {
    const r = MAP_ROOMS[i];
    if (r.id === 'communication') continue; // shares bounds with Navigation
    const b = r.bounds;
    if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) {
      if (r.id === 'navigation' && x > 1940) return 'Communication';
      return r.name;
    }
  }
  // South airlock
  if (x >= 1150 && x <= 1360 && y > 1130) return 'Sas sud';
  return 'Couloir';
}
