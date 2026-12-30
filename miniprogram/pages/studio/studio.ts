import { CanvasImageLike, CanvasNode, Ctx2D } from '../../canvas/base';
import { cardFontFamily, ensureCardFont } from '../../canvas/fonts';
import { CARD_WIDTH, CardLayout, CardOptions, drawCard, layoutCard } from '../../canvas/render';
import { SealStyle } from '../../canvas/seal';
import { TEMPLATES } from '../../canvas/templates';
import { CONFIG } from '../../config';
import { suppressNextHide } from '../../services/lock';
import { noteRepo } from '../../services/noteRepo';
import { blockedMessage, checkText } from '../../services/security';
import { getHomeWxacodePath } from '../../services/wxacode';
import { chineseDate } from '../../utils/util';

const PREVIEW_WIDTH_RPX = 490;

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
  _qrImg: CanvasImageLike | null;
  _timer: number | null;
  _mountTimer: number | null;
  _renderSeq: number;
  _unloaded: boolean;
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
    activeTab: 'paper' as 'paper' | 'layout' | 'seal',
    templateId: TEMPLATES[0].id,
    templates: TEMPLATES.map((t) => ({ id: t.id, name: t.name, swatch: t.swatch, badgeLabel: t.badgeLabel || '' })),
    isPublicQuote: false,
    showQr: false,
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
    previewSrc: '',
    canvasMounted: false,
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
    self._qrImg = null;
    self._timer = null;
    self._mountTimer = null;
    self._renderSeq = 0;
    self._unloaded = false;

    if (query.id) {
      const note = noteRepo.get(query.id);
      if (note) {
        const photoPath = note.images[0] || '';
        const text = note.content || '';
        let signature = '';
        const m = /(?:^|\n)\s*[—–-]{2,}\s*(?:摘自)?\s*([^\n]{1,18})/.exec(text);
        if (m && m[1]) {
          signature = m[1].trim();
        }
        this.setData({
          text,
          title: note.prompt || '',
          dateText: chineseDate(note.createdAt),
          signature,
          photoPath,
          includePhoto: !!photoPath,
          editTextOpen: !text,
        });
        return;
      }
    }

    if (query.text) {
      this.setData({
        text: safeDecode(query.text),
        title: safeDecode(query.title),
        signature: safeDecode(query.signature),
        isPublicQuote: query.publicQuote === '1',
        editTextOpen: false,
      });
      return;
    }

    // 首页「摘一段制笺」入口：切到排版页并展开文案输入框
    this.setData({ activeTab: 'layout', editTextOpen: true });
  },

  onReady() {
    const self = this as unknown as StudioInstance;
    self._mountTimer = setTimeout(() => {
      self._mountTimer = null;
      if (self._unloaded) return;
      this.setData({ canvasMounted: true }, () => this.initCanvas());
    }, 60) as unknown as number;
  },

  onUnload() {
    const self = this as unknown as StudioInstance;
    self._unloaded = true;
    if (self._timer) clearTimeout(self._timer);
    if (self._mountTimer) clearTimeout(self._mountTimer);
  },

  initCanvas() {
    wx.createSelectorQuery()
      .select('#card-canvas')
      .fields({ node: true, size: true })
      .exec((res) => {
        const self = this as unknown as StudioInstance;
        if (self._unloaded) return;
        const node = res && res[0] && (res[0].node as CanvasNode | undefined);
        if (!node) return;
        self._canvas = node;
        self._ctx = node.getContext('2d');

        if (this.data.photoPath && this.data.includePhoto) {
          this.loadPhoto(this.data.photoPath).then(() => this.renderNow());
        } else {
          this.renderNow();
        }

        ensureCardFont().then((loaded) => {
          if (loaded && !self._unloaded) this.renderNow();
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
      qrCode: d.isPublicQuote && d.showQr ? self._qrImg : null,
    };
  },

  async onToggleQr(e: WechatMiniprogram.SwitchChange) {
    const want = e.detail.value;
    if (!want) {
      this.setData({ showQr: false }, () => this.renderNow());
      return;
    }
    const self = this as unknown as StudioInstance;
    if (self._qrImg) {
      this.setData({ showQr: true }, () => this.renderNow());
      return;
    }
    wx.showLoading({ title: '获取小程序码', mask: true });
    const path = await getHomeWxacodePath();
    wx.hideLoading();
    if (!path || !self._canvas) {
      this.setData({ showQr: false });
      wx.showToast({ title: '暂未获取到小程序码', icon: 'none' });
      return;
    }
    await new Promise<void>((resolve) => {
      if (!self._canvas) {
        resolve();
        return;
      }
      const img = self._canvas.createImage();
      img.onload = () => {
        self._qrImg = img;
        resolve();
      };
      img.onerror = () => {
        self._qrImg = null;
        resolve();
      };
      img.src = path;
    });
    if (self._qrImg) {
      this.setData({ showQr: true }, () => this.renderNow());
    } else {
      this.setData({ showQr: false });
      wx.showToast({ title: '小程序码加载失败', icon: 'none' });
    }
  },

  scheduleRender() {
    const self = this as unknown as StudioInstance;
    if (self._timer) clearTimeout(self._timer);
    self._timer = setTimeout(() => {
      self._timer = null;
      this.renderNow();
    }, 180) as unknown as number;
  },

  exportCanvasImage(layout: CardLayout): Promise<string> {
    const self = this as unknown as StudioInstance;
    return new Promise((resolve, reject) => {
      if (!self._canvas) {
        reject(new Error('canvas_not_ready'));
        return;
      }
      wx.canvasToTempFilePath({
        canvas: self._canvas as unknown as WechatMiniprogram.Canvas,
        destWidth: layout.width,
        destHeight: layout.height,
        fileType: 'png',
        quality: 1,
        success: (res) => resolve(res.tempFilePath),
        fail: reject,
      });
    });
  },

  /** 在离屏 Canvas 上绘制并输出临时图供纯 WebView <image> 展示，彻底避免同层 Canvas 抢先浮现 */
  async renderNow(): Promise<string> {
    const self = this as unknown as StudioInstance;
    if (!self._canvas || !self._ctx || self._unloaded) return '';

    const seq = ++self._renderSeq;
    const opts = this.buildOptions();
    const layout = layoutCard(self._ctx, opts);
    self._layout = layout;

    const previewHeightRpx = Math.round((PREVIEW_WIDTH_RPX * layout.height) / layout.width);
    if (
      previewHeightRpx !== this.data.previewHeightRpx ||
      layout.truncated !== this.data.truncated
    ) {
      await new Promise<void>((resolve) => {
        this.setData({ previewHeightRpx, truncated: layout.truncated }, () => resolve());
      });
    }

    if (self._unloaded || seq !== self._renderSeq || !self._canvas || !self._ctx) return '';

    self._canvas.width = layout.width;
    self._canvas.height = layout.height;
    drawCard(self._ctx, opts, layout);

    try {
      const filePath = await this.exportCanvasImage(layout);
      if (self._unloaded || seq !== self._renderSeq) return '';
      this.setData({ previewSrc: filePath });
      return filePath;
    } catch (e) {
      console.warn('[studio] preview render failed', e);
      return '';
    }
  },

  onSwitchTab(e: WechatMiniprogram.BaseEvent) {
    const tab = e.currentTarget.dataset.tab as 'paper' | 'layout' | 'seal';
    if (tab && tab !== this.data.activeTab) {
      this.setData({ activeTab: tab });
    }
  },

  async onPreviewFull() {
    let src = this.data.previewSrc;
    if (!src) {
      src = await this.renderNow();
    }
    if (src) {
      suppressNextHide();
      wx.previewImage({ current: src, urls: [src] });
    }
  },

  onToggleEditText() {
    this.setData({ editTextOpen: !this.data.editTextOpen });
  },

  onTextInput(e: WechatMiniprogram.Input) {
    this.setData({ text: e.detail.value });
    this.scheduleRender();
  },

  onChoosePhoto() {
    suppressNextHide();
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

    let needRerender = !this.data.previewSrc;
    if (self._timer) {
      clearTimeout(self._timer);
      self._timer = null;
      needRerender = true;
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

      const filePath = needRerender ? await this.renderNow() : this.data.previewSrc;
      if (!filePath) {
        wx.hideLoading();
        wx.showToast({ title: '生成失败，请重试', icon: 'none' });
        return;
      }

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
            if (res.confirm) {
              suppressNextHide();
              wx.openSetting({});
            }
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
