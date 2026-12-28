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

  /** 单条小笺字数上限 */
  maxContentLength: 2000,
  /** 单条小笺配图上限 */
  maxImages: 3,
};

export const BRAND = {
  name: '云屿小笺',
  slogan: '一座只属于你的云上小岛',
  shareTitle: '来云屿，写一封给自己的小笺',
};
