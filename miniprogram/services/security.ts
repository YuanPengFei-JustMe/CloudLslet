/**
 * 文本内容安全检测（云函数 contentCheck → security.msgSecCheck v2）
 *
 * 策略：
 * - risky：拦截
 * - review：仅在「对外导出图片」时拦截，私人保存放行
 * - 网络/云函数异常：放行（fail-open），保证离线也能写字
 */
export type CheckResult = 'pass' | 'review' | 'risky' | 'unknown';

export async function checkText(text: string): Promise<CheckResult> {
  const content = (text || '').trim();
  if (!content) return 'pass';
  if (!wx.cloud) return 'unknown';
  try {
    const res = await wx.cloud.callFunction({
      name: 'contentCheck',
      data: { content: content.slice(0, 2500) },
    });
    const r = (res.result || {}) as { suggest?: string };
    if (r.suggest === 'risky' || r.suggest === 'review' || r.suggest === 'pass') {
      return r.suggest;
    }
    return 'unknown';
  } catch (e) {
    console.warn('[contentCheck] failed', e);
    return 'unknown';
  }
}

export function blockedMessage(
  title = '小笺未能保存',
  content = '内容中可能含有不适宜的信息，请修改后再试。',
): void {
  wx.showModal({
    title,
    content,
    showCancel: false,
    confirmText: '好的',
  });
}
