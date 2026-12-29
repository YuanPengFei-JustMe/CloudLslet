const cloud = require('wx-server-sdk');

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
const db = cloud.database();

async function wipeCollection(name, openid) {
  try {
    const res = await db.collection(name).where({ _openid: openid }).remove();
    return (res && res.stats && res.stats.removed) || 0;
  } catch (err) {
    const msg = String((err && err.errMsg) || err || '');
    if (msg.indexOf('NOT_EXIST') >= 0 || (err && err.errCode === -502005)) {
      return 0;
    }
    throw err;
  }
}

/**
 * 清除当前登录用户在云端的全部个人数据（合规：保障用户删除权）
 */
exports.main = async () => {
  const { OPENID } = cloud.getWXContext();
  if (!OPENID) {
    return { ok: false, reason: 'missing_openid' };
  }

  const removedNotes = await wipeCollection('notes', OPENID);
  const removedReminders = await wipeCollection('capsule_reminders', OPENID);
  return { ok: true, removedNotes, removedReminders };
};
