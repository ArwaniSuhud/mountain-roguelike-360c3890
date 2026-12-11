// Boot: read the seed from the URL (?seed=), build the game, and either
// stage a screenshot (?shot=) or hand the keyboard to the player.

import { Game } from './game.js';
import { render } from './render.js';
import { bindInput } from './input.js';
import { stageShot } from './shots.js';

const params = new URLSearchParams(window.location.search);
const seed = params.get('seed') || 'mountain-1';
const shot = params.get('shot') || '';

const game = new Game(seed);
if (shot) {
  stageShot(game, shot);
} else {
  bindInput(game, () => render(game));
}
render(game);
