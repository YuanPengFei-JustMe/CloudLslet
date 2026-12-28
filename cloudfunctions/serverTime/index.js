const cloud = require('wx-server-sdk');

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });

/**
 * 返回服务器当前时间戳（毫秒），供时间胶囊校验解锁日使用。
 */
exports.main = async () => {
  return { now: Date.now() };
};
