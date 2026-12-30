interface TabItem {
  key: 'index' | 'calendar' | 'mine';
  text: string;
  url: string;
  icon: string;
  selectedIcon: string;
}

const TABS: TabItem[] = [
  {
    key: 'index',
    text: '小笺',
    url: '/pages/index/index',
    icon: '/assets/tab-note.png',
    selectedIcon: '/assets/tab-note-active.png',
  },
  {
    key: 'calendar',
    text: '日历',
    url: '/pages/calendar/calendar',
    icon: '/assets/tab-cal.png',
    selectedIcon: '/assets/tab-cal-active.png',
  },
  {
    key: 'mine',
    text: '我的',
    url: '/pages/mine/mine',
    icon: '/assets/tab-mine.png',
    selectedIcon: '/assets/tab-mine-active.png',
  },
];

Component({
  properties: {
    active: {
      type: String,
      value: 'index',
    },
  },

  data: {
    tabs: TABS,
  },

  methods: {
    onSwitch(e: WechatMiniprogram.BaseEvent) {
      const key = e.currentTarget.dataset.key as string;
      const url = e.currentTarget.dataset.url as string;
      if (!url || key === this.properties.active) return;
      wx.redirectTo({
        url,
        fail: () => wx.reLaunch({ url }),
      });
    },
  },
});
