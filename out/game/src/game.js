// The game itself: turns, combat, telegraphed intents, gear, the one quest
// per seed, and the pass that changes on the way back.
//
// This file has no DOM in it: it takes a world, holds the state, and steps
// one player action at a time. The browser (render.js / input.js) and the
// screenshot stager (shots.js) both drive it through step().

import { buildWorld, findPath, makeFoe, REGION_NAMES, GEAR, TILE } from './world.js';
import { Rng } from './rng.js';

export const PHASE = {
  TITLE: 'title',
  PLAY: 'play',
  WON: 'won',
  DEAD: 'dead',
};

const INTENTS = {
  wolf: [
    { name: 'LUNGE', text: 'will LUNGE — closes in fast and bites' },
    { name: 'HOWL', text: 'will HOWL — calls another wolf' },
    { name: 'STALK', text: 'will STALK — circles closer' },
  ],
  eagle: [
    { name: 'DIVE', text: 'will DIVE — a fast strike from above' },
    { name: 'CIRCLING', text: 'is CIRCLING — watching, not striking' },
    { name: 'STALK', text: 'will STALK — drifts closer' },
  ],
  troll: [
    { name: 'SMASH', text: 'will SMASH — a heavy blow if you stay close' },
    { name: 'THROW', text: 'will THROW a rock — keep your distance or close in' },
    { name: 'STALK', text: 'will STALK — lumbers closer' },
  ],
  beast: [
    { name: 'CHARGE', text: 'will CHARGE — get out of the way or stand firm' },
    { name: 'ROAR', text: 'will ROAR — its fear freezes you for a turn' },
    { name: 'STALK', text: 'will STALK — the ground shakes as it nears' },
  ],
};

function losBlocked(world, x0, y0, x1, y1) {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const steps = Math.max(Math.abs(dx), Math.abs(dy));
  for (let i = 1; i < steps; i++) {
    const x = Math.round(x0 + (dx * i) / steps);
    const y = Math.round(y0 + (dy * i) / steps);
    if (world.grid[y][x] === TILE.ROCK) return true;
  }
  return false;
}

export class Game {
  constructor(seedText) {
    this.seed = seedText;
    this.world = buildWorld(seedText);
    this.rng = new Rng(seedText + '|play');
    const s = this.world.spawn;
    this.player = {
      x: s.x,
      y: s.y,
      hp: 24,
      maxHp: 24,
      stones: 5,
      rations: 2,
      potions: 2,
      gear: new Set(),
      kills: 0,
      valor: 0,
      feared: false,
    };
    this.turn = 0;
    this.phase = PHASE.TITLE;
    this.questDone = false;
    this.returning = false;
    this.changed = false;
    this.deathCause = '';
    this.visited = new Set([1]);
    this.foundNotes = [];
    this.bait = null; // {x, y, turns}
    this.log = [];
    this.message = 'Press Enter to begin the climb.';
    this.vision = 9;
    this.say(`Seed ${seedText} — ${this.world.quest.title}.`);
    this.say('One quest. Nine regions. The mountain is waiting.');
  }

  say(text) {
    this.log.push(text);
    if (this.log.length > 60) this.log.shift();
    this.message = text;
  }

  region() {
    return this.world.regionOf(this.player.x, this.player.y);
  }

  tileAt(x, y) {
    if (!this.world.inBounds(x, y)) return TILE.ROCK;
    return this.world.grid[y][x];
  }

  foeAt(x, y) {
    return this.world.enemies.find((f) => f.x === x && f.y === y && f.hp > 0) || null;
  }

  itemAt(x, y) {
    return this.world.items.find((it) => it.x === x && it.y === y) || null;
  }

  hasGear(key) {
    return this.player.gear.has(key);
  }

  canEnter(x, y, foe) {
    const tile = this.tileAt(x, y);
    if (tile === TILE.ROCK) return false;
    if (tile === TILE.CHASM && !this.hasGear('rope')) return false;
    if (foe && foe.x === x && foe.y === y) return false;
    return true;
  }

