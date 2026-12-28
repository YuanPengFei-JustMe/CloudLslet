import { Ctx2D, seededRandom, hashString } from './base';

export type SealStyle = 'bai' | 'zhu';

const SEAL_RED = '#B5473A';
const SEAL_PAPER = '#F8F1E6';

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** 传统印章读法：从右到左、从上到下 */
function cellsFor(n: number, x: number, y: number, s: number): Box[] {
  const half = s / 2;
  switch (n) {
    case 1:
      return [{ x, y, w: s, h: s }];
    case 2:
      return [
        { x: x + half, y, w: half, h: s },
        { x, y, w: half, h: s },
      ];
    case 3:
      return [
        { x: x + half, y, w: half, h: s },
        { x, y, w: half, h: half },
        { x, y: y + half, w: half, h: half },
      ];
    default:
      return [
        { x: x + half, y, w: half, h: half },
        { x: x + half, y: y + half, w: half, h: half },
        { x, y, w: half, h: half },
        { x, y: y + half, w: half, h: half },
      ];
  }
}

/**
 * 绘制私印
 * @param x,y 左上角
 * @param size 边长
 */
export function drawSeal(
  ctx: Ctx2D,
  text: string,
  style: SealStyle,
  x: number,
  y: number,
  size: number,
  fontFamily: string,
): void {
  const chars = Array.from((text || '').replace(/\s/g, '')).slice(0, 4);
  if (!chars.length) return;
  const rng = seededRandom(hashString(text + style));

  ctx.save();
  ctx.translate(x + size / 2, y + size / 2);
  ctx.rotate(-0.035);
  ctx.translate(-size / 2, -size / 2);

  const inkColor = style === 'bai' ? SEAL_PAPER : SEAL_RED;

  if (style === 'bai') {
    ctx.fillStyle = SEAL_RED;
    ctx.fillRect(0, 0, size, size);
  } else {
    ctx.strokeStyle = SEAL_RED;
    ctx.lineWidth = size * 0.055;
    const o = ctx.lineWidth / 2;
    ctx.strokeRect(o, o, size - o * 2, size - o * 2);
  }

  const inset = size * (style === 'bai' ? 0.12 : 0.15);
  const inner = size - inset * 2;
  const cells = cellsFor(chars.length, inset, inset, inner);

  ctx.fillStyle = inkColor;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  chars.forEach((c, i) => {
    const b = cells[i];
    const fs = b.h * 0.94;
    ctx.save();
    ctx.translate(b.x + b.w / 2, b.y + b.h / 2);
    ctx.scale(Math.min(1, b.w / b.h), 1);
    ctx.font = `bold ${Math.round(fs)}px ${fontFamily}`;
    ctx.fillText(c, 0, fs * 0.04);
    ctx.restore();
  });

  // 斑驳质感
  if (style === 'bai') {
    ctx.fillStyle = SEAL_PAPER;
    for (let i = 0; i < 26; i++) {
      ctx.globalAlpha = 0.25 + rng() * 0.5;
      ctx.beginPath();
      ctx.arc(rng() * size, rng() * size, 0.8 + rng() * size * 0.012, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  ctx.restore();
}
