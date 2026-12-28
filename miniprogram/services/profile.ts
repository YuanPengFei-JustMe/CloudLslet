/**
 * 个人头像本地持久化
 * 微信 chooseAvatar 与 chooseMedia 返回的都是临时路径，需转存到 USER_DATA_PATH/profile，
 * 且独立于 notes 目录，避免清空小笺时误删头像。
 */
const fs = wx.getFileSystemManager();
const PROFILE_DIR = `${wx.env.USER_DATA_PATH}/profile`;
const AVATAR_KEY = 'yx:profile:avatar:v1';

export const DEFAULT_AVATAR = '/assets/logo.png';

function ensureProfileDir(): void {
  try {
    fs.accessSync(PROFILE_DIR);
  } catch (_) {
    fs.mkdirSync(PROFILE_DIR, true);
  }
}

function isProfileFile(path: string): boolean {
  return path.indexOf(PROFILE_DIR) === 0;
}

function fileExists(path: string): boolean {
  try {
    fs.accessSync(path);
    return true;
  } catch (_) {
    return false;
  }
}

function extOf(path: string): string {
  const m = /\.(\w{2,5})(?:\?.*)?$/.exec(path);
  return m ? m[1].toLowerCase() : 'jpg';
}

function isRemoteUrl(path: string): boolean {
  return /^https?:\/\//i.test(path) && path.indexOf('http://tmp/') !== 0;
}

function readStoredAvatar(): string {
  try {
    const val = wx.getStorageSync(AVATAR_KEY);
    return typeof val === 'string' ? val.trim() : '';
  } catch (_) {
    return '';
  }
}

function removeProfileFile(path: string): void {
  if (!path || !isProfileFile(path)) return;
  try {
    fs.unlinkSync(path);
  } catch (_) {
    /* 文件可能已不存在 */
  }
}

function downloadToTemp(url: string): Promise<string | null> {
  return new Promise((resolve) => {
    wx.downloadFile({
      url,
      success: (res) => {
        resolve(res.statusCode === 200 && res.tempFilePath ? res.tempFilePath : null);
      },
      fail: () => resolve(null),
    });
  });
}

function persistTempFile(tempPath: string): string {
  ensureProfileDir();
  const target = `${PROFILE_DIR}/avatar_${Date.now()}.${extOf(tempPath)}`;
  try {
    const saved = fs.saveFileSync(tempPath, target);
    return saved || target;
  } catch (_) {
    fs.copyFileSync(tempPath, target);
    return target;
  }
}

/** 读取当前生效的头像路径；若已自定义但本地文件失效则自动回退默认头像 */
export function getAvatar(): string {
  const saved = readStoredAvatar();
  if (!saved) return DEFAULT_AVATAR;
  if (isProfileFile(saved) && !fileExists(saved)) {
    wx.removeStorageSync(AVATAR_KEY);
    return DEFAULT_AVATAR;
  }
  return saved;
}

export function hasCustomAvatar(): boolean {
  return getAvatar() !== DEFAULT_AVATAR;
}

/** 保存新头像并清理旧的本地头像文件 */
export async function saveAvatar(sourcePath: string): Promise<string> {
  const raw = (sourcePath || '').trim();
  if (!raw) throw new Error('未获取到有效头像');

  const previous = readStoredAvatar();
  let finalPath = raw;

  if (isProfileFile(raw) && fileExists(raw)) {
    finalPath = raw;
  } else if (isRemoteUrl(raw)) {
    const temp = await downloadToTemp(raw);
    finalPath = temp ? persistTempFile(temp) : raw;
  } else {
    finalPath = persistTempFile(raw);
  }

  wx.setStorageSync(AVATAR_KEY, finalPath);
  if (previous && previous !== finalPath) {
    removeProfileFile(previous);
  }
  return finalPath;
}

/** 恢复为默认云屿图标并清理本地自定义头像文件 */
export function resetAvatar(): string {
  const previous = readStoredAvatar();
  wx.removeStorageSync(AVATAR_KEY);
  removeProfileFile(previous);
  return DEFAULT_AVATAR;
}
