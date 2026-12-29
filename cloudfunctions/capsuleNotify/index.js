const cloud = require('wx-server-sdk');

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
const db = cloud.database();
const _ = db.command;

function formatDay(ts) {
  const d = new Date(ts + 8 * 3600 * 1000); // 按北京时间展示日期
  const pad = (n) => (n < 10 ? '0' + n : String(n));
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}

/**
 * 每日定时触发（09:00）：向已到期且未发送过的时间胶囊推送一次性订阅消息。
 * 使用前请在 CloudBase 云函数环境变量中配置：
 * - CAPSULE_TEMPLATE_ID：微信公众平台选用的订阅消息模板 ID
 * - （可选）CAPSULE_FIELD_TITLE / CAPSULE_FIELD_DATE：按实际模板字段名覆盖默认的 thing1 / date2
 */
exports.main = async () => {
  const templateId = (process.env.CAPSULE_TEMPLATE_ID || '').trim();
  if (!templateId) {
    return { ok: true, skipped: 'missing_CAPSULE_TEMPLATE_ID' };
  }

  const titleKey = process.env.CAPSULE_FIELD_TITLE || 'thing1';
  const dateKey = process.env.CAPSULE_FIELD_DATE || 'date2';
  const now = Date.now();

  let list = [];
  try {
    const res = await db
      .collection('capsule_reminders')
      .where({ sent: false, unlockAt: _.lte(now) })
      .limit(100)
      .get();
    list = res.data || [];
  } catch (err) {
    const msg = String((err && err.errMsg) || err || '');
    if (msg.indexOf('NOT_EXIST') >= 0 || (err && err.errCode === -502005)) {
      return { ok: true, skipped: 'collection_not_exist' };
    }
    throw err;
  }

  let sentCount = 0;
  for (const item of list) {
    if (!item._openid || !item.noteId) continue;
    try {
      await cloud.openapi.subscribeMessage.send({
        touser: item._openid,
        templateId,
        page: `pages/detail/detail?id=${item.noteId}`,
        data: {
          [titleKey]: { value: '你有一封云屿慢递可以拆封了' },
          [dateKey]: { value: formatDay(item.unlockAt || now) },
        },
      });
      await db.collection('capsule_reminders').doc(item._id).update({
        data: { sent: true, sentAt: Date.now() },
      });
      sentCount += 1;
    } catch (err) {
      console.error('[capsuleNotify] send failed for', item._id, err);
      // 43101 表示用户拒收或次数已用完，标记完成以免重复重试
      if (err && err.errCode === 43101) {
        await db.collection('capsule_reminders').doc(item._id).update({
          data: { sent: true, sentAt: Date.now(), errCode: 43101 },
        });
      }
    }
  }

  return { ok: true, checked: list.length, sentCount };
};
