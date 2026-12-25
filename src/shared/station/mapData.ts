import type { MapDoorDef, MapPropDef, MapRoomDef, RectZone, SabotageConsoleDef, StationRoomId } from './types';

// Exact 1.5x scale of attached map artwork (1672 x 941 -> 2508 x 1412, exact 16:9 ratio)
export const MAP_IMAGE_URL = '/assets/aistudio/Plan_du_vaisseau_spatial_colore__6676c40e.png';
export const MAP_WIDTH = 2508;
export const MAP_HEIGHT = 1412;
export const PLAYER_RADIUS = 17;

// Emergency button sits on the central blue circular control console
export const EMERGENCY_BUTTON_POS = { x: 1256, y: 662, radius: 165 };
export const SPAWN_CENTER = { x: 1256, y: 662 };

// Walkable floor zones aligned strictly to the pixel measurements of the attached floor plan
export const WALKABLE_FLOORS: ReadonlyArray<RectZone> = [
  // 7 main colored rooms + central octagonal hub
  { x: 350, y: 150, w: 465, h: 258 }, // Réacteur (top-left)
  { x: 1020, y: 132, w: 472, h: 268 }, // Serre (top-center)
  { x: 1678, y: 152, w: 422, h: 256 }, // Navigation / Communication (top-right)
  { x: 208, y: 534, w: 382, h: 266 }, // Infirmerie (middle-left)
  { x: 1005, y: 492, w: 506, h: 344 }, // Centre / Poste de contrôle
  { x: 1986, y: 536, w: 378, h: 274 }, // Stockage (middle-right)
  { x: 352, y: 906, w: 626, h: 298 }, // Cafétéria (bottom-left)
  { x: 1576, y: 912, w: 576, h: 254 }, // Maintenance (bottom-right)

  // Upper horizontal corridors (Réacteur <-> Serre <-> Navigation)
  { x: 810, y: 262, w: 215, h: 104 },
  { x: 1490, y: 262, w: 192, h: 104 },

  // Top center vertical corridor (Serre <-> Centre hub)
  { x: 1185, y: 396, w: 140, h: 104 },

  // Left vertical shaft (exact measured x: 656..760)
  { x: 656, y: 404, w: 104, h: 506 },
  // Left shaft doorways (Infirmerie <-> Shaft <-> Centre hub)
  { x: 586, y: 618, w: 76, h: 100 },
  { x: 754, y: 616, w: 258, h: 102 },

  // Right vertical shaft (exact measured x: 1812..1914)
  { x: 1812, y: 404, w: 102, h: 512 },
  // Right shaft doorways (Centre hub <-> Shaft <-> Stockage)
  { x: 1506, y: 618, w: 312, h: 102 },
  { x: 1908, y: 618, w: 84, h: 102 },

  // Bottom center vertical corridor + south airlock bay
  { x: 1186, y: 830, w: 144, h: 386 },
  { x: 1164, y: 1140, w: 188, h: 80 },

  // Bottom horizontal corridors (Cafétéria <-> Bottom center <-> Maintenance)
  { x: 968, y: 1036, w: 222, h: 100 },
  { x: 1326, y: 1028, w: 256, h: 108 },
];

// Angled dark wall cutouts (e.g. chamfered corners of the central hub)
const WALL_CUTOUTS: ReadonlyArray<RectZone> = [
  // Central hub top-left & top-right chamfers
  { x: 990, y: 482, w: 68, h: 62 },
  { x: 1456, y: 482, w: 68, h: 62 },
  // Central hub bottom-left & bottom-right chamfers
  { x: 990, y: 786, w: 68, h: 62 },
  { x: 1456, y: 786, w: 68, h: 62 },
];

