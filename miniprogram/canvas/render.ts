import { CanvasImageLike, Ctx2D, hashString, roundRect, seededRandom } from './base';
import { createMeasure, wrapText } from './layout';
import { drawSeal, SealStyle } from './seal';
import { getTemplate, Region } from './templates';

export const CARD_WIDTH = 1080;
/** 3:4 起步，短句也像一张完整的信笺 */
const MIN_HEIGHT = 1440;
/** iOS 上 Canvas 过大可能导出白图，限制总高度 */
const MAX_HEIGHT = 4000;
const SEAL_SIZE = 132;
const FOOTER_GAP = 96;
const PHOTO_GAP = 64;

export interface CardOptions {
  text: string;
  title?: string;
  templateId: string;
  fontSize: number;
  lineHeight: number;
  showDate: boolean;
  dateText: string;
  signature: string;
  sealText: string;
  sealStyle: SealStyle;
  watermark: boolean;
  fontFamily: string;
  /** 可选配图 */
  photo?: CanvasImageLike | null;
  /** 可选公版小程序码（仅限公版日签海报使用） */
  qrCode?: CanvasImageLike | null;
}

export interface CardLayout {
  width: number;
  height: number;
  lines: string[];
  titleLines: string[];
  titleSize: number;
  titleTop: number;
  photoTop: number;
  photoHeight: number;
  textTop: number;
  footerTop: number;
  hasFooter: boolean;
  truncated: boolean;
  region: Region;
}

function font(size: number, family: string, weight = 'normal'): string {
  return `${weight} ${Math.round(size)}px ${family}`;
}

export function layoutCard(ctx: Ctx2D, o: CardOptions): CardLayout {
  const tpl = getTemplate(o.templateId);
  const width = CARD_WIDTH;
  const contentW = width - tpl.padX * 2;

  ctx.font = font(o.fontSize, o.fontFamily);
  const lines = wrapText(o.text, contentW, createMeasure((s) => ctx.measureText(s).width));

  const titleSize = Math.round(o.fontSize * 0.64);
  ctx.font = font(titleSize, o.fontFamily);
  const titleLines = o.title
    ? wrapText(o.title, contentW, createMeasure((s) => ctx.measureText(s).width))
    : [];

  const hasPhoto = !!(o.photo && o.photo.width > 0 && o.photo.height > 0);
  const photoHeight = hasPhoto ? Math.round(contentW * 0.68) : 0;
  const photoBlock = hasPhoto ? photoHeight + PHOTO_GAP : 0;

  const lh = o.fontSize * o.lineHeight;
  const titleBlock = titleLines.length ? titleLines.length * titleSize * 1.7 + 56 : 0;
  const hasFooter = o.showDate || !!o.signature.trim() || !!o.sealText.trim();
  const footerBlock = hasFooter ? FOOTER_GAP + SEAL_SIZE : 0;
  const wmBlock = o.watermark ? 40 : 0;
  const fixed = tpl.padTop + titleBlock + photoBlock + footerBlock + tpl.padBottom + wmBlock;

  let shown = lines.length ? lines : [''];
  let truncated = false;
  const maxLines = Math.max(1, Math.floor((MAX_HEIGHT - fixed) / lh));
  if (shown.length > maxLines) {
    shown = shown.slice(0, maxLines);
    const last = Array.from(shown[maxLines - 1]);
    shown[maxLines - 1] = last.slice(0, Math.max(0, last.length - 2)).join('') + '……';
    truncated = true;
  }

  const textBlock = shown.length * lh;
  let height = fixed + textBlock;
  let offset = 0;
  if (height < MIN_HEIGHT) {
    offset = (MIN_HEIGHT - height) * 0.42;
    height = MIN_HEIGHT;
  }
  height = Math.ceil(height);

  const titleTop = tpl.padTop + offset;
  const photoTop = titleTop + titleBlock;
  const textTop = photoTop + photoBlock;
  const footerTop = textTop + textBlock + (hasFooter ? FOOTER_GAP : 0);
  const regionBottom = hasFooter ? footerTop + SEAL_SIZE : textTop + textBlock;

  return {
    width,
    height,
    lines: shown,
    titleLines,
    titleSize,
    titleTop,
    photoTop,
    photoHeight,
    textTop,
    footerTop,
    hasFooter,
    truncated,
    region: { x: tpl.padX, y: titleTop, w: contentW, h: regionBottom - titleTop },
  };
}

