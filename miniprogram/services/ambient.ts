import { CONFIG } from '../config';

/**
 * 岛屿白噪音（纯前台 InnerAudioContext 播放，不申请后台音频权限）
 * - 若 CONFIG.ambientUrls 配置了云存储音频，优先使用；
 * - 否则在本地按需合成无缝循环 16-bit WAV 缓存到 USER_DATA_PATH/ambient/，
 *   0 包体积占用、0 版权风险、完全支持离线。
 */
export type AmbientId = 'wave' | 'rain' | 'wind';

export interface AmbientTrack {
  id: AmbientId;
  name: string;
  desc: string;
}

export const AMBIENT_TRACKS: AmbientTrack[] = [
  { id: 'wave', name: '海浪', desc: '潮起潮落' },
  { id: 'rain', name: '细雨', desc: '檐下听雨' },
  { id: 'wind', name: '林风', desc: '松间清风' },
];

export interface AmbientState {
  trackId: AmbientId | null;
  playing: boolean;
}

type Listener = (state: AmbientState) => void;

const SAMPLE_RATE = 16000;
const LOOP_SEC = 5;
const FADE_SEC = 1;
const DIR = `${wx.env.USER_DATA_PATH}/ambient`;

function makeRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return (s / 4294967296) * 2 - 1;
  };
}

/** 生成一段无缝循环的柔和自然白噪音 PCM 浮点样本（[-1, 1]） */
function synthesizeSamples(id: AmbientId): Float32Array {
  const total = SAMPLE_RATE * (LOOP_SEC + FADE_SEC);
  const loopLen = SAMPLE_RATE * LOOP_SEC;
  const fadeLen = SAMPLE_RATE * FADE_SEC;
  const raw = new Float32Array(total);
  const rng = makeRng(id === 'wave' ? 101 : id === 'rain' ? 202 : 303);

  // 简易多级滤波状态（棕色/粉色噪声）
  let lp1 = 0;
  let lp2 = 0;
  let b0 = 0;
  let b1 = 0;
  let b2 = 0;

  for (let i = 0; i < total; i++) {
    const t = i / SAMPLE_RATE;
    const white = rng();

    if (id === 'wave') {
      // 柔和海浪：二阶低通 + 5 秒完整潮汐包络
      lp1 += 0.055 * (white - lp1);
      lp2 += 0.035 * (lp1 - lp2);
      const swell = 0.42 + 0.58 * (0.5 - 0.5 * Math.cos((2 * Math.PI * t) / LOOP_SEC));
      const foam = 0.08 * lp1 * swell * swell;
      raw[i] = (lp2 * 2.8 + foam) * swell;
    } else if (id === 'rain') {
      // 细雨：近似粉红噪声 + 柔和滤波
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.950 * b2 + white * 0.048;
      const pink = b0 + b1 + b2 + white * 0.04;
      lp1 += 0.24 * (pink - lp1);
      const breath = 0.88 + 0.12 * Math.sin((2 * Math.PI * t) / LOOP_SEC);
      raw[i] = lp1 * 0.95 * breath;
    } else {
      // 林风：带通感低频微风 + 缓慢呼吸起伏
      lp1 += 0.09 * (white - lp1);
      lp2 += 0.022 * (lp1 - lp2);
      const band = lp1 - lp2 * 0.7;
      const gust = 0.55 + 0.45 * (0.5 - 0.5 * Math.cos((2 * Math.PI * t) / LOOP_SEC));
      raw[i] = band * 1.9 * gust;
    }
  }

  // 循环交叉淡化：把尾部 1s 叠回开头 1s，消除接缝咔哒声
  const out = new Float32Array(loopLen);
  for (let i = 0; i < loopLen; i++) {
    if (i < fadeLen) {
      const k = i / fadeLen;
      out[i] = raw[i] * k + raw[loopLen + i] * (1 - k);
    } else {
      out[i] = raw[i];
    }
  }

  // 轻柔峰值归一化（控制在 0.34，听感舒缓不刺耳）
  let peak = 0.001;
  for (let i = 0; i < loopLen; i++) {
    const a = Math.abs(out[i]);
    if (a > peak) peak = a;
  }
  const gain = 0.34 / peak;
  for (let i = 0; i < loopLen; i++) {
    out[i] = Math.max(-1, Math.min(1, out[i] * gain));
  }
  return out;
}