export const MAP_ROOMS: ReadonlyArray<MapRoomDef> = [
  {
    id: 'reacteur',
    name: 'Réacteur',
    floorColor: '#A96B68',
    floorTileAccent: '#945B59',
    stripColor: '#F97316',
    bounds: { x: 350, y: 150, w: 465, h: 258 },
    labelPos: { x: 660, y: 186 },
  },
  {
    id: 'serre',
    name: 'Serre',
    floorColor: '#8ED09E',
    floorTileAccent: '#7BBF8C',
    stripColor: '#22C55E',
    bounds: { x: 1020, y: 132, w: 472, h: 268 },
    labelPos: { x: 1256, y: 162 },
  },
  {
    id: 'navigation',
    name: 'Navigation',
    floorColor: '#837FC4',
    floorTileAccent: '#716EB0',
    stripColor: '#60A5FA',
    bounds: { x: 1678, y: 152, w: 422, h: 256 },
    labelPos: { x: 1890, y: 182 },
  },
  {
    id: 'infirmerie',
    name: 'Infirmerie',
    floorColor: '#B8D4EE',
    floorTileAccent: '#A3C4E3',
    stripColor: '#38BDF8',
    bounds: { x: 208, y: 534, w: 382, h: 266 },
    labelPos: { x: 398, y: 562 },
  },
  {
    id: 'cafeteria',
    name: 'Cafétéria',
    floorColor: '#E8CFB6',
    floorTileAccent: '#DBC0A5',
    stripColor: '#F59E0B',
    bounds: { x: 352, y: 906, w: 626, h: 298 },
    labelPos: { x: 660, y: 938 },
  },
  {
    id: 'stockage',
    name: 'Stockage',
    floorColor: '#E8BA62',
    floorTileAccent: '#D9A950',
    stripColor: '#FACC15',
    bounds: { x: 1986, y: 536, w: 378, h: 274 },
    labelPos: { x: 2175, y: 564 },
  },
  {
    id: 'communication',
    name: 'Communication',
    floorColor: '#837FC4',
    floorTileAccent: '#716EB0',
    stripColor: '#8B5CF6',
    bounds: { x: 1678, y: 152, w: 422, h: 256 },
    labelPos: { x: 1890, y: 382 },
  },
  {
    id: 'maintenance',
    name: 'Maintenance',
    floorColor: '#C85D68',
    floorTileAccent: '#B54E59',
    stripColor: '#EF4444',
    bounds: { x: 1576, y: 912, w: 576, h: 254 },
    labelPos: { x: 1864, y: 942 },
  },
];

export const ROOM_NAME_MAP: Record<StationRoomId, string> = Object.fromEntries(
  MAP_ROOMS.map((r) => [r.id, r.name])
) as Record<StationRoomId, string>;

// Sabotageable doors placed exactly inside the corridor doorways on the map artwork
export const MAP_DOORS: ReadonlyArray<MapDoorDef> = [
  { id: 'door_hub_west', roomId: 'cafeteria', x: 966, y: 616, w: 26, h: 102, orientation: 'vertical' },
  { id: 'door_hub_east', roomId: 'stockage', x: 1518, y: 618, w: 26, h: 102, orientation: 'vertical' },
  { id: 'door_hub_north', roomId: 'serre', x: 1185, y: 452, w: 140, h: 26, orientation: 'horizontal' },
  { id: 'door_cafe_right', roomId: 'cafeteria', x: 980, y: 1036, w: 26, h: 100, orientation: 'vertical' },
  { id: 'door_maint_left', roomId: 'maintenance', x: 1546, y: 1028, w: 26, h: 108, orientation: 'vertical' },
  { id: 'door_reacteur', roomId: 'reacteur', x: 842, y: 262, w: 26, h: 104, orientation: 'vertical' },
  { id: 'door_nav', roomId: 'navigation', x: 1642, y: 262, w: 26, h: 104, orientation: 'vertical' },
];

// Circular / elliptical furniture colliders so players slide around round tables cleanly
interface EllipseCollider {
  id: string;
  cx: number;
  cy: number;
  rx: number;
  ry: number;
}

const ELLIPSE_COLLIDERS: ReadonlyArray<EllipseCollider> = [
  // Central blue circular control console
  { id: 'hub_center', cx: 1256, cy: 662, rx: 104, ry: 88 },
  // Cafétéria 3 round blue tables (aligned to measured pixel bounds)
  { id: 'cafe_t1', cx: 606, cy: 1040, rx: 76, ry: 52 },
  { id: 'cafe_t2', cx: 876, cy: 1005, rx: 74, ry: 52 },
  { id: 'cafe_t3', cx: 750, cy: 1150, rx: 76, ry: 48 },
];

