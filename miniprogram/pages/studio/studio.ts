import { CanvasImageLike, CanvasNode, Ctx2D } from '../../canvas/base';
import { cardFontFamily, ensureCardFont } from '../../canvas/fonts';
import { CARD_WIDTH, CardLayout, CardOptions, drawCard, layoutCard } from '../../canvas/render';
import { SealStyle } from '../../canvas/seal';
import { TEMPLATES } from '../../canvas/templates';
import { CONFIG } from '../../config';
import { noteRepo } from '../../services/noteRepo';
import { blockedMessage, checkText } from '../../services/security';
import { chineseDate } from '../../utils/util';

const PREVIEW_WIDTH_RPX = 560;

const FONT_SIZES = [
  { label: '小', value: 38 },
  { label: '中', value: 44 },
  { label: '大', value: 52 },
];

const LINE_HEIGHTS = [
  { label: '紧', value: 1.75 },
  { label: '适中', value: 2.0 },
  { label: '疏', value: 2.3 },
];

const DEFAULT_SAMPLE = '风从云端吹过，\n在这里写下你想留住的一句话。';

interface StudioInstance {
  _canvas: CanvasNode | null;
  _ctx: Ctx2D | null;
  _layout: CardLayout | null;
  _photoImg: CanvasImageLike | null;
  _timer: number | null;
}

function safeDecode(v?: string): string {
  if (!v) return '';
  try {
    return decodeURIComponent(v);
  } catch (_) {
    return v;
  }
}

