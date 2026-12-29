import { suppressNextHide } from '../../services/lock';
import {
  PRIVACY_AGREE_BUTTON_ID,
  reportExposure,
  resolvePrivacy,
  subscribePrivacy,
  unsubscribePrivacy,
} from '../../services/privacy';

Component({
  options: {
    styleIsolation: 'apply-shared',
  },

  data: {
    show: false,
    agreeId: PRIVACY_AGREE_BUTTON_ID,
  },

  lifetimes: {
    attached() {
      const handler = () => {
        this.setData({ show: true });
        reportExposure();
      };
      (this as unknown as { _handler: () => void })._handler = handler;
      subscribePrivacy(handler);
    },
    detached() {
      const handler = (this as unknown as { _handler?: () => void })._handler;
      if (handler) unsubscribePrivacy(handler);
      if (this.data.show) resolvePrivacy(false);
    },
  },

  methods: {
    onOpenContract() {
      suppressNextHide();
      wx.openPrivacyContract({});
    },
    onAgree() {
      resolvePrivacy(true);
      this.setData({ show: false });
    },
    onDisagree() {
      resolvePrivacy(false);
      this.setData({ show: false });
    },
    noop() {},
  },
});
