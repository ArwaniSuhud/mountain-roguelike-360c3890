// The mountain pass: nine connected regions on one seeded map.
//
// The map is a grid of regions, three across and three down. Each region is
// a pocket of walkable ground ringed by rock, joined to its neighbours by
// narrow passes cut through the shared borders. The quest target, the clue
// cairn, the gear and the foes are all placed by the seed.

import { Rng } from './rng.js';

export const TILE = {
  ROCK: '#',
  FLOOR: '.',
  SCREE: ',',
  ICE: '~',
  CHASM: '=',
  BRUSH: '"',
  TRAIL: ':',
};

export const REGION_NAMES = [
  'Pine Gate',
  'Goat Meadow',
  'Scree Field',
  'Icefall',
  'Chasm Bridge',
  'Sunken Chapel',
  'Dark Hollow',
  'Beast Den',
  'The Summit',
];

export const REGION_BLURB = [
  'The trailhead. Pines crowd the path and the air smells of resin.',
  'Goats pick at thin grass. Wolf tracks cross the trail here.',
  'Loose stone underfoot. Everything here slides if you hurry.',
  'A frozen waterfall. The ice sings when the wind finds it.',
  'One rope bridge over a drop you cannot see the bottom of.',
  'A chapel sunk to its windows in the mountainside.',
  'No birdsong. The dark here is thicker than night.',
  'Bones, picked clean, stacked like firewood. Something lives here.',
  'The top of the world. The wind has nothing left to hide behind.',
];

export const QUEST_KINDS = ['relic', 'curse', 'beast'];

export const QUEST_TEXT = {
  relic: {
    title: 'Recover the Relic',
    goal: 'Find the Sunstone Relic and carry it back to Pine Gate.',
    targetName: 'Sunstone Relic',
  },
  curse: {
    title: 'Break the Curse',
    goal: 'Find the Cursed Shrine in the dark and break it with lantern-light.',
    targetName: 'Cursed Shrine',
  },
  beast: {
    title: 'Drive Out the Beast',
    goal: 'Slay the Beast of the Summit, then walk home alive.',
    targetName: 'Beast of the Summit',
  },
};

export const GEAR = {
  crampons: { name: 'Crampons', glyph: '%', blurb: 'Iron teeth for ice. The Icefall stops biting.' },
  rope: { name: 'Climbing Rope', glyph: '%', blurb: 'Rig the Chasm Bridge and cross the gap.' },
  lantern: { name: 'Storm Lantern', glyph: '%', blurb: 'Its light pushes the Dark Hollow back.' },
  cloak: { name: 'Warm Cloak', glyph: '%', blurb: 'Mountain cold loses its teeth.' },
};

const MAP_W = 66;
const MAP_H = 30;
const REGION_W = 22;
const REGION_H = 10;

function emptyGrid(w, h, fill) {
  const grid = [];
  for (let y = 0; y < h; y++) grid.push(new Array(w).fill(fill));
  return grid;
}

function inBounds(x, y) {
  return x >= 0 && y >= 0 && x < MAP_W && y < MAP_H;
}

function regionOf(x, y) {
  const col = Math.min(2, Math.floor(x / REGION_W));
  const row = Math.min(2, Math.floor(y / REGION_H));
  return row * 3 + col + 1;
}

function regionRect(id) {
  const col = (id - 1) % 3;
  const row = Math.floor((id - 1) / 3);
  return {
    x0: col * REGION_W,
    y0: row * REGION_H,
    x1: col * REGION_W + REGION_W - 1,
    y1: row * REGION_H + REGION_H - 1,
  };
}

function carveRoom(grid, rng, rect, margin) {
  const x0 = rect.x0 + margin + rng.int(2);
  const y0 = rect.y0 + margin + rng.int(2);
  const x1 = rect.x1 - margin - rng.int(2);
  const y1 = rect.y1 - margin - rng.int(2);
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) grid[y][x] = TILE.FLOOR;
  }
  return {
    cx: Math.floor((x0 + x1) / 2),
    cy: Math.floor((y0 + y1) / 2),
    x0,
    y0,
    x1,
    y1,
  };
}

function carveCorridor(grid, x0, y0, x1, y1) {
  let x = x0;
  let y = y0;
  while (x !== x1) {
    grid[y][x] = TILE.FLOOR;
    x += x1 > x ? 1 : -1;
  }
  while (y !== y1) {
    grid[y][x] = TILE.FLOOR;
    y += y1 > y ? 1 : -1;
  }
  grid[y][x] = TILE.FLOOR;
}

