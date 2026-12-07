// Derby at Dusk — ball physics: dribble, kicks, friction, post bounces,
// goal detection and the kickoff reset. Plain classic script, no modules.
'use strict';

// How fast a loose ball slows down, and how high a shot can lift.
Derby.BALL_FRICTION = 0.55;
Derby.BALL_GRAVITY = 900;
Derby.BALL_PICKUP_RADIUS = 15;
Derby.POST_RADIUS = 5;

// Kick the ball in a unit direction with a power (px/s) and an optional
// upward lift (px/s). A kicked ball belongs to nobody until someone
// traps it.
Derby.kickBall = function kickBall(dx, dy, power, lift) {
  const ball = Derby.state.ball;
  ball.owner = null;
  ball.vx = dx * power;
  ball.vy = dy * power;
  ball.vz = lift || 0;
  ball.z = Math.max(ball.z || 0, 0);
  ball.freeTimer = 0.18;
};

// Advance the ball one frame. A carried ball rides at its owner's feet;
// a loose ball rolls, slows, bounces off the touchlines and the posts,
// and falls back to the grass after a lifted shot.
Derby.updateBall = function updateBall(dt) {
  const state = Derby.state;
  const ball = state.ball;
  const p = Derby.PITCH;

  if (ball.owner) {
    const carrier = ball.owner;
    ball.x = carrier.x + carrier.faceX * Derby.DRIBBLE_GAP;
    ball.y = carrier.y + carrier.faceY * Derby.DRIBBLE_GAP;
    ball.vx = carrier.vx;
    ball.vy = carrier.vy;
    ball.z = 0;
    ball.vz = 0;
    return;
  }

  ball.freeTimer = Math.max(0, (ball.freeTimer || 0) - dt);
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;

  // Rolling friction, stronger when the ball is on the grass.
  const drag = Math.exp(-Derby.BALL_FRICTION * dt * (ball.z > 1 ? 0.4 : 1));
  ball.vx *= drag;
  ball.vy *= drag;
  if (Math.hypot(ball.vx, ball.vy) < 6) {
    ball.vx = 0;
    ball.vy = 0;
  }

  // Lifted shots arc and bounce.
  if (ball.z > 0 || ball.vz !== 0) {
    ball.vz -= Derby.BALL_GRAVITY * dt;
    ball.z += ball.vz * dt;
    if (ball.z <= 0) {
      ball.z = 0;
      ball.vz = Math.abs(ball.vz) > 60 ? -ball.vz * 0.45 : 0;
    }
  }

  // Goal first: crossing the line inside the mouth is a goal, not a bounce.
  if (Derby.checkGoal()) return;

  // Posts: four circles the ball bounces off.
  const posts = [
    [p.x0, p.goalMouthTop],
    [p.x0, p.goalMouthBottom],
    [p.x1, p.goalMouthTop],
    [p.x1, p.goalMouthBottom],
  ];
  for (const [px, py] of posts) {
    const dx = ball.x - px;
    const dy = ball.y - py;
    const dist = Math.hypot(dx, dy);
    const min = 7 + Derby.POST_RADIUS;
    if (dist > 0 && dist < min && ball.z < 12) {
      const nx = dx / dist;
      const ny = dy / dist;
      const into = ball.vx * nx + ball.vy * ny;
      if (into < 0) {
        ball.vx -= 2 * into * nx;
        ball.vy -= 2 * into * ny;
        ball.vx *= 0.85;
        ball.vy *= 0.85;
      }
      ball.x = px + nx * min;
      ball.y = py + ny * min;
      state.lastAction = 'post';
    }
  }

  // Touchlines and the goal line outside the mouth: the ball bounces.
  // Inside the mouth the ball must be free to cross the line, because
  // checkGoal (which runs before this) scores it there; only the back
  // of the net stops it, as a safety net for a ball that got through.
  const inMouth = ball.y > p.goalMouthTop && ball.y < p.goalMouthBottom;
  if (ball.x < p.x0 + 7) {
    if (inMouth) {
      if (ball.x < p.x0 - p.goalDepth + 2) {
        ball.x = p.x0 - p.goalDepth + 2;
        ball.vx = Math.abs(ball.vx) * 0.6;
      }
    } else {
      ball.x = p.x0 + 7;
      ball.vx = Math.abs(ball.vx) * 0.6;
    }
  }
  if (ball.x > p.x1 - 7) {
    if (inMouth) {
      if (ball.x > p.x1 + p.goalDepth - 2) {
        ball.x = p.x1 + p.goalDepth - 2;
        ball.vx = -Math.abs(ball.vx) * 0.6;
      }
    } else {
      ball.x = p.x1 - 7;
      ball.vx = -Math.abs(ball.vx) * 0.6;
    }
  }
  if (ball.y < p.y0 + 7) {
    ball.y = p.y0 + 7;
    ball.vy = Math.abs(ball.vy) * 0.6;
  }
  if (ball.y > p.y1 - 7) {
    ball.y = p.y1 - 7;
    ball.vy = -Math.abs(ball.vy) * 0.6;
  }

  // A loose ball is trapped by the first player who reaches it.
  if (ball.freeTimer <= 0) {
    Derby.tryPickupBall();
  }
};

