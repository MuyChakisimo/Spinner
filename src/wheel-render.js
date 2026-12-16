// Draws a wheel onto a canvas. Angles: fraction 0 is straight up, increasing clockwise.

import { TAU, contrastText } from './util.js';

const images = new Map(); // dataURL -> HTMLImageElement
let onImageLoad = () => {};

export function setImageLoadCallback(fn) {
  onImageLoad = fn;
}

function getImage(src) {
  let img = images.get(src);
  if (!img) {
    img = new Image();
    img.onload = () => onImageLoad();
    img.src = src;
    images.set(src, img);
  }
  return img.complete && img.naturalWidth ? img : null;
}

/** Canvas angle (radians) for a wheel fraction at a given rotation. */
export function angleOf(f, rotation) {
  return -Math.PI / 2 + rotation + f * TAU;
}

/** Wheel fraction under an absolute canvas angle. */
export function fractionAt(angle, rotation) {
  const f = (angle + Math.PI / 2 - rotation) / TAU;
  return f - Math.floor(f);
}

function fitText(ctx, text, maxW) {
  if (ctx.measureText(text).width <= maxW) return text;
  let t = text;
  while (t.length > 1 && ctx.measureText(t + '…').width > maxW) t = t.slice(0, -1);
  return t + '…';
}

export function drawWheel(ctx, g, slices, rotation, opts = {}) {
  const { cx, cy, r } = g;

  if (g.track) {
    // Roulette rim: the ball rolls on this ring
    ctx.beginPath();
    ctx.arc(cx, cy, g.track, 0, TAU);
    const grad = ctx.createRadialGradient(cx, cy, r, cx, cy, g.track);
    grad.addColorStop(0, '#2a1d14');
    grad.addColorStop(0.5, '#5a3d27');
    grad.addColorStop(1, '#3a281a');
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#c8a060';
    ctx.stroke();
  }

  if (!slices.length) {
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, TAU);
    ctx.fillStyle = '#2b2b38';
    ctx.fill();
    ctx.fillStyle = '#9a9ab0';
    ctx.font = `600 ${Math.round(r * 0.09)}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('No available options', cx, cy);
    return;
  }

  for (const s of slices) {
    const a0 = angleOf(s.start, rotation);
    const a1 = angleOf(s.end, rotation);
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, r, a0, a1);
    ctx.closePath();
    ctx.fillStyle = s.color;
    ctx.fill();

    const img = s.image && getImage(s.image);
    if (img) {
      ctx.clip();
      const base = ctx.getTransform();
      const mid = (a0 + a1) / 2;
      const size = r * 1.05;
      ctx.translate(cx + Math.cos(mid) * r * 0.55, cy + Math.sin(mid) * r * 0.55);
      ctx.rotate(mid + Math.PI / 2);
      const k = size / Math.min(img.width, img.height);
      ctx.drawImage(img, (-img.width * k) / 2, (-img.height * k) / 2, img.width * k, img.height * k);
      ctx.setTransform(base);
      ctx.fillStyle = 'rgba(0,0,0,0.28)'; // darken so the label stays readable
      ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
    }
    ctx.restore();
  }

  // Separators (skipped for a single full slice)
  if (slices.length > 1) {
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = Math.max(1, r * 0.006);
    for (const s of slices) {
      const a = angleOf(s.start, rotation);
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
      ctx.stroke();
    }
  }

  // Quick wheels: fine tick marks along the rim
  if (opts.ticks) {
    ctx.strokeStyle = 'rgba(0,0,0,0.25)';
    ctx.lineWidth = 1;
    const n = 120;
    for (let i = 0; i < n; i++) {
      const a = angleOf(i / n, rotation);
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * r * 0.94, cy + Math.sin(a) * r * 0.94);
      ctx.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
      ctx.stroke();
    }
  }

  // Roulette pocket ring: darker band at the rim with metal dividers (frets) between pockets
  if (g.pockets) {
    const pr = g.pockets;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, TAU);
    ctx.arc(cx, cy, pr, 0, TAU, true);
    ctx.fillStyle = 'rgba(0,0,0,0.32)';
    ctx.fill('evenodd');
    ctx.strokeStyle = '#d9b46a';
    ctx.lineWidth = Math.max(1.5, r * 0.012);
    ctx.lineCap = 'round';
    for (const s of slices) {
      const a = angleOf(s.start, rotation);
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * pr, cy + Math.sin(a) * pr);
      ctx.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(cx, cy, pr, 0, TAU);
    ctx.lineWidth = Math.max(1.5, r * 0.01);
    ctx.stroke();
    ctx.lineCap = 'butt';
  }

  // Labels (inside the pocket ring when there is one)
  const n = slices.length;
  const labelEnd = g.pockets ? g.pockets - r * 0.04 : r * 0.9;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'right';
  for (const s of slices) {
    const span = (s.end - s.start) * TAU;
    const mid = angleOf((s.start + s.end) / 2, rotation);
    const fontSize = Math.max(9, Math.min(r * 0.085, span * labelEnd * 0.5, r * (n > 16 ? 0.05 : 0.085)));
    if (span * labelEnd * 0.6 < 8) continue; // too thin to label
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(mid);
    ctx.font = `700 ${Math.round(fontSize)}px system-ui, sans-serif`;
    ctx.fillStyle = s.image ? '#fff' : contrastText(s.color);
    if (s.image) { ctx.shadowColor = 'rgba(0,0,0,0.8)'; ctx.shadowBlur = 4; }
    ctx.fillText(fitText(ctx, s.label, labelEnd - r * 0.14), labelEnd, 0);
    ctx.restore();
  }

  // Rim and hub
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, TAU);
  ctx.lineWidth = Math.max(2, r * 0.018);
  ctx.strokeStyle = '#f4f1ea';
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.09, 0, TAU);
  ctx.fillStyle = '#f4f1ea';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.055, 0, TAU);
  ctx.fillStyle = '#23232e';
  ctx.fill();
}
