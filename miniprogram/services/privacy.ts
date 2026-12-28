/**
 * 自定义隐私弹窗桥接
 * app 启动时注册 wx.onNeedPrivacyAuthorization，页面里的 <privacy-popup> 订阅显示。
 */
type PrivacyEvent = 'exposureAuthorization' | 'agree' | 'disagree';
type Resolver = (option: { event: PrivacyEvent; buttonId?: string }) => void;
type Listener = () => void;

export const PRIVACY_AGREE_BUTTON_ID = 'privacy-agree-btn';

let pending: Resolver | null = null;
const listeners: Listener[] = [];

export function initPrivacyBridge(): void {
  const api = wx as unknown as {
    onNeedPrivacyAuthorization?: (cb: (resolve: Resolver) => void) => void;
  };
  if (typeof api.onNeedPrivacyAuthorization !== 'function') return;

  api.onNeedPrivacyAuthorization((resolve) => {
    pending = resolve;
    const top = listeners[listeners.length - 1];
    if (top) {
      top();
    } else {
      // 当前页面没有挂弹窗组件：直接拒绝，避免接口一直挂起
      resolve({ event: 'disagree' });
      pending = null;
    }
  });
}

export function subscribePrivacy(fn: Listener): void {
  listeners.push(fn);
}

export function unsubscribePrivacy(fn: Listener): void {
  const i = listeners.indexOf(fn);
  if (i >= 0) listeners.splice(i, 1);
}

export function reportExposure(): void {
  if (pending) pending({ event: 'exposureAuthorization' });
}

export function resolvePrivacy(agree: boolean): void {
  if (!pending) return;
  pending(agree ? { event: 'agree', buttonId: PRIVACY_AGREE_BUTTON_ID } : { event: 'disagree' });
  pending = null;
}
