// Derby at Dusk — scoreboard, match clock, goal banner and the full-time
// result screen. Plain classic script, no modules.
'use strict';

// A full match lasts three minutes of game time.
Derby.MATCH_LENGTH = 180;

// Advance the clock one frame. The clock only runs while the ball is in
// play; goal celebrations pause it. At 0:00 the whistle blows.
Derby.tickClock = function tickClock(dt) {
  const state = Derby.state;
  // Crowd excitement always fades back to a murmur.
  state.crowd = Math.max(0, state.crowd - dt * 0.25);
  state.ball.protectTimer = Math.max(0, (state.ball.protectTimer || 0) - dt);

  if (state.phase === 'goal') {
    state.phaseTimer -= dt;
    if (state.phaseTimer <= 0) {
      // The team that conceded kicks off again.
      const conceded = state.lastScorer === 'blue' ? 'red' : 'blue';
      Derby.resetKickoff(conceded);
    }
    return;
  }
  if (state.phase !== 'play') return;

  state.clock -= dt;
  if (state.clock <= 0) {
    state.clock = 0;
    Derby.endMatch();
  }
};

// The whistle: freeze play, work out the result line, show the screen.
Derby.endMatch = function endMatch() {
  const state = Derby.state;
  state.phase = 'fulltime';
  state.banner = '';
  const b = state.score.blue;
  const r = state.score.red;
  if (b > r) {
    state.result = `FULL TIME — Blue ${b}, Red ${r} — Blue win the derby!`;
    state.resultDetail = 'The floodlights belong to Blue tonight.';
  } else if (r > b) {
    state.result = `FULL TIME — Blue ${b}, Red ${r} — Red win the derby!`;
    state.resultDetail = 'Red silence the home crowd at the death.';
  } else {
    state.result = `FULL TIME — Blue ${b}, Red ${r} — honours even.`;
    state.resultDetail = 'A derby shared, a point apiece under the lights.';
  }
  state.crowd = 0.8;
  const button = document.getElementById('restart-button');
  if (button) button.style.display = 'block';
};

// Scoreboard, drawn on the canvas so it is in every screenshot:
// team names, the score, and the clock counting down.
Derby.renderScoreboard = function renderScoreboard(ctx) {
  const state = Derby.state;
  const cx = Derby.WIDTH / 2;
  const top = 6;

  // Board plate.
  ctx.fillStyle = 'rgba(10, 14, 32, 0.88)';
  ctx.strokeStyle = '#ffd23f';
  ctx.lineWidth = 2;
  Derby.roundRect(ctx, cx - 190, top, 380, 56, 10);
  ctx.fill();
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  // Team names and score.
  ctx.font = 'bold 20px sans-serif';
  ctx.fillStyle = '#7fb0ff';
  ctx.fillText('BLUE', cx - 128, top + 20);
  ctx.fillStyle = '#ff8a8a';
  ctx.fillText('RED', cx + 128, top + 20);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 26px sans-serif';
  ctx.fillText(
    `${state.score.blue} — ${state.score.red}`, cx, top + 20,
  );

  // Clock underneath the score, turning red in the last 30 seconds.
  const seconds = Math.max(0, Math.ceil(state.clock));
  const mm = Math.floor(seconds / 60);
  const ss = String(seconds % 60).padStart(2, '0');
  ctx.font = 'bold 17px monospace';
  ctx.fillStyle = seconds <= 30 ? '#ff6b6b' : '#ffe9a8';
  ctx.fillText(`${mm}:${ss}`, cx, top + 44);

  // Match label at the board's edge.
  ctx.font = '11px sans-serif';
  ctx.fillStyle = '#c8d0ea';
  ctx.fillText('DERBY AT DUSK', cx - 128, top + 44);
  ctx.fillText(state.phase === 'play' ? 'LIVE' : state.phase.toUpperCase(), cx + 128, top + 44);

  // Captain's stamina bar, bottom-left, so sprinting is a real choice.
  Derby.renderStamina(ctx, state);
};

Derby.renderStamina = function renderStamina(ctx, state) {
  const captain = state.captain;
  if (!captain) return;
  const x = 16;
  const y = Derby.HEIGHT - 26;
  ctx.fillStyle = 'rgba(10, 14, 32, 0.75)';
  Derby.roundRect(ctx, x - 6, y - 6, 168, 20, 6);
  ctx.fill();
  ctx.fillStyle = '#2c3a5e';
  ctx.fillRect(x, y, 120, 8);
  ctx.fillStyle = captain.stamina > 25 ? '#4ade80' : '#f87171';
  ctx.fillRect(x, y, 120 * (captain.stamina / Derby.STAMINA_MAX), 8);
  ctx.fillStyle = '#c8d0ea';
  ctx.font = '11px sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('SPRINT', x + 126, y + 4);
};

// The big centre banner: GOAL! on a score, and nothing the rest of the time.
Derby.renderBanner = function renderBanner(ctx) {
  const state = Derby.state;
  if (state.phase === 'goal' && state.banner) {
    const cx = Derby.WIDTH / 2;
    const cy = Derby.HEIGHT / 2 - 40;
    ctx.fillStyle = 'rgba(10, 14, 32, 0.82)';
    Derby.roundRect(ctx, cx - 230, cy - 42, 460, 84, 14);
    ctx.fill();
    ctx.strokeStyle = '#ffd23f';
    ctx.lineWidth = 3;
    Derby.roundRect(ctx, cx - 230, cy - 42, 460, 84, 14);
    ctx.stroke();
    ctx.fillStyle = '#ffd23f';
    ctx.font = 'bold 44px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(state.banner, cx, cy);
  }
  if (state.phase === 'fulltime') {
    Derby.renderResultScreen(ctx);
  }
};

// Full-time screen: the result line over a dimmed pitch, with the final
// score big enough to read at a glance.
Derby.renderResultScreen = function renderResultScreen(ctx) {
  const state = Derby.state;
  ctx.fillStyle = 'rgba(8, 10, 26, 0.78)';
  ctx.fillRect(0, 0, Derby.WIDTH, Derby.HEIGHT);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffd23f';
  ctx.font = 'bold 34px sans-serif';
  ctx.fillText('FULL TIME', Derby.WIDTH / 2, 190);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 30px sans-serif';
  ctx.fillText(state.result || '', Derby.WIDTH / 2, 245);
  ctx.fillStyle = '#c8d0ea';
  ctx.font = '19px sans-serif';
  ctx.fillText(state.resultDetail || '', Derby.WIDTH / 2, 285);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 52px sans-serif';
  ctx.fillText(
    `Blue ${state.score.blue} — ${state.score.red} Red`,
    Derby.WIDTH / 2, 360,
  );
  ctx.fillStyle = '#9aa5c8';
  ctx.font = '15px sans-serif';
  ctx.fillText(
    'Press R or the button below to play the derby again.',
    Derby.WIDTH / 2, 420,
  );
};

// Rounded-rectangle helper shared by the HUD pieces.
Derby.roundRect = function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
};
