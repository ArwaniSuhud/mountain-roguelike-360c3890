// Keyboard controls: one keypress is one turn. Arrow keys, WASD and
// vi-keys (HJKL) move; QEZC move diagonally. The rest are the tactical
// verbs: wait, get, potion, throw, shove, bait.

import { PHASE } from './game.js';

const MOVES = {
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  w: [0, -1],
  s: [0, 1],
  a: [-1, 0],
  d: [1, 0],
  k: [0, -1],
  j: [0, 1],
  h: [-1, 0],
  l: [1, 0],
  q: [-1, -1],
  e: [1, -1],
  z: [-1, 1],
  c: [1, 1],
  W: [0, -1],
  S: [0, 1],
  A: [-1, 0],
  D: [1, 0],
  K: [0, -1],
  J: [0, 1],
  H: [-1, 0],
  L: [1, 0],
  Q: [-1, -1],
  E: [1, -1],
  Z: [-1, 1],
  C: [1, 1],
};

export function bindInput(game, onTurn) {
  document.addEventListener('keydown', (event) => {
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    const key = event.key;

    if (game.phase === PHASE.TITLE) {
      if (key === 'Enter' || key === ' ') {
        event.preventDefault();
        game.start();
        onTurn();
      }
      return;
    }
    if (game.phase === PHASE.WON || game.phase === PHASE.DEAD) {
      if (key === 'n' || key === 'N') {
        event.preventDefault();
        window.location.search = `?seed=${Math.floor(Math.random() * 900000 + 100000)}`;
      }
      return;
    }

    if (key === '?' || key === '/') {
      event.preventDefault();
      game.say('Move: arrows / WASD / HJKL / QEZC diagonals. . wait · G get · U tonic · T throw stone · S shove · B bait · N new seed.');
      onTurn();
      return;
    }
    if (key === 'n' || key === 'N') {
      event.preventDefault();
      window.location.search = `?seed=${Math.floor(Math.random() * 900000 + 100000)}`;
      return;
    }
    if (MOVES[key]) {
      event.preventDefault();
      const [dx, dy] = MOVES[key];
      game.step({ type: 'move', dx, dy });
      onTurn();
      return;
    }
    if (key === '.' || key === ' ') {
      event.preventDefault();
      game.step({ type: 'wait' });
      onTurn();
      return;
    }
    if (key === 'g' || key === 'G') {
      game.step({ type: 'get' });
      onTurn();
      return;
    }
    if (key === 'u' || key === 'U') {
      game.step({ type: 'potion' });
      onTurn();
      return;
    }
    if (key === 't' || key === 'T') {
      game.step({ type: 'throw' });
      onTurn();
      return;
    }
    if (key === 'b' || key === 'B') {
      game.step({ type: 'bait' });
      onTurn();
      return;
    }
    // 's' is a move key (down) in this scheme; shove lives on 'x'.
    if (key === 'x' || key === 'X') {
      game.step({ type: 'shove' });
      onTurn();
      return;
    }
  });
}
