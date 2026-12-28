/**
 * 可信时间获取：优先从云函数 serverTime 同步偏差（防止修改手机时间提前拆开时间胶囊），
 * 未部署云函数或离线时平滑回退到本机时间。
 */
let offsetMs = 0;
let syncedAt = 0;
const SYNC_TTL = 5 * 60 * 1000;

export function nowTrustedSync(): number {
  return Date.now() + offsetMs;
}

export async function getTrustedNow(): Promise<number> {
  if (!wx.cloud || (syncedAt && Date.now() - syncedAt < SYNC_TTL)) {
    return nowTrustedSync();
  }
  try {
    const before = Date.now();
    const res = await wx.cloud.callFunction({ name: 'serverTime' });
    const after = Date.now();
    const serverNow = (res.result as { now?: number } | undefined)?.now;
    if (typeof serverNow === 'number' && serverNow > 0) {
      const mid = (before + after) / 2;
      offsetMs = serverNow - mid;
      syncedAt = after;
    }
  } catch (_) {
    /* 离线或未部署 serverTime 云函数，回退本机时间 */
  }
  return nowTrustedSync();
}
