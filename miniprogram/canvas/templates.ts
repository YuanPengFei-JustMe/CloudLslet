import { Ctx2D, roundRect } from './base';

export interface Region {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface CardTemplate {
  id: string;
  name: string;
  padX: number;
  padTop: number;
  padBottom: number;
  ink: string;
  meta: string;
  /** 预览缩略色块 */
  swatch: string;
  /** 绘制背景；region 为正文+落款所在区域 */
  background(ctx: Ctx2D, w: number, h: number, rng: () => number, region: Region): void;
}

function paperGrain(ctx: Ctx2D, w: number, h: number, rng: () => number, color: string, density: number): void {
  ctx.fillStyle = color;
  const count = Math.floor((w * h) / density);
  for (let i = 0; i < count; i++) {
    ctx.globalAlpha = 0.03 + rng() * 0.06;
    const r = 0.6 + rng() * 1.6;
    ctx.fillRect(rng() * w, rng() * h, r, r);
  }
  ctx.globalAlpha = 1;
}

function cloud(ctx: Ctx2D, cx: number, cy: number, s: number, alpha: number): void {
  const puffs: Array<[number, number, number]> = [
    [-70, 12, 46],
    [-30, -18, 60],
    [24, -28, 66],
    [72, -2, 50],
    [104, 18, 36],
    [10, 18, 56],
  ];
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = '#FFFFFF';
  puffs.forEach(([dx, dy, r]) => {
    ctx.beginPath();
    ctx.arc(cx + dx * s, cy + dy * s, r * s, 0, Math.PI * 2);
    ctx.fill();
  });
  roundRect(ctx, cx - 110 * s, cy + 4 * s, 240 * s, 50 * s, 25 * s);
  ctx.fill();
  ctx.restore();
}

/** 素笺：宣纸米白 + 细纹 + 双线边框 */
const xuan: CardTemplate = {
  id: 'xuan',
  name: '素笺',
  padX: 132,
  padTop: 190,
  padBottom: 150,
  ink: '#2E2A26',
  meta: '#8B7F72',
  swatch: '#F4EEE2',
  background(ctx, w, h, rng) {
    ctx.fillStyle = '#F4EEE2';
    ctx.fillRect(0, 0, w, h);
    paperGrain(ctx, w, h, rng, '#7A6A55', 520);
    ctx.strokeStyle = 'rgba(139, 112, 84, 0.28)';
    ctx.lineWidth = 3;
    ctx.strokeRect(56, 56, w - 112, h - 112);
    ctx.lineWidth = 1.2;
    ctx.strokeRect(72, 72, w - 144, h - 144);
  },
};

/** 云笺：取自头像的晴空与云朵 */
const cloudTpl: CardTemplate = {
  id: 'cloud',
  name: '云笺',
  padX: 140,
  padTop: 300,
  padBottom: 260,
  ink: '#2F3A42',
  meta: '#6F8796',
  swatch: '#BBD4E5',
  background(ctx, w, h, rng, region) {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#B6D1E3');
    g.addColorStop(0.45, '#DCE8F0');
    g.addColorStop(1, '#F7F3EA');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);

    const sun = ctx.createRadialGradient(w * 0.82, 120, 10, w * 0.82, 120, 320);
    sun.addColorStop(0, 'rgba(250, 236, 190, 0.95)');
    sun.addColorStop(1, 'rgba(250, 236, 190, 0)');
    ctx.fillStyle = sun;
    ctx.fillRect(0, 0, w, 480);

    cloud(ctx, w * 0.2, 140, 1.1, 0.9);
    cloud(ctx, w * 0.62, 210, 0.75, 0.75);
    cloud(ctx, w * 0.95, 90, 0.6, 0.6);
    cloud(ctx, w * 0.12, h - 90, 1.5, 0.95);
    cloud(ctx, w * 0.55, h - 50, 1.8, 0.95);
    cloud(ctx, w * 0.95, h - 110, 1.2, 0.9);

    // 正文底板，保证可读性
    ctx.save();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.58)';
    roundRect(ctx, region.x - 56, region.y - 64, region.w + 112, region.h + 112, 36);
    ctx.fill();
    ctx.restore();

