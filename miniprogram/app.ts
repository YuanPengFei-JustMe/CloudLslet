import { CONFIG } from './config';
import { ambient } from './services/ambient';
import { onAppHide, onAppShow } from './services/lock';
import { initPrivacyBridge } from './services/privacy';

App<IAppOption>({
  globalData: {
    cloudReady: false,
  },

  onLaunch() {
    initPrivacyBridge();

    if (wx.cloud) {
      try {
        wx.cloud.init({ env: CONFIG.cloudEnv, traceUser: false });
        this.globalData.cloudReady = true;
      } catch (e) {
        console.warn('[cloud] init failed', e);
      }
    }
  },

  onShow() {
    onAppShow();
  },

  /** 白噪音仅在前台伴听，切到后台自动暂停；同时记录暗号锁后台时间 */
  onHide() {
    ambient.pause();
    onAppHide();
  },
});
