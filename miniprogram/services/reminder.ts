import { CONFIG } from '../config';

/**
 * 时间胶囊到期一次性订阅消息提醒（数据最小化：云端仅存 noteId 与 unlockAt，不存信件正文）
 * 需先在微信公众平台选用订阅消息模板，并将模板 ID 填入 CONFIG.capsuleTemplateId。
 */
export async function requestCapsuleReminder(noteId: string, unlockAt: number): Promise<boolean> {
  const tmplId = (CONFIG.capsuleTemplateId || '').trim();
  if (!tmplId || !wx.cloud) return false;

  try {
    const res = await new Promise<Record<string, string>>((resolve, reject) => {
      wx.requestSubscribeMessage({
        tmplIds: [tmplId],
        success: (r) => resolve(r as unknown as Record<string, string>),
        fail: reject,
      });
    });

    if (res[tmplId] !== 'accept') return false;

    const db = wx.cloud.database();
    await db.collection('capsule_reminders').add({
      data: {
        noteId,
        unlockAt,
        sent: false,
        createdAt: Date.now(),
      },
    });
    return true;
  } catch (e) {
    console.warn('[capsuleReminder] skipped', e);
    return false;
  }
}
