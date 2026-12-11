// Renders the game state into the page: the ASCII map, the side panel
// (seed, region, quest, clue, gear, intents) and the log. Pure DOM work —
// it reads a Game, it never changes one.

import { REGION_NAMES, REGION_BLURB, GEAR, TILE } from './world.js';
import { PHASE } from './game.js';

const TILE_CLASS = {
  [TILE.ROCK]: 't-rock',
  [TILE.FLOOR]: 't-floor',
  [TILE.SCREE]: 't-scree',
  [TILE.ICE]: 't-ice',
  [TILE.CHASM]: 't-chasm',
  [TILE.BRUSH]: 't-brush',
  [TILE.TRAIL]: 't-floor',
};

function esc(text) {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

export function render(game) {
  const world = game.world;
  const player = game.player;

  // --- title line ---------------------------------------------------
  document.getElementById('seed-line').textContent =
    `SEED ${game.seed}  ·  REGION ${game.region()} of 9 — ${REGION_NAMES[game.region() - 1]}  ·  TURN ${game.turn}`;
  document.getElementById('objective').textContent = game.objectiveText();

  // --- map ----------------------------------------------------------
  const mapEl = document.getElementById('map');
  const lines = [];
  for (let y = 0; y < world.height; y++) {
    let html = '';
    let runClass = null;
    let runText = '';
    const flush = () => {
      if (runText) html += `<span class="${runClass}">${esc(runText)}</span>`;
      runText = '';
    };
    const push = (cls, ch) => {
      if (cls !== runClass) {
        flush();
        runClass = cls;
      }
      runText += ch;
    };
    for (let x = 0; x < world.width; x++) {
      const seen = game.phase === PHASE.TITLE ? true : game.visible(x, y);
      if (!seen) {
        // Unexplored ground stays on the map, dimmed — the pass should
        // read at a glance, while foes and gear stay hidden until seen.
        push('t-unseen', world.grid[y][x]);
        continue;
      }
      const foe = game.foeAt(x, y);
      const item = game.itemAt(x, y);
      const target = world.target;
      if (player.x === x && player.y === y) {
        push('t-player', '@');
      } else if (foe) {
        push(foe.type === 'beast' ? 't-beast' : 't-foe', foe.glyph);
      } else if (game.bait && game.bait.x === x && game.bait.y === y) {
        push('t-bait', 'v');
      } else if (target.x === x && target.y === y && !game.questDone && target.kind !== 'beast') {
        push('t-target', target.glyph);
      } else if (world.cairn.x === x && world.cairn.y === y) {
        push('t-cairn', '?');
      } else if (item) {
        push(item.kind === 'gear' ? 't-gear' : 't-item', item.glyph);
      } else {
        const tile = world.grid[y][x];
        push(TILE_CLASS[tile] || 't-floor', tile);
      }
    }
    flush();
    lines.push(html);
  }
  mapEl.innerHTML = lines.join('\n');

  // --- side panel ---------------------------------------------------
  const gearNames = [...player.gear].map((g) => GEAR[g].name);
  const panel = document.getElementById('panel');
  const notes = game.foundNotes.length
    ? game.foundNotes.map((n) => `<li>${esc(n)}</li>`).join('')
    : '<li class="dim">No notes yet. Find the cairn (?) in Goat Meadow — region 2.</li>';
  const rumourSpots = world.rumours
    .map((r) => {
      const spot = game.rumourSpot(r);
      return `<li class="dim">Marker stone at region ${r.region} — a weathered note (unverified).</li>`;
    })
    .join('');
  const nearby = world.enemies
    .filter((f) => Math.max(Math.abs(f.x - player.x), Math.abs(f.y - player.y)) <= 8)
    .sort((a, b) => Math.abs(a.x - player.x) + Math.abs(a.y - player.y) - (Math.abs(b.x - player.x) + Math.abs(b.y - player.y)))
    .slice(0, 4)
    .map(
      (f) =>
        `<li><b class="t-foe">${esc(f.glyph)} ${esc(f.name)}</b> ${f.hp}/${f.maxHp} HP — <b>${esc(f.intent)}</b>: ${esc(f.intentText)}</li>`,
    )
    .join('');
  panel.innerHTML = `
    <h2>@ YOU</h2>
    <p>HP <b>${player.hp}/${player.maxHp}</b> &nbsp; Stones ${player.stones} &nbsp; Tonics ${player.potions} &nbsp; Rations ${player.rations}</p>
    <p>Slain: ${player.kills} &nbsp; Regions seen: ${game.visited.size}/9 &nbsp; ${game.returning ? '<b class="t-warn">RETURNING — the pass has changed!</b>' : ''}</p>
    <h2>QUEST — ${esc(world.quest.title)}</h2>
    <p>${esc(world.quest.goal)}</p>
    <p>Status: <b>${game.questDone ? 'DONE — walk home to Pine Gate!' : 'open'}</b></p>
    <h2>REGION — ${REGION_NAMES[game.region() - 1]}</h2>
    <p class="dim">${esc(REGION_BLURB[game.region() - 1])}</p>
    <h2>CLUES</h2>
    <ul>${notes}${rumourSpots}</ul>
    <h2>GEAR</h2>
    <p>${gearNames.length ? gearNames.map((g) => `<b>${esc(g)}</b>`).join(' · ') : '<span class="dim">Empty hands. Gear gates the danger ahead.</span>'}</p>
    <p class="dim">Crampons → Icefall &nbsp;·&nbsp; Rope → Chasm &nbsp;·&nbsp; Lantern → Dark Hollow &nbsp;·&nbsp; Cloak → cold</p>
    <h2>NEARBY FOES — READ THEIR INTENT</h2>
    <ul>${nearby || '<li class="dim">Nothing close. Move on.</li>'}</ul>
    <h2>YOUR MOVE — AN ORDINARY FIGHT IS A CHOICE</h2>
    <p class="dim">Bump to strike · <b>T</b> throw a stone (range 5) · <b>X</b> shove a foe back · <b>B</b> drop bait · <b>.</b> wait · <b>U</b> drink tonic · <b>G</b> pick up</p>
  `;

  // --- log ----------------------------------------------------------
  const logEl = document.getElementById('log');
  logEl.innerHTML = game.log
    .slice(-8)
    .map((line) => `<div>${esc(line)}</div>`)
    .join('');

  // --- overlays -----------------------------------------------------
  const titleEl = document.getElementById('title-screen');
  const endEl = document.getElementById('end-screen');
  if (game.phase === PHASE.TITLE) {
    titleEl.classList.remove('hidden');
    endEl.classList.add('hidden');
    document.getElementById('title-quest').textContent = `${world.quest.title} — ${world.quest.goal}`;
    document.getElementById('title-clue').textContent =
      `The cairn in Goat Meadow (region 2) knows where the ${world.quest.targetName} waits. Rumours lie; the cairn does not.`;
    document.getElementById('title-seed').textContent = `Seed: ${game.seed}`;
  } else {
    titleEl.classList.add('hidden');
  }
  if (game.phase === PHASE.WON || game.phase === PHASE.DEAD) {
    endEl.classList.remove('hidden');
    document.getElementById('end-title').textContent = game.phase === PHASE.WON ? 'THE MOUNTAIN LETS YOU GO' : 'THE MOUNTAIN KEEPS YOU';
    document.getElementById('end-lines').innerHTML = game
      .outcomeLines()
      .map((line) => `<div>${esc(line)}</div>`)
      .join('');
  } else {
    endEl.classList.add('hidden');
  }
}
