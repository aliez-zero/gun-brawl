export type SurfaceKind = 'fabric' | 'leather' | 'ripstop' | 'metal' | 'straw';

const tiles = new Map<SurfaceKind, HTMLCanvasElement>();

/** Deterministic tiny procedural micro-texture tiles for tactile 2.5D materials. */
function buildTile(kind: SurfaceKind): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = 24;
  canvas.height = 24;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 24, 24);

  if (kind === 'fabric') {
    // Diagonal twill canvas weave
    ctx.strokeStyle = 'rgba(255,248,232,0.16)';
    ctx.lineWidth = 0.85;
    for (let i = -24; i < 48; i += 4) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i + 24, 24);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(18,26,38,0.15)';
    for (let i = -24; i < 48; i += 4) {
      ctx.beginPath();
      ctx.moveTo(i + 2, 0);
      ctx.lineTo(i - 22, 24);
      ctx.stroke();
    }
  } else if (kind === 'leather') {
    // Organic pebbled leather grain using deterministic hash coordinates
    let seed = 0x51a7b3c9;
    const next = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    for (let i = 0; i < 42; i++) {
      const x = next() * 24;
      const y = next() * 24;
      const r = 0.7 + next() * 1.1;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,232,196,0.13)' : 'rgba(20,12,10,0.16)';
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (kind === 'ripstop') {
    // Tactical nylon ripstop micro-grid
    ctx.strokeStyle = 'rgba(220,248,240,0.13)';
    ctx.lineWidth = 0.7;
    for (let p = 0; p < 24; p += 6) {
      ctx.beginPath(); ctx.moveTo(p + 0.5, 0); ctx.lineTo(p + 0.5, 24); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, p + 0.5); ctx.lineTo(24, p + 0.5); ctx.stroke();
    }
    ctx.fillStyle = 'rgba(15,24,32,0.14)';
    for (let y = 3; y < 24; y += 6) {
      for (let x = 3; x < 24; x += 6) ctx.fillRect(x, y, 1.5, 1.5);
    }
  } else if (kind === 'metal') {
    // Fine directional brushed steel streaks
    for (let y = 0; y < 24; y += 2) {
      ctx.fillStyle = y % 4 === 0 ? 'rgba(255,252,238,0.16)' : 'rgba(22,38,54,0.13)';
      ctx.fillRect(0, y, 24, 0.9);
    }
    ctx.fillStyle = 'rgba(255,255,245,0.10)';
    ctx.fillRect(0, 6, 24, 2.5);
  } else if (kind === 'straw') {
    // Woven reed / bamboo plaiting
    for (let y = 0; y < 24; y += 4) {
      for (let x = 0; x < 24; x += 8) {
        const shift = (y / 4) % 2 === 0 ? 0 : 4;
        ctx.fillStyle = 'rgba(255,242,200,0.18)';
        ctx.fillRect((x + shift) % 24, y, 5, 2.2);
        ctx.fillStyle = 'rgba(42,28,18,0.16)';
        ctx.fillRect((x + shift + 5) % 24, y + 1.2, 3, 1.8);
      }
    }
  }
  return canvas;
}

export function surfacePattern(ctx: CanvasRenderingContext2D, kind: SurfaceKind, scale = 0.22): CanvasPattern | null {
  let tile = tiles.get(kind);
  if (!tile) {
    tile = buildTile(kind);
    tiles.set(kind, tile);
  }
  const pattern = ctx.createPattern(tile, 'repeat');
  if (pattern && typeof DOMMatrix !== 'undefined' && pattern.setTransform) {
    pattern.setTransform(new DOMMatrix().scale(scale, scale));
  }
  return pattern;
}