// Whoever reaches a loose ball first traps it; a tackle can only take it
// once the carrier's brief shield after a kick has worn off.
Derby.tryPickupBall = function tryPickupBall() {
  const state = Derby.state;
  const ball = state.ball;
  if (ball.owner) return;
  let best = null;
  let bestDist = Derby.BALL_PICKUP_RADIUS;
  for (const player of state.players) {
    if (player.tackleCooldown > 0) continue;
    const d = Math.hypot(player.x - ball.x, player.y - ball.y);
    if (d < bestDist) {
      bestDist = d;
      best = player;
    }
  }
  if (best) {
    const previousOwner = ball.lastOwner;
    ball.owner = best;
    ball.lastOwner = best;
    ball.lastTouch = best.team;
    // A fresh trap shields the carrier briefly from an instant tackle.
    ball.protectTimer = 0.6;
    if (previousOwner && previousOwner.team !== best.team) {
      // Possession changed hands: give Blue control of its nearest man.
      if (best.team === 'blue') {
        Derby.autoSwitchToBall();
      }
      state.lastAction = 'turnover';
    }
  }
};

// True when the ball has crossed a goal line inside the mouth: the score
// goes up, the crowd erupts, and the match pauses for the GOAL banner.
Derby.checkGoal = function checkGoal() {
  const state = Derby.state;
  const ball = state.ball;
  const p = Derby.PITCH;
  if (state.phase !== 'play') return false;
  const inMouth = ball.y > p.goalMouthTop + 2 && ball.y < p.goalMouthBottom - 2;
  if (!inMouth) return false;

  if (ball.x >= p.x1 + 4) {
    Derby.onGoalScored('blue');
    return true;
  }
  if (ball.x <= p.x0 - 4) {
    Derby.onGoalScored('red');
    return true;
  }
  return false;
};

Derby.onGoalScored = function onGoalScored(team) {
  const state = Derby.state;
  state.score[team] += 1;
  state.lastScorer = team;
  state.phase = 'goal';
  state.phaseTimer = 2.2;
  state.banner = team === 'blue' ? 'GOAL! Blue scores!' : 'GOAL! Red scores!';
  state.crowd = 1;
  state.lastAction = 'goal';
  // The ball rests in the net while the banner shows.
  state.ball.vx = 0;
  state.ball.vy = 0;
  state.ball.vz = 0;
};

// Kickoff: both teams back to formation, the ball at the centre spot,
// given to the team that conceded (or Blue at the start).
Derby.resetKickoff = function resetKickoff(kickoffTeam) {
  const state = Derby.state;
  const p = Derby.PITCH;
  Derby.placeFormation(state, kickoffTeam);
  state.ball.x = p.centreX;
  state.ball.y = p.centreY;
  state.ball.vx = 0;
  state.ball.vy = 0;
  state.ball.vz = 0;
  state.ball.z = 0;
  state.ball.owner = null;
  state.ball.freeTimer = 0.35;
  const kicker = state.players.find(
    (pl) => pl.team === kickoffTeam && pl.role === 'forward',
  );
  if (kicker) {
    kicker.x = p.centreX - (kickoffTeam === 'blue' ? 14 : -14);
    kicker.y = p.centreY;
    state.ball.owner = kicker;
    state.ball.lastOwner = kicker;
    state.ball.lastTouch = kickoffTeam;
    // The kicker cannot be tackled the instant the whistle goes.
    state.ball.protectTimer = 1.2;
    if (kickoffTeam === 'blue') {
      state.captain = kicker;
    }
  }
  state.phase = 'play';
  state.banner = '';
};
