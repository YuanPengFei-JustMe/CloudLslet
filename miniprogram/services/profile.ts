/**
 * 个人头像本地持久化
 * 微信 chooseAvatar 与 chooseMedia 返回的可能是临时路径或远程链接，
 * 优先转存到 USER_DATA_PATH/profile（独立于 notes 目录，清空小笺不会误删头像）；
 * 在开发者工具等受限环境下自动走多级兜底，避免更新失败。
 */
const fs = wx.getFileSystemManager();
const PROFILE_DIR = `${wx.env.USER_DATA_PATH}/profile`;
const AVATAR_KEY = 'yx:profile:avatar:v1';
const MAX_BASE64_LEN = 260 * 1024;

export const DEFAULT_AVATAR = '/assets/logo.png';

function ensureProfileDir(): void {
  try {
    fs.accessSync(PROFILE_DIR);
  } catch (_) {
    try {
      fs.mkdirSync(PROFILE_DIR, true);
    } catch (_) {
      /* 目录已存在或无法创建时交由后续兜底处理 */
    }
  }
}

function isProfileFile(path: string): boolean {
  return path.indexOf(PROFILE_DIR) === 0;
}

function isDataUri(path: string): boolean {
  return path.indexOf('data:image/') === 0;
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
  const m = /\.([a-zA-Z0-9]{2,5})(?:\?.*)?$/.exec(path);
  const ext = m ? m[1].toLowerCase() : 'jpg';
  if (ext === 'png' || ext === 'webp' || ext === 'gif' || ext === 'jpeg' || ext === 'jpg') {
    return ext;
  }
  return 'jpg';
}

function mimeOf(ext: string): string {
  if (ext === 'png') return 'image/png';
  if (ext === 'webp') return 'image/webp';
  if (ext === 'gif') return 'image/gif';
  return 'image/jpeg';
}

/** 判断是否为真正的远程网络图片（排除微信内部虚拟前缀 http(s)://tmp/ 与 http(s)://usr/） */
function isRemoteUrl(path: string): boolean {
  return /^https?:\/\//i.test(path) && !/^https?:\/\/(tmp|usr)\//i.test(path);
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

function resolveLocalViaImageInfo(src: string): Promise<string | null> {
  return new Promise((resolve) => {
    wx.getImageInfo({
      src,
      success: (res) => resolve(res.path || null),
      fail: () => resolve(null),
    });
  });
}

function copyFileAsync(srcPath: string, destPath: string): Promise<boolean> {
  return new Promise((resolve) => {
    fs.copyFile({
      srcPath,
      destPath,
      success: () => resolve(true),
      fail: () => resolve(false),
    });
  });
}

function saveFileAsync(tempFilePath: string, filePath: string): Promise<string | null> {
  return new Promise((resolve) => {
    fs.saveFile({
      tempFilePath,
      filePath,
      success: (res) => resolve(res.savedFilePath || filePath),
      fail: () => resolve(null),
    });
  });
}

/** 尝试将本地临时文件持久化到 USER_DATA_PATH/profile，失败返回 null */
async function tryPersistFile(tempPath: string): Promise<string | null> {
  ensureProfileDir();
  const ext = extOf(tempPath);
  const target = `${PROFILE_DIR}/avatar_${Date.now()}.${ext}`;

  // 1. 优先复制（不破坏原临时路径）
  try {
    fs.copyFileSync(tempPath, target);
    return target;
  } catch (_) {
    /* fallback */
  }

  if (await copyFileAsync(tempPath, target)) {
    return target;
  }

  // 2. 尝试 readFile + writeFile（兼容部分开发者工具虚拟路径）
  try {
    const data = fs.readFileSync(tempPath);
    fs.writeFileSync(target, data);
    return target;
  } catch (_) {
    /* fallback */
  }

  // 3. 尝试 saveFile（同步 / 异步）
  try {
    const saved = fs.saveFileSync(tempPath, target);
    return saved || target;
  } catch (_) {
    /* fallback */
  }

  const savedAsync = await saveFileAsync(tempPath, target);
  if (savedAsync) return savedAsync;

  // 4. 小头像兜底转 data URI 存 Storage（不依赖文件系统权限且不会过期）
  try {
    const b64 = fs.readFileSync(tempPath, 'base64') as string;
    if (b64 && b64.length <= MAX_BASE64_LEN) {
      return `data:${mimeOf(ext)};base64,${b64}`;
    }
  } catch (_) {
    /* fallback */
  }

  return null;
}

/** 读取当前生效的头像路径；若已自定义但本地文件失效则自动回退默认头像 */
export function getAvatar(): string {
  const saved = readStoredAvatar();
  if (!saved) return DEFAULT_AVATAR;
  if (isDataUri(saved)) return saved;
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
  let finalPath = '';

  if (isDataUri(raw) || (isProfileFile(raw) && fileExists(raw))) {
    finalPath = raw;
  } else if (isRemoteUrl(raw)) {
    const temp = await downloadToTemp(raw);
    if (temp) {
      finalPath = (await tryPersistFile(temp)) || temp;
    } else {
      const localFromInfo = await resolveLocalViaImageInfo(raw);
      finalPath = (localFromInfo && (await tryPersistFile(localFromInfo))) || raw;
    }
  } else {
    finalPath = (await tryPersistFile(raw)) || '';
    if (!finalPath) {
      const localFromInfo = await resolveLocalViaImageInfo(raw);
      if (localFromInfo && localFromInfo !== raw) {
        finalPath = (await tryPersistFile(localFromInfo)) || '';
      }
    }
    if (!finalPath) {
      console.warn('[profile] persist fallback to raw path:', raw);
      finalPath = raw;
    }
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
