import { Mood, Weather } from './types';

export interface MoodMeta {
  key: Mood;
  label: string;
  color: string;
}

/** 心情：莫兰迪色系，只做记录，不做任何评估 */
export const MOODS: MoodMeta[] = [
  { key: 'calm', label: '平静', color: '#9DB8C9' },
  { key: 'happy', label: '欢喜', color: '#E9C77B' },
  { key: 'warm', label: '温暖', color: '#D9A48F' },
  { key: 'low', label: '低落', color: '#8E97A8' },
  { key: 'tired', label: '倦了', color: '#B4AA9C' },
  { key: 'anxious', label: '心乱', color: '#A99BB8' },
];

export interface WeatherMeta {
  key: Weather;
  label: string;
}

export const WEATHERS: WeatherMeta[] = [
  { key: 'sunny', label: '晴' },
  { key: 'cloudy', label: '云' },
  { key: 'rain', label: '雨' },
  { key: 'snow', label: '雪' },
  { key: 'wind', label: '风' },
];

export const PRESET_TAGS = ['碎碎念', '读书摘录', '今日小确幸', '灵感', '远方'];

export function moodMeta(key?: Mood): MoodMeta | undefined {
  return MOODS.find((m) => m.key === key);
}

export function weatherMeta(key?: Weather): WeatherMeta | undefined {
  return WEATHERS.find((w) => w.key === key);
}
