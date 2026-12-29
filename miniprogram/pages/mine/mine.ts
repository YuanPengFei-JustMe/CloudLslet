import { BRAND } from '../../config';
import { exportBackupJson, importBackupJson } from '../../services/backup';
import { computeBadges, IslandBadge } from '../../services/badges';
import { nowTrustedSync } from '../../services/clock';
import {
  getLastSyncAt,
  isCloudSyncEnabled,
  setCloudSyncEnabled,
  syncWithCloud,
  wipeCloudData,
} from '../../services/cloudSync';
import {
  BioMode,
  checkBiometricSupport,
  disableLock,
  isBioEnabled,
  isLockEnabled,
  setBioEnabled,
  setPin,
  suppressNextHide,
} from '../../services/lock';
import { moodMeta, weatherMeta } from '../../services/meta';
import { getCapsuleState, noteRepo } from '../../services/noteRepo';
import {
  DEFAULT_AVATAR,
  getAvatar,
  hasCustomAvatar,
  resetAvatar,
  saveAvatar,
} from '../../services/profile';
import { Note, NoteStats } from '../../services/types';
import { formatDate, formatTime } from '../../utils/util';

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

function formatSyncTime(ts: number): string {
  if (!ts) return '尚未同步';
  return `${formatDate(ts)} ${formatTime(ts)}`;
}

