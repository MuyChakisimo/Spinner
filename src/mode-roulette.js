// Casino roulette: the wheel keeps turning; you choose when to release the ball.
// The ball circles the rim the other way, slows down, drops in, and rides the wheel
// until it stops. Its travel time and speed are random, so the landing spot is too.

import * as rng from './rng.js';
import { TAU } from './util.js';
import { fractionAt, angleOf } from './wheel-render.js';
import { getPocketSlices } from './model.js';
import { audio } from './audio.js';

const IDLE_SPEED = 0.7; // rad/s while waiting

export function createRouletteMode(stage, api) {
  let phase = 'idle';   // idle | rolling | settling | done
  let wheelSpeed = IDLE_SPEED;
  let ball = null;      // rolling: {a0, v0, T, t0}; settling: {f}

  function ballAngleAt(t) {
    // angular speed v0 * (1 - t/T)^1.6, integrated; ball moves counter-clockwise
    const p = 1.6, k = Math.min(1, t / ball.T);
    return ball.a0 - (ball.v0 * ball.T / (p + 1)) * (1 - Math.pow(1 - k, p + 1));
  }

  return {
    id: 'roulette',
    label: 'Casino Roulette',
    button: 'Release Ball',
    hint: 'The wheel is turning. Release the ball whenever you like.',
    layout: { wheel: 0.8, track: 0.97, pockets: 0.78 },
    slicesFor: (wheel) => getPocketSlices(wheel),
    get busy() { return phase === 'rolling' || phase === 'settling'; },

    enter() { this.reset(); },
    reset() { phase = 'idle'; ball = null; wheelSpeed = IDLE_SPEED; stage.wake(); },

    primary() {
      if (this.busy || !stage.slices.length) return;
      if (phase === 'done') { this.reset(); }
      phase = 'rolling';
      wheelSpeed = rng.range(2.2, 3.0);
      ball = { a0: -Math.PI / 2, v0: rng.range(9, 13), T: rng.range(3.6, 5.2), t0: performance.now() };
      stage.wake();
    },

    click() { this.primary(); },

    update(dt, now) {
      if (phase === 'idle') {
        stage.rotation += wheelSpeed * dt;
        return true;
      }
      if (phase === 'rolling' || phase === 'settling') {
        wheelSpeed = Math.max(0, wheelSpeed - dt * 0.5);
        stage.rotation += wheelSpeed * dt;
      }
      if (phase === 'rolling') {
        const t = (now - ball.t0) / 1000;
        if (t >= ball.T) {
          // Ball drops into a pocket: from here it moves with the wheel
          const f = fractionAt(ballAngleAt(ball.T), stage.rotation);
          ball = { f, landedAt: now };
          phase = 'settling';
          audio.thud();
        } else if (t > ball.T * 0.6 && rng.random() < dt * 8) {
          audio.tick(); // bouncing over the frets
        }
      }
      if (phase === 'settling' && wheelSpeed === 0) {
        phase = 'done';
        api.land(ball.f);
        return false;
      }
      return phase !== 'done';
    },

    drawOverlay(ctx, g) {
      if (!ball) return;
      let a, rad;
      if (phase === 'rolling') {
        const t = (performance.now() - ball.t0) / 1000;
        a = ballAngleAt(t);
        const k = Math.min(1, t / ball.T);
        const outer = (g.r + g.track) / 2, inner = g.r * 0.89;
        const drop = k < 0.65 ? 0 : (k - 0.65) / 0.35;
        const bounce = drop > 0 ? Math.abs(Math.sin(t * 22)) * (1 - drop) * g.r * 0.05 : 0;
        rad = outer + (inner - outer) * drop + bounce;
      } else {
        // Sit in the middle of the pocket (visual only; quick wheels keep the exact spot)
        const s = stage.slices.find((x) => ball.f >= x.start && ball.f < x.end);
        const f = s && !stage.quick ? (s.start + s.end) / 2 : ball.f;
        a = angleOf(f, stage.rotation);
        rad = g.r * 0.89;
      }
      const x = g.cx + Math.cos(a) * rad, y = g.cy + Math.sin(a) * rad;
      const br = g.r * 0.045;
      const grad = ctx.createRadialGradient(x - br * 0.4, y - br * 0.4, br * 0.1, x, y, br);
      grad.addColorStop(0, '#ffffff');
      grad.addColorStop(1, '#b9b9c4');
      ctx.save();
      ctx.shadowColor = 'rgba(0,0,0,0.6)';
      ctx.shadowBlur = 6;
      ctx.beginPath();
      ctx.arc(x, y, br, 0, TAU);
      ctx.fillStyle = grad;
      ctx.fill();
      ctx.restore();
    },
  };
}
