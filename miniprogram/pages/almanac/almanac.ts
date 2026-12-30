import { ALMANAC_HEIGHT, ALMANAC_WIDTH, drawAlmanacPoster } from '../../canvas/almanac';
import { CanvasNode, Ctx2D } from '../../canvas/base';
import { cardFontFamily, ensureCardFont } from '../../canvas/fonts';
import { availableYears, buildYearReport, YearReport } from '../../services/almanac';
import { nowTrustedSync } from '../../services/clock';
import { suppressNextHide } from '../../services/lock';
import { noteRepo } from '../../services/noteRepo';

interface AlmanacInstance {
  _canvas: CanvasNode | null;
  _ctx: Ctx2D | null;
  _renderSeq: number;
  _unloaded: boolean;
  _mountTimer: number | null;
}

Page({
  data: {
    years: [] as number[],
    year: new Date().getFullYear(),
    report: null as YearReport | null,
    exporting: false,
    canvasMounted: false,
    previewSrc: '',
    previewWidthRpx: 580,
    previewHeightRpx: Math.round((580 * ALMANAC_HEIGHT) / ALMANAC_WIDTH),
  },

  onLoad() {
    const self = this as unknown as AlmanacInstance;
    self._canvas = null;
    self._ctx = null;
    self._renderSeq = 0;
    self._unloaded = false;
    self._mountTimer = null;

    const notes = noteRepo.list();
    const years = availableYears(notes);
    const year = years[0];
    this.setData({
      years,
      year,
      report: buildYearReport(notes, year, nowTrustedSync()),
    });
  },

  onReady() {
    const self = this as unknown as AlmanacInstance;
    self._mountTimer = setTimeout(() => {
      self._mountTimer = null;
      if (self._unloaded) return;
      this.setData({ canvasMounted: true }, () => this.initCanvas());
    }, 60) as unknown as number;
  },

  initCanvas() {
    wx.createSelectorQuery()
      .select('#almanac-canvas')
      .fields({ node: true, size: true })
      .exec((res) => {
        const self = this as unknown as AlmanacInstance;
        if (self._unloaded) return;
        const node = res && res[0] && (res[0].node as CanvasNode | undefined);
        if (!node) return;
        self._canvas = node;
        self._ctx = node.getContext('2d');
        this.renderPoster();

        ensureCardFont().then((loaded) => {
          if (loaded && !self._unloaded) this.renderPoster();
        });
      });
  },

  onUnload() {
    const self = this as unknown as AlmanacInstance;
    self._unloaded = true;
    if (self._mountTimer) clearTimeout(self._mountTimer);
  },

  async renderPoster(): Promise<string> {
    const self = this as unknown as AlmanacInstance;
    if (!self._canvas || !self._ctx || !this.data.report || self._unloaded) return '';

    const seq = ++self._renderSeq;
    self._canvas.width = ALMANAC_WIDTH;
    self._canvas.height = ALMANAC_HEIGHT;
    drawAlmanacPoster(self._ctx, this.data.report, cardFontFamily());

    try {
      const filePath = await new Promise<string>((resolve, reject) => {
        if (!self._canvas) {
          reject(new Error('canvas_not_ready'));
          return;
        }
        wx.canvasToTempFilePath({
          canvas: self._canvas as unknown as WechatMiniprogram.Canvas,
          destWidth: ALMANAC_WIDTH,
          destHeight: ALMANAC_HEIGHT,
          fileType: 'png',
          quality: 1,
          success: (res) => resolve(res.tempFilePath),
          fail: reject,
        });
      });
      if (self._unloaded || seq !== self._renderSeq) return '';
      this.setData({ previewSrc: filePath });
      return filePath;
    } catch (e) {
      console.warn('[almanac] render failed', e);
      return '';
    }
  },

  onPickYear(e: WechatMiniprogram.BaseEvent) {
    const year = Number(e.currentTarget.dataset.year);
    if (!year || year === this.data.year) return;
    const report = buildYearReport(noteRepo.list(), year, nowTrustedSync());
    this.setData({ year, report }, () => this.renderPoster());
  },

  onPreviewFull() {
    if (this.data.previewSrc) {
      suppressNextHide();
      wx.previewImage({ current: this.data.previewSrc, urls: [this.data.previewSrc] });
    }
  },

  async onExport() {
    if (this.data.exporting) return;
    this.setData({ exporting: true });
    wx.showLoading({ title: '正在生成年鉴', mask: true });
    try {
      const filePath = this.data.previewSrc || (await this.renderPoster());
      if (!filePath) {
        wx.hideLoading();
        wx.showToast({ title: '海报准备中，请稍候', icon: 'none' });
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
      wx.showToast({ title: '年度海报已保存', icon: 'success' });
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
          content: '请在设置中开启「保存到相册」，再保存年度回顾海报。',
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
      wx.showToast({ title: '保存失败，请重试', icon: 'none' });
    } finally {
      this.setData({ exporting: false });
    }
  },
});
