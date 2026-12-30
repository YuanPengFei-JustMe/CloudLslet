# 云屿小笺（CloudLslet）

一款极简治愈系的私人随笔与图文信笺微信小程序（原生小程序 + TypeScript），面向个人主体合规设计。

> 完整的产品定位、个人主体合规避坑清单、成长计划资源规划与迭代路线见 [docs/plan.md](./docs/plan.md)。

## 已实现功能（V2.2 闭环版）

- **底部 3-Tab 导航**：页内 `island-tab-bar` 组件（`小笺` / `日历` / `我的`，`wx.redirectTo` 切换），配套极简线性图标（生成脚本：[scripts/gen-tab-icons.ps1](./scripts/gen-tab-icons.ps1)）。

- **首页（`pages/index`）**：问候与节气、**合并可左右滑的「今日卡」（每日日签 / 今日一问）**、**那年今日 / 上月今日回声**（多篇轮换）、关键词搜索与筛选。
- **写笺 / 慢递 / 回信（`pages/edit`）**：正文（最多 2000 字）、**自动草稿防丢**（800ms 防抖 + `onHide/onUnload` 落盘）、**「随笔 / 书摘 / 三件小事」快捷模板**、1~3 张配图（转存 `USER_DATA_PATH`）、6 种心情色点、5 种天气、标签、**岛屿白噪音伴听条**、**时间胶囊（云屿慢递）**封存与解锁日（支持可选订阅消息提醒）、**回信给过去的自己**（`parentId`）、写笺点亮今日节气印、2.5s 超时 `checkText` 安全检测；保存后弹出 **「云屿回响」** 并直达 **「制成信笺」/「加手机日历」**。
- **节气集章册（`pages/stamps`）**：24 节气印章网格与历史小笺自动补点亮，节气当日可一键写笺集章。
- **小笺详情与拆封（`pages/detail`）**：完整阅读、大图预览、修改、删除、一键制笺；未到期胶囊呈现**火漆封印信封与倒计时**，到期后通过可信时间校验点击启封。
- **心情日历（`pages/calendar`）**：月视图莫兰迪心情色块、切换月份与回本月、本月心情色彩计数、按日浏览当日小笺。
- **制笺工坊（`pages/studio`）**：离屏 Canvas 2D 高清渲染 + 纯 WebView `<image>` 同步预览（消除图层抢先浮现），内置 **8 款无版权风险信纸**（素笺 / 云笺 / 格笺 / 夜屿 / 留白 / **四季节气限定笺** / **登岛船票** / **拍立得**），支持**嵌入配图（居中圆角裁切）**、自动提取书摘出处落款、中文标点避头尾折行、字号与行距调节、落款、中文日期、1~4 字白文/朱文私印、可关闭的底部品牌水印。
- **岛屿年鉴（`pages/almanac`）**：按年份统计篇数、字数、登岛天数、最长连续记录天数、最活跃月份、年度常记标签、慢递封数与心情色彩条，实时渲染 1080×1640 高清年度回顾海报并保存到相册。
- **岛屿白噪音（`services/ambient.ts` + `components/ambient-pill`）**：纯前台 `InnerAudioContext` 伴听（不申请后台音频权限，切后台自动暂停），内置离线无缝循环程序合成白噪音（海浪 / 细雨 / 林风，0 包体积、0 版权风险），也支持配置云存储音频覆盖。
- **小岛与我（`pages/mine`）**：统计、**6 枚岛屿贝壳徽章**、岛屿年鉴与心情日历入口、**小岛暗号锁（4 位数字私密锁 + 可选指纹/面容解锁）**、**可选云端私密备份（仅同步文字与标签，配图保留本机）**、**JSON 备份码导出与粘贴恢复**、一键导出全部小笺文本、一键清空本机与云端数据、隐私保护指引。
- **云函数（全部锁定 `sax@1.4.1`，兼容本地 Node 16 调试与云端 Node 18+）**：
  - `cloudfunctions/contentCheck`：`security.msgSecCheck` v2 文本安全检测；
  - `cloudfunctions/serverTime`：返回服务器可信时间戳（防止改本机时间提前拆开胶囊）；
  - `cloudfunctions/wipeMyData`：一键清除当前用户在云端的 `notes` 与 `capsule_reminders` 数据；
  - `cloudfunctions/capsuleNotify`：每日 09:00 定时触发，向到期胶囊发送一次性订阅消息提醒（云端不存信件正文）。