  // What the player can see from where they stand.
  visible(x, y) {
    const p = this.player;
    let radius = this.vision;
    if (this.region() === 7 && !this.hasGear('lantern')) radius = 3;
    if (this.returning) radius = Math.max(3, radius - 2);
    const dist = Math.max(Math.abs(x - p.x), Math.abs(y - p.y));
    if (dist > radius) return false;
    if (dist > 1 && losBlocked(this.world, p.x, p.y, x, y)) return false;
    return true;
  }

  start() {
    if (this.phase !== PHASE.TITLE) return;
    this.phase = PHASE.PLAY;
    this.say('You step onto the trail. Region 1 of 9 — Pine Gate.');
  }

  // --- player actions -------------------------------------------------

  step(action) {
    if (this.phase !== PHASE.PLAY) return;
    if (this.player.feared && action.type === 'move') {
      this.say('Fear roots you to the spot! (the Beast roared)');
      this.player.feared = false;
      this.endTurn();
      return;
    }
    if (action.type === 'move') this.doMove(action.dx, action.dy);
    else if (action.type === 'wait') this.say('You hold still and listen. The mountain answers with wind.');
    else if (action.type === 'get') this.doGet();
    else if (action.type === 'potion') this.doPotion();
    else if (action.type === 'throw') this.doThrow();
    else if (action.type === 'shove') this.doShove();
    else if (action.type === 'bait') this.doBait();
    else return;
    this.endTurn();
  }

  doMove(dx, dy) {
    const p = this.player;
    const nx = p.x + dx;
    const ny = p.y + dy;
    const foe = this.foeAt(nx, ny);
    if (foe) {
      this.attack(foe);
      return;
    }
    if (!this.canEnter(nx, ny, null)) {
      const tile = this.tileAt(nx, ny);
      if (tile === TILE.CHASM) this.say('The chasm gapes. You need a rope to rig a crossing.');
      else this.say('Solid rock. No way through there.');
      return;
    }
    p.x = nx;
    p.y = ny;
    this.visited.add(this.region());
    const tile = this.tileAt(nx, ny);
    if (tile === TILE.ICE && !this.hasGear('crampons')) {
      this.hurt(1, 'slipped on the Icefall');
      this.say('You slip on the ice! (-1 HP) Crampons would fix this.');
      if (this.phase !== PHASE.PLAY) return;
    } else if (tile === TILE.CHASM && this.hasGear('rope')) {
      this.say('Your rope holds. You cross the chasm, one careful step at a time.');
    }
    const item = this.itemAt(nx, ny);
    if (item) this.say(`Here lies: ${item.name}. Press G to pick it up.`);
  }

  attack(foe) {
    const dmg = this.rng.range(3, 5);
    foe.hp -= dmg;
    this.say(`You strike the ${foe.name} for ${dmg}. (${Math.max(0, foe.hp)}/${foe.maxHp})`);
    if (foe.hp <= 0) {
      this.player.kills++;
      this.player.valor++;
      // A kill steadies the climber: a little breath back.
      this.player.hp = Math.min(this.player.maxHp, this.player.hp + 1);
      this.say(`The ${foe.name} falls! (${this.player.kills} slain)`);
      if (this.player.valor >= 3) {
        this.player.valor = 0;
        this.player.maxHp += 2;
        this.player.hp = Math.min(this.player.maxHp, this.player.hp + 2);
        this.say('Victory steels you: +2 max HP, +2 HP.');
      }
      if (foe.type === 'beast' && this.world.quest.kind === 'beast') {
        this.completeQuest('The Beast of the Summit is slain!');
      }
      this.world.enemies = this.world.enemies.filter((f) => f.hp > 0);
    }
  }

