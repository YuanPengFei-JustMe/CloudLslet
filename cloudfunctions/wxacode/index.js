const cloud = require('wx-server-sdk');

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });

/**
 * 生成指向首页的公版小程序码（不携带任何用户内容，需正式版上线后调用成功）
 */
exports.main = async () => {
  try {
    const res = await cloud.openapi.wxacode.getUnlimited({
      scene: 'solar',
      page: 'pages/index/index',
      width: 240,
      isHyaline: true,
    });
    if (!res || !res.buffer) {
      return { ok: false, reason: 'empty_buffer' };
    }
    return {
      ok: true,
      base64: res.buffer.toString('base64'),
    };
  } catch (err) {
    console.error('[wxacode] getUnlimited error:', err);
    return {
      ok: false,
      errCode: err && err.errCode ? err.errCode : -1,
    };
  }
};