// Solid rectangular furniture collision boxes aligned to painted furniture in the map image
export const MAP_PROPS: ReadonlyArray<MapPropDef> = [
  // Réacteur core on the left
  { id: 'react_core', roomId: 'reacteur', kind: 'reactor_core', x: 378, y: 175, w: 205, h: 205, solid: true, color: '#F97316' },

  // Serre central tree trunk + outer planters
  { id: 'serre_tree', roomId: 'serre', kind: 'plant_bed', x: 1226, y: 248, w: 62, h: 52, solid: true, color: '#22C55E' },
  { id: 'serre_p1', roomId: 'serre', kind: 'plant_bed', x: 1040, y: 196, w: 98, h: 44, solid: true, color: '#22C55E' },
  { id: 'serre_p2', roomId: 'serre', kind: 'plant_bed', x: 1040, y: 280, w: 98, h: 44, solid: true, color: '#22C55E' },
  { id: 'serre_p3', roomId: 'serre', kind: 'plant_bed', x: 1372, y: 196, w: 98, h: 44, solid: true, color: '#22C55E' },
  { id: 'serre_p4', roomId: 'serre', kind: 'plant_bed', x: 1372, y: 280, w: 98, h: 44, solid: true, color: '#22C55E' },

  // Navigation / Communication main console desk
  { id: 'nav_main', roomId: 'navigation', kind: 'nav_console', x: 1812, y: 252, w: 180, h: 74, solid: true, color: '#60A5FA' },

  // Infirmerie hospital beds
  { id: 'med_bed1', roomId: 'infirmerie', kind: 'med_bed', x: 248, y: 650, w: 88, h: 108, solid: true, color: '#3B82F6' },
  { id: 'med_bed2', roomId: 'infirmerie', kind: 'med_bed', x: 376, y: 650, w: 88, h: 108, solid: true, color: '#3B82F6' },

  // Stockage cargo crate cluster
  { id: 'stor_c1', roomId: 'stockage', kind: 'crate', x: 2058, y: 688, w: 68, h: 68, solid: true, color: '#64748B' },
  { id: 'stor_c2', roomId: 'stockage', kind: 'crate', x: 2104, y: 586, w: 132, h: 52, solid: true, color: '#D97706' },

  // Maintenance machinery
  { id: 'maint_m1', roomId: 'maintenance', kind: 'machine', x: 1916, y: 940, w: 112, h: 80, solid: true, color: '#475569' },
];

// Repair consoles aligned directly with recognizable objects on the artwork
export const SABOTAGE_CONSOLES: ReadonlyArray<SabotageConsoleDef> = [
  { type: 'lights', roomId: 'maintenance', x: 1848, y: 1018, label: 'Panneau électrique' },
  { type: 'reactor', roomId: 'reacteur', x: 618, y: 274, label: 'Stabilisateurs du noyau' },
  { type: 'comms', roomId: 'communication', x: 2012, y: 272, label: 'Relayeur radio' },
];

export function getSpawnPoint(index: number, total: number): { x: number; y: number } {
  const angle = (index / Math.max(1, total)) * Math.PI * 2 - Math.PI / 2;
  const rx = 178;
  const ry = 132;
  return resolveStationCollisions(
    SPAWN_CENTER.x + Math.cos(angle) * rx,
    SPAWN_CENTER.y + Math.sin(angle) * ry
  );
}

// Compute solid boundary wall grid from walkable floor union (fine 16px cells for crisp sliding)
const CELL = 16;
const GRID_W = Math.ceil(MAP_WIDTH / CELL);
const GRID_H = Math.ceil(MAP_HEIGHT / CELL);

const walkableGrid = new Uint8Array(GRID_W * GRID_H);
for (const r of WALKABLE_FLOORS) {
  const x0 = Math.max(0, Math.floor(r.x / CELL));
  const y0 = Math.max(0, Math.floor(r.y / CELL));
  const x1 = Math.min(GRID_W, Math.ceil((r.x + r.w) / CELL));
  const y1 = Math.min(GRID_H, Math.ceil((r.y + r.h) / CELL));
  for (let gy = y0; gy < y1; gy++) {
    for (let gx = x0; gx < x1; gx++) {
      walkableGrid[gy * GRID_W + gx] = 1;
    }
  }
}

// Carve out angled chamfer wall corners in the central hub
for (const cut of WALL_CUTOUTS) {
  const x0 = Math.max(0, Math.floor(cut.x / CELL));
  const y0 = Math.max(0, Math.floor(cut.y / CELL));
  const x1 = Math.min(GRID_W, Math.ceil((cut.x + cut.w) / CELL));
  const y1 = Math.min(GRID_H, Math.ceil((cut.y + cut.h) / CELL));
  for (let gy = y0; gy < y1; gy++) {
    for (let gx = x0; gx < x1; gx++) {
      walkableGrid[gy * GRID_W + gx] = 0;
    }
  }
}

export function isCellWalkable(gx: number, gy: number): boolean {
  if (gx < 0 || gy < 0 || gx >= GRID_W || gy >= GRID_H) return false;
  return walkableGrid[gy * GRID_W + gx] === 1;
}

export function isPointInsideWalkable(x: number, y: number): boolean {
  return isCellWalkable(Math.floor(x / CELL), Math.floor(y / CELL));
}

const SOLID_PROPS: ReadonlyArray<MapPropDef> = MAP_PROPS.filter((p) => p.solid);

// Scratch scalar output for zero-allocation collision resolution
let _cx = 0;
let _cy = 0;

