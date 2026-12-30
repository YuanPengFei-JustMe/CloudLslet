import { BRAND } from '../../config';
import { getTrustedNow, nowTrustedSync } from '../../services/clock';
import { quoteAttribution, quoteOfDay, syncCloudQuotes } from '../../services/daily';
import { moodMeta } from '../../services/meta';
import { daysUntilUnlock, getCapsuleState, noteRepo } from '../../services/noteRepo';
import { DEFAULT_AVATAR, getAvatar } from '../../services/profile';
import { promptOfDay, randomPrompt, syncCloudPrompts } from '../../services/prompts';
import { CapsuleState, Note } from '../../services/types';
import { getSolarTerm } from '../../utils/solarTerm';
import { excerpt, formatTime, greeting, monthLabel, weekday } from '../../utils/util';

interface NoteVM {
  id: string;
  day: string;
  weekday: string;
  time: string;
  excerpt: string;
  moodColor: string;
  moodLabel: string;
  tags: string[];
  thumb: string;
  isReply: boolean;
  capsuleState: CapsuleState;
  remainDays: number;
}

interface GroupVM {
  month: string;
  items: NoteVM[];
}

interface EchoVM {
  id: string;
  label: string;
  excerpt: string;
}

function toVM(n: Note, now: number): NoteVM {
  const m = moodMeta(n.mood);
  const state = getCapsuleState(n, now);
  const hidden = state === 'sealed' || state === 'ready';
  return {
    id: n.id,
    day: String(new Date(n.createdAt).getDate()),
    weekday: weekday(n.createdAt),
    time: formatTime(n.createdAt),
    excerpt:
      state === 'sealed'
        ? '一封寄给未来的云屿慢递，火漆封印中。'
        : state === 'ready'
          ? '这封来自过去的云屿慢递已到期，点开拆封吧。'
          : excerpt(n.content, 90) || '（一张图片小笺）',
    moodColor: !hidden && m ? m.color : '',
    moodLabel: !hidden && m ? m.label : '',
    tags: hidden ? [] : n.tags.slice(0, 3),
    thumb: hidden ? '' : n.images[0] || '',
    isReply: !!n.parentId,
    capsuleState: state,
    remainDays: daysUntilUnlock(n, now),
  };
}

