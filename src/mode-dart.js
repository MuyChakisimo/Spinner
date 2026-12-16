// Dart throw: the wheel stays still.
//  - "player" aim: a crosshair drifts over the board; you choose when to throw, and
//    the dart wobbles a little so it is never fully precise. Throws off the board miss.
//  - "random" aim: the dart lands on a uniformly random point of the board.

import * as rng from './rng.js';
import { TAU } from './util.js';
import { fractionAt } from './wheel-render.js';
import { audio } from './audio.js';

const FLIGHT_MS = 380;

export function createDartMode(stage, api, settings) {
  let t = rng.range(0, 100);         // crosshair clock
  let fx = rng.range(0.9, 1.1), fy = rng.range(1.3, 1.6);
  let dart = null;                    // {x, y, t0, miss} in units of wheel radius
  let flying = false;

  const crosshair = () => ({
    x: Math.sin(t * fx) * 0.92,
    y: Math.sin(t * fy + 1.3) * 0.92,
  });

  return {
    id: 'dart',
    label: 'Dart Throw',
    get button() { return settings.dartAim === 'random' ? 'Throw (random)' : 'Throw'; },
    get hint() {
      return settings.dartAim === 'random'
        ? 'The dart lands somewhere random on the board.'
        : 'Time your throw: click the board, press Space, or hit Throw.';
    },
    layout: { wheel: 0.9 },
    get busy() { return flying; },

    enter() { dart = null; },
    reset() { dart = null; },

    primary() {
      if (flying || !stage.slices.length) return;
      let p;
      if (settings.dartAim === 'random') {
        const r = Math.sqrt(rng.random()) * 0.98; // sqrt = uniform over the area
        const a = rng.random() * TAU;
        p = { x: Math.cos(a) * r, y: Math.sin(a) * r };
      } else {
        const c = crosshair();
        p = { x: c.x + rng.gaussian() * 0.05, y: c.y + rng.gaussian() * 0.05 };
      }
      dart = { ...p, t0: performance.now(), miss: Math.hypot(p.x, p.y) > 1 };
      flying = true;
      stage.wake();
    },

    click() { this.primary(); },

    update(dt, now) {
      if (settings.dartAim !== 'random') t += dt * 1.1;
      if (flying && now - dart.t0 >= FLIGHT_MS) {
        flying = false;
        audio.thud();
        if (dart.miss) {
          api.miss('Missed the board! Throw again.');
        } else {
          const angle = Math.atan2(dart.y, dart.x);
          api.land(fractionAt(angle, stage.rotation));
        }
      }
      return settings.dartAim !== 'random' || flying;
    },

    drawOverlay(ctx, g) {
      const R = g.r;
      if (settings.dartAim !== 'random' && !flying) {
        const c = crosshair();
        const x = g.cx + c.x * R, y = g.cy + c.y * R;
        ctx.save();
        ctx.strokeStyle = '#fff';
        ctx.shadowColor = 'rgba(0,0,0,0.9)';
        ctx.shadowBlur = 4;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(x, y, R * 0.06, 0, TAU);
        ctx.moveTo(x - R * 0.1, y); ctx.lineTo(x + R * 0.1, y);
        ctx.moveTo(x, y - R * 0.1); ctx.lineTo(x, y + R * 0.1);
        ctx.stroke();
        ctx.restore();
      }
      if (dart) {
        const k = Math.min(1, (performance.now() - dart.t0) / FLIGHT_MS);
        const scale = 1 + (1 - k) * 2.5; // flies in from "the camera"
        const x = g.cx + dart.x * R, y = g.cy + dart.y * R;
        ctx.save();
        ctx.translate(x, y);
        ctx.scale(scale, scale);
        // shaft + flights, pointing toward the board
        ctx.rotate(-0.6);
        ctx.fillStyle = '#d33';
        ctx.beginPath();
        ctx.moveTo(0, 0); ctx.lineTo(R * 0.05, -R * 0.02); ctx.lineTo(R * 0.13, -R * 0.02);
        ctx.lineTo(R * 0.13, R * 0.02); ctx.lineTo(R * 0.05, R * 0.02); ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#ffd166';
        ctx.beginPath();
        ctx.moveTo(R * 0.12, 0); ctx.lineTo(R * 0.2, -R * 0.06); ctx.lineTo(R * 0.2, R * 0.06); ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#222';
        ctx.beginPath(); ctx.arc(0, 0, R * 0.012, 0, TAU); ctx.fill();
        ctx.restore();
      }
    },
  };
}
