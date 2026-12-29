import { ambient, AMBIENT_TRACKS, AmbientId, AmbientState } from '../../services/ambient';

Component({
  options: {
    styleIsolation: 'apply-shared',
  },

  data: {
    tracks: AMBIENT_TRACKS,
    trackId: '' as AmbientId | '',
    playing: false,
    open: false,
  },

  lifetimes: {
    attached() {
      const fn = (s: AmbientState) => {
        this.setData({
          trackId: s.trackId || '',
          playing: s.playing,
        });
      };
      (this as unknown as { _sub: (s: AmbientState) => void })._sub = fn;
      ambient.subscribe(fn);
    },
    detached() {
      const fn = (this as unknown as { _sub?: (s: AmbientState) => void })._sub;
      if (fn) ambient.unsubscribe(fn);
    },
  },

  methods: {
    onToggleOpen() {
      this.setData({ open: !this.data.open });
    },
    onPick(e: WechatMiniprogram.BaseEvent) {
      const id = e.currentTarget.dataset.id as AmbientId;
      if (id) ambient.toggle(id);
    },
    onStop() {
      ambient.stop();
      this.setData({ open: false });
    },
  },
});