  doGet() {
    const p = this.player;
    const item = this.itemAt(p.x, p.y);
    if (item) {
      if (item.kind === 'gear') {
        this.player.gear.add(item.gear);
        this.say(`You take the ${item.name}. ${GEAR[item.gear].blurb}`);
      } else if (item.kind === 'potion') {
        this.player.potions++;
        this.say('You pocket a Mountain Tonic. (U to drink, +6 HP)');
      } else if (item.kind === 'stone') {
        this.player.stones++;
        this.say('You pocket a throwing stone. (T to throw)');
      } else if (item.kind === 'ration') {
        this.player.rations++;
        this.say('You pocket a smoked ration. (B to drop as bait)');
      }
      this.world.items = this.world.items.filter((it) => it !== item);
      return;
    }
    const target = this.world.target;
    if (p.x === target.x && p.y === target.y && !this.questDone) {
      if (target.kind === 'relic') {
        this.completeQuest('You lift the Sunstone Relic. It is warm as a coal — now get home.');
      } else if (target.kind === 'shrine') {
        if (!this.hasGear('lantern')) {
          this.say('The shrine drinks the dark. You need lantern-light to break it.');
          return;
        }
        this.completeQuest('Lantern-light strikes the shrine — the curse shatters like ice!');
      }
      return;
    }
    if (p.x === this.world.cairn.x && p.y === this.world.cairn.y) {
      if (!this.foundNotes.includes(this.world.clue.text)) {
        this.foundNotes.push(this.world.clue.text);
        this.say(`You read the cairn. ${this.world.clue.text}`);
      } else {
        this.say('The cairn says nothing new.');
      }
      return;
    }
    for (const rumour of this.world.rumours) {
      const spot = this.rumourSpot(rumour);
      if (spot && p.x === spot.x && p.y === spot.y && !this.foundNotes.includes(rumour.text)) {
        this.foundNotes.push(rumour.text);
        this.say(`A weathered note. ${rumour.text} (unverified — beware rumours)`);
        return;
      }
    }
    this.say('Nothing here to pick up.');
  }

  rumourSpot(rumour) {
    // Rumours are nailed to a marker stone in their named region.
    if (!this._rumourSpots) {
      this._rumourSpots = new Map();
      const rng = new Rng(this.seed + '|rumours');
      for (const r of this.world.rumours) {
        const rect = this.world.regionRect(r.region);
        let spot = null;
        for (let tries = 0; tries < 60 && !spot; tries++) {
          const x = rect.x0 + 2 + rng.int(rect.x1 - rect.x0 - 3);
          const y = rect.y0 + 2 + rng.int(rect.y1 - rect.y0 - 3);
          if (this.world.grid[y][x] === TILE.FLOOR) spot = { x, y };
        }
        this._rumourSpots.set(r.text, spot || { x: rect.x0 + 3, y: rect.y0 + 3 });
      }
    }
    return this._rumourSpots.get(rumour.text);
  }

  doPotion() {
    if (this.player.potions <= 0) {
      this.say('No tonic left.');
      return;
    }
    if (this.player.hp >= this.player.maxHp) {
      this.say('You are already hale. Save the tonic.');
      return;
    }
    this.player.potions--;
    this.player.hp = Math.min(this.player.maxHp, this.player.hp + 6);
    this.say(`You drink a Mountain Tonic. (+6 HP → ${this.player.hp}/${this.player.maxHp})`);
  }

  doThrow() {
    if (this.player.stones <= 0) {
      this.say('No stones to throw. Pick some up (o).');
      return;
    }
    const p = this.player;
    let best = null;
    let bestDist = 99;
    for (const foe of this.world.enemies) {
      const dist = Math.max(Math.abs(foe.x - p.x), Math.abs(foe.y - p.y));
      if (dist <= 5 && dist < bestDist && !losBlocked(this.world, p.x, p.y, foe.x, foe.y)) {
        best = foe;
        bestDist = dist;
      }
    }
    if (!best) {
      this.say('No foe in range to throw at.');
      return;
    }
    this.player.stones--;
    const dmg = 2;
    best.hp -= dmg;
    this.say(`You hurl a stone at the ${best.name} for ${dmg}. (${Math.max(0, best.hp)}/${best.maxHp})`);
    if (best.hp <= 0) {
      this.player.kills++;
      this.say(`The ${best.name} falls to your stone!`);
      if (best.type === 'beast' && this.world.quest.kind === 'beast') {
        this.completeQuest('The Beast of the Summit is slain!');
      }
      this.world.enemies = this.world.enemies.filter((f) => f.hp > 0);
    }
  }