function encodeWav(samples: Float32Array): ArrayBuffer {
  const dataBytes = samples.length * 2;
  const buf = new ArrayBuffer(44 + dataBytes);
  const view = new DataView(buf);

  const writeStr = (off: number, str: string) => {
    for (let i = 0; i < str.length; i++) view.setUint8(off + i, str.charCodeAt(i));
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataBytes, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, SAMPLE_RATE, true);
  view.setUint32(28, SAMPLE_RATE * 2, true); // byte rate
  view.setUint16(32, 2, true); // block align
  view.setUint16(34, 16, true); // bits per sample
  writeStr(36, 'data');
  view.setUint32(40, dataBytes, true);

  let offset = 44;
  for (let i = 0; i < samples.length; i++) {
    const v = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(offset, v < 0 ? v * 0x8000 : v * 0x7fff, true);
    offset += 2;
  }
  return buf;
}

function resolveAudioSrc(id: AmbientId): string {
  const remote = CONFIG.ambientUrls[id];
  if (remote) return remote;

  const fs = wx.getFileSystemManager();
  try {
    fs.accessSync(DIR);
  } catch (_) {
    fs.mkdirSync(DIR, true);
  }
  const path = `${DIR}/${id}_v1.wav`;
  try {
    fs.accessSync(path);
    return path;
  } catch (_) {
    const wav = encodeWav(synthesizeSamples(id));
    fs.writeFileSync(path, wav);
    return path;
  }
}

class AmbientPlayer {
  private ctx: WechatMiniprogram.InnerAudioContext | null = null;
  private state: AmbientState = { trackId: null, playing: false };
  private listeners: Listener[] = [];

  getState(): AmbientState {
    return { ...this.state };
  }

  subscribe(fn: Listener): void {
    this.listeners.push(fn);
    fn(this.getState());
  }

  unsubscribe(fn: Listener): void {
    const i = this.listeners.indexOf(fn);
    if (i >= 0) this.listeners.splice(i, 1);
  }

  private emit(): void {
    const snap = this.getState();
    this.listeners.forEach((fn) => fn(snap));
  }

  private ensureContext(): WechatMiniprogram.InnerAudioContext {
    if (!this.ctx) {
      const ctx = wx.createInnerAudioContext();
      ctx.loop = true;
      ctx.volume = 0.65;
      ctx.onError((err) => {
        console.warn('[ambient] audio error', err);
        this.state.playing = false;
        this.emit();
      });
      ctx.onEnded(() => {
        if (this.state.playing && this.ctx) {
          this.ctx.play();
        }
      });
      this.ctx = ctx;
    }
    return this.ctx;
  }

  toggle(id: AmbientId): void {
    if (this.state.trackId === id && this.state.playing) {
      this.pause();
      return;
    }
    this.play(id);
  }

  play(id: AmbientId): void {
    try {
      const ctx = this.ensureContext();
      if (this.state.trackId !== id) {
        ctx.stop();
        ctx.src = resolveAudioSrc(id);
        this.state.trackId = id;
      }
      this.state.playing = true;
      ctx.play();
      this.emit();
    } catch (e) {
      console.warn('[ambient] play failed', e);
      this.state.playing = false;
      this.emit();
      wx.showToast({ title: '白噪音暂不可播放', icon: 'none' });
    }
  }

  pause(): void {
    if (!this.state.playing) return;
    if (this.ctx) {
      try {
        this.ctx.pause();
      } catch (_) {
        /* ignore */
      }
    }
    this.state.playing = false;
    this.emit();
  }

  stop(): void {
    if (this.ctx) {
      try {
        this.ctx.stop();
      } catch (_) {
        /* ignore */
      }
    }
    this.state = { trackId: null, playing: false };
    this.emit();
  }
}

export const ambient = new AmbientPlayer();