    paperGrain(ctx, w, h, rng, '#5B7487', 900);
  },
};

/** 格笺：手账点阵 + 和纸胶带 */
const grid: CardTemplate = {
  id: 'grid',
  name: '格笺',
  padX: 124,
  padTop: 220,
  padBottom: 150,
  ink: '#33393C',
  meta: '#8A949A',
  swatch: '#FBFAF6',
  background(ctx, w, h, rng) {
    ctx.fillStyle = '#FBFAF6';
    ctx.fillRect(0, 0, w, h);

    ctx.fillStyle = 'rgba(124, 157, 178, 0.28)';
    const step = 40;
    for (let y = step; y < h; y += step) {
      for (let x = step; x < w; x += step) {
        ctx.fillRect(x - 1.5, y - 1.5, 3, 3);
      }
    }

    // 胶带
    ctx.save();
    ctx.translate(w / 2, 96);
    ctx.rotate(-0.04);
    ctx.fillStyle = 'rgba(141, 166, 138, 0.55)';
    ctx.fillRect(-150, -34, 300, 68);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.18)';
    for (let i = -150; i < 150; i += 24) ctx.fillRect(i, -34, 10, 68);
    ctx.restore();

    ctx.save();
    ctx.translate(120, h - 90);
    ctx.rotate(0.5);
    ctx.fillStyle = 'rgba(242, 223, 174, 0.75)';
    ctx.fillRect(-90, -26, 180, 52);
    ctx.restore();

    paperGrain(ctx, w, h, rng, '#6B7176', 1400);
  },
};

/** 夜屿：深海星夜 + 弦月 + 暖白墨色 */
const night: CardTemplate = {
  id: 'night',
  name: '夜屿',
  padX: 132,
  padTop: 220,
  padBottom: 160,
  ink: '#F2EDE2',
  meta: '#9BB1C4',
  swatch: '#233548',
  background(ctx, w, h, rng) {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#182433');
    g.addColorStop(0.55, '#24374C');
    g.addColorStop(1, '#2E4359');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);

    // 弦月与微光
    const mx = w - 165;
    const my = 148;
    const glow = ctx.createRadialGradient(mx, my, 12, mx, my, 150);
    glow.addColorStop(0, 'rgba(246, 232, 192, 0.28)');
    glow.addColorStop(1, 'rgba(246, 232, 192, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(mx - 150, my - 150, 300, 300);

    ctx.fillStyle = '#F5E7C4';
    ctx.beginPath();
    ctx.arc(mx, my, 36, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#1B293A';
    ctx.beginPath();
    ctx.arc(mx + 14, my - 8, 32, 0, Math.PI * 2);
    ctx.fill();

    // 散落星点
    ctx.fillStyle = '#F7F1E3';
    const stars = Math.min(90, Math.floor(h / 24));
    for (let i = 0; i < stars; i++) {
      ctx.globalAlpha = 0.12 + rng() * 0.45;
      const r = 1.0 + rng() * 2.1;
      ctx.beginPath();
      ctx.arc(rng() * w, rng() * h, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    ctx.strokeStyle = 'rgba(242, 237, 226, 0.14)';
    ctx.lineWidth = 2;
    ctx.strokeRect(56, 56, w - 112, h - 112);
  },
};

/** 留白：极简美术馆白纸 + 细框 */
const minimal: CardTemplate = {
  id: 'minimal',
  name: '留白',
  padX: 148,
  padTop: 220,
  padBottom: 170,
  ink: '#24282B',
  meta: '#8F969C',
  swatch: '#FFFFFF',
  background(ctx, w, h) {
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = '#EAE6DF';
    ctx.lineWidth = 2;
    ctx.strokeRect(64, 64, w - 128, h - 128);

    // 顶部极简短线
    ctx.fillStyle = '#C9D6DE';
    ctx.fillRect(148, 136, 64, 4);
  },
};

export const TEMPLATES: CardTemplate[] = [xuan, cloudTpl, grid, night, minimal];

export function getTemplate(id: string): CardTemplate {
  return TEMPLATES.find((t) => t.id === id) || TEMPLATES[0];
}
