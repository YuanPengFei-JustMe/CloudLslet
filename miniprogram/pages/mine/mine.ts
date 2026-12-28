import { BRAND } from '../../config';
import { nowTrustedSync } from '../../services/clock';
import { moodMeta, weatherMeta } from '../../services/meta';
import { getCapsuleState, noteRepo } from '../../services/noteRepo';
import { DEFAULT_AVATAR, getAvatar, resetAvatar, saveAvatar } from '../../services/profile';
import { Note, NoteStats } from '../../services/types';
import { formatDate, formatTime } from '../../utils/util';

function cropSquareImage(src: string): Promise<string | null> {
  return new Promise((resolve) => {
    const api = wx as unknown as {
      cropImage?: (opts: {
        src: string;
        cropScale: string;
        success?: (res: { tempFilePath: string }) => void;
        fail?: (err: { errMsg?: string }) => void;
      }) => void;
    };
    if (typeof api.cropImage !== 'function') {
      resolve(src);
      return;
    }
    api.cropImage({
      src,
      cropScale: '1:1',
      success: (res) => resolve(res.tempFilePath || src),
      fail: (err) => {
        const msg = (err && err.errMsg) || '';
        if (msg.indexOf('cancel') >= 0) {
          resolve(null);
          return;
        }
        resolve(src);
      },
    });
  });
}

function formatNotesForExport(notes: Note[]): string {
  const now = nowTrustedSync();
  return notes
    .map((n) => {
      const m = moodMeta(n.mood);
      const w = weatherMeta(n.weather);
      const head = [
        `${formatDate(n.createdAt)} ${formatTime(n.createdAt)}`,
        m ? m.label : '',
        w ? w.label : '',
      ]
        .filter(Boolean)
        .join(' · ');
      const lines = [head];
      const state = getCapsuleState(n, now);
      if (state === 'sealed' || state === 'ready') {
        lines.push(
          `[云屿慢递 · 未拆封，解锁日：${n.unlockAt ? formatDate(n.unlockAt) : '未知'}]`,
        );
        return lines.join('\n');
      }
      if (n.prompt) lines.push(`问：${n.prompt}`);
      if (n.content) lines.push(n.content);
      if (n.images.length) lines.push(`[配图 ${n.images.length} 张，保存在本机]`);
      if (n.tags.length) lines.push(n.tags.map((t) => `#${t}`).join(' '));
      return lines.join('\n');
    })
    .join('\n\n——————————\n\n');
}

Page({
  data: {
    brandName: BRAND.name,
    slogan: BRAND.slogan,
    avatarUrl: DEFAULT_AVATAR,
    isCustomAvatar: false,
    showAvatarSheet: false,
    stats: { count: 0, chars: 0, days: 0 } as NoteStats,
  },

  onShow() {
    this.refresh();
  },

  refresh() {
    const avatarUrl = getAvatar();
    this.setData({
      stats: noteRepo.stats(),
      avatarUrl,
      isCustomAvatar: avatarUrl !== DEFAULT_AVATAR,
    });
  },

  noop() {
    /* 阻止蒙层穿透 */
  },

  onTapAvatar() {
    this.setData({ showAvatarSheet: true });
  },

  onCloseAvatarSheet() {
    this.setData({ showAvatarSheet: false });
  },

  onAvatarError() {
    if (this.data.avatarUrl !== DEFAULT_AVATAR) {
      this.setData({ avatarUrl: DEFAULT_AVATAR, isCustomAvatar: false });
    }
  },

  async applyAvatar(sourcePath: string) {
    wx.showLoading({ title: '正在更新头像', mask: true });
    try {
      const saved = await saveAvatar(sourcePath);
      wx.hideLoading();
      this.setData({
        avatarUrl: saved,
        isCustomAvatar: saved !== DEFAULT_AVATAR,
      });
      wx.showToast({ title: '头像已更新', icon: 'success' });
    } catch (e) {
      wx.hideLoading();
      console.warn('[avatar] save failed', e);
      wx.showToast({ title: '头像更新失败，请重试', icon: 'none' });
    }
  },

  async onChooseWechatAvatar(e: WechatMiniprogram.CustomEvent<{ avatarUrl?: string }>) {
    this.setData({ showAvatarSheet: false });
    const avatarUrl = e.detail && e.detail.avatarUrl ? e.detail.avatarUrl : '';
    if (!avatarUrl) return;
    await this.applyAvatar(avatarUrl);
  },

  onUploadAvatar() {
    this.setData({ showAvatarSheet: false });
    wx.chooseMedia({
      count: 1,
      mediaType: ['image'],
      sourceType: ['album', 'camera'],
      sizeType: ['compressed'],
      success: async (res) => {
        const file = res.tempFiles && res.tempFiles[0];
        if (!file || !file.tempFilePath) return;
        const cropped = await cropSquareImage(file.tempFilePath);
        if (!cropped) return;
        await this.applyAvatar(cropped);
      },
      fail: (err) => {
        if (err && err.errMsg && err.errMsg.indexOf('cancel') >= 0) return;
        console.warn('[avatar] chooseMedia failed', err);
      },
    });
  },

  onResetAvatar() {
    const avatarUrl = resetAvatar();
    this.setData({
      avatarUrl,
      isCustomAvatar: false,
      showAvatarSheet: false,
    });
    wx.showToast({ title: '已恢复默认头像', icon: 'success' });
  },

  onExportAll() {
    const notes = noteRepo.list();
    if (!notes.length) {
      wx.showToast({ title: '还没有可导出的小笺', icon: 'none' });
      return;
    }
    const text = formatNotesForExport(notes);
    wx.setClipboardData({
      data: text,
      success: () => {
        wx.showToast({ title: `已复制 ${notes.length} 篇小笺`, icon: 'success' });
      },
    });
  },

  onClearAll() {
    if (!this.data.stats.count) {
      wx.showToast({ title: '岛上本来就是空的', icon: 'none' });
      return;
    }
    wx.showModal({
      title: '清空全部小笺？',
      content: '这会删除本机保存的所有文字与配图，且无法恢复。建议先导出备份。',
      confirmText: '确认清空',
      confirmColor: '#B5473A',
      success: (res) => {
        if (!res.confirm) return;
        noteRepo.clearAll();
        this.refresh();
        wx.showToast({ title: '已清空', icon: 'success' });
      },
    });
  },

  onOpenPrivacy() {
    if (typeof wx.openPrivacyContract === 'function') {
      wx.openPrivacyContract({
        fail: () => {
          wx.showToast({ title: '请在微信客户端查看', icon: 'none' });
        },
      });
    } else {
      wx.showToast({ title: '当前微信版本暂不支持', icon: 'none' });
    }
  },

  onStorageInfo() {
    wx.showModal({
      title: '数据如何保存',
      content:
        '你写下的所有小笺与配图都只保存在当前手机本地，不会上传到任何公开页面，也没有其他用户能看到。清理微信缓存或卸载小程序前，请先使用「导出全部小笺」备份。',
      showCancel: false,
      confirmText: '知道了',
    });
  },

  onAbout() {
    wx.showModal({
      title: BRAND.name,
      content: '版本 v1.0.0\n一款个人记录与图文信笺排版工具，不含社交、交易与信息发布。',
      showCancel: false,
      confirmText: '好的',
    });
  },
});