Page({
  data: {
    avatarUrl: DEFAULT_AVATAR,
    greeting: '',
    todayText: '',
    termName: '',
    termIsToday: false,
    termNote: '',
    termBadge: '',
    quoteText: '',
    quoteFrom: '',
    prompt: '',
    todayTab: 0, // 0: 每日日签, 1: 今日一问
    total: 0,
    hasCapsule: false,
    allTags: [] as string[],
    activeFilter: 'all', // 'all' | 'capsule' | 'tag:<name>'
    searchOpen: false,
    keyword: '',
    almanacYear: 0,
    groups: [] as GroupVM[],
    echoList: [] as EchoVM[],
    echoIndex: 0,
    currentEcho: null as EchoVM | null,
  },

  onLoad() {
    this.loadDaily();
    syncCloudQuotes().then((updated) => {
      if (updated) this.loadDaily();
    });
    syncCloudPrompts().then((updated) => {
      if (updated) this.setData({ prompt: promptOfDay() });
    });
  },

  onShow() {
    this.refresh(nowTrustedSync());
    getTrustedNow().then((trusted) => {
      if (this.data.hasCapsule) this.refresh(trusted);
    });
  },

  loadDaily() {
    const now = new Date();
    const term = getSolarTerm(now);
    const q = quoteOfDay(now);
    this.setData({
      termName: term.name,
      termIsToday: term.isToday,
      termNote: term.note,
      termBadge: term.isToday ? `今日 · ${term.name}` : `${term.name}季 · 距${term.nextName} ${term.daysToNext} 天`,
      quoteText: q.text,
      quoteFrom: quoteAttribution(q),
      prompt: this.data.prompt || promptOfDay(now),
    });
  },

  refresh(trustedNow: number) {
    const now = new Date();
    const allNotes = noteRepo.list();
    const hasCapsule = allNotes.some((n) => n.kind === 'capsule');
    const allTags = noteRepo.allTags(allNotes).slice(0, 12);

    let activeFilter = this.data.activeFilter;
    if (activeFilter === 'capsule' && !hasCapsule) {
      activeFilter = 'all';
    } else if (activeFilter.indexOf('tag:') === 0) {
      const tagName = activeFilter.slice(4);
      if (allTags.indexOf(tagName) < 0) activeFilter = 'all';
    }

    const kw = this.data.keyword.trim().toLowerCase();
    const filtered = allNotes.filter((n) => {
      const state = getCapsuleState(n, trustedNow);
      const hidden = state === 'sealed' || state === 'ready';

      if (kw) {
        if (hidden) return false;
        const hay = `${n.content}\n${n.prompt || ''}\n${n.tags.join(' ')}`.toLowerCase();
        if (hay.indexOf(kw) < 0) return false;
      }

      if (activeFilter === 'capsule') return n.kind === 'capsule';
      if (activeFilter.indexOf('tag:') === 0) {
        const tagName = activeFilter.slice(4);
        if (hidden) return false;
        return n.tags.indexOf(tagName) >= 0;
      }
      return true;
    });

    const groups: GroupVM[] = [];
    filtered.forEach((n) => {
      const month = monthLabel(n.createdAt);
      let g = groups[groups.length - 1];
      if (!g || g.month !== month) {
        g = { month, items: [] };
        groups.push(g);
      }
      g.items.push(toVM(n, trustedNow));
    });

    const mem = noteRepo.memoryEchoes(allNotes, now);
    const echoList: EchoVM[] = mem
      ? mem.items.map((it) => ({
          id: it.note.id,
          label: it.label,
          excerpt: excerpt(it.note.content, 48) || '（一张图片小笺）',
        }))
      : [];
    const echoIndex = echoList.length ? this.data.echoIndex % echoList.length : 0;
    const currentEcho = echoList.length ? echoList[echoIndex] : null;

    // 岁末年初（12 月与 1 月）在首页展示年度回顾入口
    const mNow = now.getMonth() + 1;
    const almanacYear =
      allNotes.length > 0 && (mNow === 12 || mNow === 1)
        ? mNow === 1
          ? now.getFullYear() - 1
          : now.getFullYear()
        : 0;

    this.setData({
      avatarUrl: getAvatar(),
      greeting: greeting(now),
      todayText: `${now.getMonth() + 1}月${now.getDate()}日 · ${weekday(now.getTime())}`,
      total: allNotes.length,
      hasCapsule,
      allTags,
      activeFilter,
      almanacYear,
      groups,
      echoList,
      echoIndex,
      currentEcho,
    });
  },

  onSwitchTodayTab(e: WechatMiniprogram.BaseEvent) {
    const tab = Number(e.currentTarget.dataset.tab);
    if (tab !== this.data.todayTab) {
      this.setData({ todayTab: tab });
    }
  },

  onTodaySwiperChange(e: WechatMiniprogram.SwiperChange) {
    const current = Number(e.detail.current);
    if (current !== this.data.todayTab) {
      this.setData({ todayTab: current });
    }
  },

  onNextEcho() {
    if (this.data.echoList.length <= 1) return;
    const next = (this.data.echoIndex + 1) % this.data.echoList.length;
    this.setData({
      echoIndex: next,
      currentEcho: this.data.echoList[next],
    });
  },

  onToggleSearch() {
    const next = !this.data.searchOpen;
    this.setData({ searchOpen: next, keyword: next ? this.data.keyword : '' }, () => {
      if (!next) this.refresh(nowTrustedSync());
    });
  },

  onKeywordInput(e: WechatMiniprogram.Input) {
    this.setData({ keyword: e.detail.value }, () => this.refresh(nowTrustedSync()));
  },

  onClearKeyword() {
    this.setData({ keyword: '' }, () => this.refresh(nowTrustedSync()));
  },

  onAlmanac() {
    wx.navigateTo({ url: '/pages/almanac/almanac' });
  },

  onPickFilter(e: WechatMiniprogram.BaseEvent) {
    const filter = e.currentTarget.dataset.filter as string;
    if (!filter || filter === this.data.activeFilter) return;
    this.setData({ activeFilter: filter }, () => this.refresh(nowTrustedSync()));
  },

  onCollectQuote() {
    const content = `${this.data.quoteText}\n—— ${this.data.quoteFrom}\n\n`;
    wx.navigateTo({
      url: `/pages/edit/edit?content=${encodeURIComponent(content)}&tag=${encodeURIComponent('日签摘抄')}`,
    });
  },

  onQuoteStudio() {
    const title = `${this.data.termName} · 每日日签`;
    wx.navigateTo({
      url:
        `/pages/studio/studio?text=${encodeURIComponent(this.data.quoteText)}` +
        `&signature=${encodeURIComponent(this.data.quoteFrom)}` +
        `&title=${encodeURIComponent(title)}` +
        `&publicQuote=1`,
    });
  },

  onWrite() {
    wx.navigateTo({ url: '/pages/edit/edit' });
  },

  onWriteCapsule() {
    wx.navigateTo({ url: '/pages/edit/edit?capsule=1' });
  },

  onWritePrompt() {
    wx.navigateTo({ url: `/pages/edit/edit?prompt=${encodeURIComponent(this.data.prompt)}` });
  },

  onShufflePrompt() {
    this.setData({ prompt: randomPrompt(this.data.prompt) });
  },

  onOpen(e: WechatMiniprogram.BaseEvent) {
    const id = e.currentTarget.dataset.id as string;
    if (id) wx.navigateTo({ url: `/pages/detail/detail?id=${id}` });
  },

  onQuickStudio() {
    wx.navigateTo({ url: '/pages/studio/studio' });
  },

  onCalendar() {
    wx.redirectTo({ url: '/pages/calendar/calendar' });
  },

  onMine() {
    wx.redirectTo({ url: '/pages/mine/mine' });
  },

  onAvatarError() {
    if (this.data.avatarUrl !== DEFAULT_AVATAR) {
      this.setData({ avatarUrl: DEFAULT_AVATAR });
    }
  },

  /** 只分享品牌首页，不携带任何用户内容 */
  onShareAppMessage() {
    return { title: BRAND.shareTitle, path: '/pages/index/index' };
  },

  onShareTimeline() {
    return { title: BRAND.shareTitle };
  },
});