  doShove() {
    const p = this.player;
    const foe = this.world.enemies.find(
      (f) => Math.max(Math.abs(f.x - p.x), Math.abs(f.y - p.y)) === 1,
    );
    if (!foe) {
      this.say('No foe beside you to shove.');
      return;
    }
    const dx = Math.sign(foe.x - p.x);
    const dy = Math.sign(foe.y - p.y);
    let moved = 0;
    for (let i = 0; i < 2; i++) {
      const nx = foe.x + dx;
      const ny = foe.y + dy;
      if (!this.canEnter(nx, ny, foe) || this.foeAt(nx, ny)) break;
      foe.x = nx;
      foe.y = ny;
      moved++;
    }
    if (moved === 0) this.say(`You shove the ${foe.name} — it has nowhere to go.`);
    else this.say(`You shove the ${foe.name} back ${moved} step${moved > 1 ? 's' : ''}. Room to breathe.`);
  }

  doBait() {
    if (this.player.rations <= 0) {
      this.say('No rations to drop as bait.');
      return;
    }
    this.player.rations--;
    this.bait = { x: this.player.x, y: this.player.y, turns: 3 };
    this.say('You drop a smoked ration. Something out there smells it...');
  }

  hurt(amount, cause) {
    this.player.hp -= amount;
    if (this.player.hp <= 0) {
      this.player.hp = 0;
      this.phase = PHASE.DEAD;
      this.deathCause = cause;
      this.say(`You die — ${cause}. The mountain keeps your bones.`);
    }
  }

  completeQuest(text) {
    this.questDone = true;
    this.say(text);
    this.changeThePass();
  }

  // The return journey: the pass changes behind you.
  changeThePass() {
    this.returning = true;
    this.changed = true;
    this.say('THE PASS HAS CHANGED: a rockfall blocks the old trail, a storm rolls in, and new wolves prowl the regions you cleared. Walk home to Pine Gate!');
    // Rockfall: seal scattered floor tiles, never sealing the way home.
    const rng = new Rng(this.seed + '|rockfall');
    let sealed = 0;
    for (let tries = 0; tries < 120 && sealed < 10; tries++) {
      const x = 2 + rng.int(this.world.width - 4);
      const y = 2 + rng.int(this.world.height - 4);
      if (this.world.grid[y][x] !== TILE.FLOOR) continue;
      if (Math.abs(x - this.player.x) + Math.abs(y - this.player.y) < 4) continue;
      this.world.grid[y][x] = TILE.ROCK;
      const stillThere = findPath(
        this.world,
        this.player.x,
        this.player.y,
        this.world.spawn.x,
        this.world.spawn.y,
        (nx, ny) => this.canEnter(nx, ny, null),
      );
      if (!stillThere) {
        this.world.grid[y][x] = TILE.FLOOR;
      } else {
        sealed++;
      }
    }
    // Fresh wolves move into the cleared regions.
    for (const region of [2, 3, 4]) {
      const rect = this.world.regionRect(region);
      for (let tries = 0; tries < 40; tries++) {
        const x = rect.x0 + 2 + rng.int(rect.x1 - rect.x0 - 3);
        const y = rect.y0 + 2 + rng.int(rect.y1 - rect.y0 - 3);
        if (this.world.grid[y][x] !== TILE.FLOOR) continue;
        if (this.foeAt(x, y) || this.itemAt(x, y)) continue;
        if (Math.abs(x - this.player.x) + Math.abs(y - this.player.y) < 6) continue;
        this.world.enemies.push(makeFoe('wolf', x, y, rng));
        break;
      }
    }
  }

  // --- the enemy turn -----------------------------------------------

  endTurn() {
    if (this.phase !== PHASE.PLAY) return;
    this.turn++;
    if (this.bait && --this.bait.turns <= 0) this.bait = null;
    // Win check: home again with the quest done.
    if (this.returning && this.region() === 1) {
      this.phase = PHASE.WON;
      this.say('You walk out of Pine Gate alive, the quest done behind you. The mountain lets you go.');
      return;
    }
    for (const foe of this.world.enemies.slice()) {
      if (foe.hp <= 0) continue;
      this.runFoe(foe);
      if (this.phase !== PHASE.PLAY) return;
      this.pickIntent(foe);
    }
  }

