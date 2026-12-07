// Derby at Dusk — team AI: formations, supporting runs, pressing and
// tackling, keeper positioning and dives. Plain classic script, no modules.
'use strict';

// Base speed of an AI outfielder; keepers are quicker over short dives.
Derby.AI_SPEED = 150;
Derby.AI_SPRINT = 200;
// How close a defender must get to win the ball. This must clear the
// 22 px the separation pass keeps between players, or nobody can tackle.
Derby.TACKLE_RANGE = 26;

// Kickoff formations. Blue attacks the right-hand goal, Red the left.
Derby.FORMATION = {
  blue: [
    { role: 'keeper', x: 104, y: 300, number: 1 },
    { role: 'defender', x: 245, y: 195, number: 4 },
    { role: 'defender', x: 245, y: 405, number: 5 },
    { role: 'midfield', x: 385, y: 300, number: 8 },
    { role: 'forward', x: 452, y: 300, number: 9 },
  ],
  red: [
    { role: 'keeper', x: 856, y: 300, number: 1 },
    { role: 'defender', x: 715, y: 195, number: 4 },
    { role: 'defender', x: 715, y: 405, number: 5 },
    { role: 'midfield', x: 640, y: 300, number: 8 },
    { role: 'forward', x: 545, y: 300, number: 9 },
  ],
};

// Build the ten players from the formations. The captain is Blue's
// number 9 forward; every player starts facing up the pitch.
Derby.createPlayers = function createPlayers() {
  const players = [];
  for (const team of ['blue', 'red']) {
    for (const spot of Derby.FORMATION[team]) {
      players.push({
        team,
        role: spot.role,
        number: spot.number,
        homeX: spot.x,
        homeY: spot.y,
        x: spot.x,
        y: spot.y,
        vx: 0,
        vy: 0,
        faceX: team === 'blue' ? 1 : -1,
        faceY: 0,
        speed: 0,
        stamina: Derby.STAMINA_MAX,
        tackleCooldown: 0,
      });
    }
  }
  return players;
};

// Return every player to its formation spot (kickoff reset).
Derby.placeFormation = function placeFormation(state, kickoffTeam) {
  for (const player of state.players) {
    player.x = player.homeX;
    player.y = player.homeY;
    player.vx = 0;
    player.vy = 0;
    player.faceX = player.team === 'blue' ? 1 : -1;
    player.faceY = 0;
    player.speed = 0;
    player.tackleCooldown = 0;
  }
};

// Steer a player toward a target at up to `speed`, with soft acceleration
// and a clamp that keeps everyone inside the pitch.
Derby.movePlayerToward = function movePlayerToward(player, tx, ty, speed, dt) {
  const dx = tx - player.x;
  const dy = ty - player.y;
  const dist = Math.hypot(dx, dy);
  if (dist < 3) {
    player.vx *= Math.pow(0.001, dt);
    player.vy *= Math.pow(0.001, dt);
  } else {
    player.vx += (dx / dist) * Derby.ACCEL * dt;
    player.vy += (dy / dist) * Derby.ACCEL * dt;
    const sp = Math.hypot(player.vx, player.vy);
    if (sp > speed) {
      player.vx = (player.vx / sp) * speed;
      player.vy = (player.vy / sp) * speed;
    }
    player.faceX = dx / dist;
    player.faceY = dy / dist;
  }
  player.x += player.vx * dt;
  player.y += player.vy * dt;
  const p = Derby.PITCH;
  player.x = Math.max(p.x0 + 12, Math.min(p.x1 - 12, player.x));
  player.y = Math.max(p.y0 + 12, Math.min(p.y1 - 12, player.y));
  player.speed = Math.hypot(player.vx, player.vy);
};

// Keep players from standing on top of each other. The ball carrier is
// exempt: the tackle, not a body-block, is how the ball is won, and the
// separation push would otherwise pin a carrier against its marker.
Derby.separatePlayers = function separatePlayers(state) {
  const players = state.players;
  for (let i = 0; i < players.length; i++) {
    for (let j = i + 1; j < players.length; j++) {
      const a = players[i];
      const b = players[j];
      if (a === state.ball.owner || b === state.ball.owner) continue;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dist = Math.hypot(dx, dy);
      if (dist > 0 && dist < 22) {
        // The human-controlled captain is never shoved: the other
        // player takes the whole push instead.
        const push = 22 - dist;
        const nx = dx / dist;
        const ny = dy / dist;
        if (a === state.captain) {
          b.x += nx * push;
          b.y += ny * push;
        } else if (b === state.captain) {
          a.x -= nx * push;
          a.y -= ny * push;
        } else {
          const half = push / 2;
          a.x -= nx * half;
          a.y -= ny * half;
          b.x += nx * half;
          b.y += ny * half;
        }
      }
    }
  }
};

