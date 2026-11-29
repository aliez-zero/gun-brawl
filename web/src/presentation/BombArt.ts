const WIDTH = 48;
const HEIGHT = 56;
const SAMPLE = 3;

export const BOMB_ART = {
  width: WIDTH,
  height: HEIGHT,
  /** Anchor at the grenade body center so rotation pivots cleanly around the core. */
  centerX: 24,
  centerY: 32,
  /** Local fuse tip offset relative to body center (for dynamic sparks). */
  fuseTipX: 2.5,
  fuseTipY: -22,
  /** Display scale on the 3x canvas (~27x31 px on screen, matching bodyRadius=10..12). */
  displayScale: 0.62 / SAMPLE,
} as const;

export function bombArtKey(urgent: boolean): string {
  return urgent ? 'bomb-art-urgent' : 'bomb-art-normal';
}

/**
 * High-detail tactical fragmentation grenade texture (3x supersampled):
 * sculpted spherical-ovoid steel casing, deep fragmentation waffle grooves,
 * high-contrast hazard belly band, milled fuse assembly, side safety lever,
 * and glowing live-fuse LED indicator so it pops cleanly on dark arenas.
 */
export function createBombArtCanvas(urgent = false): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = WIDTH * SAMPLE;
  canvas.height = HEIGHT * SAMPLE;
  const ctx = canvas.getContext('2d')!;
  ctx.scale(SAMPLE, SAMPLE);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const cx = BOMB_ART.centerX;
  const cy = BOMB_ART.centerY;
  const rx = 13.5;
  const ry = 15.2;
  const outline = '#091015';

  // 1. Curved side safety lever (spoon) hugging the right flank
  ctx.beginPath();
  ctx.moveTo(cx + 3, cy - 19.5);
  ctx.quadraticCurveTo(cx + 17.5, cy - 17.5, cx + 17.5, cy - 5);
  ctx.lineTo(cx + 15.8, cy + 5.5);
  ctx.lineTo(cx + 12.2, cy + 4.8);
  ctx.lineTo(cx + 13.6, cy - 5.2);
  ctx.quadraticCurveTo(cx + 13.2, cy - 14, cx + 2, cy - 15.8);
  ctx.closePath();
  const spoonGrad = ctx.createLinearGradient(cx + 6, cy - 19, cx + 17, cy + 5);
  spoonGrad.addColorStop(0, '#c6d5da');
  spoonGrad.addColorStop(0.5, '#72848c');
  spoonGrad.addColorStop(1, '#313d45');
  ctx.fillStyle = spoonGrad;
  ctx.fill();
  ctx.strokeStyle = outline;
  ctx.lineWidth = 1.6;
  ctx.stroke();

  // 2. Main grenade body (ovoid fragmentation shell)
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
  const bodyGrad = ctx.createRadialGradient(cx - 5.2, cy - 6.5, 1.5, cx, cy + 1, ry * 1.15);
  if (urgent) {
    bodyGrad.addColorStop(0, '#96a8ad');
    bodyGrad.addColorStop(0.32, '#5a6b6e');
    bodyGrad.addColorStop(0.7, '#313e42');
    bodyGrad.addColorStop(1, '#1a2328');
  } else {
    bodyGrad.addColorStop(0, '#8ba395');
    bodyGrad.addColorStop(0.32, '#516658');
    bodyGrad.addColorStop(0.7, '#2d3d36');
    bodyGrad.addColorStop(1, '#17221f');
  }
  ctx.fillStyle = bodyGrad;
  ctx.fill();
  ctx.clip();

  // Sculpted fragmentation waffle grooves (vertical & horizontal ribs)
  ctx.strokeStyle = 'rgba(8,14,18,0.62)';
  ctx.lineWidth = 1.4;
  for (const offset of [-7.2, 0, 7.2]) {
    ctx.beginPath();
    ctx.ellipse(cx + offset * 0.42, cy, Math.abs(offset) + 2.4, ry + 1, 0, -Math.PI * 0.5, Math.PI * 0.5);
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(cx - offset * 0.42, cy, Math.abs(offset) + 2.4, ry + 1, 0, Math.PI * 0.5, Math.PI * 1.5);
    ctx.stroke();
  }
  for (const row of [-9.2, -3.4, 3.4, 9.2]) {
    ctx.beginPath();
    ctx.moveTo(cx - rx - 1, cy + row);
    ctx.quadraticCurveTo(cx, cy + row + 2.2, cx + rx + 1, cy + row);
    ctx.strokeStyle = 'rgba(8,14,18,0.60)';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    // Subtle top specular bevel on each frag block
    ctx.beginPath();
    ctx.moveTo(cx - rx + 2, cy + row + 1.4);
    ctx.quadraticCurveTo(cx, cy + row + 3.4, cx + rx - 2, cy + row + 1.4);
    ctx.strokeStyle = 'rgba(235,250,240,0.22)';
    ctx.lineWidth = 0.8;
    ctx.stroke();
  }

  // High-contrast tactical explosive hazard belly band
  const bandGrad = ctx.createLinearGradient(cx - rx, cy, cx + rx, cy);
  if (urgent) {
    bandGrad.addColorStop(0, '#9e2620');
    bandGrad.addColorStop(0.35, '#ff5b4d');
    bandGrad.addColorStop(0.65, '#ff8e53');
    bandGrad.addColorStop(1, '#7a1c1a');
  } else {
    bandGrad.addColorStop(0, '#9e7a20');
    bandGrad.addColorStop(0.35, '#f6cf56');
    bandGrad.addColorStop(0.65, '#ffe68a');
    bandGrad.addColorStop(1, '#826018');
  }
  ctx.fillStyle = bandGrad;
  ctx.fillRect(cx - rx - 1, cy - 2.6, rx * 2 + 2, 5.4);
  // Diagonal tactical caution ticks along the belly band
  ctx.strokeStyle = 'rgba(12,18,22,0.58)';
  ctx.lineWidth = 1.6;
  for (let sx = cx - rx; sx < cx + rx + 4; sx += 5.4) {
    ctx.beginPath();
    ctx.moveTo(sx, cy - 2.6);
    ctx.lineTo(sx - 2.6, cy + 2.8);
    ctx.stroke();
  }
  // Crisp band seams
  ctx.strokeStyle = outline;
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(cx - rx, cy - 2.6);
  ctx.lineTo(cx + rx, cy - 2.6);
  ctx.moveTo(cx - rx, cy + 2.8);
  ctx.lineTo(cx + rx, cy + 2.8);
  ctx.stroke();

  // Crisp upper-left metallic specular crescent
  ctx.beginPath();
  ctx.ellipse(cx - 5.4, cy - 7.8, 3.6, 5.4, -0.5, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255,255,255,0.36)';
  ctx.fill();
  ctx.restore();

  // Outer shell crisp dark ink outline
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
  ctx.strokeStyle = outline;
  ctx.lineWidth = 1.9;
  ctx.stroke();

  // Central live detonation status LED on front of belt
  ctx.beginPath();
  ctx.arc(cx, cy + 0.1, 2.7, 0, Math.PI * 2);
  ctx.fillStyle = urgent ? '#ff3b30' : '#ffcf48';
  ctx.fill();
  ctx.strokeStyle = outline;
  ctx.lineWidth = 1.1;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx - 0.8, cy - 0.7, 0.9, 0, Math.PI * 2);
  ctx.fillStyle = '#ffffff';
  ctx.fill();

  // 3. Milled metallic fuse collar & striker head
  const collarY = cy - ry - 3.6;
  ctx.beginPath();
  ctx.roundRect(cx - 5.6, collarY + 1.5, 11.2, 4.6, 1.5);
  const collarGrad = ctx.createLinearGradient(cx - 5.6, 0, cx + 5.6, 0);
  collarGrad.addColorStop(0, '#5a6970');
  collarGrad.addColorStop(0.35, '#cbd9de');
  collarGrad.addColorStop(0.75, '#73858e');
  collarGrad.addColorStop(1, '#313d44');
  ctx.fillStyle = collarGrad;
  ctx.fill();
  ctx.strokeStyle = outline;
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Fuse striker cap
  ctx.beginPath();
  ctx.roundRect(cx - 4.4, collarY - 3.6, 9.6, 5.6, 1.8);
  ctx.fillStyle = collarGrad;
  ctx.fill();
  ctx.strokeStyle = outline;
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Pull-ring pin eyelet on the left side of the striker head
  ctx.beginPath();
  ctx.arc(cx - 8.2, collarY - 0.8, 3.8, 0, Math.PI * 2);
  ctx.strokeStyle = outline;
  ctx.lineWidth = 2.8;
  ctx.stroke();
  ctx.strokeStyle = '#e8c56a';
  ctx.lineWidth = 1.3;
  ctx.stroke();

  // Short burning braided fuse stem curving up to (cx + fuseTipX, cy + fuseTipY)
  ctx.beginPath();
  ctx.moveTo(cx + 0.5, collarY - 3.6);
  ctx.quadraticCurveTo(cx + 4.5, collarY - 6.8, cx + BOMB_ART.fuseTipX, cy + BOMB_ART.fuseTipY);
  ctx.strokeStyle = outline;
  ctx.lineWidth = 3.2;
  ctx.stroke();
  ctx.strokeStyle = '#dfc382';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  return canvas;
}