  pickIntent(foe) {
    const table = INTENTS[foe.type];
    const roll = this.rng.float();
    let choice;
    if (foe.type === 'beast') choice = roll < 0.4 ? table[0] : roll < 0.65 ? table[1] : table[2];
    else if (foe.type === 'troll') choice = roll < 0.35 ? table[0] : roll < 0.6 ? table[1] : table[2];
    else if (foe.type === 'wolf' && foe.howlCooldown > 0) choice = roll < 0.55 ? table[0] : table[2];
    else if (foe.type === 'wolf') choice = roll < 0.45 ? table[0] : roll < 0.55 ? table[1] : table[2];
    else choice = roll < 0.4 ? table[0] : roll < 0.6 ? table[1] : table[2];
    foe.intent = choice.name;
    foe.intentText = choice.text;
  }

  runFoe(foe) {
    const p = this.player;
    if (foe.howlCooldown > 0) foe.howlCooldown--;
    const dist = Math.max(Math.abs(foe.x - p.x), Math.abs(foe.y - p.y));
    const intent = foe.intent || 'STALK';
    const target = this.bait || null;
    const tx = target ? target.x : p.x;
    const ty = target ? target.y : p.y;

    // Too far away to notice you: a foe wanders its own ground instead of
    // homing in from across the mountain.
    if (!target && dist > (foe.type === 'beast' ? 10 : 6)) {
      const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
      const [wx, wy] = dirs[this.rng.int(4)];
      const nx = foe.x + wx;
      const ny = foe.y + wy;
      if (this.tileAt(nx, ny) !== TILE.ROCK && !this.foeAt(nx, ny) && !(nx === p.x && ny === p.y)) {
        if (this.tileAt(nx, ny) !== TILE.CHASM || foe.type === 'eagle') {
          foe.x = nx;
          foe.y = ny;
        }
      }
      return;
    }

    const stepToward = (fx, fy, steps) => {
      for (let i = 0; i < steps; i++) {
        const dx = Math.sign(tx - foe.x);
        const dy = Math.sign(ty - foe.y);
        const options = [];
        if (dx !== 0) options.push([dx, 0]);
        if (dy !== 0) options.push([0, dy]);
        if (dx !== 0 && dy !== 0) options.push([dx, dy]);
        let moved = false;
        for (const [ox, oy] of options) {
          const nx = foe.x + ox;
          const ny = foe.y + oy;
          if (nx === p.x && ny === p.y) continue;
          if (this.foeAt(nx, ny)) continue;
          const tile = this.tileAt(nx, ny);
          if (tile === TILE.ROCK) continue;
          if (tile === TILE.CHASM && foe.type !== 'eagle') continue;
          foe.x = nx;
          foe.y = ny;
          moved = true;
          break;
        }
        if (!moved) break;
        if (target && foe.x === target.x && foe.y === target.y) {
          this.say(`A ${foe.name} snatches the bait and wolfs it down.`);
          this.bait = null;
          return;
        }
      }
    };

    const bite = (dmg) => {
      const roll = this.rng.range(dmg[0], dmg[1]);
      this.hurt(roll, `mauled by a ${foe.name}`);
      if (this.phase === PHASE.PLAY) this.say(`The ${foe.name} hits you for ${roll}. (${this.player.hp}/${this.player.maxHp} HP)`);
    };

    if (target && foe.type !== 'beast') {
      stepToward(foe.x, foe.y, 1);
      return;
    }

    if (intent === 'HOWL' && foe.type === 'wolf') {
      const wolves = this.world.enemies.filter((f) => f.type === 'wolf').length;
      const p = this.player;
      const dist = Math.max(Math.abs(foe.x - p.x), Math.abs(foe.y - p.y));
      foe.howlCooldown = 5;
      if (wolves < 6 && dist <= 5) {
        for (let tries = 0; tries < 20; tries++) {
          const nx = foe.x + this.rng.range(-3, 3);
          const ny = foe.y + this.rng.range(-3, 3);
          if (!this.world.inBounds(nx, ny)) continue;
          if (this.tileAt(nx, ny) !== TILE.FLOOR && this.tileAt(nx, ny) !== TILE.SCREE) continue;
          if (this.foeAt(nx, ny) || (nx === p.x && ny === p.y)) continue;
          const pup = makeFoe('wolf', nx, ny, this.rng);
          pup.intent = 'STALK';
          pup.intentText = INTENTS.wolf[2].text;
          this.world.enemies.push(pup);
          this.say('A howl answers from the dark — another wolf joins the hunt!');
          break;
        }
      }
      return;
    }
    if (intent === 'ROAR' && foe.type === 'beast') {
      if (dist <= 6) {
        this.player.feared = true;
        this.say('The Beast ROARS. Fear freezes you for a turn!');
      }
      return;
    }
    if (intent === 'THROW' && foe.type === 'troll') {
      if (dist >= 2 && dist <= 5 && !losBlocked(this.world, foe.x, foe.y, p.x, p.y)) {
        const roll = this.rng.range(1, 2);
        this.hurt(roll, 'brained by a thrown rock');
        if (this.phase === PHASE.PLAY) this.say(`The Stone Troll hurls a rock at you for ${roll}.`);
        return;
      }
    }
    if (intent === 'CIRCLING' && foe.type === 'eagle') return; // watches, does not strike

    const steps = intent === 'LUNGE' || intent === 'DIVE' || intent === 'CHARGE' ? 2 : 1;
    stepToward(foe.x, foe.y, steps);
    const after = Math.max(Math.abs(foe.x - p.x), Math.abs(foe.y - p.y));
    if (after === 1) {
      if (intent === 'DIVE') bite([2, 3]);
      else if (intent === 'CHARGE') bite([3, 5]);
      else if (intent === 'SMASH') bite([3, 4]);
      else bite(foe.dmg);
    }
  }

