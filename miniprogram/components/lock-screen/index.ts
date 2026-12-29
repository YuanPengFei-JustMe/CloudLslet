import {
  BioMode,
  checkBiometricSupport,
  isBioEnabled,
  needsUnlock,
  subscribeLock,
  unlockSession,
  unsubscribeLock,
  verifyBiometric,
  verifyPin,
} from '../../services/lock';

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9'];

Component({
  options: {
    styleIsolation: 'apply-shared',
  },

  properties: {
    /**
     * guard: 自动监听锁状态，锁定时覆盖全屏（挂载在 Tab 页）
     * setup: 设置/修改暗号（输入两次确认）
     * verify: 验证当前暗号（用于关闭暗号前校验）
     */
    mode: {
      type: String,
      value: 'guard',
    },
    visible: {
      type: Boolean,
      value: false,
    },
  },

  data: {
    show: false,
    keys: KEYS,
    dots: [0, 1, 2, 3],
    input: '',
    firstPin: '',
    step: 1, // setup 模式: 1 输入新暗号, 2 再次确认
    title: '输入小岛暗号',
    hint: '验证后方可查看你的私密小笺',
    errorText: '',
    shake: false,
    bioMode: '' as BioMode,
    canBio: false,
  },

  observers: {
    visible(val: boolean) {
      if (this.properties.mode === 'guard') return;
      if (val) {
        this.resetForMode();
        this.setShow(true);
      } else {
        this.setShow(false, { input: '', firstPin: '', errorText: '' });
      }
    },
  },

  lifetimes: {
    attached() {
      if (this.properties.mode === 'guard') {
        const sub = (locked: boolean) => {
          if (locked) {
            this.resetForMode();
            this.setShow(true);
            this.refreshBio();
          } else {
            this.setShow(false, { input: '', errorText: '' });
          }
        };
        (this as unknown as { _sub: (l: boolean) => void })._sub = sub;
        subscribeLock(sub);
      }
    },
    detached() {
      const sub = (this as unknown as { _sub?: (l: boolean) => void })._sub;
      if (sub) unsubscribeLock(sub);
      if (this.data.show && !needsUnlock()) {
        wx.showTabBar({ animation: false, fail() {} });
      }
    },
  },

  methods: {
    syncTabBar(showing: boolean) {
      if (showing) {
        wx.hideTabBar({ animation: false, fail() {} });
      } else if (!needsUnlock()) {
        wx.showTabBar({ animation: false, fail() {} });
      }
    },

    setShow(nextShow: boolean, extra: Record<string, unknown> = {}) {
      const changed = nextShow !== this.data.show;
      this.setData({ show: nextShow, ...extra });
      if (changed) {
        this.syncTabBar(nextShow);
      }
    },
    resetForMode() {
      const m = this.properties.mode;
      if (m === 'setup') {
        this.setData({
          input: '',
          firstPin: '',
          step: 1,
          title: '设置 4 位暗号',
          hint: '请记住这组数字，仅保存在本机',
          errorText: '',
          canBio: false,
        });
      } else if (m === 'verify') {
        this.setData({
          input: '',
          firstPin: '',
          step: 1,
          title: '验证当前暗号',
          hint: '验证通过后方可关闭或修改暗号',
          errorText: '',
          canBio: false,
        });
      } else {
        this.setData({
          input: '',
          firstPin: '',
          step: 1,
          title: '输入小岛暗号',
          hint: '私密记录只属于你',
          errorText: '',
        });
      }
    },

    async refreshBio() {
      if (!isBioEnabled()) {
        this.setData({ canBio: false, bioMode: '' });
        return;
      }
      const mode = await checkBiometricSupport();
      this.setData({ bioMode: mode, canBio: !!mode });
    },

    triggerError(msg: string) {
      this.setData({ errorText: msg, shake: true, input: '' });
      setTimeout(() => this.setData({ shake: false }), 420);
    },

    onPressKey(e: WechatMiniprogram.BaseEvent) {
      const k = String(e.currentTarget.dataset.key || '');
      if (!k || this.data.input.length >= 4) return;
      const input = this.data.input + k;
      this.setData({ input, errorText: '' });
      if (input.length === 4) {
        setTimeout(() => this.handleComplete(input), 120);
      }
    },

    onDelete() {
      if (!this.data.input.length) return;
      this.setData({ input: this.data.input.slice(0, -1), errorText: '' });
    },

    handleComplete(pin: string) {
      const m = this.properties.mode;
      if (m === 'setup') {
        if (this.data.step === 1) {
          this.setData({
            firstPin: pin,
            input: '',
            step: 2,
            title: '再次输入暗号',
            hint: '请再输入一次以确认',
          });
          return;
        }
        if (pin !== this.data.firstPin) {
          this.setData({ step: 1, firstPin: '', title: '设置 4 位暗号', hint: '两次输入不一致，请重新设置' });
          this.triggerError('两次输入的暗号不一致');
          return;
        }
        this.setData({ input: '' });
        this.triggerEvent('complete', { pin });
        return;
      }

      if (m === 'verify') {
        if (verifyPin(pin)) {
          this.setData({ input: '' });
          this.triggerEvent('complete', { pin });
        } else {
          this.triggerError('暗号不对，请重试');
        }
        return;
      }

      // guard 模式
      if (verifyPin(pin)) {
        unlockSession();
        this.setShow(false, { input: '', errorText: '' });
        this.triggerEvent('unlocked');
      } else {
        this.triggerError('暗号不对，请重试');
      }
    },

    async onBioUnlock() {
      const ok = await verifyBiometric();
      if (ok) {
        unlockSession();
        this.setShow(false, { input: '', errorText: '' });
        this.triggerEvent('unlocked');
      }
    },

    onCancel() {
      this.triggerEvent('cancel');
    },

    onForgot() {
      wx.showModal({
        title: '忘记暗号怎么办？',
        content:
          '为了保护隐私，你的小笺与暗号都只保存在本机，开发者无法找回。\n\n若确实忘记，可在微信中「删除小程序」后重新进入即可重置（本机未同步的数据会一并清空）。',
        showCancel: false,
        confirmText: '知道了',
      });
    },

    noop() {},
  },
});
