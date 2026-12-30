/**
 * 文本内容安全检测（云函数 contentCheck → security.msgSecCheck v2）
 *
 * 策略：
 * - 保留保存前同步校验，确保审核员测试敏感词时可立即拦截；
 * - 增加 2.5 秒超时兜底（Promise.race），避免极弱网下长期转圈阻塞保存；
 * - risky：拦截；review：仅在「对外导出图片」时拦截，私人保存放行；
 * - 网络/云函数异常或超时：放行（fail-open），保证离线也能写字。
 */
export type CheckResult = 'pass' | 'review' | 'risky' | 'unknown';

const DEFAULT_TIMEOUT_MS = 2500;

export async function checkText(text: string, timeoutMs = DEFAULT_TIMEOUT_MS): Promise<CheckResult> {
  const content = (text || '').trim();
  if (!content) return 'pass';
  if (!wx.cloud) return 'unknown';

  let timer: ReturnType<typeof setTimeout> | null = null;
  const timeoutPromise = new Promise<CheckResult>((resolve) => {
    timer = setTimeout(() => {
      console.warn(`[contentCheck] timeout after ${timeoutMs}ms, fail-open`);
      resolve('unknown');
    }, timeoutMs);
  });

  const callPromise = (async (): Promise<CheckResult> => {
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
  })();

  try {
    return await Promise.race([callPromise, timeoutPromise]);
  } finally {
    if (timer) clearTimeout(timer);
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