  // --- outcome ------------------------------------------------------

  objectiveText() {
    if (this.phase === PHASE.WON) return 'QUEST COMPLETE — you made it home.';
    if (this.phase === PHASE.DEAD) return `THE RUN ENDS — ${this.deathCause}.`;
    if (this.returning) return 'RETURN: walk back to Pine Gate (region 1). The pass has changed!';
    if (this.world.quest.kind === 'relic') return `Find the Sunstone Relic in ${REGION_NAMES[this.world.quest.targetRegion - 1]} (region ${this.world.quest.targetRegion}), then return home.`;
    if (this.world.quest.kind === 'curse') return `Break the Cursed Shrine in the Dark Hollow (region 7) with lantern-light, then return home.`;
    return 'Slay the Beast of the Summit (region 9), then return home.';
  }

  outcomeLines() {
    return [
      this.phase === PHASE.WON ? 'VICTORY — the mountain lets you go.' : `DEATH — ${this.deathCause}.`,
      `Seed: ${this.seed}`,
      `Quest: ${this.world.quest.title} — ${this.questDone ? 'DONE' : 'unfinished'}`,
      `Turns: ${this.turn}   Foes slain: ${this.player.kills}   Regions visited: ${this.visited.size} of 9`,
      `Gear carried: ${[...this.player.gear].map((g) => GEAR[g].name).join(', ') || 'none'}`,
      this.phase === PHASE.WON
        ? 'You walk out of Pine Gate alive. The pass remembers you — and it has already changed.'
        : 'Death ends the run. Press N for a new seed and try the mountain again.',
    ];
  }
}

// --- autopilot: plays the game through step() only -------------------
// Used by the screenshot stager and by local tests. It picks the nearest
// useful objective (needed gear, the cairn, the quest target, then home),
// walks it with findPath, fights what stands adjacent, and drinks a tonic
// when hurt. It never touches the world except through Game.step().

