import { noteRepo } from '../../services/noteRepo';
import { listSolarStamps, SolarStampItem } from '../../services/stamps';
import { getSolarTerm } from '../../utils/solarTerm';

Page({
  data: {
    stamps: [] as SolarStampItem[],
    unlockedCount: 0,
    total: 24,
    todayTermName: '',
    todayTermNote: '',
    todayIsTerm: false,
    todayUnlocked: false,
    nextTermName: '',
    daysToNext: 0,
  },

  onShow() {
    this.refresh();
  },

  refresh() {
    const notes = noteRepo.list();
    const term = getSolarTerm();
    const stamps = listSolarStamps(notes);
    const unlockedCount = stamps.filter((s) => s.unlocked).length;
    const todayStamp = stamps.find((s) => s.name === term.name);

    this.setData({
      stamps,
      unlockedCount,
      todayTermName: term.name,
      todayTermNote: term.note,
      todayIsTerm: term.isToday,
      todayUnlocked: !!(todayStamp && todayStamp.unlocked),
      nextTermName: term.nextName,
      daysToNext: term.daysToNext,
    });
  },

  onTapStamp(e: WechatMiniprogram.BaseEvent) {
    const name = e.currentTarget.dataset.name as string;
    const s = this.data.stamps.find((x) => x.name === name);
    if (!s) return;
    const detail = s.unlocked
      ? `${s.note}\n\n已于 ${s.unlockedDateText} 写笺点亮`
      : s.isToday
        ? `${s.note}\n\n今天正是${s.name}，写下一篇小笺即可点亮这枚节气印。`
        : `${s.note}\n\n下次到来：${s.nextDateText}`;
    wx.showModal({
      title: `${s.unlocked ? '已集 · ' : ''}${s.name}`,
      content: detail,
      showCancel: false,
      confirmText: '好的',
    });
  },

  onWriteToday() {
    wx.navigateTo({ url: `/pages/edit/edit?tag=${encodeURIComponent(this.data.todayTermName)}` });
  },
});