function pushCircleOutOfRect(
  rx: number,
  ry: number,
  rw: number,
  rh: number,
  radius: number,
  rSq: number
): void {
  const maxX = rx + rw;
  const maxY = ry + rh;
  const closestX = _cx < rx ? rx : _cx > maxX ? maxX : _cx;
  const closestY = _cy < ry ? ry : _cy > maxY ? maxY : _cy;
  const dx = _cx - closestX;
  const dy = _cy - closestY;
  const distSqVal = dx * dx + dy * dy;
  if (distSqVal >= rSq) return;

  if (distSqVal > 0.0001) {
    const dist = Math.sqrt(distSqVal);
    const push = (radius - dist) / dist;
    _cx += dx * push;
    _cy += dy * push;
    return;
  }

  const left = _cx - rx;
  const right = maxX - _cx;
  const top = _cy - ry;
  const bottom = maxY - _cy;
  const minEdge = left < right ? (left < top ? (left < bottom ? left : bottom) : (top < bottom ? top : bottom)) : (right < top ? (right < bottom ? right : bottom) : (top < bottom ? top : bottom));
  if (minEdge === left) _cx = rx - radius;
  else if (minEdge === right) _cx = maxX + radius;
  else if (minEdge === top) _cy = ry - radius;
  else _cy = maxY + radius;
}

function pushCircleOutOfEllipse(radius: number, e: EllipseCollider): void {
  const rx = e.rx + radius;
  const ry = e.ry + radius;
  const dx = _cx - e.cx;
  const dy = _cy - e.cy;
  const nx = dx / rx;
  const ny = dy / ry;
  const d2 = nx * nx + ny * ny;
  if (d2 >= 1) return;
  if (d2 < 0.0001) {
    _cy = e.cy - ry;
    return;
  }
  const scale = 1 / Math.sqrt(d2);
  _cx = e.cx + dx * scale;
  _cy = e.cy + dy * scale;
}

export function resolveStationCollisions(
  x: number,
  y: number,
  radius: number = PLAYER_RADIUS,
  closedDoorIds: ReadonlyArray<string> | ReadonlySet<string> = []
): { x: number; y: number } {
  _cx = x < radius ? radius : x > MAP_WIDTH - radius ? MAP_WIDTH - radius : x;
  _cy = y < radius ? radius : y > MAP_HEIGHT - radius ? MAP_HEIGHT - radius : y;
  const rSq = radius * radius;
  const isArr = Array.isArray(closedDoorIds);
  const hasDoors = isArr
    ? closedDoorIds.length > 0
    : (closedDoorIds as ReadonlySet<string>).size > 0;

  for (let pass = 0; pass < 3; pass++) {
    const gx0 = Math.floor((_cx - radius - 2) / CELL);
    const gx1 = Math.floor((_cx + radius + 2) / CELL);
    const gy0 = Math.floor((_cy - radius - 2) / CELL);
    const gy1 = Math.floor((_cy + radius + 2) / CELL);

    for (let gy = gy0; gy <= gy1; gy++) {
      const rowOffset = gy * GRID_W;
      const cellY = gy * CELL;
      const validY = gy >= 0 && gy < GRID_H;
      for (let gx = gx0; gx <= gx1; gx++) {
        const walkable = validY && gx >= 0 && gx < GRID_W && walkableGrid[rowOffset + gx] === 1;
        if (!walkable) {
          pushCircleOutOfRect(gx * CELL, cellY, CELL, CELL, radius, rSq);
        }
      }
    }

    for (let i = 0; i < ELLIPSE_COLLIDERS.length; i++) {
      pushCircleOutOfEllipse(radius, ELLIPSE_COLLIDERS[i]);
    }

    for (let i = 0; i < SOLID_PROPS.length; i++) {
      const prop = SOLID_PROPS[i];
      pushCircleOutOfRect(prop.x, prop.y, prop.w, prop.h, radius, rSq);
    }

    if (hasDoors) {
      for (let i = 0; i < MAP_DOORS.length; i++) {
        const door = MAP_DOORS[i];
        const closed = isArr
          ? closedDoorIds.includes(door.id)
          : (closedDoorIds as ReadonlySet<string>).has(door.id);
        if (!closed) continue;
        pushCircleOutOfRect(door.x, door.y, door.w, door.h, radius, rSq);
      }
    }
  }

  return { x: _cx, y: _cy };
}

export function findRoomAt(x: number, y: number): StationRoomId | null {
  for (const r of MAP_ROOMS) {
    if (
      x >= r.bounds.x &&
      x <= r.bounds.x + r.bounds.w &&
      y >= r.bounds.y &&
      y <= r.bounds.y + r.bounds.h
    ) {
      return r.id;
    }
  }
  return null;
}

export function distSq(ax: number, ay: number, bx: number, by: number): number {
  const dx = ax - bx;
  const dy = ay - by;
  return dx * dx + dy * dy;
}
