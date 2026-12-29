import { getTrustedNow, nowTrustedSync } from '../../services/clock';
import { suppressNextHide } from '../../services/lock';
import { moodMeta, weatherMeta } from '../../services/meta';
import { daysUntilUnlock, getCapsuleState, noteRepo } from '../../services/noteRepo';
import { CapsuleState, Note } from '../../services/types';
import { formatDate, formatTime, weekday } from '../../utils/util';

Page({
  data: {
    id: '',
    note: null as Note | null,
    capsuleState: 'none' as CapsuleState,
    dateText: '',
    timeText: '',
    unlockDateText: '',
    openedDateText: '',
    remainDays: 0,
    moodLabel: '',
    moodColor: '',
    weatherLabel: '',
    opening: false,
  },

  onLoad(query: Record<string, string | undefined>) {
    if (query.id) {
      this.setData({ id: query.id });
    }
  },

  onShow() {
    this.loadNote(nowTrustedSync());
    getTrustedNow().then((trusted) => {
      if (this.data.note && this.data.note.kind === 'capsule') {
        this.loadNote(trusted);
      }
    });
  },

  loadNote(now: number) {
    if (!this.data.id) return;
    const note = noteRepo.get(this.data.id);
    if (!note) {
      wx.showToast({ title: '小笺已不在了', icon: 'none' });
      setTimeout(() => wx.navigateBack(), 500);
      return;
    }
    const capsuleState = getCapsuleState(note, now);
    const m = moodMeta(note.mood);
    const w = weatherMeta(note.weather);

    wx.setNavigationBarTitle({
      title: capsuleState === 'sealed' || capsuleState === 'ready' ? '云屿慢递' : '小笺详情',
    });

    this.setData({
      note,
      capsuleState,
      dateText: `${formatDate(note.createdAt)} · ${weekday(note.createdAt)}`,
      timeText: formatTime(note.createdAt),
      unlockDateText: note.unlockAt ? formatDate(note.unlockAt) : '',
      openedDateText: note.openedAt ? formatDate(note.openedAt) : '',
      remainDays: daysUntilUnlock(note, now),
      moodLabel: m ? m.label : '',
      moodColor: m ? m.color : '',
      weatherLabel: w ? w.label : '',
    });
  },

  async onOpenCapsule() {
    if (this.data.opening || !this.data.id) return;
    this.setData({ opening: true });
    try {
      const now = await getTrustedNow();
      const opened = noteRepo.openCapsule(this.data.id, now);
      if (!opened) {
        this.loadNote(now);
        wx.showToast({ title: '还未到解锁日，再等等吧', icon: 'none' });
        return;
      }
      wx.showToast({ title: '火漆已启', icon: 'success', duration: 900 });
      this.loadNote(now);
    } finally {
      this.setData({ opening: false });
    }
  },

  onPreviewImage(e: WechatMiniprogram.BaseEvent) {
    const current = e.currentTarget.dataset.url as string;
    const urls = this.data.note ? this.data.note.images : [];
    if (urls.length) {
      suppressNextHide();
      wx.previewImage({ current, urls });
    }
  },

  onStudio() {
    if (!this.data.id) return;
    wx.navigateTo({ url: `/pages/studio/studio?id=${this.data.id}` });
  },

  onEdit() {
    if (!this.data.id) return;
    wx.navigateTo({ url: `/pages/edit/edit?id=${this.data.id}` });
  },

  onDelete() {
    if (!this.data.id) return;
    const isSealed = this.data.capsuleState === 'sealed';
    wx.showModal({
      title: isSealed ? '销毁这封未拆封的慢递？' : '删掉这张小笺？',
      content: '删除后无法恢复。',
      confirmText: '删除',
      confirmColor: '#B5473A',
      success: (res) => {
        if (!res.confirm) return;
        noteRepo.remove(this.data.id);
        wx.showToast({ title: '已删除', icon: 'success', duration: 800 });
        setTimeout(() => wx.navigateBack(), 500);
      },
    });
  },
});
