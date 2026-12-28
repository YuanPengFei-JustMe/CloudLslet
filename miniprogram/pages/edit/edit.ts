import { CONFIG } from '../../config';
import { MOODS, PRESET_TAGS, WEATHERS } from '../../services/meta';
import { noteRepo } from '../../services/noteRepo';
import { blockedMessage, checkText } from '../../services/security';
import { Mood, Weather } from '../../services/types';
import { pad } from '../../utils/util';

const MAX_TAGS = 5;

function formatPickerDate(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function addDaysDate(days: number): string {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() + days);
  return formatPickerDate(d);
}

function parseDateStart(str: string): number {
  const parts = str.split('-').map(Number);
  return new Date(parts[0], parts[1] - 1, parts[2], 0, 0, 0, 0).getTime();
}

const CAPSULE_PRESETS = [
  { label: '7 天后', days: 7 },
  { label: '30 天后', days: 30 },
  { label: '半年后', days: 180 },
  { label: '一年后', days: 365 },
];

Page({
  data: {
    id: '',
    prompt: '',
    content: '',
    images: [] as string[],
    mood: '' as Mood | '',
    weather: '' as Weather | '',
    tags: [] as string[],
    customTag: '',
    isCapsule: false,
    unlockDate: addDaysDate(30),
    minUnlockDate: addDaysDate(1),
    maxUnlockDate: addDaysDate(3650),
    capsulePresets: CAPSULE_PRESETS,
    moods: MOODS,
    weathers: WEATHERS,
    presetTags: PRESET_TAGS,
    maxLen: CONFIG.maxContentLength,
    maxImages: CONFIG.maxImages,
    saving: false,
  },

  onLoad(query: Record<string, string | undefined>) {
    if (query.id) {
      const note = noteRepo.get(query.id);
      if (note) {
        wx.setNavigationBarTitle({ title: '修改小笺' });
        this.setData({
          id: note.id,
          prompt: note.prompt || '',
          content: note.content,
          images: [...note.images],
          mood: note.mood || '',
          weather: note.weather || '',
          tags: [...note.tags],
        });
        return;
      }
    }

    const patch: Record<string, unknown> = {};
    if (query.prompt) {
      try {
        patch.prompt = decodeURIComponent(query.prompt);
      } catch (_) {
        patch.prompt = query.prompt;
      }
    }
    if (query.content) {
      try {
        patch.content = decodeURIComponent(query.content);
      } catch (_) {
        patch.content = query.content;
      }
    }
    if (query.tag) {
      try {
        patch.tags = [decodeURIComponent(query.tag)];
      } catch (_) {
        patch.tags = [query.tag];
      }
    }
    if (query.capsule === '1') {
      patch.isCapsule = true;
      wx.setNavigationBarTitle({ title: '云屿慢递' });
    }
    if (Object.keys(patch).length) {
      this.setData(patch);
    }
  },

  onContentInput(e: WechatMiniprogram.Input) {
    this.setData({ content: e.detail.value });
  },

  onClearPrompt() {
    this.setData({ prompt: '' });
  },

  onChooseImage() {
    const remain = this.data.maxImages - this.data.images.length;
    if (remain <= 0) return;
    wx.chooseMedia({
      count: remain,
      mediaType: ['image'],
      sourceType: ['album', 'camera'],
      sizeType: ['compressed'],
      success: (res) => {
        const added = res.tempFiles.map((f) => f.tempFilePath);
        this.setData({
          images: [...this.data.images, ...added].slice(0, this.data.maxImages),
        });
      },
      fail: (err) => {
        if (err.errMsg && err.errMsg.indexOf('cancel') >= 0) return;
        console.warn('[chooseMedia]', err);
      },
    });
  },

  onPreviewImage(e: WechatMiniprogram.BaseEvent) {
    const current = e.currentTarget.dataset.url as string;
    wx.previewImage({ current, urls: this.data.images });
  },

  onRemoveImage(e: WechatMiniprogram.BaseEvent) {
    const idx = Number(e.currentTarget.dataset.index);
    const images = this.data.images.filter((_, i) => i !== idx);
    this.setData({ images });
  },

  onPickMood(e: WechatMiniprogram.BaseEvent) {
    const key = e.currentTarget.dataset.key as Mood;
    this.setData({ mood: this.data.mood === key ? '' : key });
  },

  onPickWeather(e: WechatMiniprogram.BaseEvent) {
    const key = e.currentTarget.dataset.key as Weather;
    this.setData({ weather: this.data.weather === key ? '' : key });
  },

  onToggleTag(e: WechatMiniprogram.BaseEvent) {
    const tag = e.currentTarget.dataset.tag as string;
    const { tags } = this.data;
    if (tags.indexOf(tag) >= 0) {
      this.setData({ tags: tags.filter((t) => t !== tag) });
      return;
    }
    if (tags.length >= MAX_TAGS) {
      wx.showToast({ title: `最多选 ${MAX_TAGS} 个标签`, icon: 'none' });
      return;
    }
    this.setData({ tags: [...tags, tag] });
  },

  onCustomTagInput(e: WechatMiniprogram.Input) {
    this.setData({ customTag: e.detail.value });
  },

  onAddCustomTag() {
    const tag = this.data.customTag.trim().replace(/^#+/, '').slice(0, 10);
    if (!tag) return;
    if (this.data.tags.indexOf(tag) >= 0) {
      this.setData({ customTag: '' });
      return;
    }
    if (this.data.tags.length >= MAX_TAGS) {
      wx.showToast({ title: `最多选 ${MAX_TAGS} 个标签`, icon: 'none' });
      return;
    }
    this.setData({
      tags: [...this.data.tags, tag],
      customTag: '',
    });
  },

  onToggleCapsule(e: WechatMiniprogram.SwitchChange) {
    const isCapsule = e.detail.value;
    this.setData({ isCapsule });
    wx.setNavigationBarTitle({ title: isCapsule ? '云屿慢递' : '写一笺' });
  },

  onPickCapsulePreset(e: WechatMiniprogram.BaseEvent) {
    const days = Number(e.currentTarget.dataset.days);
    this.setData({ unlockDate: addDaysDate(days) });
  },

  onUnlockDateChange(e: WechatMiniprogram.PickerChange) {
    this.setData({ unlockDate: String(e.detail.value) });
  },

  async onSave() {
    if (this.data.saving) return;
    const content = this.data.content.trim();
    if (!content && !this.data.images.length) {
      wx.showToast({ title: '先写点什么，或配一张图吧', icon: 'none' });
      return;
    }

    const isCapsule = !this.data.id && this.data.isCapsule;
    const unlockAt = isCapsule ? parseDateStart(this.data.unlockDate) : undefined;
    if (isCapsule && (!unlockAt || unlockAt <= Date.now())) {
      wx.showToast({ title: '请选择今天之后的解锁日期', icon: 'none' });
      return;
    }

    this.setData({ saving: true });
    wx.showLoading({ title: isCapsule ? '正在火漆封存' : '正在收笺', mask: true });
    try {
      const textToCheck = [content, ...this.data.tags].join(' ').trim();
      const verdict = await checkText(textToCheck);
      if (verdict === 'risky') {
        wx.hideLoading();
        blockedMessage();
        return;
      }

      noteRepo.save({
        id: this.data.id || undefined,
        content,
        images: this.data.images,
        mood: this.data.mood || undefined,
        weather: this.data.weather || undefined,
        tags: this.data.tags,
        prompt: this.data.prompt || undefined,
        kind: isCapsule ? 'capsule' : 'note',
        unlockAt,
      });

      wx.hideLoading();
      wx.showToast({
        title: isCapsule ? '已盖火漆封存' : '已收进云屿',
        icon: 'success',
        duration: 950,
      });
      setTimeout(() => wx.navigateBack(), 680);
    } catch (e) {
      wx.hideLoading();
      const msg = e instanceof Error ? e.message : '保存失败，请重试';
      wx.showModal({ title: '未能保存', content: msg, showCancel: false });
    } finally {
      this.setData({ saving: false });
    }
  },
});