export function autoPlay(game, maxTurns = 4000) {
  const passFor = (gx, gy) => (x, y) => {
    if (x === gx && y === gy) return game.tileAt(x, y) !== TILE.ROCK;
    // Foes do not block the route: stepping onto one is an attack, so the
    // path may run through them. A blocked corridor never means "wait".
    return game.canEnter(x, y, null);
  };

  const nearestItem = (pred) => {
    let best = null;
    let bestLen = Infinity;
    for (const item of game.world.items) {
      if (!pred(item)) continue;
      const path = findPath(game.world, game.player.x, game.player.y, item.x, item.y, passFor(item.x, item.y));
      if (path && path.length < bestLen) {
        best = { item, path };
        bestLen = path.length;
      }
    }
    return best;
  };

  const gearOrder = ['crampons', 'rope', 'lantern', 'cloak'];
  const neededGear = () => gearOrder.find((g) => !game.hasGear(g));

  for (let i = 0; i < maxTurns && game.phase === PHASE.PLAY; i++) {
    const p = game.player;
    if (p.hp <= 10 && p.potions > 0) {
      game.step({ type: 'potion' });
      continue;
    }
    // Fight what stands next to us. In a narrow mountain pass there is
    // rarely room to step aside, and a wolf that lunges is as fast as you
    // are — trading blows, with tonics in hand, is how the pass is crossed.
    const adjacent = game.world.enemies.find(
      (f) => Math.max(Math.abs(f.x - p.x), Math.abs(f.y - p.y)) === 1,
    );
    if (adjacent) {
      const dx = Math.sign(adjacent.x - p.x);
      const dy = Math.sign(adjacent.y - p.y);
      game.step({ type: 'move', dx, dy });
      continue;
    }
    // Soften a big foe from range before closing in.
    if (p.stones > 0) {
      const big = game.world.enemies.find((f) => {
        const d = Math.max(Math.abs(f.x - p.x), Math.abs(f.y - p.y));
        return (f.type === 'troll' || f.type === 'beast') && d >= 2 && d <= 4;
      });
      if (big) {
        game.step({ type: 'throw' });
        continue;
      }
    }
    // Pick up what we stand on — an item, the quest target, or the cairn
    // (only while its clue is still unread; standing on it again is not
    // a reason to spend another turn).
    if (
      game.itemAt(p.x, p.y) ||
      (!game.questDone && p.x === game.world.target.x && p.y === game.world.target.y) ||
      (p.x === game.world.cairn.x &&
        p.y === game.world.cairn.y &&
        !game.foundNotes.includes(game.world.clue.text))
    ) {
      game.step({ type: 'get' });
      continue;
    }
    // Read the cairn on the way (region 2, cheap detour while quest is open).
    if (!game.questDone && !game.foundNotes.includes(game.world.clue.text)) {
      const path = findPath(
        game.world, p.x, p.y,
        game.world.cairn.x, game.world.cairn.y,
        passFor(game.world.cairn.x, game.world.cairn.y),
      );
      if (path && path.length > 0 && path.length <= 12) {
        game.step({ type: 'move', dx: Math.sign(path[0].x - p.x), dy: Math.sign(path[0].y - p.y) });
        continue;
      }
    }
    // Objective: needed gear, then the quest target, then home.
    let goal = null;
    let path = null;
    const gear = neededGear();
    if (gear) {
      const found = nearestItem((it) => it.kind === 'gear' && it.gear === gear);
      if (found) {
        goal = found.item;
        path = found.path;
      }
    }
    if (!path && !game.questDone) {
      const t = game.world.target;
      path = findPath(game.world, p.x, p.y, t.x, t.y, passFor(t.x, t.y));
      goal = t;
    }
    if (!path && game.returning) {
      const s = game.world.spawn;
      path = findPath(game.world, p.x, p.y, s.x, s.y, passFor(s.x, s.y));
      goal = s;
    }
    if (!path) {
      // No route (gear gates the way): go fetch the gear we lack.
      if (gear) {
        const found = nearestItem((it) => it.kind === 'gear' && it.gear === gear);
        if (found) {
          path = found.path;
          goal = found.item;
        }
      }
    }
    if (!path || path.length === 0) {
      game.step({ type: 'wait' });
      continue;
    }
    const next = path[0];
    const foe = game.foeAt(next.x, next.y);
    if (foe) {
      game.step({ type: 'move', dx: Math.sign(next.x - p.x), dy: Math.sign(next.y - p.y) });
      continue;
    }
    game.step({ type: 'move', dx: Math.sign(next.x - p.x), dy: Math.sign(next.y - p.y) });
    void goal;
  }
  return game;
}
