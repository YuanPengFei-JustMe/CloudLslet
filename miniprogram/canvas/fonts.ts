import { CONFIG } from '../config';

let loading: Promise<boolean> | null = null;

/**
 * 加载制笺字体（可选）。未配置 fontUrl 时直接使用系统宋体。
 * global: true 才能在 Canvas 中使用。
 */
export function ensureCardFont(): Promise<boolean> {
  if (!CONFIG.fontUrl) return Promise.resolve(false);
  if (!loading) {
    loading = new Promise<boolean>((resolve) => {
      const opts = {
        global: true,
        family: CONFIG.fontFamily,
        source: `url("${CONFIG.fontUrl}")`,
        scopes: ['webview', 'native'],
        success: () => resolve(true),
        fail: (err: unknown) => {
          console.warn('[font] load failed', err);
          loading = null;
          resolve(false);
        },
      };
      wx.loadFontFace(opts as unknown as WechatMiniprogram.LoadFontFaceOption);
    });
  }
  return loading;
}

export function cardFontFamily(): string {
  const fallback = '"Songti SC", "STSong", "Noto Serif CJK SC", "Source Han Serif SC", serif';
  return CONFIG.fontUrl ? `"${CONFIG.fontFamily}", ${fallback}` : fallback;
}
