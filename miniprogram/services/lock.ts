/**
 * 小岛暗号锁（4 位数字私密锁 + 可选生物识别）
 * - 不保存明文密码，仅保存加盐哈希；
 * - 切后台超过 15 秒才重新上锁，避免选相册/看设置误锁屏；
 * - 调用系统弹窗前可调用 suppressNextHide() 跳过本次上锁计时。
 */
const ENABLED_KEY = 'yx:lock:enabled:v1';
const HASH_KEY = 'yx:lock:hash:v1';
const BIO_KEY = 'yx:lock:bio:v1';
const SALT = 'yunyu_island_lock_v1:';
const RELOCK_GRACE_MS = 15000;

type Listener = (locked: boolean) => void;

let unlocked = false;
let hiddenAt = 0;
let suppressOnce = false;
let overlayCount = 0;
const listeners: Listener[] = [];

/** 遮罩引用计数：切换 verify → setup 时平滑保持状态（lock-screen z-index 950 高于页内 tab-bar） */
export function acquireLockOverlay(): void {
  overlayCount += 1;
}

export function releaseLockOverlay(): void {
  if (overlayCount > 0) overlayCount -= 1;
}

function hashPin(pin: string): string {
  const input = SALT + pin;
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b1;
  for (let i = 0; i < input.length; i++) {
    const c = input.charCodeAt(i);
    h1 ^= c;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= c + i * 17;
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  return `${(h1 >>> 0).toString(16)}_${(h2 >>> 0).toString(16)}`;
}

function emit(): void {
  const locked = needsUnlock();
  listeners.forEach((fn) => fn(locked));
}

export function isLockEnabled(): boolean {
  try {
    return !!wx.getStorageSync(ENABLED_KEY) && !!wx.getStorageSync(HASH_KEY);
  } catch (_) {
    return false;
  }
}

export function isBioEnabled(): boolean {
  try {
    return !!wx.getStorageSync(BIO_KEY);
  } catch (_) {
    return false;
  }
}

export function setBioEnabled(enabled: boolean): void {
  wx.setStorageSync(BIO_KEY, enabled);
}

export function needsUnlock(): boolean {
  return isLockEnabled() && !unlocked;
}

export function setPin(pin: string): void {
  if (!/^\d{4}$/.test(pin)) {
    throw new Error('暗号须为 4 位数字');
  }
  wx.setStorageSync(HASH_KEY, hashPin(pin));
  wx.setStorageSync(ENABLED_KEY, true);
  unlocked = true;
  emit();
}

export function verifyPin(pin: string): boolean {
  const saved = wx.getStorageSync(HASH_KEY);
  if (!saved || typeof saved !== 'string') return false;
  return hashPin(pin) === saved;
}

export function unlockSession(): void {
  unlocked = true;
  emit();
}

export function disableLock(): void {
  wx.removeStorageSync(ENABLED_KEY);
  wx.removeStorageSync(HASH_KEY);
  wx.removeStorageSync(BIO_KEY);
  unlocked = true;
  hiddenAt = 0;
  emit();
}

/** 在打开相册、预览大图、打开设置等系统界面前调用，避免返回时误触发锁屏 */
export function suppressNextHide(): void {
  suppressOnce = true;
}

export function onAppHide(): void {
  if (suppressOnce) {
    suppressOnce = false;
    hiddenAt = 0;
    return;
  }
  hiddenAt = Date.now();
}

export function onAppShow(now = Date.now()): void {
  // 回到前台后，任何未消耗的“跳过本次上锁”标记都已过期，避免误放宽下一次切后台
  suppressOnce = false;
  if (isLockEnabled() && hiddenAt > 0 && now - hiddenAt > RELOCK_GRACE_MS) {
    unlocked = false;
    emit();
  }
  hiddenAt = 0;
}

export function subscribeLock(fn: Listener): void {
  listeners.push(fn);
  fn(needsUnlock());
}

export function unsubscribeLock(fn: Listener): void {
  const i = listeners.indexOf(fn);
  if (i >= 0) listeners.splice(i, 1);
}

export type BioMode = 'fingerPrint' | 'facial' | '';

export function checkBiometricSupport(): Promise<BioMode> {
  return new Promise((resolve) => {
    if (typeof wx.checkIsSupportSoterAuthentication !== 'function') {
      resolve('');
      return;
    }
    wx.checkIsSupportSoterAuthentication({
      success: (res) => {
        const list = res.supportMode || [];
        if (list.indexOf('facial') >= 0) resolve('facial');
        else if (list.indexOf('fingerPrint') >= 0) resolve('fingerPrint');
        else resolve('');
      },
      fail: () => resolve(''),
    });
  });
}

export async function verifyBiometric(): Promise<boolean> {
  const mode = await checkBiometricSupport();
  if (!mode || typeof wx.startSoterAuthentication !== 'function') return false;
  return new Promise((resolve) => {
    wx.startSoterAuthentication({
      requestAuthModes: [mode],
      challenge: 'yunyu_island_unlock',
      authContent: '解锁你的云屿小笺',
      success: () => resolve(true),
      fail: () => resolve(false),
    });
  });
}
