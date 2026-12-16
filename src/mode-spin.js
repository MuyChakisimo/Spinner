// Classic wheel spin: the landing position is drawn uniformly at random, then the
// wheel animates to it. A fixed pointer at the top shows the result.

import * as rng from './rng.js';
import { TAU, mod } from './util.js';
import { fractionAt } from './wheel-render.js';
import { audio } from './audio.js';

const easeOutQuart = (t) => 1 - Math.pow(1 - t, 4);

export function createSpinMode(stage, api) {
  let anim = null;
  let lastSlice = -1;
  let flap = 0; // pointer kick when crossing a slice edge

  function sliceIndexAtPointer() {
    const f = fractionAt(-Math.PI / 2, stage.rotation);
    return stage.slices.findIndex((s) => f >= s.start && f < s.end);
  }

  return {
    id: 'spin',
    label: 'Spin the Wheel',
    button: 'Spin',
    hint: 'Click the wheel, press Space, or hit Spin.',
    layout: { wheel: 0.88 },
    get busy() { return !!anim; },

    primary() {
      if (anim || !stage.slices.length) return;
      const target = rng.random(); // the result, chosen fairly
      const from = stage.rotation;
      const want = mod(-target * TAU, TAU);
      let delta = want - mod(from, TAU);
      if (delta < 0) delta += TAU;
      const turns = 5 + rng.int(3);
      anim = { from, to: from + delta + turns * TAU, t0: performance.now(), dur: rng.range(4200, 5600), target };
      lastSlice = sliceIndexAtPointer();
      stage.wake();
    },

    click() { this.primary(); },

    update(dt, now) {
      flap = Math.max(0, flap - dt * 6);
      if (!anim) return flap > 0;
      const t = Math.min(1, (now - anim.t0) / anim.dur);
      stage.rotation = anim.from + (anim.to - anim.from) * easeOutQuart(t);
      const idx = sliceIndexAtPointer();
      if (idx !== lastSlice) { lastSlice = idx; audio.tick(); flap = 1; }
      if (t >= 1) {
        const target = anim.target;
        stage.rotation = mod(anim.to, TAU);
        anim = null;
        api.land(target);
        return flap > 0;
      }
      return true;
    },

    drawOverlay(ctx, g) {
      // Pointer at the top, kicked sideways a little when it hits a slice edge
      const tipY = g.cy - g.r + g.r * 0.1;
      const baseY = g.cy - g.r - g.r * 0.08;
      const w = g.r * 0.075;
      ctx.save();
      ctx.translate(g.cx, baseY);
      ctx.rotate(-flap * 0.35);
      ctx.beginPath();
      ctx.moveTo(-w, 0);
      ctx.lineTo(w, 0);
      ctx.lineTo(0, tipY - baseY);
      ctx.closePath();
      ctx.fillStyle = '#f4f1ea';
      ctx.shadowColor = 'rgba(0,0,0,0.5)';
      ctx.shadowBlur = 6;
      ctx.fill();
      ctx.restore();
    },
  };
}
