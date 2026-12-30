/**
 * 获取首页小程序码并缓存到 USER_DATA_PATH（仅用于公版日签海报，绝不携带用户内容）
 * 需要线上已发布正式版且已部署云函数 `wxacode`；失败时优雅返回空串。
 */
const fs = wx.getFileSystemManager();
const CACHE_PATH = `${wx.env.USER_DATA_PATH}/wxacode_home_v1.png`;

function fileExists(path: string): boolean {
  try {
    fs.accessSync(path);
    return true;
  } catch (_) {
    return false;
  }
}

export async function getHomeWxacodePath(): Promise<string> {
  if (fileExists(CACHE_PATH)) {
    return CACHE_PATH;
  }
  if (!wx.cloud) return '';
  try {
    const res = await wx.cloud.callFunction({ name: 'wxacode' });
    const data = (res.result || {}) as { ok?: boolean; base64?: string };
    if (!data.ok || !data.base64) return '';
    fs.writeFileSync(CACHE_PATH, data.base64, 'base64');
    return CACHE_PATH;
  } catch (e) {
    console.warn('[wxacode] fetch failed', e);
    return '';
  }
}
