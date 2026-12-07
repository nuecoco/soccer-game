// Derby at Dusk — player control: keyboard movement, mouse pass/shoot,
// and switching the controlled player. Plain classic script, no modules.
'use strict';

// Walk speed, sprint speed and how quickly the captain answers the keys.
Derby.WALK_SPEED = 165;
Derby.SPRINT_SPEED = 235;
Derby.ACCEL = 1400;

// Stamina: sprinting drains it, walking restores it; empty stamina caps
// the captain at walk speed until it recovers past a quarter.
Derby.STAMINA_MAX = 100;
Derby.STAMINA_DRAIN = 34;
Derby.STAMINA_REGEN = 16;

// Move the captain from the held keys: {up, down, left, right, sprint}.
// Returns the captain's speed this frame, for the stamina bar and lean.
Derby.moveCaptain = function moveCaptain(keys, dt) {
  const state = Derby.state;
  const captain = state.captain;
  if (!captain || state.phase !== 'play') return 0;

  let dx = 0;
  let dy = 0;
  if (keys.left) dx -= 1;
  if (keys.right) dx += 1;
  if (keys.up) dy -= 1;
  if (keys.down) dy += 1;

  const wantSprint = keys.sprint && captain.stamina > 0;
  const topSpeed = wantSprint ? Derby.SPRINT_SPEED : Derby.WALK_SPEED;

  if (dx !== 0 || dy !== 0) {
    const len = Math.hypot(dx, dy);
    dx /= len;
    dy /= len;
    captain.vx += dx * Derby.ACCEL * dt;
    captain.vy += dy * Derby.ACCEL * dt;
    // Cap the speed at the current top speed.
    const speed = Math.hypot(captain.vx, captain.vy);
    if (speed > topSpeed) {
      captain.vx = (captain.vx / speed) * topSpeed;
      captain.vy = (captain.vy / speed) * topSpeed;
    }
    captain.faceX = dx;
    captain.faceY = dy;
  } else {
    // No keys: friction stops the captain quickly.
    captain.vx *= Math.pow(0.0001, dt);
    captain.vy *= Math.pow(0.0001, dt);
    if (Math.hypot(captain.vx, captain.vy) < 4) {
      captain.vx = 0;
      captain.vy = 0;
    }
  }

  // Stamina: sprint drains, anything else restores.
  if (wantSprint && (dx !== 0 || dy !== 0)) {
    captain.stamina = Math.max(0, captain.stamina - Derby.STAMINA_DRAIN * dt);
  } else {
    captain.stamina = Math.min(
      Derby.STAMINA_MAX, captain.stamina + Derby.STAMINA_REGEN * dt,
    );
  }

  captain.speed = Math.hypot(captain.vx, captain.vy);
  return captain.speed;
};

// A mouse click: aim at the opponent's goal and it is a shot; aim anywhere
// else and the ball is passed to the teammate nearest that direction.
// Clicking while the other team has the ball does nothing.
Derby.onMouseClick = function onMouseClick(x, y) {
  const state = Derby.state;
  if (state.phase !== 'play') return;
  const ball = state.ball;
  if (ball.owner !== state.captain) return;

  const fromX = ball.x;
  const fromY = ball.y;
  const p = Derby.PITCH;

  // Shooting: the click lands in the attacking third and close to the
  // goal line, or inside the right-hand goal mouth's lane.
  const nearGoal =
    x > p.x1 - 190 && y > p.goalMouthTop - 70 && y < p.goalMouthBottom + 70;
  if (nearGoal) {
    const goalY = p.centreY + (y - p.centreY) * 0.35;
    const dx = p.x1 - fromX;
    const dy = goalY - fromY;
    const dist = Math.hypot(dx, dy);
    Derby.kickBall(dx / dist, dy / dist, 620, 26);
    state.lastAction = 'shot';
    return;
  }

  // Passing: the teammate whose direction from the ball best matches the
  // click, preferring one ahead of the ball over one behind it.
  const clickDx = x - fromX;
  const clickDy = y - fromY;
  const clickLen = Math.hypot(clickDx, clickDy);
  if (clickLen < 8) return;
  const cx = clickDx / clickLen;
  const cy = clickDy / clickLen;

  let best = null;
  let bestScore = -Infinity;
  for (const mate of state.players) {
    if (mate.team !== 'blue' || mate === state.captain) continue;
    const mx = mate.x - fromX;
    const my = mate.y - fromY;
    const mLen = Math.hypot(mx, my);
    if (mLen < 12) continue;
    const align = (mx * cx + my * cy) / mLen;
    const score = align * 2 - mLen / 500;
    if (score > bestScore) {
      bestScore = score;
      best = mate;
    }
  }
  if (best && bestScore > -0.4) {
    const dx = best.x - fromX;
    const dy = best.y - fromY;
    const dist = Math.hypot(dx, dy);
    // Lead the pass: aim where the teammate will be, not where they are.
    const lead = 0.25;
    const tx = best.x + best.vx * lead;
    const ty = best.y + best.vy * lead;
    const tdx = tx - fromX;
    const tdy = ty - fromY;
    const tLen = Math.hypot(tdx, tdy);
    const power = Math.min(560, 260 + dist * 0.9);
    Derby.kickBall(tdx / tLen, tdy / tLen, power, 0);
    state.lastAction = 'pass';
    state.passTarget = best;
  }
};

// Switch control to the blue outfielder nearest the ball (Tab key).
// Keepers are never switched to: they hold their line by AI.
Derby.switchPlayer = function switchPlayer() {
  const state = Derby.state;
  if (state.phase !== 'play') return;
  let best = null;
  let bestDist = Infinity;
  for (const player of state.players) {
    if (player.team !== 'blue' || player.role === 'keeper') continue;
    const d = Math.hypot(player.x - state.ball.x, player.y - state.ball.y);
    if (d < bestDist) {
      bestDist = d;
      best = player;
    }
  }
  if (best) {
    state.captain = best;
    state.lastAction = 'switch';
  }
};

// When Blue wins the ball back, control jumps to the nearest outfielder
// so the player is never left steering someone far from the play.
Derby.autoSwitchToBall = function autoSwitchToBall() {
  const state = Derby.state;
  if (state.ball.owner && state.ball.owner.team === 'blue') {
    state.captain = state.ball.owner;
  } else {
    Derby.switchPlayer();
  }
};