Page({
  data: {
    text: DEFAULT_SAMPLE,
    title: '',
    dateText: chineseDate(Date.now()),
    photoPath: '',
    includePhoto: false,
    templateId: TEMPLATES[0].id,
    templates: TEMPLATES.map((t) => ({ id: t.id, name: t.name, swatch: t.swatch })),
    fontSize: 44,
    fontSizes: FONT_SIZES,
    lineHeight: 2.0,
    lineHeights: LINE_HEIGHTS,
    showDate: true,
    signature: '',
    sealText: '云屿',
    sealStyle: 'bai' as SealStyle,
    watermark: true,
    editTextOpen: false,
    previewWidthRpx: PREVIEW_WIDTH_RPX,
    previewHeightRpx: Math.round((PREVIEW_WIDTH_RPX * 1440) / CARD_WIDTH),
    truncated: false,
    exporting: false,
    maxLen: CONFIG.maxContentLength,
  },

  onLoad(query: Record<string, string | undefined>) {
    const self = this as unknown as StudioInstance;
    self._canvas = null;
    self._ctx = null;
    self._layout = null;
    self._photoImg = null;
    self._timer = null;

    if (query.id) {
      const note = noteRepo.get(query.id);
      if (note) {
        const photoPath = note.images[0] || '';
        this.setData({
          text: note.content || '',
          title: note.prompt || '',
          dateText: chineseDate(note.createdAt),
          photoPath,
          includePhoto: !!photoPath,
          editTextOpen: !note.content,
        });
        return;
      }
    }

    if (query.text) {
      this.setData({
        text: safeDecode(query.text),
        title: safeDecode(query.title),
        signature: safeDecode(query.signature),
        editTextOpen: false,
      });
      return;
    }

    // 首页「摘一段制笺」入口：直接展开文案输入框
    this.setData({ editTextOpen: true });
  },

  onReady() {
    this.initCanvas();
  },

  onUnload() {
    const self = this as unknown as StudioInstance;
    if (self._timer) clearTimeout(self._timer);
  },

  initCanvas() {
    wx.createSelectorQuery()
      .select('#card-canvas')
      .fields({ node: true, size: true })
      .exec((res) => {
        const node = res && res[0] && (res[0].node as CanvasNode | undefined);
        if (!node) return;
        const self = this as unknown as StudioInstance;
        self._canvas = node;
        self._ctx = node.getContext('2d');

        if (this.data.photoPath && this.data.includePhoto) {
          this.loadPhoto(this.data.photoPath).then(() => this.renderNow());
        } else {
          this.renderNow();
        }

        ensureCardFont().then((loaded) => {
          if (loaded) this.renderNow();
        });
      });
  },

  loadPhoto(path: string): Promise<void> {
    const self = this as unknown as StudioInstance;
    if (!self._canvas || !path) {
      self._photoImg = null;
      return Promise.resolve();
    }
    return new Promise((resolve) => {
      if (!self._canvas) {
        resolve();
        return;
      }
      const img = self._canvas.createImage();
      img.onload = () => {
        self._photoImg = img;
        resolve();
      };
      img.onerror = () => {
        self._photoImg = null;
        resolve();
      };
      img.src = path;
    });
  },

  buildOptions(): CardOptions {
    const self = this as unknown as StudioInstance;
    const d = this.data;
    return {
      text: d.text,
      title: d.title || undefined,
      templateId: d.templateId,
      fontSize: d.fontSize,
      lineHeight: d.lineHeight,
      showDate: d.showDate,
      dateText: d.dateText,
      signature: d.signature,
      sealText: d.sealText,
      sealStyle: d.sealStyle,
      watermark: d.watermark,
      fontFamily: cardFontFamily(),
      photo: d.includePhoto ? self._photoImg : null,
    };
  },

  scheduleRender() {
    const self = this as unknown as StudioInstance;
    if (self._timer) clearTimeout(self._timer);
    self._timer = setTimeout(() => {
      self._timer = null;
      this.renderNow();
    }, 160) as unknown as number;
  },

  renderNow(): Promise<CardLayout | null> {
    const self = this as unknown as StudioInstance;
    if (!self._canvas || !self._ctx) return Promise.resolve(null);

    const opts = this.buildOptions();
    const layout = layoutCard(self._ctx, opts);
    self._layout = layout;

    const previewHeightRpx = Math.round((PREVIEW_WIDTH_RPX * layout.height) / layout.width);
    const paint = () => {
      if (!self._canvas || !self._ctx) return;
      self._canvas.width = layout.width;
      self._canvas.height = layout.height;
      drawCard(self._ctx, opts, layout);
    };

    return new Promise((resolve) => {
      if (
        previewHeightRpx !== this.data.previewHeightRpx ||
        layout.truncated !== this.data.truncated
      ) {
        this.setData({ previewHeightRpx, truncated: layout.truncated }, () => {
          paint();
          resolve(layout);
        });
      } else {
        paint();
        resolve(layout);
      }
    });
  },

  onToggleEditText() {
    this.setData({ editTextOpen: !this.data.editTextOpen });
  },

  onTextInput(e: WechatMiniprogram.Input) {
    this.setData({ text: e.detail.value });
    this.scheduleRender();
  },

  onChoosePhoto() {
    wx.chooseMedia({
      count: 1,
      mediaType: ['image'],
      sourceType: ['album', 'camera'],
      sizeType: ['compressed'],
      success: (res) => {
        const path = res.tempFiles[0] && res.tempFiles[0].tempFilePath;
        if (!path) return;
        this.setData({ photoPath: path, includePhoto: true }, () => {
          this.loadPhoto(path).then(() => this.renderNow());
        });
      },
      fail: () => {
        /* 用户取消 */
      },
    });
  },

  onTogglePhoto(e: WechatMiniprogram.SwitchChange) {
    const includePhoto = e.detail.value;
    this.setData({ includePhoto }, () => {
      if (includePhoto && this.data.photoPath) {
        this.loadPhoto(this.data.photoPath).then(() => this.renderNow());
      } else {
        this.renderNow();
      }
    });
  },

  onPickTemplate(e: WechatMiniprogram.BaseEvent) {
    const id = e.currentTarget.dataset.id as string;
    if (id === this.data.templateId) return;
    this.setData({ templateId: id }, () => this.renderNow());
  },

  onPickFontSize(e: WechatMiniprogram.BaseEvent) {
    const value = Number(e.currentTarget.dataset.value);
    if (value === this.data.fontSize) return;
    this.setData({ fontSize: value }, () => this.renderNow());
  },

  onPickLineHeight(e: WechatMiniprogram.BaseEvent) {
    const value = Number(e.currentTarget.dataset.value);
    if (value === this.data.lineHeight) return;
    this.setData({ lineHeight: value }, () => this.renderNow());
  },

  onSignatureInput(e: WechatMiniprogram.Input) {
    this.setData({ signature: e.detail.value });
    this.scheduleRender();
  },

  onSealTextInput(e: WechatMiniprogram.Input) {
    this.setData({ sealText: e.detail.value });
    this.scheduleRender();
  },

  onPickSealStyle(e: WechatMiniprogram.BaseEvent) {
    const style = e.currentTarget.dataset.style as SealStyle;
    if (style === this.data.sealStyle) return;
    this.setData({ sealStyle: style }, () => this.renderNow());
  },

  onToggleDate(e: WechatMiniprogram.SwitchChange) {
    this.setData({ showDate: e.detail.value }, () => this.renderNow());
  },

  onToggleWatermark(e: WechatMiniprogram.SwitchChange) {
    this.setData({ watermark: e.detail.value }, () => this.renderNow());
  },

  async onExport() {
    if (this.data.exporting) return;
    if (!this.data.text.trim()) {
      wx.showToast({ title: '先写几句文字吧', icon: 'none' });
      return;
    }

    const self = this as unknown as StudioInstance;
    if (!self._canvas) {
      wx.showToast({ title: '画布准备中，请稍候', icon: 'none' });
      return;
    }

    if (self._timer) {
      clearTimeout(self._timer);
      self._timer = null;
    }

    this.setData({ exporting: true });
    wx.showLoading({ title: '正在制笺', mask: true });

    try {
      const checkStr = [this.data.text, this.data.title, this.data.signature, this.data.sealText]
        .join(' ')
        .trim();
      const verdict = await checkText(checkStr);
      if (verdict === 'risky' || verdict === 'review') {
        wx.hideLoading();
        blockedMessage('信笺未能导出', '内容中可能含有不适宜的信息，请修改后再试。');
        return;
      }

      const layout = await this.renderNow();
      if (!layout || !self._canvas) {
        wx.hideLoading();
        return;
      }

      const filePath = await new Promise<string>((resolve, reject) => {
        wx.canvasToTempFilePath({
          canvas: self._canvas as unknown as WechatMiniprogram.Canvas,
          x: 0,
          y: 0,
          width: layout.width,
          height: layout.height,
          destWidth: layout.width,
          destHeight: layout.height,
          fileType: 'png',
          quality: 1,
          success: (res) => resolve(res.tempFilePath),
          fail: reject,
        });
      });

      await new Promise<void>((resolve, reject) => {
        wx.saveImageToPhotosAlbum({
          filePath,
          success: () => resolve(),
          fail: reject,
        });
      });

      wx.hideLoading();
      wx.showToast({ title: '已保存到相册', icon: 'success' });
    } catch (e) {
      wx.hideLoading();
      const errMsg = (e as { errMsg?: string })?.errMsg || '';
      if (errMsg.indexOf('cancel') >= 0) return;
      if (
        errMsg.indexOf('auth deny') >= 0 ||
        errMsg.indexOf('auth denied') >= 0 ||
        errMsg.indexOf('authorize') >= 0
      ) {
        wx.showModal({
          title: '需要相册权限',
          content: '请在设置中开启「保存到相册」，再保存这张信笺。',
          confirmText: '去开启',
          success: (res) => {
            if (res.confirm) wx.openSetting({});
          },
        });
        return;
      }
      console.warn('[studio export]', e);
      wx.showToast({ title: '保存失败，请重试', icon: 'none' });
    } finally {
      this.setData({ exporting: false });
    }
  },
});