function randomFloorTile(rng, grid, rect, avoid) {
  for (let tries = 0; tries < 200; tries++) {
    const x = rect.x0 + 1 + rng.int(rect.x1 - rect.x0 - 1);
    const y = rect.y0 + 1 + rng.int(rect.y1 - rect.y0 - 1);
    if (grid[y][x] !== TILE.FLOOR) continue;
    if (avoid && avoid.some((p) => p.x === x && p.y === y)) continue;
    return { x, y };
  }
  return { x: rect.x0 + 2, y: rect.y0 + 2 };
}

export function buildWorld(seedText) {
  const rng = new Rng(seedText);
  const grid = emptyGrid(MAP_W, MAP_H, TILE.ROCK);

  // Rooms: one pocket per region, carved out of the rock.
  const rooms = [];
  for (let id = 1; id <= 9; id++) {
    rooms.push(carveRoom(grid, rng, regionRect(id), 1));
  }

  // Passes: join each region to its right and lower neighbour.
  for (let id = 1; id <= 9; id++) {
    const col = (id - 1) % 3;
    const row = Math.floor((id - 1) / 3);
    if (col < 2) carveCorridor(grid, rooms[id - 1].cx, rooms[id - 1].cy, rooms[id].cx, rooms[id].cy);
    if (row < 2) carveCorridor(grid, rooms[id - 1].cx, rooms[id - 1].cy, rooms[id + 2].cx, rooms[id + 2].cy);
  }

  // Terrain flavour: scree in region 3, ice in region 4, brush in 2 and 7.
  for (let y = 1; y < MAP_H - 1; y++) {
    for (let x = 1; x < MAP_W - 1; x++) {
      if (grid[y][x] !== TILE.FLOOR) continue;
      const region = regionOf(x, y);
      if (region === 3 && rng.chance(0.22)) grid[y][x] = TILE.SCREE;
      if (region === 4 && rng.chance(0.3)) grid[y][x] = TILE.ICE;
      if ((region === 2 || region === 7) && rng.chance(0.12)) grid[y][x] = TILE.BRUSH;
      if (region === 8 && rng.chance(0.08)) grid[y][x] = TILE.SCREE;
    }
  }

  // The chasm: a band of gap tiles across region 5, crossed only by rope.
  const chasmY = rooms[4].cy;
  for (let x = rooms[4].x0; x <= rooms[4].x1; x++) {
    if (grid[chasmY][x] === TILE.FLOOR || grid[chasmY][x] === TILE.SCREE) grid[chasmY][x] = TILE.CHASM;
  }
  const bridgeX = rooms[4].cx;
  grid[chasmY][bridgeX] = TILE.CHASM;

  // The quest: one per seed, never two.
  const questKind = rng.pick(QUEST_KINDS);
  const quest = { kind: questKind, ...QUEST_TEXT[questKind], done: false };
  const targetRegion = questKind === 'relic' ? rng.range(6, 8) : questKind === 'curse' ? 7 : 9;
  quest.targetRegion = targetRegion;

  const spawn = { x: rooms[0].cx, y: rooms[0].cy };
  const placed = [spawn];

  // The true clue: a cairn in region 2 that names the exact region.
  const cairnPos = randomFloorTile(rng, grid, rooms[1], placed);
  placed.push(cairnPos);
  const clue = {
    text: `CAIRN (true): "The ${quest.targetName} waits in ${REGION_NAMES[targetRegion - 1]} — region ${targetRegion}."`,
    region: 2,
  };

  // Two rumours: honest-sounding, wrong, and labelled as rumours.
  const rumourRegions = rng.shuffled([1, 2, 3, 4, 5, 6, 7, 8, 9].filter((r) => r !== targetRegion)).slice(0, 2);
  const rumours = rumourRegions.map((r, i) => ({
    text: `RUMOUR ${i + 1}: "Old Marta swears the ${quest.targetName} is in ${REGION_NAMES[r - 1]}."`,
    region: r,
  }));

  // Gear, each in the region where it is found.
  const gearSpots = [
    { key: 'crampons', region: 3 },
    { key: 'rope', region: 4 },
    { key: 'lantern', region: 5 },
    { key: 'cloak', region: 6 },
  ];
  const items = [];
  for (const spot of gearSpots) {
    const pos = randomFloorTile(rng, grid, rooms[spot.region - 1], placed);
    placed.push(pos);
    items.push({ kind: 'gear', gear: spot.key, name: GEAR[spot.key].name, glyph: '%', x: pos.x, y: pos.y });
  }

  // The quest target itself.
  const targetPos = randomFloorTile(rng, grid, rooms[targetRegion - 1], placed);
  placed.push(targetPos);
  const target = {
    kind: questKind === 'beast' ? 'beast' : questKind === 'curse' ? 'shrine' : 'relic',
    name: quest.targetName,
    glyph: questKind === 'beast' ? 'B' : questKind === 'curse' ? 'S' : '*',
    x: targetPos.x,
    y: targetPos.y,
    region: targetRegion,
  };

  // Potions, stones and rations scattered through the pass.
  const scatterRegions = [2, 3, 4, 5, 6, 7, 8];
  for (let i = 0; i < 8; i++) {
    const region = rng.pick(scatterRegions);
    const pos = randomFloorTile(rng, grid, rooms[region - 1], placed);
    placed.push(pos);
    items.push({ kind: 'potion', name: 'Mountain Tonic', glyph: '!', x: pos.x, y: pos.y });
  }
  for (let i = 0; i < 8; i++) {
    const region = rng.pick(scatterRegions);
    const pos = randomFloorTile(rng, grid, rooms[region - 1], placed);
    placed.push(pos);
    items.push({ kind: 'stone', name: 'Throwing Stone', glyph: 'o', x: pos.x, y: pos.y });
  }
  for (let i = 0; i < 4; i++) {
    const region = rng.pick(scatterRegions);
    const pos = randomFloorTile(rng, grid, rooms[region - 1], placed);
    placed.push(pos);
    items.push({ kind: 'ration', name: 'Smoked Ration', glyph: '=', x: pos.x, y: pos.y });
  }

  // Foes: wolves low, eagles mid, trolls high, the beast at the summit.
  const enemies = [];
  const foePlan = [
    { region: 2, type: 'wolf', n: 2 },
    { region: 3, type: 'wolf', n: 2 },
    { region: 4, type: 'wolf', n: 2 },
    { region: 5, type: 'eagle', n: 2 },
    { region: 6, type: 'eagle', n: 2 },
    { region: 7, type: 'troll', n: 2 },
    { region: 8, type: 'troll', n: 2 },
    { region: 9, type: 'troll', n: 1 },
  ];
  for (const plan of foePlan) {
    for (let i = 0; i < plan.n; i++) {
      const pos = randomFloorTile(rng, grid, rooms[plan.region - 1], placed);
      placed.push(pos);
      enemies.push(makeFoe(plan.type, pos.x, pos.y, rng));
    }
  }

  // The beast itself stands at the quest target in region 9.
  if (questKind === 'beast') {
    enemies.push(makeFoe('beast', targetPos.x, targetPos.y, rng));
  }

  return {
    seed: seedText,
    width: MAP_W,
    height: MAP_H,
    grid,
    rooms,
    spawn,
    quest,
    clue,
    rumours,
    cairn: cairnPos,
    items,
    target,
    enemies,
    regionOf,
    regionRect,
    inBounds,
  };
}