function drawCoverPhoto(
  ctx: Ctx2D,
  img: CanvasImageLike,
  x: number,
  y: number,
  w: number,
  h: number,
  radius: number,
): void {
  const imgRatio = img.width / img.height;
  const boxRatio = w / h;
  let sx = 0;
  let sy = 0;
  let sw = img.width;
  let sh = img.height;

  if (imgRatio > boxRatio) {
    sw = img.height * boxRatio;
    sx = (img.width - sw) / 2;
  } else {
    sh = img.width / boxRatio;
    sy = (img.height - sh) / 2;
  }

  ctx.save();
  roundRect(ctx, x, y, w, h, radius);
  ctx.clip();
  ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h);
  ctx.restore();

  ctx.save();
  roundRect(ctx, x, y, w, h, radius);
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.08)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();
}

export function drawCard(ctx: Ctx2D, o: CardOptions, L: CardLayout): void {
  const tpl = getTemplate(o.templateId);
  const W = L.width;
  const H = L.height;
  const contentW = W - tpl.padX * 2;
  const rng = seededRandom(hashString(o.templateId + ':' + H));

  ctx.clearRect(0, 0, W, H);
  tpl.background(ctx, W, H, rng, L.region);

  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';

  // 引导问题或副标题
  if (L.titleLines.length) {
    const tlh = L.titleSize * 1.7;
    ctx.fillStyle = tpl.meta;
    ctx.font = font(L.titleSize, o.fontFamily);
    L.titleLines.forEach((line, i) => ctx.fillText(line, tpl.padX, L.titleTop + i * tlh + tlh / 2));
    ctx.globalAlpha = 0.5;
    ctx.fillRect(tpl.padX, L.titleTop + L.titleLines.length * tlh + 22, 56, 2);
    ctx.globalAlpha = 1;
  }

  // 配图（圆角居中裁切）
  if (o.photo && L.photoHeight > 0) {
    drawCoverPhoto(ctx, o.photo, tpl.padX, L.photoTop, contentW, L.photoHeight, 20);
  }

  // 正文
  const lh = o.fontSize * o.lineHeight;
  ctx.fillStyle = tpl.ink;
  ctx.font = font(o.fontSize, o.fontFamily);
  L.lines.forEach((line, i) => {
    if (line) ctx.fillText(line, tpl.padX, L.textTop + i * lh + lh / 2);
  });

  // 落款与私印（若带公版小程序码，则画在左下角与右下角落款呼应）
  if (L.hasFooter) {
    if (o.qrCode && o.qrCode.width > 0 && o.qrCode.height > 0) {
      const qrSize = 112;
      const qx = tpl.padX;
      const qy = L.footerTop + (SEAL_SIZE - qrSize) / 2;
      ctx.save();
      roundRect(ctx, qx - 8, qy - 8, qrSize + 16, qrSize + 16, 14);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
      ctx.fill();
      ctx.drawImage(o.qrCode, 0, 0, o.qrCode.width, o.qrCode.height, qx, qy, qrSize, qrSize);
      ctx.textAlign = 'left';
      ctx.fillStyle = tpl.meta;
      ctx.font = font(20, o.fontFamily);
      ctx.fillText('长按登岛', qx + qrSize + 18, qy + qrSize - 18);
      ctx.restore();
    }

    let right = W - tpl.padX;
    if (o.sealText.trim()) {
      drawSeal(ctx, o.sealText, o.sealStyle, right - SEAL_SIZE, L.footerTop, SEAL_SIZE, o.fontFamily);
      right -= SEAL_SIZE + 32;
    }

    const metaSize = Math.max(26, Math.round(o.fontSize * 0.6));
    ctx.textAlign = 'right';
    const sig = o.signature.trim();
    if (sig) {
      ctx.fillStyle = tpl.ink;
      ctx.font = font(metaSize * 1.1, o.fontFamily);
      ctx.fillText('—— ' + sig, right, L.footerTop + SEAL_SIZE * (o.showDate ? 0.3 : 0.5));
    }
    if (o.showDate) {
      ctx.fillStyle = tpl.meta;
      ctx.font = font(metaSize, o.fontFamily);
      ctx.fillText(o.dateText, right, L.footerTop + SEAL_SIZE * (sig ? 0.76 : 0.5));
    }
  }

  // 品牌水印（克制，可关闭）
  if (o.watermark) {
    const text = '云 屿 小 笺';
    ctx.textAlign = 'center';
    ctx.fillStyle = tpl.meta;
    ctx.globalAlpha = 0.55;
    ctx.font = font(26, o.fontFamily);
    ctx.fillText(text, W / 2, H - Math.max(96, tpl.padBottom * 0.55));
    ctx.globalAlpha = 1;
  }
}