Page({
  data: {
    brandName: BRAND.name,
    slogan: BRAND.slogan,
    avatarUrl: DEFAULT_AVATAR,
    isCustomAvatar: false,
    avatarSheetOpen: false,
    stats: { count: 0, chars: 0, days: 0 } as NoteStats,
    badges: [] as IslandBadge[],
    unlockedBadgeCount: 0,
    cloudSyncEnabled: false,
    syncing: false,
    lastSyncText: '尚未同步',
    lockEnabled: false,
    bioSupported: '' as BioMode,
    bioEnabled: false,
    pinSetupOpen: false,
    pinVerifyOpen: false,
    pinVerifyAction: '' as 'disable' | 'change' | '',
    restoreOpen: false,
    restoreText: '',
  },

  onShow() {
    this.refresh();
    checkBiometricSupport().then((mode) => {
      if (mode !== this.data.bioSupported) {
        this.setData({ bioSupported: mode });
      }
    });
  },

  refresh() {
    const notes = noteRepo.list();
    const badges = computeBadges(notes, nowTrustedSync());
    const unlockedBadgeCount = badges.filter((b) => b.unlocked).length;
    this.setData({
      avatarUrl: getAvatar(),
      isCustomAvatar: hasCustomAvatar(),
      stats: noteRepo.stats(notes),
      badges,
      unlockedBadgeCount,
      cloudSyncEnabled: isCloudSyncEnabled(),
      lastSyncText: formatSyncTime(getLastSyncAt()),
      lockEnabled: isLockEnabled(),
      bioEnabled: isBioEnabled(),
    });
  },

  onTapBadge(e: WechatMiniprogram.BaseEvent) {
    const id = e.currentTarget.dataset.id as string;
    const b = this.data.badges.find((x) => x.id === id);
    if (!b) return;
    wx.showModal({
      title: `${b.unlocked ? '已点亮 · ' : ''}${b.name}`,
      content: `${b.desc}\n当前进度：${b.progressText}`,
      showCancel: false,
      confirmText: '好的',
    });
  },

  onOpenAvatarSheet() {
    this.setData({ avatarSheetOpen: true });
  },

  onCloseAvatarSheet() {
    this.setData({ avatarSheetOpen: false });
  },

  noop() {},

  onAvatarError() {
    if (this.data.avatarUrl !== DEFAULT_AVATAR) {
      this.setData({ avatarUrl: DEFAULT_AVATAR, isCustomAvatar: false });
    }
  },

  async onChooseWechatAvatar(e: WechatMiniprogram.CustomEvent<{ avatarUrl?: string }>) {
    const url = e.detail && e.detail.avatarUrl;
    this.setData({ avatarSheetOpen: false });
    if (!url) return;
    try {
      const saved = await saveAvatar(url);
      this.setData({ avatarUrl: saved, isCustomAvatar: true });
      wx.showToast({ title: '头像已更新', icon: 'success' });
    } catch (err) {
      console.error('[mine] choose wechat avatar failed:', err);
      wx.showToast({ title: '更新头像失败', icon: 'none' });
    }
  },

  onChooseAlbumAvatar() {
    this.setData({ avatarSheetOpen: false });
    suppressNextHide();
    wx.chooseMedia({
      count: 1,
      mediaType: ['image'],
      sourceType: ['album', 'camera'],
      sizeType: ['compressed'],
      success: async (res) => {
        const path = res.tempFiles[0] && res.tempFiles[0].tempFilePath;
        if (!path) return;
        try {
          const saved = await saveAvatar(path);
          this.setData({ avatarUrl: saved, isCustomAvatar: true });
          wx.showToast({ title: '头像已更新', icon: 'success' });
        } catch (err) {
          console.error('[mine] choose album avatar failed:', err);
          wx.showToast({ title: '更新头像失败', icon: 'none' });
        }
      },
      fail: () => {
        /* 用户取消 */
      },
    });
  },

  onResetAvatar() {
    const def = resetAvatar();
    this.setData({ avatarUrl: def, isCustomAvatar: false, avatarSheetOpen: false });
    wx.showToast({ title: '已恢复默认图标', icon: 'success' });
  },

  onAlmanac() {
    wx.navigateTo({ url: '/pages/almanac/almanac' });
  },

  onCalendar() {
    wx.switchTab({ url: '/pages/calendar/calendar' });
  },

  /* ---------- 小岛暗号锁 ---------- */
  onToggleLock(e: WechatMiniprogram.SwitchChange) {
    const wantOpen = e.detail.value;
    if (wantOpen) {
      // 先保持关闭态，等暗号设置完成后再打开
      this.setData({ lockEnabled: false, pinSetupOpen: true });
    } else {
      this.setData({ lockEnabled: true, pinVerifyOpen: true, pinVerifyAction: 'disable' });
    }
  },

  onChangePin() {
    this.setData({ pinVerifyOpen: true, pinVerifyAction: 'change' });
  },

  onPinSetupComplete(e: WechatMiniprogram.CustomEvent<{ pin: string }>) {
    const pin = e.detail && e.detail.pin;
    this.setData({ pinSetupOpen: false });
    if (!pin) return;
    try {
      setPin(pin);
      this.setData({ lockEnabled: true });
      wx.showToast({ title: '暗号锁已开启', icon: 'success' });
    } catch (err) {
      wx.showToast({ title: err instanceof Error ? err.message : '设置失败', icon: 'none' });
    }
  },

  onPinSetupCancel() {
    this.setData({ pinSetupOpen: false });
  },

  onPinVerifyComplete() {
    const action = this.data.pinVerifyAction;
    this.setData({ pinVerifyOpen: false, pinVerifyAction: '' });
    if (action === 'disable') {
      disableLock();
      this.setData({ lockEnabled: false, bioEnabled: false });
      wx.showToast({ title: '暗号锁已关闭', icon: 'success' });
    } else if (action === 'change') {
      this.setData({ pinSetupOpen: true });
    }
  },

  onPinVerifyCancel() {
    this.setData({ pinVerifyOpen: false, pinVerifyAction: '' });
  },

  onToggleBio(e: WechatMiniprogram.SwitchChange) {
    const enabled = e.detail.value;
    setBioEnabled(enabled);
    this.setData({ bioEnabled: enabled });
  },

  /* ---------- 云备份与 JSON 备份恢复 ---------- */
  onToggleCloudSync(e: WechatMiniprogram.SwitchChange) {
    const enabled = e.detail.value;
    setCloudSyncEnabled(enabled);
    this.setData({ cloudSyncEnabled: enabled });
    if (enabled) {
      this.onSyncNow();
    }
  },

  async onSyncNow() {
    if (this.data.syncing) return;
    this.setData({ syncing: true });
    wx.showLoading({ title: '正在同步云端', mask: true });
    try {
      const res = await syncWithCloud();
      wx.hideLoading();
      this.refresh();
      const summary =
        res.pulled + res.pushed + res.deleted === 0
          ? '已是最新状态'
          : `同步完成：拉取 ${res.pulled} · 备份 ${res.pushed}`;
      wx.showToast({ title: summary, icon: 'none', duration: 1800 });
    } catch (e) {
      wx.hideLoading();
      const msg = e instanceof Error ? e.message : '同步失败，请稍后重试';
      wx.showModal({ title: '云端同步提示', content: msg, showCancel: false });
    } finally {
      this.setData({ syncing: false });
    }
  },

  onExportBackupJson() {
    const { json, count } = exportBackupJson();
    if (!count) {
      wx.showToast({ title: '还没有可备份的小笺', icon: 'none' });
      return;
    }
    wx.setClipboardData({
      data: json,
      success: () => {
        wx.showToast({ title: `已复制 ${count} 篇备份码`, icon: 'success' });
      },
    });
  },

  onOpenRestore() {
    this.setData({ restoreOpen: true, restoreText: '' });
  },

  onCloseRestore() {
    this.setData({ restoreOpen: false, restoreText: '' });
  },

  onRestoreInput(e: WechatMiniprogram.Input) {
    this.setData({ restoreText: e.detail.value });
  },

  onConfirmRestore() {
    try {
      const res = importBackupJson(this.data.restoreText);
      this.setData({ restoreOpen: false, restoreText: '' });
      this.refresh();
      wx.showModal({
        title: '恢复完成',
        content: `新增 ${res.added} 篇，更新 ${res.updated} 篇，跳过 ${res.skipped} 篇（本机已有记录与配图均保留）。`,
        showCancel: false,
        confirmText: '好的',
      });
    } catch (e) {
      wx.showToast({
        title: e instanceof Error ? e.message : '恢复失败',
        icon: 'none',
        duration: 2000,
      });
    }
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
    wx.showModal({
      title: '清空全部小笺？',
      content: '这会删除本机保存的所有文字、配图与暗号锁，并同时清除云端备份与慢递提醒，且无法恢复。建议先导出备份。',
      confirmText: '确认清空',
      confirmColor: '#B5473A',
      success: async (res) => {
        if (!res.confirm) return;
        wx.showLoading({ title: '正在清空', mask: true });
        noteRepo.clearAll();
        disableLock();
        await wipeCloudData();
        wx.hideLoading();
        this.refresh();
        wx.showToast({ title: '已清空', icon: 'success' });
      },
    });
  },

  onOpenPrivacy() {
    if (typeof wx.openPrivacyContract === 'function') {
      suppressNextHide();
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
        '小笺与配图默认只保存在当前手机本地，不会上传到任何公开页面，也没有其他用户能看到。开启「云端私密备份」后，仅同步文字与标签至个人专属空间（配图仍只留在手机本机）。换机前可使用「复制 JSON 备份码」零成本迁移。',
      showCancel: false,
      confirmText: '知道了',
    });
  },

  onAbout() {
    wx.showModal({
      title: BRAND.name,
      content: '版本 v2.1.0\n一款个人记录与图文信笺排版工具，不含社交、交易与信息发布。',
      showCancel: false,
      confirmText: '好的',
    });
  },
});
