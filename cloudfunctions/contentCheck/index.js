const cloud = require('wx-server-sdk');

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });

/**
 * 文本内容安全检测（security.msgSecCheck v2）
 * 部署提示：云函数运行环境请选择 Node.js 18 或更高版本（避开 Node.js 16 的 sax 兼容问题）。
 */
exports.main = async (event) => {
  const content = String((event && event.content) || '').trim();
  if (!content) {
    return { suggest: 'pass' };
  }

  const { OPENID } = cloud.getWXContext();
  if (!OPENID) {
    return { suggest: 'unknown', reason: 'missing_openid' };
  }

  try {
    const res = await cloud.openapi.security.msgSecCheck({
      openid: OPENID,
      scene: 4, // 1 资料 / 2 评论 / 3 论坛 / 4 日志与随笔
      version: 2,
      content: content.slice(0, 2500),
    });

    const suggest = (res && res.result && res.result.suggest) || 'pass';
    return {
      suggest,
      label: res && res.result ? res.result.label : 100,
    };
  } catch (err) {
    // 87014: 内容含有违法违规内容
    if (err && err.errCode === 87014) {
      return { suggest: 'risky', errCode: 87014 };
    }
    console.error('[contentCheck] msgSecCheck error:', err);
    return {
      suggest: 'unknown',
      errCode: err && err.errCode ? err.errCode : -1,
    };
  }
};
