// Derby at Dusk — pitch, goals, teams and ball rendering (canvas 2D).
// All art is drawn in code; no image assets, no network.
'use strict';

window.Derby = window.Derby || {};

// Logical canvas size. The page scales the canvas with CSS; the game
// always draws in this coordinate space.
Derby.WIDTH = 960;
Derby.HEIGHT = 600;

// Pitch geometry, shared by the physics, AI and rendering code.
Derby.PITCH = {
  x0: 70,
  y0: 78,
  x1: 890,
  y1: 522,
  goalMouthTop: 245,
  goalMouthBottom: 355,
  goalDepth: 26,
  centreX: 480,
  centreY: 300,
};

// Team kits: shirts that read apart at a glance, even shrunk.
Derby.KITS = {
  blue: { shirt: '#2f6df6', trim: '#bcd4ff', shorts: '#16265e', name: 'Blue' },
  red: { shirt: '#e5484d', trim: '#ffd2d2', shorts: '#5e1616', name: 'Red' },
};

// How far the ball sits ahead of its carrier while dribbling.
Derby.DRIBBLE_GAP = 16;

function stripeColour(index) {
  return index % 2 === 0 ? '#3f9e4d' : '#378f45';
}

// The dusk stands, the floodlit grass and every painted line.
Derby.paintPitch = function paintPitch(ctx) {
  const p = Derby.PITCH;

  // Night stands around the pitch.
  const sky = ctx.createLinearGradient(0, 0, 0, Derby.HEIGHT);
  sky.addColorStop(0, '#1b2340');
  sky.addColorStop(0.55, '#232c52');
  sky.addColorStop(1, '#141a33');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, Derby.WIDTH, Derby.HEIGHT);

  // Floodlight glow from the four corners.
  const glow = ctx.createRadialGradient(
    p.centreX, p.centreY, 60, p.centreX, p.centreY, 620,
  );
  glow.addColorStop(0, 'rgba(255, 244, 190, 0.20)');
  glow.addColorStop(1, 'rgba(255, 244, 190, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, Derby.WIDTH, Derby.HEIGHT);

  // Striped grass, ten vertical mowing stripes.
  const stripeW = (p.x1 - p.x0) / 10;
  for (let i = 0; i < 10; i++) {
    ctx.fillStyle = stripeColour(i);
    ctx.fillRect(p.x0 + i * stripeW, p.y0, stripeW + 1, p.y1 - p.y0);
  }

  // Grass edging and the touchline.
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
  ctx.lineWidth = 3;
  ctx.strokeRect(p.x0, p.y0, p.x1 - p.x0, p.y1 - p.y0);

  // Halfway line and centre circle.
  ctx.beginPath();
  ctx.moveTo(p.centreX, p.y0);
  ctx.lineTo(p.centreX, p.y1);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(p.centreX, p.centreY, 62, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
  ctx.beginPath();
  ctx.arc(p.centreX, p.centreY, 4, 0, Math.PI * 2);
  ctx.fill();

  // Penalty areas, six-yard boxes and penalty spots, both ends.
  Derby.paintPenaltyArea(ctx, p.x0, 1);
  Derby.paintPenaltyArea(ctx, p.x1, -1);

  // Corner arcs.
  ctx.lineWidth = 2;
  const corners = [
    [p.x0, p.y0, 0],
    [p.x1, p.y0, Math.PI / 2],
    [p.x1, p.y1, Math.PI],
    [p.x0, p.y1, -Math.PI / 2],
  ];
  for (const [cx, cy, start] of corners) {
    ctx.beginPath();
    ctx.arc(cx, cy, 14, start, start + Math.PI / 2);
    ctx.stroke();
  }

  // The crowd: dots in the stands that bounce when excited.
  Derby.paintCrowd(ctx);
};

Derby.paintPenaltyArea = function paintPenaltyArea(ctx, edgeX, dir) {
  const p = Derby.PITCH;
  const boxW = 118;
  const boxH = 250;
  const sixW = 52;
  const sixH = 150;
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
  const boxX = dir > 0 ? edgeX : edgeX - boxW;
  ctx.strokeRect(boxX, p.centreY - boxH / 2, boxW, boxH);
  const sixX = dir > 0 ? edgeX : edgeX - sixW;
  ctx.strokeRect(sixX, p.centreY - sixH / 2, sixW, sixH);
  // Penalty spot and arc.
  const spotX = edgeX + dir * 82;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
  ctx.beginPath();
  ctx.arc(spotX, p.centreY, 3.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(spotX, p.centreY, 44, dir > 0 ? -0.9 : Math.PI - 0.9, dir > 0 ? 0.9 : Math.PI + 0.9);
  ctx.stroke();
};

// Both goals: white frames, net mesh, and posts the ball can bounce off.
Derby.paintGoals = function paintGoals(ctx) {
  const p = Derby.PITCH;
  Derby.paintGoal(ctx, p.x0, -1);
  Derby.paintGoal(ctx, p.x1, 1);
};

Derby.paintGoal = function paintGoal(ctx, edgeX, dir) {
  const p = Derby.PITCH;
  const top = p.goalMouthTop;
  const bottom = p.goalMouthBottom;
  const outerX = edgeX + dir * p.goalDepth;

  // Net: pale mesh inside the frame.
  ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
  ctx.fillRect(
    Math.min(edgeX, outerX), top, p.goalDepth, bottom - top,
  );
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
  ctx.lineWidth = 1;
  for (let y = top + 10; y < bottom; y += 10) {
    ctx.beginPath();
    ctx.moveTo(Math.min(edgeX, outerX), y);
    ctx.lineTo(Math.max(edgeX, outerX), y);
    ctx.stroke();
  }
  for (let x = Math.min(edgeX, outerX) + 8; x < Math.max(edgeX, outerX); x += 8) {
    ctx.beginPath();
    ctx.moveTo(x, top);
    ctx.lineTo(x, bottom);
    ctx.stroke();
  }

  // Frame and posts.
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(edgeX, top);
  ctx.lineTo(outerX, top);
  ctx.lineTo(outerX, bottom);
  ctx.lineTo(edgeX, bottom);
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(edgeX, top, 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(edgeX, bottom, 5, 0, Math.PI * 2);
  ctx.fill();
};

// The two 5-a-side teams: keepers in yellow, outfielders in team kits,
// the player-controlled captain ringed in gold.
Derby.paintTeams = function paintTeams(ctx, state) {
  for (const player of state.players) {
    Derby.paintPlayer(ctx, player, state);
  }
};

Derby.paintPlayer = function paintPlayer(ctx, player, state) {
  const kit = player.team === 'blue' ? Derby.KITS.blue : Derby.KITS.red;
  const isCaptain = state.captain === player;
  const isKeeper = player.role === 'keeper';

  // Soft shadow under the boots.
  ctx.fillStyle = 'rgba(0, 0, 0, 0.25)';
  ctx.beginPath();
  ctx.ellipse(player.x, player.y + 11, 12, 4, 0, 0, Math.PI * 2);
  ctx.fill();

  // Captain's ring so the eye finds its player at once.
  if (isCaptain) {
    ctx.strokeStyle = '#ffd23f';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(player.x, player.y, 17, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Body: shirt circle, shorts arc, head.
  ctx.fillStyle = isKeeper ? '#f5c518' : kit.shirt;
  ctx.strokeStyle = isKeeper ? '#8a6d00' : kit.shorts;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(player.x, player.y, 12, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = isKeeper ? '#fff3b0' : kit.trim;
  ctx.beginPath();
  ctx.arc(player.x, player.y - 3, 5, 0, Math.PI * 2);
  ctx.fill();

  // Shirt number, so teammates are told apart.
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 9px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(player.number), player.x, player.y + 1);

  // Sprinting players lean: a short motion tick behind them.
  if (player.speed > 170) {
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(player.x - player.vx * 0.06, player.y - player.vy * 0.06);
    ctx.lineTo(player.x - player.vx * 0.12, player.y - player.vy * 0.12);
    ctx.stroke();
  }
};

// The ball: white with black patches, a shadow that lifts when it flies.
Derby.paintBall = function paintBall(ctx, state) {
  const ball = state.ball;
  const lift = ball.z || 0;

  ctx.fillStyle = 'rgba(0, 0, 0, 0.3)';
  ctx.beginPath();
  ctx.ellipse(ball.x, ball.y + 6, 7 - lift * 0.06, 3, 0, 0, Math.PI * 2);
  ctx.fill();

  const bx = ball.x;
  const by = ball.y - lift;
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#222222';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(bx, by, 7, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#222222';
  ctx.beginPath();
  ctx.arc(bx, by, 2.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(bx - 4, by - 3, 1.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(bx + 4, by - 3, 1.4, 0, Math.PI * 2);
  ctx.fill();

  // A faint trail when the ball travels fast, so it reads at speed.
  const speed = Math.hypot(ball.vx, ball.vy);
  if (speed > 260) {
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(bx - ball.vx * 0.05, by - ball.vy * 0.05);
    ctx.lineTo(bx - ball.vx * 0.1, by - ball.vy * 0.1);
    ctx.stroke();
  }
};

// Stands crowd: two rows of coloured dots above and below the pitch.
// `state.crowd` (0..1) is the excitement; a goal makes them jump.
Derby.paintCrowd = function paintCrowd(ctx) {
  const p = Derby.PITCH;
  const cols = ['#e8b4b8', '#a8c8e8', '#f2e2a4', '#b8e0b8', '#d8b8e8'];
  const excitement = (window.Derby.state && window.Derby.state.crowd) || 0;
  for (let row = 0; row < 2; row++) {
    const yBase = row === 0 ? 34 : Derby.HEIGHT - 30;
    for (let i = 0; i < 46; i++) {
      const x = 30 + i * 19 + (row % 2) * 9;
      const jump = excitement * 6 * Math.abs(Math.sin(i * 1.7 + Date.now() / 90));
      ctx.fillStyle = cols[(i + row * 3) % cols.length];
      ctx.beginPath();
      ctx.arc(x, yBase - jump, 4.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // Floodlight masts in the corners.
  ctx.strokeStyle = '#9aa5c8';
  ctx.lineWidth = 3;
  const masts = [[26, 26], [Derby.WIDTH - 26, 26], [26, Derby.HEIGHT - 26], [Derby.WIDTH - 26, Derby.HEIGHT - 26]];
  for (const [mx, my] of masts) {
    ctx.beginPath();
    ctx.moveTo(mx, my + 14);
    ctx.lineTo(mx, my - 6);
    ctx.stroke();
    ctx.fillStyle = '#ffe9a8';
    ctx.fillRect(mx - 8, my - 12, 16, 7);
  }
};
