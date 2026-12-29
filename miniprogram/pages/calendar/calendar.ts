import { getTrustedNow, nowTrustedSync } from '../../services/clock';
import { MOODS, moodMeta } from '../../services/meta';
import { daysUntilUnlock, getCapsuleState, noteRepo } from '../../services/noteRepo';
import { CapsuleState, Note } from '../../services/types';
import { dayKey, excerpt, formatTime, pad } from '../../utils/util';

interface DayCell {
  empty: boolean;
  key: string;
  day: number;
  isToday: boolean;
  hasNote: boolean;
  count: number;
  color: string;
}

interface MoodStat {
  key: string;
  label: string;
  color: string;
  count: number;
}

interface DayNoteVM {
  id: string;
  time: string;
  excerpt: string;
  moodColor: string;
  moodLabel: string;
  capsuleState: CapsuleState;
  remainDays: number;
}

const WEEK_HEADS = ['日', '一', '二', '三', '四', '五', '六'];

Page({
  data: {
    weekHeads: WEEK_HEADS,
    year: 0,
    month: 0, // 1-12
    isCurrentMonth: true,
    cells: [] as DayCell[],
    selectedKey: '',
    selectedLabel: '',
    selectedNotes: [] as DayNoteVM[],
    monthNoteCount: 0,
    monthMoodStats: [] as MoodStat[],
  },

  onLoad() {
    const now = new Date();
    this.setData({
      year: now.getFullYear(),
      month: now.getMonth() + 1,
      selectedKey: dayKey(now.getTime()),
    });
  },

  onShow() {
    this.buildMonth(nowTrustedSync());
    getTrustedNow().then((trusted) => {
      const hasCapsule = noteRepo.list().some((n) => n.kind === 'capsule');
      if (hasCapsule) this.buildMonth(trusted);
    });
  },

  buildMonth(trustedNow = nowTrustedSync()) {
    const { year, month } = this.data;
    const now = new Date();
    const todayKey = dayKey(now.getTime());
    const isCurrentMonth = year === now.getFullYear() && month === now.getMonth() + 1;

    const allNotes = noteRepo.list();
    const byDay: Record<string, Note[]> = {};
    const monthMoodCount: Record<string, number> = {};
    let monthNoteCount = 0;

    allNotes.forEach((n) => {
      const d = new Date(n.createdAt);
      if (d.getFullYear() !== year || d.getMonth() + 1 !== month) return;
      monthNoteCount += 1;
      const k = dayKey(n.createdAt);
      if (!byDay[k]) byDay[k] = [];
      byDay[k].push(n);
      const st = getCapsuleState(n, trustedNow);
      if (n.mood && st !== 'sealed' && st !== 'ready') {
        monthMoodCount[n.mood] = (monthMoodCount[n.mood] || 0) + 1;
      }
    });

    const firstWeekday = new Date(year, month - 1, 1).getDay();
    const daysInMonth = new Date(year, month, 0).getDate();
    const cells: DayCell[] = [];

    for (let i = 0; i < firstWeekday; i++) {
      cells.push({
        empty: true,
        key: `e-${i}`,
        day: 0,
        isToday: false,
        hasNote: false,
        count: 0,
        color: '',
      });
    }

    for (let d = 1; d <= daysInMonth; d++) {
      const k = `${year}-${pad(month)}-${pad(d)}`;
      const list = byDay[k] || [];
      let color = '';
      if (list.length) {
        // 取当天最新一条带心情的小笺颜色；都没有选心情则用浅雾灰绿
        const withMood = list.find((n) => {
          const st = getCapsuleState(n, trustedNow);
          return !!n.mood && st !== 'sealed' && st !== 'ready';
        });
        const m = withMood ? moodMeta(withMood.mood) : undefined;
        color = m ? m.color : '#C9D7DE';
      }
      cells.push({
        empty: false,
        key: k,
        day: d,
        isToday: k === todayKey,
        hasNote: list.length > 0,
        count: list.length,
        color,
      });
    }

    // 默认选中：若当前选中不在本月，切换到今天（若本月）或本月 1 日
    let selectedKey = this.data.selectedKey;
    const prefix = `${year}-${pad(month)}-`;
    if (selectedKey.indexOf(prefix) !== 0) {
      selectedKey = isCurrentMonth ? todayKey : `${prefix}01`;
    }

    const monthMoodStats: MoodStat[] = MOODS.filter((m) => (monthMoodCount[m.key] || 0) > 0).map(
      (m) => ({
        key: m.key,
        label: m.label,
        color: m.color,
        count: monthMoodCount[m.key],
      }),
    );

    this.setData({
      isCurrentMonth,
      cells,
      selectedKey,
      monthNoteCount,
      monthMoodStats,
      ...this.buildSelectedDay(selectedKey, byDay[selectedKey] || [], trustedNow),
    });
  },

  buildSelectedDay(key: string, notes: Note[], now: number) {
    const parts = key.split('-').map(Number);
    const selectedLabel = `${parts[0]}年${parts[1]}月${parts[2]}日`;
    const selectedNotes: DayNoteVM[] = notes.map((n) => {
      const m = moodMeta(n.mood);
      const state = getCapsuleState(n, now);
      return {
        id: n.id,
        time: formatTime(n.createdAt),
        excerpt:
          state === 'sealed'
            ? '云屿慢递 · 火漆封印中'
            : state === 'ready'
              ? '云屿慢递 · 已到解锁日，点击拆封'
              : excerpt(n.content, 72) || '（一张图片小笺）',
        moodColor: m ? m.color : '',
        moodLabel: m ? m.label : '',
        capsuleState: state,
        remainDays: daysUntilUnlock(n, now),
      };
    });
    return { selectedLabel, selectedNotes };
  },

  onPrevMonth() {
    let { year, month } = this.data;
    month -= 1;
    if (month < 1) {
      month = 12;
      year -= 1;
    }
    this.setData({ year, month }, () => this.buildMonth());
  },

  onNextMonth() {
    let { year, month } = this.data;
    month += 1;
    if (month > 12) {
      month = 1;
      year += 1;
    }
    this.setData({ year, month }, () => this.buildMonth());
  },

  onToday() {
    const now = new Date();
    this.setData(
      {
        year: now.getFullYear(),
        month: now.getMonth() + 1,
        selectedKey: dayKey(now.getTime()),
      },
      () => this.buildMonth(),
    );
  },

  onSelectDay(e: WechatMiniprogram.BaseEvent) {
    const key = e.currentTarget.dataset.key as string;
    if (!key || key === this.data.selectedKey) return;
    const notes = noteRepo.list().filter((n) => dayKey(n.createdAt) === key);
    this.setData({
      selectedKey: key,
      ...this.buildSelectedDay(key, notes, nowTrustedSync()),
    });
  },

  onOpenNote(e: WechatMiniprogram.BaseEvent) {
    const id = e.currentTarget.dataset.id as string;
    if (id) wx.navigateTo({ url: `/pages/detail/detail?id=${id}` });
  },

  onWrite() {
    wx.navigateTo({ url: '/pages/edit/edit' });
  },
});
