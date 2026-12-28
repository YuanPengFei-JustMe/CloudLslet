import { CONFIG } from './config';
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
});