## 本地开发与部署

1. 安装开发依赖并执行类型检查：
   ```bash
   npm install
   npm run typecheck
   ```
2. 用 **微信开发者工具** 导入 `d:\CloudLslet`（已预填 AppID `wx7a9deb2f1ac3c479` 与云环境 `yunyuxiaodao-d8gzs67z2ffd2c3ec`）。
3. 部署云函数（建议在 CloudBase 控制台将运行环境设为 **Node.js 18.15+**）：
   - 必选：`cloudfunctions/contentCheck`（右键 → **上传并部署：云端安装依赖**）
   - 推荐：`cloudfunctions/serverTime`、`cloudfunctions/wipeMyData`
   - 可选（正式版公版日签小程序码海报）：`cloudfunctions/wxacode`
   - 可选（需要胶囊微信推送提醒时）：`cloudfunctions/capsuleNotify`（同时右键上传触发器，并在云函数环境变量中配置 `CAPSULE_TEMPLATE_ID`，在 `miniprogram/config.ts` 中同步填入 `capsuleTemplateId`）
4. CloudBase 文档型数据库集合与权限建议（按需创建，不创建也能离线正常运行核心功能）：
   - `quotes`（日签）、`prompts`（今日一问）：权限设为 **「所有用户可读，仅创建者可写」**，直接导入 [seed/quotes.json](file:///d:/CloudLslet/seed/quotes.json) 与 [seed/prompts.json](file:///d:/CloudLslet/seed/prompts.json)。
   - `notes`（可选云同步）：权限**必须严格设为「仅创建者可读写」**。
   - `capsule_reminders`（可选胶囊提醒）：权限设为 **「仅创建者可读写」**。

## 提审前检查清单

- [ ] **服务类目**：主类目选择 `工具 -> 备忘录`（如需补充图片工具类目，按后台实际二级类目名称选择）。
- [ ] **简介与备案一致**：小程序简介、类目、ICP 备案备注统一表述为“个人记录与图文卡片排版工具，不含社交、交易与信息发布”。
- **离线扩充 365 题库 / 诗词库**：使用 [scripts/generate-seed-with-hunyuan.js](./scripts/generate-seed-with-hunyuan.js)（通过环境变量传入 `CLOUDBASE_AI_BASE_URL` 与 `CLOUDBASE_AI_API_KEY`，不硬编码密钥），生成草稿人工校审后导入 CloudBase。
- [ ] **隐私保护指引**：在公众平台「设置 → 服务内容声明 → 用户隐私保护指引」中勾选声明：
  - 选中的照片或视频（`chooseMedia`，用于给小笺/信笺配图）
  - 相册（仅写入）权限（`saveImageToPhotosAlbum`，用于保存生成的信笺与年鉴海报）
  - 剪贴板（`setClipboardData`，用于导出全部小笺文本）
  - **使用你的日历（仅写入）权限** / 公众平台勾选项名为「日历（仅写入）」（`addPhoneCalendar`，用于在时间胶囊解锁日提醒用户，不写入信件正文；未声明会导致真机调用直接失败）
- [ ] **头像分辨率**：当前 `miniprogram/assets/logo.png` 为 `117×87`，建议提审前替换为高清正方形版（如 `512×512`）。
- [ ] **控制台建议**：开启文档型数据库的「数据备份与回档」；当前云存储权限为“所有用户可读”，因此云同步默认只同步文字，切勿在修改云存储安全规则前上传用户私密图片。
