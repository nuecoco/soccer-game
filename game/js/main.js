// Derby at Dusk — wiring: state, input, the game loop and the scripted
// screenshot states (?shot=cover|attack|goal|fulltime). Classic script.
'use strict';

// The one shared state object every module reads and writes.
Derby.createState = function createState() {
  const players = Derby.createPlayers();
  const captain = players.find(
    (p) => p.team === 'blue' && p.role === 'forward',
  );
  return {
    players,
    captain,
    ball: {
      x: Derby.PITCH.centreX,
      y: Derby.PITCH.centreY,
      vx: 0,
      vy: 0,
      vz: 0,
      z: 0,
      owner: null,
      lastOwner: null,
      lastTouch: null,
      freeTimer: 0,
      protectTimer: 0,
    },
    score: { blue: 0, red: 0 },
    clock: Derby.MATCH_LENGTH,
    phase: 'play',
    phaseTimer: 0,
    banner: '',
    result: '',
    resultDetail: '',
    lastScorer: null,
    lastAction: '',
    passTarget: null,
    crowd: 0,
    paused: false,
  };
};

// Fresh match: new state, Blue kicking off, the restart button hidden.
Derby.resetMatch = function resetMatch() {
  Derby.state = Derby.createState();
  const button = document.getElementById('restart-button');
  if (button) button.style.display = 'none';
  Derby.resetKickoff('blue');
  Derby.applyShotState();
};

// The four staged states the screenshots are taken from. Each is the
// game's own code arranging a real match situation, then rendering it.
Derby.applyShotState = function applyShotState() {
  const params = new URLSearchParams(window.location.search);
  const shot = params.get('shot');
  if (!shot) return;
  const state = Derby.state;
  const p = Derby.PITCH;

  if (shot === 'attack') {
    // Captain dribbling at the edge of the box, Red closing in.
    const captain = state.captain;
    captain.x = 690;
    captain.y = 300;
    captain.faceX = 1;
    captain.faceY = 0;
    state.ball.owner = captain;
    const redMid = state.players.find((pl) => pl.team === 'red' && pl.role === 'midfield');
    if (redMid) { redMid.x = 740; redMid.y = 285; }
    const redDef = state.players.find((pl) => pl.team === 'red' && pl.role === 'defender' && pl.number === 4);
    if (redDef) { redDef.x = 770; redDef.y = 340; }
    const blueMid = state.players.find((pl) => pl.team === 'blue' && pl.role === 'midfield');
    if (blueMid) { blueMid.x = 600; blueMid.y = 230; }
  } else if (shot === 'goal') {
    // The ball is in the net, the GOAL banner is up, the board reads 1-0.
    state.score.blue = 1;
    state.clock = 131;
    state.ball.x = p.x1 + 12;
    state.ball.y = 300;
    state.ball.owner = null;
    state.ball.vx = 0;
    state.ball.vy = 0;
    state.phase = 'goal';
    state.phaseTimer = 2.2;
    state.banner = 'GOAL! Blue scores!';
    state.crowd = 1;
    state.lastScorer = 'blue';
    const captain = state.captain;
    captain.x = 800;
    captain.y = 300;
    captain.faceX = 1;
    captain.faceY = 0;
  } else if (shot === 'fulltime') {
    // The whistle has gone: Blue 2, Red 1 on the result screen.
    state.score.blue = 2;
    state.score.red = 1;
    state.clock = 0;
    Derby.endMatch();
  }
  // 'cover' needs nothing: plain kickoff, 0-0, 3:00 on the clock.
};

// Keyboard state shared with the controls module.
Derby.keys = { up: false, down: false, left: false, right: false, sprint: false };

Derby.keyToField = function keyToField(key) {
  switch (key) {
    case 'ArrowUp':
    case 'w':
    case 'W':
      return 'up';
    case 'ArrowDown':
    case 's':
    case 'S':
      return 'down';
    case 'ArrowLeft':
    case 'a':
    case 'A':
      return 'left';
    case 'ArrowRight':
    case 'd':
    case 'D':
      return 'right';
    case 'Shift':
      return 'sprint';
    default:
      return null;
  }
};

Derby.init = function init() {
  const canvas = document.getElementById('game-canvas');
  const ctx = canvas.getContext('2d');
  Derby.canvas = canvas;
  Derby.ctx = ctx;

  Derby.resetMatch();

  window.addEventListener('keydown', (event) => {
    const field = Derby.keyToField(event.key);
    if (field) {
      Derby.keys[field] = true;
      event.preventDefault();
      return;
    }
    if (event.key === 'Tab') {
      event.preventDefault();
      Derby.switchPlayer();
    } else if (event.key === 'r' || event.key === 'R') {
      Derby.resetMatch();
    } else if (event.key === 'p' || event.key === 'P') {
      Derby.state.paused = !Derby.state.paused;
    }
  });
  window.addEventListener('keyup', (event) => {
    const field = Derby.keyToField(event.key);
    if (field) Derby.keys[field] = false;
  });

  // Mouse: a click on the canvas passes or shoots (see controls.js).
  canvas.addEventListener('mousedown', (event) => {
    const rect = canvas.getBoundingClientRect();
    const x = (event.clientX - rect.left) * (Derby.WIDTH / rect.width);
    const y = (event.clientY - rect.top) * (Derby.HEIGHT / rect.height);
    Derby.onMouseClick(x, y);
  });

  const restart = document.getElementById('restart-button');
  if (restart) {
    restart.addEventListener('click', () => Derby.resetMatch());
  }

  let last = performance.now();
  const frame = (now) => {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (!Derby.state.paused) {
      Derby.step(dt);
    }
    Derby.render();
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
};

// One simulation step: controls, AI, ball, clock.
Derby.step = function step(dt) {
  const state = Derby.state;
  if (state.phase === 'fulltime') return;

  if (state.phase === 'play') {
    Derby.moveCaptain(Derby.keys, dt);
    // The captain's velocity becomes position here; AI players move
    // themselves inside movePlayerToward.
    const captain = state.captain;
    if (captain) {
      captain.x += captain.vx * dt;
      captain.y += captain.vy * dt;
      const p = Derby.PITCH;
      captain.x = Math.max(p.x0 + 12, Math.min(p.x1 - 12, captain.x));
      captain.y = Math.max(p.y0 + 12, Math.min(p.y1 - 12, captain.y));
    }
    Derby.updateTeammates(state, dt);
    Derby.updateOpponents(state, dt);
    Derby.updateKeepers(state, dt);
    Derby.separatePlayers(state);
    Derby.updateBall(dt);
  }
  Derby.tickClock(dt);
};

// One rendered frame: pitch, goals, teams, ball, scoreboard, banner.
Derby.render = function render() {
  const ctx = Derby.ctx;
  const state = Derby.state;
  ctx.clearRect(0, 0, Derby.WIDTH, Derby.HEIGHT);
  Derby.paintPitch(ctx);
  Derby.paintGoals(ctx);
  Derby.paintTeams(ctx, state);
  Derby.paintBall(ctx, state);
  Derby.renderScoreboard(ctx);
  Derby.renderBanner(ctx);
};

document.addEventListener('DOMContentLoaded', Derby.init);
