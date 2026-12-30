/**
 * 本地图片持久化
 * chooseMedia 返回的是临时路径，会被系统清理，必须转存到 USER_DATA_PATH。
 */
const fs = wx.getFileSystemManager();
const DIR = `${wx.env.USER_DATA_PATH}/notes`;

function ensureDir(): void {
  try {
    fs.accessSync(DIR);
  } catch (_) {
    fs.mkdirSync(DIR, true);
  }
}

function extOf(path: string): string {
  const m = /\.(\w{2,5})(?:\?.*)?$/.exec(path);
  return m ? m[1].toLowerCase() : 'jpg';
}

export function isPersisted(path: string): boolean {
  return path.indexOf(DIR) === 0;
}

/** 将临时图片转存为永久文件，已转存过的路径原样返回（多级兜底） */
export function persistImages(paths: string[], noteId: string): string[] {
  ensureDir();
  return paths.map((p, i) => {
    if (isPersisted(p)) return p;
    const target = `${DIR}/${noteId}_${Date.now()}_${i}.${extOf(p)}`;
    try {
      fs.copyFileSync(p, target);
      return target;
    } catch (_) {
      /* fallback to saveFileSync */
    }
    try {
      const saved = fs.saveFileSync(p, target);
      return saved || target;
    } catch (_) {
      console.warn('[media] persist fallback to raw path:', p);
      return p;
    }
  });
}

export function removeFiles(paths: string[]): void {
  paths.filter(isPersisted).forEach((p) => {
    try {
      fs.unlinkSync(p);
    } catch (_) {
      /* 文件可能已不存在 */
    }
  });
}

export function removeAllFiles(): void {
  try {
    fs.rmdirSync(DIR, true);
  } catch (_) {
    /* 目录不存在 */
  }
}
