import { Mood } from './types';

/**
 * 云屿回响：纯静态温暖短句库（零 AI 风险，写完小笺后按心情轻轻回应一句）
 */
const ECHO_BY_MOOD: Record<Mood, string[]> = {
  calm: [
    '风平浪静的时候，最适合听见自己的声音。',
    '今天的云走得很慢，你也是，刚刚好。',
    '心有泊处，便处处皆是好风景。',
    '把平淡的日子轻轻折叠，也是一种温柔。',
    '不疾不徐，这一刻已经足够完整。',
  ],
  happy: [
    '把今天这份雀跃折成小船，留给往后慢慢看。',
    '微小的欢喜也会发光，幸好你把它留住了。',
    '此刻的笑意，是云屿上最晴朗的天气。',
    '好心情值得被郑重记下来，风也会替你欢呼。',
    '愿这样的亮晶晶，在以后的日子里常来敲门。',
  ],
  warm: [
    '那些让你心里一软的瞬间，都是生活的回礼。',
    '被好好记住的温柔，会变成走远路的底气。',
    '把这一盏暖灯放在岛上，天冷时再来看看。',
    '世界偶尔喧闹，但你的字里一直有余温。',
    '多好啊，今天又收获了一点人间暖意。',
  ],
  low: [
    '下雨天不必强行放晴，在岛上躲一会儿雨吧。',
    '写下来就已经松了一半，剩下的交给时间。',
    '潮水有涨有落，低谷时只管安静靠岸。',
    '不必急着好起来，此刻的你已经被温柔接住。',
    '天暗下来的时候，星星正在路上。',
  ],
  tired: [
    '今天就到这里吧，风会替你守着岛。',
    '辛苦了，把肩上的重量先放在这一页纸上。',
    '哪怕只走了小小一步，也值得好好歇一歇。',
    '泡杯热茶，或什么都不做，发呆也是正经事。',
    '慢下来不是偷懒，是在给明天攒力气。',
  ],
  anxious: [
    '把打转的念头落在纸上，它们就会安静下来。',
    '深吸一口气，只管好眼前这一分钟就够了。',
    '不必提前替明天担忧，你已经做得很好。',
    '乱麻不用一下解开，先理顺手边这一根。',
    '云散开之前，先在这里坐一会儿。',
  ],
};

const ECHO_CAPSULE: string[] = [
  '火漆已落，风会把这封信安稳送到未来的你手中。',
  '时间是一艘慢船，约定之日，它自会靠岸。',
  '已替你把今日的心绪仔细封存，静待重逢。',
  '未来的某一天拆开它时，你会感谢此刻落笔的自己。',
];

const ECHO_DEFAULT: string[] = [
  '又一张小笺落进云屿，往后回看时自会发光。',
  '写下来的每一句话，都是给时间留的坐标。',
  '谢谢你认真记录了今天。',
  '风从云端吹过，为你存好了这一页纸。',
  '日常很细碎，落笔便成了诗。',
];

const MOOD_COLORS: Record<Mood, string> = {
  calm: '#9DB8C9',
  happy: '#E9C77B',
  warm: '#D9A48F',
  low: '#8E97A8',
  tired: '#B4AA9C',
  anxious: '#A99BB8',
};

export interface EchoResult {
  text: string;
  color: string;
  title: string;
}

export function pickEcho(mood?: Mood, isCapsule?: boolean): EchoResult {
  if (isCapsule) {
    return {
      title: '慢递已启程',
      text: ECHO_CAPSULE[Math.floor(Math.random() * ECHO_CAPSULE.length)],
      color: '#B5473A',
    };
  }
  if (mood && ECHO_BY_MOOD[mood]) {
    const pool = ECHO_BY_MOOD[mood];
    return {
      title: '云屿回响',
      text: pool[Math.floor(Math.random() * pool.length)],
      color: MOOD_COLORS[mood],
    };
  }
  return {
    title: '云屿回响',
    text: ECHO_DEFAULT[Math.floor(Math.random() * ECHO_DEFAULT.length)],
    color: '#7C9DB2',
  };
}
