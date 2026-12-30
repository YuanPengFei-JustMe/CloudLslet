/**
 * 全局配置
 */
export const CONFIG = {
  /** 云开发环境 ID（成长计划 · 个人版，有效期至 2027-06-28） */
  cloudEnv: 'yunyuxiaodao-d8gzs67z2ffd2c3ec',

  /**
   * 可选：制笺用的开源字体（如霞鹜文楷 LXGW WenKai 子集，OFL 协议）。
   * 上传到云存储 public/fonts/ 后，填入 https 下载地址即可；留空则使用系统宋体。
   * 注意：需在公众平台把该域名加入 downloadFile 合法域名。
   */
  fontUrl: '',
  fontFamily: 'YunyuKai',

  /**
   * 可选：岛屿白噪音外部音频地址（上传至云存储 public/ambient/ 后的 https 地址）。
   * 留空时自动使用本地程序合成的无版权循环白噪音，离线也可直接播放。
   */
  ambientUrls: {
    wave: '',
    rain: '',
    wind: '',
  } as Record<'wave' | 'rain' | 'wind', string>,

  /**
   * 可选：时间胶囊到期一次性订阅消息模板 ID。
   * 在微信公众平台 → 功能 → 订阅消息 选用模板后填入此处；留空则不弹出订阅申请。
   */
  capsuleTemplateId: '',

  /** 单条小笺字数上限 */
  maxContentLength: 2000,
  /** 单条小笺配图上限 */
  maxImages: 3,
};

export const BRAND = {
  /** 对外展示的版本号（与微信后台线上版本保持一致） */
  version: '1.0.2',
  name: '云屿小笺',
  slogan: '一座只属于你的云上小岛',
  shareTitle: '来云屿，写一封给自己的小笺',
};
