import { hasStamp } from '../services/stamps';
import { getSolarTerm } from '../utils/solarTerm';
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
  /** 可选角标文字（如节气信纸：今日 / 已集 / 限定） */
  badgeLabel?: string;
  /** 绘制背景；region 为正文+落款所在区域 */
  background(ctx: Ctx2D, w: number, h: number, rng: () => number, region: Region): void;
}

/** 轻量纸纹：固定 2 档透明度批量绘制，避免频繁修改 globalAlpha 导致移动端 Canvas 卡顿 */
function paperGrain(ctx: Ctx2D, w: number, h: number, rng: () => number, color: string, density: number): void {
  ctx.fillStyle = color;
  const total = Math.min(360, Math.max(120, Math.floor((w * h) / (density * 8))));
  const half = Math.floor(total / 2);

  ctx.globalAlpha = 0.04;
  for (let i = 0; i < half; i++) {
    const r = 1.0 + rng() * 1.4;
    ctx.fillRect(rng() * w, rng() * h, r, r);
  }
  ctx.globalAlpha = 0.075;
  for (let i = half; i < total; i++) {
    const r = 0.8 + rng() * 1.2;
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

/** 节气限定笺：随二十四节气与四季自动切换色彩与意象 */
type SeasonKey = 'spring' | 'summer' | 'autumn' | 'winter';

const SPRING_TERMS = ['立春', '雨水', '惊蛰', '春分', '清明', '谷雨'];
const SUMMER_TERMS = ['立夏', '小满', '芒种', '夏至', '小暑', '大暑'];
const AUTUMN_TERMS = ['立秋', '处暑', '白露', '秋分', '寒露', '霜降'];

function seasonPalette(termName: string): {
  season: SeasonKey;
  top: string;
  bottom: string;
  accent: string;
  ink: string;
  meta: string;
} {
  if (SPRING_TERMS.indexOf(termName) >= 0) {
    return {
      season: 'spring',
      top: '#E8F2E8',
      bottom: '#F8F6EE',
      accent: '#7D9E7A',
      ink: '#28332B',
      meta: '#6A826B',
    };
  }
  if (SUMMER_TERMS.indexOf(termName) >= 0) {
    return {
      season: 'summer',
      top: '#E5F2F2',
      bottom: '#F8F7F1',
      accent: '#6E9CA0',
      ink: '#233336',
      meta: '#5F8286',
    };
  }
  if (AUTUMN_TERMS.indexOf(termName) >= 0) {
    return {
      season: 'autumn',
      top: '#F5E9DC',
      bottom: '#FAF5EC',
      accent: '#C48B62',
      ink: '#362A22',
      meta: '#93735B',
    };
  }
  return {
    season: 'winter',
    top: '#E6EEF5',
    bottom: '#F7F5F0',
    accent: '#7C9DB2',
    ink: '#28313A',
    meta: '#708294',
  };
}

function buildSeasonalTemplate(): CardTemplate {
  const term = getSolarTerm();
  const pal = seasonPalette(term.name);
  const stamped = hasStamp(term.name);
  return {
    id: 'solar',
    name: term.name,
    padX: 132,
    padTop: 230,
    padBottom: 160,
    ink: pal.ink,
    meta: pal.meta,
    swatch: pal.top,
    badgeLabel: term.isToday ? '今日' : stamped ? '已集' : '限定',
    background(ctx, w, h, rng) {
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, pal.top);
      g.addColorStop(0.55, pal.bottom);
      g.addColorStop(1, pal.bottom);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);

      // 季节光晕与意象点缀
      const halo = ctx.createRadialGradient(w * 0.84, 150, 12, w * 0.84, 150, 300);
      halo.addColorStop(0, 'rgba(255, 255, 255, 0.72)');
      halo.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = halo;
      ctx.fillRect(0, 0, w, 460);

      if (pal.season === 'winter') {
        // 轻雪微粒
        ctx.fillStyle = '#FFFFFF';
        for (let i = 0; i < 42; i++) {
          ctx.globalAlpha = 0.25 + rng() * 0.55;
          ctx.beginPath();
          ctx.arc(rng() * w, rng() * (h * 0.45), 2 + rng() * 4, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.globalAlpha = 1;
      } else if (pal.season === 'summer') {
        // 水面涟漪
        ctx.strokeStyle = pal.accent;
        ctx.lineWidth = 2;
        [72, 118, 166].forEach((r, idx) => {
          ctx.globalAlpha = 0.14 - idx * 0.03;
          ctx.beginPath();
          ctx.arc(w - 130, 140, r, 0, Math.PI * 2);
          ctx.stroke();
        });
        ctx.globalAlpha = 1;
      } else {
        // 春花 / 秋叶轻散点
        ctx.fillStyle = pal.accent;
        for (let i = 0; i < 28; i++) {
          ctx.globalAlpha = 0.12 + rng() * 0.2;
          ctx.beginPath();
          ctx.arc(rng() * w, rng() * (h * 0.35), 3 + rng() * 6, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.globalAlpha = 1;
      }

      // 细框与右上角节气签标
      ctx.strokeStyle = pal.accent;
      ctx.globalAlpha = 0.26;
      ctx.lineWidth = 2;
      ctx.strokeRect(56, 56, w - 112, h - 112);
      ctx.globalAlpha = 1;

      const badgeText = `${term.name} · 节气`;
      ctx.save();
      ctx.font = 'normal 26px "Songti SC", "STSong", "Noto Serif CJK SC", "Source Han Serif SC", serif';
      const textW = ctx.measureText(badgeText).width;
      const pillW = Math.max(188, Math.ceil(textW + 64));
      const pillH = 58;
      const px = w - 56 - 44 - pillW;
      const py = 56 + 44;
      roundRect(ctx, px, py, pillW, pillH, pillH / 2);
      ctx.fillStyle = pal.accent;
      ctx.globalAlpha = 0.16;
      ctx.fill();
      ctx.globalAlpha = 0.88;
      ctx.fillStyle = pal.meta;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(badgeText, px + pillW / 2, py + pillH / 2);
      // 节气当日或已集章时，在节气胶囊左侧加一枚朱红小圆章
      if (term.isToday || stamped) {
        const sr = 20;
        const sx = px - 32;
        const sy = py + pillH / 2;
        ctx.globalAlpha = 0.9;
        ctx.fillStyle = '#B5473A';
        ctx.beginPath();
        ctx.arc(sx, sy, sr, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#FAF5EC';
        ctx.font = 'bold 20px "Songti SC", "STSong", serif';
        ctx.fillText('印', sx, sy + 1);
      }
      ctx.restore();

      paperGrain(ctx, w, h, rng, pal.meta, 850);
    },
  };
}

const solar: CardTemplate = buildSeasonalTemplate();

/** 登岛船票：两侧半圆撕口 + 虚线 + 渡口票头与随机四位编号 */
const ticket: CardTemplate = {
  id: 'ticket',
  name: '船票',
  padX: 136,
  padTop: 280,
  padBottom: 170,
  ink: '#2B3034',
  meta: '#7B8589',
  swatch: '#F3ECE0',
  background(ctx, w, h, rng) {
    const outerBg = '#DFE6E2';
    const paperBg = '#F5EFE2';
    const notchY = 200;
    const notchR = 26;

    // 外底色
    ctx.fillStyle = outerBg;
    ctx.fillRect(0, 0, w, h);

    // 居中圆角票纸
    ctx.save();
    roundRect(ctx, 48, 48, w - 96, h - 96, 28);
    ctx.fillStyle = paperBg;
    ctx.fill();
    ctx.strokeStyle = 'rgba(43, 48, 52, 0.12)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();

    ctx.save();
    ctx.translate(48, 48);
    paperGrain(ctx, w - 96, h - 96, rng, '#7B8589', 900);
    ctx.restore();

    // 两侧打孔缺口（用外底色遮出半圆）
    ctx.fillStyle = outerBg;
    ctx.beginPath();
    ctx.arc(48, notchY, notchR, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(w - 48, notchY, notchR, 0, Math.PI * 2);
    ctx.fill();

    // 缺口内边缘淡描边
    ctx.strokeStyle = 'rgba(43, 48, 52, 0.1)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(48, notchY, notchR, -Math.PI / 2, Math.PI / 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(w - 48, notchY, notchR, Math.PI / 2, Math.PI * 1.5);
    ctx.stroke();

    // 横向虚线撕口
    ctx.save();
    ctx.strokeStyle = 'rgba(123, 133, 137, 0.45)';
    ctx.lineWidth = 2.5;
    for (let x = 94; x < w - 94; x += 24) {
      ctx.beginPath();
      ctx.moveTo(x, notchY);
      ctx.lineTo(Math.min(x + 12, w - 94), notchY);
      ctx.stroke();
    }
    ctx.restore();

    // 顶部票头与编号
    const ticketNo = String(Math.floor(1000 + rng() * 9000));
    ctx.save();
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#5D6B68';
    ctx.textAlign = 'left';
    ctx.font = 'bold 26px "Songti SC", "STSong", "Noto Serif CJK SC", serif';
    ctx.fillText('BOARDING PASS · 云屿渡口', 110, 128);
    ctx.fillStyle = '#B5473A';
    ctx.textAlign = 'right';
    ctx.font = 'normal 28px "Courier New", monospace';
    ctx.fillText(`NO.${ticketNo}`, w - 110, 128);
    ctx.restore();

    // 底部票根装饰线（上移并收窄左侧条形码，避开居中水印 云 屿 小 笺）
    ctx.fillStyle = 'rgba(123, 133, 137, 0.28)';
    ctx.fillRect(110, h - 124, w - 220, 2);
    for (let i = 0; i < 15; i++) {
      const bw = i % 3 === 0 ? 6 : 3;
      ctx.fillRect(110 + i * 12, h - 104, bw, 16);
    }
  },
};

/** 拍立得：浅灰米桌面 + 居中拍立得白框 + 宽留白下巴 */
const polaroid: CardTemplate = {
  id: 'polaroid',
  name: '拍立得',
  padX: 136,
  padTop: 150,
  padBottom: 220,
  ink: '#2E3236',
  meta: '#8A9096',
  swatch: '#FFFFFF',
  background(ctx, w, h, rng) {
    // 桌面浅灰米底
    ctx.fillStyle = '#E9E4DA';
    ctx.fillRect(0, 0, w, h);

    // 柔和分层投影
    ctx.save();
    roundRect(ctx, 64, 68, w - 112, h - 112, 12);
    ctx.fillStyle = 'rgba(60, 56, 50, 0.08)';
    ctx.fill();
    roundRect(ctx, 56, 56, w - 112, h - 112, 12);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
    ctx.strokeStyle = 'rgba(46, 50, 54, 0.08)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();

    // 内部上方浅米相纸框区
    const innerX = 96;
    const innerY = 100;
    const innerW = w - 192;
    const innerH = Math.max(240, h - 320);
    ctx.save();
    ctx.fillStyle = '#F9F7F3';
    ctx.fillRect(innerX, innerY, innerW, innerH);
    ctx.strokeStyle = 'rgba(46, 50, 54, 0.07)';
    ctx.lineWidth = 2;
    ctx.strokeRect(innerX, innerY, innerW, innerH);
    ctx.restore();

    ctx.save();
    ctx.translate(innerX, innerY);
    paperGrain(ctx, innerW, innerH, rng, '#8A9096', 1400);
    ctx.restore();
  },
};

export const TEMPLATES: CardTemplate[] = [xuan, cloudTpl, grid, night, minimal, solar, ticket, polaroid];

export function getTemplate(id: string): CardTemplate {
  return TEMPLATES.find((t) => t.id === id) || TEMPLATES[0];
}