// Blue teammates without the ball: make runs into space when Blue
// attacks, press the carrier when Red has it, chase a loose ball.
Derby.updateTeammates = function updateTeammates(state, dt) {
  const ball = state.ball;
  const carrier = ball.owner;
  for (const player of state.players) {
    if (player.team !== 'blue' || player === state.captain) continue;
    if (player.role === 'keeper') continue;
    player.tackleCooldown = Math.max(0, player.tackleCooldown - dt);

    if (!carrier) {
      // Loose ball: the nearest Blue outfielder chases it.
      const nearest = Derby.nearestTo(state, ball.x, ball.y, 'blue', 'outfield');
      if (player === nearest) {
        Derby.movePlayerToward(player, ball.x, ball.y, Derby.AI_SPRINT, dt);
      } else {
        Derby.movePlayerToward(player, player.homeX, player.homeY, Derby.AI_SPEED, dt);
      }
      continue;
    }
    if (carrier.team === 'blue') {
      // Attacking shape: push up the pitch, spread wide, offer a lane.
      const attackX = Math.min(
        Derby.PITCH.x1 - 40,
        player.homeX + 150 + (ball.x - Derby.PITCH.centreX) * 0.35,
      );
      const laneY = player.number === 4
        ? Math.max(Derby.PITCH.y0 + 40, ball.y - 130)
        : player.number === 5
          ? Math.min(Derby.PITCH.y1 - 40, ball.y + 130)
          : player.homeY + (ball.y - Derby.PITCH.centreY) * 0.3;
      Derby.movePlayerToward(player, attackX, laneY, Derby.AI_SPEED, dt);
    } else {
      // Defending: the nearest man presses, the rest fall goalside.
      const nearest = Derby.nearestTo(state, carrier.x, carrier.y, 'blue', 'outfield');
      if (player === nearest) {
        Derby.movePlayerToward(player, carrier.x, carrier.y, Derby.AI_SPRINT, dt);
        Derby.trySteal(player, carrier);
      } else {
        const goalX = Derby.PITCH.x0 + 60;
        const gx = carrier.x + (goalX - carrier.x) * 0.45;
        const gy = carrier.y + (Derby.PITCH.centreY - carrier.y) * 0.45;
        Derby.movePlayerToward(player, gx, gy, Derby.AI_SPEED, dt);
      }
    }
  }
};

// Red AI: chase and tackle when Blue has the ball, build an attack when
// Red has it, shoot when close to Blue's goal.
Derby.updateOpponents = function updateOpponents(state, dt) {
  const ball = state.ball;
  const carrier = ball.owner;
  const p = Derby.PITCH;
  for (const player of state.players) {
    if (player.team !== 'red' || player.role === 'keeper') continue;
    player.tackleCooldown = Math.max(0, player.tackleCooldown - dt);

    if (!carrier) {
      const nearest = Derby.nearestTo(state, ball.x, ball.y, 'red', 'outfield');
      if (player === nearest) {
        Derby.movePlayerToward(player, ball.x, ball.y, Derby.AI_SPRINT, dt);
      } else {
        Derby.movePlayerToward(player, player.homeX, player.homeY, Derby.AI_SPEED, dt);
      }
      continue;
    }
    if (carrier.team === 'blue') {
      // Press: nearest Red hunts the carrier, the rest cut the lanes.
      const nearest = Derby.nearestTo(state, carrier.x, carrier.y, 'red', 'outfield');
      if (player === nearest) {
        Derby.movePlayerToward(player, carrier.x, carrier.y, Derby.AI_SPRINT, dt);
        Derby.trySteal(player, carrier);
      } else {
        const goalX = p.x0 + 60;
        const gx = carrier.x + (goalX - carrier.x) * 0.4;
        const gy = carrier.y + (p.centreY - carrier.y) * 0.4;
        Derby.movePlayerToward(player, gx, gy, Derby.AI_SPEED, dt);
      }
      continue;
    }
    // Red has the ball.
    if (player === carrier) {
      // Dribble up the pitch toward Blue's goal; shoot from the box.
      const distToGoal = Math.hypot(p.x0 - player.x, p.centreY - player.y);
      if (distToGoal < 170) {
        // Shoot at the far corner of Blue's goal, low and hard.
        const aimY = p.centreY + (player.y < p.centreY ? 34 : -34);
        const dx = p.x0 - player.x;
        const dy = aimY - player.y;
        const len = Math.hypot(dx, dy);
        Derby.kickBall(dx / len, dy / len, 600, 22);
        state.lastAction = 'shot';
      } else if (Math.random() < dt * 0.25) {
        // Sometimes slip a pass to the furthest-forward teammate.
        const mate = Derby.furthestForward(state, 'red');
        if (mate && mate !== player) {
          const dx = mate.x - player.x;
          const dy = mate.y - player.y;
          const len = Math.hypot(dx, dy);
          if (len > 40) {
            Derby.kickBall(dx / len, dy / len, 380, 0);
            state.lastAction = 'pass';
          }
        }
      } else {
        Derby.movePlayerToward(player, p.x0 + 40, p.centreY, Derby.AI_SPEED, dt);
      }
    } else {
      // Support the carrier: run ahead into space.
      const attackX = Math.max(p.x0 + 40, player.homeX - 150);
      Derby.movePlayerToward(
        player, attackX, player.homeY + (ball.y - p.centreY) * 0.3, Derby.AI_SPEED, dt,
      );
    }
  }
};