export function makeFoe(type, x, y, rng) {
  const base = {
    wolf: { glyph: 'w', name: 'Grey Wolf', hp: 6, maxHp: 6, dmg: [1, 2] },
    eagle: { glyph: 'e', name: 'Cliff Eagle', hp: 5, maxHp: 5, dmg: [1, 2] },
    troll: { glyph: 'T', name: 'Stone Troll', hp: 10, maxHp: 10, dmg: [2, 3] },
    beast: { glyph: 'B', name: 'Beast of the Summit', hp: 18, maxHp: 18, dmg: [3, 5] },
  }[type];
  return {
    type,
    glyph: base.glyph,
    name: base.name,
    hp: base.hp,
    maxHp: base.maxHp,
    dmg: base.dmg,
    x,
    y,
    intent: 'STALK',
    intentText: '',
    id: `${type}-${x}-${y}-${rng ? rng.int(100000) : 0}`,
  };
}

// Breadth-first path over walkable tiles. `pass` decides if a tile can be
// entered (used for the rope bridge and for avoiding foes). Returns a list
// of steps {x, y} from start (excluded) to goal (included), or null.
export function findPath(world, sx, sy, gx, gy, pass) {
  if (sx === gx && sy === gy) return [];
  const key = (x, y) => y * world.width + x;
  const prev = new Map();
  const queue = [{ x: sx, y: sy }];
  prev.set(key(sx, sy), null);
  while (queue.length > 0) {
    const cur = queue.shift();
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cur.x + dx;
      const ny = cur.y + dy;
      if (!inBounds(nx, ny)) continue;
      if (prev.has(key(nx, ny))) continue;
      if (!pass(nx, ny)) continue;
      prev.set(key(nx, ny), cur);
      if (nx === gx && ny === gy) {
        const path = [];
        let node = { x: nx, y: ny };
        while (node && !(node.x === sx && node.y === sy)) {
          path.unshift(node);
          node = prev.get(key(node.x, node.y));
        }
        return path;
      }
      queue.push({ x: nx, y: ny });
    }
  }
  return null;
}
