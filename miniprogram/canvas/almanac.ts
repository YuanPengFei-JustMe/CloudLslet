import { YearReport } from '../services/almanac';
import { Ctx2D, roundRect, seededRandom } from './base';
import { createMeasure, wrapText } from './layout';
import { drawSeal } from './seal';

export const ALMANAC_WIDTH = 1080;
export const ALMANAC_HEIGHT = 1640;

function drawCloud(ctx: Ctx2D, cx: number, cy: number, s: number, alpha: number): void {
  const puffs: Array<[number, number, number]> = [
    [-64, 10, 42],
    [-22, -16, 54],
    [28, -22, 58],
    [72, 0, 44],
    [10, 14, 48],
  ];
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = '#FFFFFF';
  puffs.forEach(([dx, dy, r]) => {
    ctx.beginPath();
    ctx.arc(cx + dx * s, cy + dy * s, r * s, 0, Math.PI * 2);
    ctx.fill();
  });
  ctx.restore();
}

export function drawAlmanacPoster(ctx: Ctx2D, report: YearReport, fontFamily: string): void {
  const W = ALMANAC_WIDTH;
  const H = ALMANAC_HEIGHT;
  const rng = seededRandom(report.year * 997);

  ctx.clearRect(0, 0, W, H);

  // 背景：晴空到宣纸的柔和过渡
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, '#C5DAE8');
  bg.addColorStop(0.28, '#E7EFF4');
  bg.addColorStop(0.55, '#F6F2EA');
  bg.addColorStop(1, '#EFE8DA');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // 轻云与细纸纹
  drawCloud(ctx, 210, 160, 1.05, 0.72);
  drawCloud(ctx, 880, 130, 0.85, 0.62);

  ctx.fillStyle = '#7A6A55';
  ctx.globalAlpha = 0.035;
  for (let i = 0; i < 240; i++) {
    ctx.fillRect(rng() * W, rng() * H, 1.5, 1.5);
  }
  ctx.globalAlpha = 0.06;
  for (let i = 0; i < 120; i++) {
    ctx.fillRect(rng() * W, rng() * H, 1.2, 1.2);
  }
  ctx.globalAlpha = 1;

  // 外框
  ctx.strokeStyle = 'rgba(107, 113, 118, 0.22)';
  ctx.lineWidth = 2;
  ctx.strokeRect(52, 52, W - 104, H - 104);

  // 头部标题
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#5F798B';
  ctx.font = `normal 28px ${fontFamily}`;
  ctx.fillText('云 屿 小 笺 · 年 度 回 顾', W / 2, 168);

  ctx.fillStyle = '#2A3136';
  ctx.font = `bold 84px ${fontFamily}`;
  ctx.fillText(`${report.year} 岛屿年鉴`, W / 2, 268);

  if (report.firstDate) {
    ctx.fillStyle = '#7B848B';
    ctx.font = `normal 26px ${fontFamily}`;
    ctx.fillText(`${report.firstDate} — ${report.lastDate}`, W / 2, 344);
  }

  // 核心数据卡片（2×2）
  const cardX = 104;
  const cardW = W - cardX * 2;
  const gridY = 416;
  const cellW = (cardW - 28) / 2;
  const cellH = 196;

  const metrics = [
    { num: String(report.count), unit: '篇', label: '写下小笺' },
    { num: String(report.chars), unit: '字', label: '留存文字' },
    { num: String(report.days), unit: '天', label: '登岛记录' },
    { num: String(report.longestStreak), unit: '天', label: '最长连续' },
  ];

  metrics.forEach((m, idx) => {
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    const x = cardX + col * (cellW + 28);
    const y = gridY + row * (cellH + 28);

    ctx.save();
    roundRect(ctx, x, y, cellW, cellH, 24);
    ctx.fillStyle = 'rgba(252, 251, 248, 0.84)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(47, 52, 55, 0.06)';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.textAlign = 'left';
    ctx.fillStyle = '#2F3437';
    ctx.font = `bold 64px ${fontFamily}`;
    ctx.fillText(m.num, x + 44, y + 84);
    const numW = ctx.measureText(m.num).width;
    ctx.fillStyle = '#7C9DB2';
    ctx.font = `normal 28px ${fontFamily}`;
    ctx.fillText(m.unit, x + 44 + numW + 10, y + 96);

    ctx.fillStyle = '#858B90';
    ctx.font = `normal 26px ${fontFamily}`;
    ctx.fillText(m.label, x + 44, y + 146);
    ctx.restore();
  });

  // 心情色彩板块
  let curY = gridY + cellH * 2 + 28 + 56;
  ctx.save();
  roundRect(ctx, cardX, curY, cardW, 250, 24);
  ctx.fillStyle = 'rgba(252, 251, 248, 0.84)';
  ctx.fill();

  ctx.textAlign = 'left';
  ctx.fillStyle = '#6B7176';
  ctx.font = `normal 26px ${fontFamily}`;
  ctx.fillText('年度心情色彩', cardX + 44, curY + 54);

  const barX = cardX + 44;
  const barY = curY + 96;
  const barW = cardW - 88;
  const barH = 34;

  if (report.moods.length) {
    ctx.save();
    roundRect(ctx, barX, barY, barW, barH, 17);
    ctx.clip();
    let bx = barX;
    report.moods.forEach((m, i) => {
      const segW = i === report.moods.length - 1 ? barX + barW - bx : Math.max(12, barW * m.ratio);
      ctx.fillStyle = m.color;
      ctx.fillRect(bx, barY, segW, barH);
      bx += segW;
    });
    ctx.restore();

    let lx = barX;
    const ly = curY + 180;
    const maxRight = barX + barW;
    ctx.font = `normal 26px ${fontFamily}`;
    for (const m of report.moods.slice(0, 5)) {
      const label = `${m.label} ${m.count}`;
      const itemW = 28 + ctx.measureText(label).width + 28;
      if (lx + itemW - 28 > maxRight) break;
      ctx.fillStyle = m.color;
      ctx.beginPath();
      ctx.arc(lx + 10, ly, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#5B6267';
      ctx.fillText(label, lx + 28, ly + 1);
      lx += itemW;
    }
  } else {
    ctx.fillStyle = '#9EA4A8';
    ctx.font = `normal 28px ${fontFamily}`;
    ctx.fillText('这一年尚未标记心情色点，平静亦是风景。', barX, barY + 42);
  }
  ctx.restore();

  // 细节印记（最活跃月份 / 标签 / 慢递）
  curY += 290;
  ctx.textAlign = 'left';
  ctx.fillStyle = '#555C61';
  ctx.font = `normal 30px ${fontFamily}`;

  const highlights: string[] = [];
  if (report.busiestMonth) {
    highlights.push(
      `${report.busiestMonth.month} 月最常登岛，共写下 ${report.busiestMonth.count} 篇小笺`,
    );
  }
  if (report.topTags.length) {
    highlights.push(
      `年度常记标签：${report.topTags.map((t) => `#${t.tag}`).join('  ')}`,
    );
  }
  if (report.capsuleCount > 0) {
    highlights.push(`向未来的自己寄出了 ${report.capsuleCount} 封云屿慢递`);
  }

  const measure = createMeasure((s) => ctx.measureText(s).width);
  const wrappedLines: string[] = [];
  highlights.forEach((line) => {
    const segs = wrapText('· ' + line, cardW - 16, measure);
    wrappedLines.push(...segs);
  });

  // 结语与私印
  const footY = H - 236;
  const maxHighlightLines = Math.max(1, Math.min(4, Math.floor((footY - 64 - curY) / 50)));
  wrappedLines.slice(0, maxHighlightLines).forEach((line, idx) => {
    ctx.fillText(line, cardX + 8, curY + idx * 50);
  });
  ctx.strokeStyle = 'rgba(47, 52, 55, 0.1)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(cardX, footY - 46);
  ctx.lineTo(W - cardX, footY - 46);
  ctx.stroke();

  ctx.textAlign = 'left';
  ctx.fillStyle = '#2F3437';
  ctx.font = `normal 32px ${fontFamily}`;
  ctx.fillText(report.closing, cardX, footY + 18);

  ctx.fillStyle = '#8C9297';
  ctx.font = `normal 24px ${fontFamily}`;
  ctx.fillText('仅存于本机的私密记录 · 云 屿 小 笺', cardX, footY + 74);

  drawSeal(ctx, '云屿', 'bai', W - cardX - 116, footY - 12, 116, fontFamily);
}
