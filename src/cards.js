import * as THREE from 'three';
import { CATS } from './data.js';

const SERIF = '"Instrument Serif", Georgia, serif';
const SANS = '"Inter Variable", Inter, system-ui, sans-serif';

const PALETTES = [
  { bg: '#f4f1ea', fg: '#111318', mute: '#6b6f7a' },
  { bg: '#ffffff', fg: '#0d1b3d', mute: '#6a7895' },
  { bg: '#0f1424', fg: '#f4f1ea', mute: '#8d96b3' },
  { bg: '#1447ff', fg: '#ffffff', mute: '#c7d4ff' },
  { bg: '#e63946', fg: '#ffffff', mute: '#ffd3d6' },
  { bg: '#0f6e5c', fg: '#eafff8', mute: '#a5dccc' },
  { bg: '#ffb547', fg: '#1a1205', mute: '#6d4c12' },
  { bg: '#dfe7f5', fg: '#10203f', mute: '#5b6b8c' },
];

function wrap(ctx, text, maxW) {
  const words = text.split(' ');
  const lines = [];
  let line = '';
  for (const w of words) {
    const t = line ? line + ' ' + w : w;
    if (ctx.measureText(t).width > maxW && line) { lines.push(line); line = w; } else line = t;
  }
  if (line) lines.push(line);
  return lines;
}

function fitTitle(ctx, text, maxW, maxLines, start, min) {
  let size = start;
  for (;;) {
    ctx.font = `${size}px ${SERIF}`;
    const lines = wrap(ctx, text, maxW);
    if ((lines.length <= maxLines && lines.every((l) => ctx.measureText(l).width <= maxW)) || size <= min) return { size, lines };
    size -= 4;
  }
}

function texture(canvas) {
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

// Small tile: one experience as a miniature "site".
export function tileTexture(node, variant) {
  const W = 640, H = 400;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const ctx = c.getContext('2d');
  const pal = PALETTES[variant % PALETTES.length];
  const accent = CATS[node.cat].color;
  ctx.fillStyle = pal.bg; ctx.fillRect(0, 0, W, H);
  const layout = variant % 3;

  ctx.textBaseline = 'alphabetic';
  // top bar
  ctx.fillStyle = accent; ctx.beginPath(); ctx.arc(44, 46, 9, 0, 7); ctx.fill();
  ctx.fillStyle = pal.mute; ctx.font = `600 19px ${SANS}`;
  ctx.fillText(CATS[node.cat].label.toUpperCase(), 64, 53);
  if (node.date) { ctx.textAlign = 'right'; ctx.fillText(node.date, W - 36, 53); ctx.textAlign = 'left'; }

  if (layout === 1 && node.stat) {
    ctx.fillStyle = pal.fg;
    let s = 190; ctx.font = `${s}px ${SERIF}`;
    while (ctx.measureText(node.stat).width > W - 72 && s > 60) { s -= 8; ctx.font = `${s}px ${SERIF}`; }
    ctx.fillText(node.stat, 36, 245);
    ctx.fillStyle = pal.mute; ctx.font = `500 22px ${SANS}`;
    ctx.fillText(node.statLabel || '', 38, 288);
    ctx.fillStyle = pal.fg; ctx.font = `600 26px ${SANS}`;
    ctx.fillText(node.title, 38, H - 40);
  } else {
    const { size, lines } = fitTitle(ctx, node.title, W - 72, 2, 104, 52);
    ctx.fillStyle = pal.fg;
    lines.forEach((l, i) => ctx.fillText(l, 36, 150 + i * size * 0.98));
    const y = 150 + (lines.length - 1) * size * 0.98 + 44;
    if (node.role) {
      ctx.fillStyle = pal.mute; ctx.font = `500 22px ${SANS}`;
      wrap(ctx, node.role, W - 76).slice(0, 2).forEach((l, i) => ctx.fillText(l, 38, y + i * 30));
    }
    if (layout === 2) {
      ctx.fillStyle = accent; ctx.fillRect(0, H - 14, W, 14);
    }
    if (node.stat) {
      ctx.fillStyle = pal.fg; ctx.font = `64px ${SERIF}`;
      ctx.fillText(node.stat, 36, H - 40);
      const sw = ctx.measureText(node.stat).width;
      ctx.fillStyle = pal.mute; ctx.font = `500 19px ${SANS}`;
      const lab = wrap(ctx, node.statLabel || '', W - sw - 100)[0] || '';
      ctx.fillText(lab, 36 + sw + 18, H - 46);
    }
  }
  return texture(c);
}

// Large featured card shown in front of the wall.
export function featureTexture(node) {
  const W = 1280, H = 800;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const ctx = c.getContext('2d');
  const accent = CATS[node.cat].color;
  ctx.fillStyle = '#f6f3ec'; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = accent; ctx.fillRect(0, 0, W, 16);

  ctx.fillStyle = '#6b6f7a'; ctx.font = `600 26px ${SANS}`;
  ctx.fillText(`${CATS[node.cat].label.toUpperCase()}  ·  ${node.date || ''}`, 72, 96);

  const { size, lines } = fitTitle(ctx, node.title, 700, 2, 150, 80);
  ctx.fillStyle = '#0e1016';
  lines.forEach((l, i) => ctx.fillText(l, 68, 110 + size * 0.92 + i * size * 0.95));
  let y = 110 + size * 0.92 + (lines.length - 1) * size * 0.95 + 58;
  ctx.fillStyle = '#2a2e3a'; ctx.font = `500 34px ${SANS}`;
  for (const l of wrap(ctx, node.role || '', 700).slice(0, 3)) { ctx.fillText(l, 72, y); y += 44; }

  // stat block
  ctx.fillStyle = '#0e1016'; ctx.fillRect(840, 150, 368, 300);
  ctx.fillStyle = '#ffffff';
  let s = 130; ctx.font = `${s}px ${SERIF}`;
  while (ctx.measureText(node.stat).width > 310 && s > 40) { s -= 6; ctx.font = `${s}px ${SERIF}`; }
  ctx.fillText(node.stat, 870, 310);
  ctx.fillStyle = accent; ctx.fillRect(870, 340, 60, 6);
  ctx.fillStyle = '#c9cede'; ctx.font = `500 24px ${SANS}`;
  wrap(ctx, node.statLabel || '', 310).slice(0, 2).forEach((l, i) => ctx.fillText(l, 870, 388 + i * 32));

  // points
  y = Math.max(y + 44, 530);
  ctx.strokeStyle = '#d9d4c7'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(72, y - 44); ctx.lineTo(W - 72, y - 44); ctx.stroke();
  ctx.font = `400 33px ${SANS}`;
  for (const p of (node.points || []).slice(0, 2)) {
    ctx.fillStyle = accent; ctx.beginPath(); ctx.arc(82, y - 11, 7, 0, 7); ctx.fill();
    ctx.fillStyle = '#2a2e3a';
    for (const l of wrap(ctx, p, W - 190).slice(0, 3)) { if (y > H - 30) break; ctx.fillText(l, 108, y); y += 44; }
    y += 20;
  }
  return texture(c);
}

export function glowTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.18, 'rgba(255,255,255,0.75)');
  g.addColorStop(0.45, 'rgba(255,255,255,0.18)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, 128, 128);
  return texture(c);
}
