// Owns the canvas: sizing, the animation loop, and handing frames to the active spin mode.

import { drawWheel, setImageLoadCallback } from './wheel-render.js';

export class Stage {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.slices = [];
    this.pendingSlices = null;
    this.quick = false;
    this.rotation = 0;
    this.mode = null;
    this.running = false;
    this.last = 0;
    this.size = 0;
    this.dpr = 1;

    setImageLoadCallback(() => this.draw());
    new ResizeObserver(() => this.resize()).observe(canvas.parentElement);
    this.resize();
  }

  get busy() {
    return !!this.mode?.busy;
  }

  /** Geometry for the current mode, in CSS pixels. */
  get geom() {
    const s = this.size;
    const L = this.mode?.layout || { wheel: 0.9 };
    return {
      cx: s / 2,
      cy: s / 2,
      r: (s / 2) * L.wheel,
      track: L.track ? (s / 2) * L.track : null,
      pockets: L.pockets ? (s / 2) * L.wheel * L.pockets : null, // inner edge of the pocket ring
      size: s,
    };
  }

  setWheel(slices, quick) {
    if (this.busy) {
      this.pendingSlices = { slices, quick };
      return;
    }
    this.slices = slices;
    this.quick = quick;
    this.draw();
  }

  /** Call when a mode finishes so edits made mid-spin show up. */
  flushPending() {
    if (this.pendingSlices) {
      this.slices = this.pendingSlices.slices;
      this.quick = this.pendingSlices.quick;
      this.pendingSlices = null;
    }
    this.draw();
  }

  setMode(mode) {
    this.mode?.exit?.();
    this.mode = mode;
    mode.enter?.();
    this.draw();
    this.wake();
  }

  resize() {
    const box = this.canvas.parentElement.getBoundingClientRect();
    const size = Math.max(200, Math.floor(Math.min(box.width, box.height)));
    this.dpr = window.devicePixelRatio || 1;
    this.size = size;
    this.canvas.style.width = this.canvas.style.height = size + 'px';
    this.canvas.width = this.canvas.height = Math.round(size * this.dpr);
    this.draw();
  }

  /** Convert a mouse/touch event to canvas CSS-pixel coordinates. */
  toLocal(ev) {
    const rect = this.canvas.getBoundingClientRect();
    return { x: ev.clientX - rect.left, y: ev.clientY - rect.top };
  }

  draw() {
    const { ctx, dpr } = this;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, this.size, this.size);
    const g = this.geom;
    drawWheel(ctx, g, this.slices, this.rotation, { ticks: this.quick });
    this.mode?.drawOverlay?.(ctx, g);
  }

  /** Start the animation loop; it stops by itself when the mode says it is idle. */
  wake() {
    if (this.running) return;
    this.running = true;
    this.last = performance.now();
    const frame = (now) => {
      const dt = Math.min(0.05, (now - this.last) / 1000);
      this.last = now;
      const keepGoing = this.mode?.update?.(dt, now) ?? false;
      this.draw();
      if (keepGoing) requestAnimationFrame(frame);
      else this.running = false;
    };
    requestAnimationFrame(frame);
  }
}
