// Staged states for screenshots: ?shot=start|play|return|end&seed=N.
//
// Each shot is a real render of the game's own code, reached by playing it
// through the same step() the keyboard uses — the autopilot in game.js
// walks the pass, fights, reads the cairn and finishes the quest. The
// shots differ only in how far the autopilot is allowed to run:
//
//   start  — the title screen: seed, quest, clue and controls on show.
//   play   — mid-game: the autopilot stops beside a foe whose intent is
//            telegraphed, with the tactical choice on screen.
//   return — the quest is done and the pass has changed: rockfall, storm,
//            fresh wolves, and the long walk home.
//   end    — the run's outcome screen after a full playthrough.

import { autoPlay, PHASE } from './game.js';

export function stageShot(game, shot) {
  if (shot === 'start') {
    return; // title screen as-is
  }
  game.start();
  if (shot === 'play') {
    // Walk until a foe stands adjacent with its intent showing, or the
    // autopilot has had a fair run at it.
    for (let i = 0; i < 400 && game.phase === PHASE.PLAY; i++) {
      const adjacent = game.world.enemies.some(
        (f) => Math.max(Math.abs(f.x - game.player.x), Math.abs(f.y - game.player.y)) === 1,
      );
      if (adjacent && game.turn > 5) break;
      autoPlay(game, 1);
    }
    if (game.phase === PHASE.PLAY) game.say('A Grey Wolf blocks the trail — read its intent, then choose: strike, throw a stone, shove it back, drop bait, or step aside.');
    return;
  }
  if (shot === 'return') {
    // Play until the quest is done, then a few steps into the changed
    // pass — far enough to show the rockfall, the storm and the fresh
    // wolves, but stop before the walk home ends.
    let returnSteps = 0;
    for (let i = 0; i < 4000 && game.phase === PHASE.PLAY; i++) {
      autoPlay(game, 1);
      if (game.returning) {
        returnSteps++;
        if (returnSteps >= 8) break;
      }
    }
    return;
  }
  if (shot === 'end') {
    autoPlay(game, 4000);
    return;
  }
}