// Keepers hold the line between the ball and their goal, shuffle across
// it, and dive at fast balls heading for their net.
Derby.updateKeepers = function updateKeepers(state, dt) {
  const ball = state.ball;
  const p = Derby.PITCH;
  for (const player of state.players) {
    if (player.role !== 'keeper') continue;
    const ownGoalX = player.team === 'blue' ? p.x0 : p.x1;
    const dir = player.team === 'blue' ? 1 : -1;
    const lineX = ownGoalX + dir * 26;

    // Track the ball's line to goal: stand where the shot would arrive.
    const t = Math.abs(ball.x - ownGoalX) < 1
      ? 0
      : (lineX - ownGoalX) / (ball.x - ownGoalX);
    const guardY = ball.y + (p.centreY - ball.y) * 0.25;
    const targetY = Math.max(
      p.goalMouthTop - 14,
      Math.min(p.goalMouthBottom + 14, guardY),
    );

    // Dive: a fast ball heading for this goal pulls the keeper off the line.
    const ballSpeed = Math.hypot(ball.vx, ball.vy);
    const headingHere = (player.team === 'blue' && ball.vx < -160)
      || (player.team === 'red' && ball.vx > 160);
    if (!ball.owner && ballSpeed > 260 && headingHere
      && Math.abs(ball.x - ownGoalX) < 320) {
      Derby.movePlayerToward(player, ball.x, ball.y, 320, dt);
    } else {
      Derby.movePlayerToward(player, lineX, targetY, 210, dt);
    }

    // A keeper who reaches a loose ball smothers it, then clears upfield.
    if (!ball.owner
      && Math.hypot(player.x - ball.x, player.y - ball.y) < Derby.BALL_PICKUP_RADIUS + 2) {
      ball.owner = player;
      ball.lastOwner = player;
      ball.lastTouch = player.team;
      ball.protectTimer = 0.6;
      const upX = player.team === 'blue' ? 1 : -1;
      Derby.kickBall(upX, (Math.random() - 0.5) * 0.6, 480, 18);
      state.lastAction = 'clearance';
    }
  }
};

// A defender next to the carrier can win the ball, unless the carrier
// has just trapped it (brief shield) or the tackler is cooling down.
Derby.trySteal = function trySteal(tackler, carrier) {
  const state = Derby.state;
  const ball = state.ball;
  if (ball.owner !== carrier) return;
  if (tackler.tackleCooldown > 0) return;
  if ((ball.protectTimer || 0) > 0) return;
  const dist = Math.hypot(tackler.x - carrier.x, tackler.y - carrier.y);
  if (dist < Derby.TACKLE_RANGE) {
    ball.owner = tackler;
    ball.lastOwner = tackler;
    ball.lastTouch = tackler.team;
    ball.protectTimer = 0.6;
    tackler.tackleCooldown = 0.9;
    carrier.tackleCooldown = 1.1;
    state.lastAction = 'tackle';
    if (tackler.team === 'blue') {
      Derby.autoSwitchToBall();
    }
  }
};

// Nearest player of a team to a point; 'outfield' skips the keeper.
Derby.nearestTo = function nearestTo(state, x, y, team, kind) {
  let best = null;
  let bestDist = Infinity;
  for (const player of state.players) {
    if (player.team !== team) continue;
    if (kind === 'outfield' && player.role === 'keeper') continue;
    const d = Math.hypot(player.x - x, player.y - y);
    if (d < bestDist) {
      bestDist = d;
      best = player;
    }
  }
  return best;
};

// The Red (or Blue) outfielder furthest toward the opponent's goal.
Derby.furthestForward = function furthestForward(state, team) {
  let best = null;
  let bestX = team === 'red' ? Infinity : -Infinity;
  for (const player of state.players) {
    if (player.team !== team || player.role === 'keeper') continue;
    if (team === 'red' && player.x < bestX) {
      bestX = player.x;
      best = player;
    }
    if (team === 'blue' && player.x > bestX) {
      bestX = player.x;
      best = player;
    }
  }
  return best;
};
